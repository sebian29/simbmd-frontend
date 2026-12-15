/**
 * Baca dan tulis berkas Excel (.xlsx) tanpa pustaka tambahan.
 * Membaca sheet pertama sebagai tabel teks; menulis tabel teks sebagai sheet bernama.
 * Hanya memakai API web standar (DecompressionStream, TextDecoder), jadi jalan di peramban dan Node.
 */

export type TabelTeks = string[][]

export interface OpsiBaca {
  /** Dipanggil dengan nilai 0..1 selama sheet diurai. */
  onProgres?: (bagian: number) => void
  /** Batas ukuran isi sheet setelah dekompresi, melindungi dari berkas zip yang membengkak. */
  batasByte?: number
}

const BATAS_BYTE_BAWAAN = 80 * 1024 * 1024
const BARIS_PER_PUTARAN = 1500

const teks = new TextDecoder('utf-8')
const bytes = new TextEncoder()

const tungguGiliran = () => new Promise<void>((r) => setTimeout(r, 0))

/* ───────────────────────── ZIP ───────────────────────── */

interface EntriZip {
  nama: string
  metode: number
  ukuranTermampat: number
  ukuranAsli: number
  offset: number
}

const u16 = (v: DataView, p: number) => v.getUint16(p, true)
const u32 = (v: DataView, p: number) => v.getUint32(p, true)

function bacaDaftarZip(buf: ArrayBuffer): Map<string, EntriZip> {
  const v = new DataView(buf)
  let akhir = -1
  for (let p = buf.byteLength - 22; p >= Math.max(0, buf.byteLength - 22 - 65535); p--) {
    if (u32(v, p) === 0x06054b50) {
      akhir = p
      break
    }
  }
  if (akhir < 0) throw new Error('Berkas bukan Excel (.xlsx) yang valid.')
  const jumlah = u16(v, akhir + 10)
  let p = u32(v, akhir + 16)
  if (jumlah === 0xffff || p === 0xffffffff) throw new Error('Berkas Excel terlalu besar untuk dibaca.')

  const hasil = new Map<string, EntriZip>()
  for (let i = 0; i < jumlah; i++) {
    if (p + 46 > buf.byteLength || u32(v, p) !== 0x02014b50) throw new Error('Struktur berkas Excel rusak.')
    const panjangNama = u16(v, p + 28)
    const panjangEkstra = u16(v, p + 30)
    const panjangKomentar = u16(v, p + 32)
    const nama = teks.decode(new Uint8Array(buf, p + 46, panjangNama))
    hasil.set(nama, {
      nama,
      metode: u16(v, p + 10),
      ukuranTermampat: u32(v, p + 20),
      ukuranAsli: u32(v, p + 24),
      offset: u32(v, p + 42),
    })
    p += 46 + panjangNama + panjangEkstra + panjangKomentar
  }
  return hasil
}

async function bacaEntri(buf: ArrayBuffer, e: EntriZip, batas: number): Promise<string> {
  const v = new DataView(buf)
  if (u32(v, e.offset) !== 0x04034b50) throw new Error('Struktur berkas Excel rusak.')
  const awal = e.offset + 30 + u16(v, e.offset + 26) + u16(v, e.offset + 28)
  const mentah = new Uint8Array(buf, awal, e.ukuranTermampat)
  if (e.metode === 0) {
    if (mentah.length > batas) throw new Error('Isi berkas Excel terlalu besar.')
    return teks.decode(mentah)
  }
  if (e.metode !== 8) throw new Error('Cara kompresi berkas Excel tidak didukung.')
  if (typeof DecompressionStream === 'undefined') throw new Error('Peramban ini belum bisa membaca berkas Excel. Gunakan CSV.')

  const aliran = new Blob([mentah]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const pembaca = aliran.getReader()
  const potongan: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await pembaca.read()
    if (done) break
    total += value.length
    if (total > batas) {
      await pembaca.cancel()
      throw new Error('Isi berkas Excel terlalu besar.')
    }
    potongan.push(value)
  }
  const utuh = new Uint8Array(total)
  let p = 0
  for (const c of potongan) {
    utuh.set(c, p)
    p += c.length
  }
  return teks.decode(utuh)
}

/* ───────────────────────── XML ───────────────────────── */

const ENTITAS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const dekodeXml = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const kode = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(kode) && kode > 0 && kode <= 0x10ffff ? String.fromCodePoint(kode) : m
    }
    return ENTITAS[e.toLowerCase()] ?? m
  })

const bersihkanXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Isi semua <t> dalam satu potongan, dipakai untuk string bersama dan inlineStr. */
const gabungT = (xml: string): string => {
  let hasil = ''
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g)) hasil += dekodeXml(m[1] ?? '')
  return hasil
}

const indeksKolom = (ref: string): number => {
  let n = 0
  for (const c of ref.replace(/[^A-Za-z]/g, '').toUpperCase()) n = n * 26 + c.charCodeAt(0) - 64
  return n - 1
}

const hurufKolom = (i: number): string => {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** Bilangan yang disimpan Excel dalam notasi ilmiah dikembalikan ke angka biasa. */
const angkaTeks = (v: string): string => {
  if (!/e/i.test(v)) return v
  const n = Number(v)
  return Number.isSafeInteger(n) ? String(n) : v
}

const atribut = (tag: string, nama: string): string | undefined => {
  const m = tag.match(new RegExp(`\\s${nama}="([^"]*)"`))
  return m ? dekodeXml(m[1]) : undefined
}

function sheetPertama(daftar: Map<string, EntriZip>, buku: string, relasi: string): string {
  const sheet = buku.match(/<sheet\b[^>]*>/)?.[0]
  const rid = sheet && (atribut(sheet, 'r:id') ?? atribut(sheet, 'id'))
  if (rid) {
    for (const m of relasi.matchAll(/<Relationship\b[^>]*>/g)) {
      if (atribut(m[0], 'Id') === rid) {
        const sasaran = (atribut(m[0], 'Target') ?? '').replace(/^\//, '')
        const nama = sasaran.startsWith('xl/') ? sasaran : `xl/${sasaran}`
        if (daftar.has(nama)) return nama
      }
    }
  }
  const cadangan = [...daftar.keys()].filter((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort()[0]
  if (!cadangan) throw new Error('Berkas Excel tidak berisi sheet.')
  return cadangan
}

/** Sheet pertama sebagai tabel teks. Sel kosong menjadi string kosong; baris akhir yang kosong dibuang. */
export async function bacaXlsx(buf: ArrayBuffer, opsi: OpsiBaca = {}): Promise<TabelTeks> {
  const batas = opsi.batasByte ?? BATAS_BYTE_BAWAAN
  const daftar = bacaDaftarZip(buf)
  const ambil = async (nama: string) => {
    const e = daftar.get(nama)
    return e ? bacaEntri(buf, e, batas) : ''
  }

  const nama = sheetPertama(daftar, await ambil('xl/workbook.xml'), await ambil('xl/_rels/workbook.xml.rels'))
  const bersama: string[] = []
  const xmlBersama = await ambil('xl/sharedStrings.xml')
  for (const m of xmlBersama.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) bersama.push(gabungT(m[1]))

  const xml = await ambil(nama)
  const tabel: TabelTeks = []
  const barisXml = [...xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)]
  let urutan = 0
  for (let i = 0; i < barisXml.length; i++) {
    const [, atr, isi = ''] = barisXml[i]
    const nomor = Number(atribut(atr, 'r')) || urutan + 1
    urutan = nomor
    const sel: string[] = []
    let berikut = 0
    for (const c of isi.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const kolom = atribut(c[1], 'r') ? indeksKolom(atribut(c[1], 'r')!) : berikut
      berikut = kolom + 1
      const tipe = atribut(c[1], 't')
      const dalam = c[2] ?? ''
      let nilai = ''
      if (tipe === 'inlineStr') nilai = gabungT(dalam)
      else {
        const v = dalam.match(/<v>([\s\S]*?)<\/v>/)?.[1]
        if (v !== undefined) {
          if (tipe === 's') nilai = bersama[Number(v)] ?? ''
          else if (tipe === 'b') nilai = v === '1' ? 'TRUE' : 'FALSE'
          else if (tipe === 'str' || tipe === 'e') nilai = dekodeXml(v)
          else nilai = angkaTeks(dekodeXml(v))
        }
      }
      while (sel.length < kolom) sel.push('')
      sel[kolom] = nilai
    }
    while (tabel.length < nomor - 1) tabel.push([])
    tabel[nomor - 1] = sel
    if ((i + 1) % BARIS_PER_PUTARAN === 0) {
      opsi.onProgres?.((i + 1) / barisXml.length)
      await tungguGiliran()
    }
  }
  opsi.onProgres?.(1)
  while (tabel.length && tabel[tabel.length - 1].every((s) => !s.trim())) tabel.pop()
  return tabel
}

/* ───────────────────────── Tulis ───────────────────────── */

const TABEL_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

const crc32 = (d: Uint8Array): number => {
  let c = 0xffffffff
  for (let i = 0; i < d.length; i++) c = TABEL_CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** ZIP tanpa kompresi; cukup untuk templat kecil dan dibuka normal oleh Excel. */
function buatZip(berkas: { nama: string; isi: string }[]): Uint8Array<ArrayBuffer> {
  const bagian: Uint8Array[] = []
  const pusat: Uint8Array[] = []
  let offset = 0
  for (const b of berkas) {
    const nama = bytes.encode(b.nama)
    const isi = bytes.encode(b.isi)
    const crc = crc32(isi)
    const lokal = new Uint8Array(30 + nama.length)
    const lv = new DataView(lokal.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, isi.length, true)
    lv.setUint32(22, isi.length, true)
    lv.setUint16(26, nama.length, true)
    lokal.set(nama, 30)

    const dir = new Uint8Array(46 + nama.length)
    const dv = new DataView(dir.buffer)
    dv.setUint32(0, 0x02014b50, true)
    dv.setUint16(4, 20, true)
    dv.setUint16(6, 20, true)
    dv.setUint16(8, 0x0800, true)
    dv.setUint32(16, crc, true)
    dv.setUint32(20, isi.length, true)
    dv.setUint32(24, isi.length, true)
    dv.setUint16(28, nama.length, true)
    dv.setUint32(42, offset, true)
    dir.set(nama, 46)

    bagian.push(lokal, isi)
    pusat.push(dir)
    offset += lokal.length + isi.length
  }
  const ukuranPusat = pusat.reduce((n, d) => n + d.length, 0)
  const akhir = new Uint8Array(22)
  const av = new DataView(akhir.buffer)
  av.setUint32(0, 0x06054b50, true)
  av.setUint16(8, berkas.length, true)
  av.setUint16(10, berkas.length, true)
  av.setUint32(12, ukuranPusat, true)
  av.setUint32(16, offset, true)

  const semua = [...bagian, ...pusat, akhir]
  const hasil = new Uint8Array(semua.reduce((n, d) => n + d.length, 0))
  let p = 0
  for (const d of semua) {
    hasil.set(d, p)
    p += d.length
  }
  return hasil
}

export interface SheetTulis {
  nama: string
  baris: TabelTeks
  /** Lebar kolom dalam karakter. */
  lebar?: number[]
}

/** Semua sel ditulis sebagai teks, supaya kode seperti "1.30" tidak berubah menjadi angka di Excel. */
export function buatXlsx(sheets: SheetTulis[]): Uint8Array<ArrayBuffer> {
  const xmlSheet = (s: SheetTulis) => {
    const kolom = s.lebar?.length
      ? `<cols>${s.lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : ''
    const baris = s.baris
      .map(
        (b, r) =>
          `<row r="${r + 1}">${b
            .map((v, c) => (v === '' ? '' : `<c r="${hurufKolom(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${bersihkanXml(v)}</t></is></c>`))
            .join('')}</row>`,
      )
      .join('')
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${kolom}<sheetData>${baris}</sheetData></worksheet>`
  }
  const daftar = sheets.map((s, i) => ({ ...s, nomor: i + 1 }))
  return buatZip([
    {
      nama: '[Content_Types].xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${daftar.map((s) => `<Override PartName="/xl/worksheets/sheet${s.nomor}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    },
    {
      nama: '_rels/.rels',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      nama: 'xl/workbook.xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${daftar.map((s) => `<sheet name="${bersihkanXml(s.nama.slice(0, 31))}" sheetId="${s.nomor}" r:id="rId${s.nomor}"/>`).join('')}</sheets></workbook>`,
    },
    {
      nama: 'xl/_rels/workbook.xml.rels',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${daftar.map((s) => `<Relationship Id="rId${s.nomor}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.nomor}.xml"/>`).join('')}</Relationships>`,
    },
    ...daftar.map((s) => ({ nama: `xl/worksheets/sheet${s.nomor}.xml`, isi: xmlSheet(s) })),
  ])
}

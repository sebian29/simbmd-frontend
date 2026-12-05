/** Impor referensi dari CSV: pembacaan berkas dan validasi, dipakai layar impor dan mock. */

export type JenisImpor = 'skpd' | 'lokasi' | 'dana'

export type BarisImpor = Record<string, string>

export interface HasilImpor {
  ditambahkan: number
  diperbarui: number
}

export const JENIS_LOKASI = ['GEDUNG', 'TANAH', 'RUANGAN', 'GUDANG', 'LAINNYA']

export const KOLOM_IMPOR: Record<JenisImpor, { label: string; wajib: string[]; pilihan: string[]; contoh: string[] }> = {
  skpd: {
    label: 'SKPD',
    wajib: ['kode', 'nama', 'singkatan'],
    pilihan: ['kepala', 'pengurus_barang', 'alamat', 'telepon'],
    contoh: ['1.01.01', 'Dinas Contoh', 'DISCON', 'Nama Kepala', 'Nama Pengurus', 'Jalan Contoh Nomor 1', '(021) 000000'],
  },
  lokasi: {
    label: 'lokasi',
    wajib: ['nama', 'skpd', 'jenis'],
    pilihan: ['alamat', 'luas'],
    contoh: ['Gedung A', 'Dinas Contoh', 'GEDUNG', 'Jalan Contoh Nomor 1', '500'],
  },
  dana: {
    label: 'sumber dana',
    wajib: ['kode', 'nama', 'tahun', 'pagu'],
    pilihan: ['realisasi'],
    contoh: ['APBD', 'APBD Murni', '2026', '1000000000', '0'],
  },
}

export const templatCsv = (jenis: JenisImpor): string => {
  const k = KOLOM_IMPOR[jenis]
  return `${[...k.wajib, ...k.pilihan].join(';')}\r\n${k.contoh.join(';')}\r\n`
}

/** Pemisah `;` atau `,` ditentukan dari baris judul; mendukung nilai berkutip. */
export function bacaCsv(teks: string): BarisImpor[] {
  const isi = teks.replace(/^﻿/, '')
  const judul = isi.split(/\r?\n/, 1)[0]
  const pemisah = judul.split(';').length >= judul.split(',').length ? ';' : ','
  const baris: string[][] = [[]]
  let sel = ''
  let kutip = false
  for (let i = 0; i < isi.length; i++) {
    const c = isi[i]
    if (kutip) {
      if (c !== '"') sel += c
      else if (isi[i + 1] === '"') sel += isi[++i]
      else kutip = false
    } else if (c === '"' && sel === '') kutip = true
    else if (c === pemisah) {
      baris[baris.length - 1].push(sel)
      sel = ''
    } else if (c === '\n') {
      baris[baris.length - 1].push(sel)
      sel = ''
      baris.push([])
    } else if (c !== '\r') sel += c
  }
  baris[baris.length - 1].push(sel)

  const kolom = baris[0].map((s) => s.trim().toLowerCase().replace(/\s+/g, '_'))
  return baris
    .slice(1)
    .filter((b) => b.some((s) => s.trim()))
    .map((b) => Object.fromEntries(kolom.map((nama, i) => [nama, (b[i] ?? '').trim()])))
}

export const angkaRupiah = (s: string): number =>
  /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s) ? Number(s.replace(/\./g, '')) : NaN

export const kunciBaris = (jenis: JenisImpor, b: BarisImpor): string =>
  (jenis === 'skpd' ? [b.kode] : jenis === 'lokasi' ? [b.skpd, b.nama] : [b.kode, b.tahun])
    .map((s) => (s ?? '').trim().toLowerCase())
    .join('|')

/** namaSkpd hanya dipakai untuk memeriksa rujukan pada impor lokasi. */
export function galatImpor(jenis: JenisImpor, baris: BarisImpor[], namaSkpd: string[] = []): string[] {
  if (!baris.length) return ['Tidak ada baris data.']
  if (baris.length > 2000) return ['Maksimal 2000 baris per impor.']
  const galat: string[] = []
  const terpakai = new Set<string>()
  const skpd = new Set(namaSkpd.map((n) => n.toLowerCase()))
  baris.forEach((b, i) => {
    const no = `Baris ${i + 1}`
    const kosong = KOLOM_IMPOR[jenis].wajib.filter((k) => !b[k]?.trim())
    if (kosong.length) return galat.push(`${no}: ${kosong.join(', ')} wajib diisi.`)
    const kunci = kunciBaris(jenis, b)
    if (terpakai.has(kunci)) galat.push(`${no}: data ganda di dalam berkas.`)
    terpakai.add(kunci)
    if (jenis === 'lokasi') {
      if (!JENIS_LOKASI.includes(b.jenis.toUpperCase())) galat.push(`${no}: jenis harus ${JENIS_LOKASI.join(', ')}.`)
      if (!skpd.has(b.skpd.toLowerCase())) galat.push(`${no}: SKPD "${b.skpd}" belum terdaftar.`)
      if (b.luas && Number.isNaN(angkaRupiah(b.luas))) galat.push(`${no}: luas harus angka bulat.`)
    }
    if (jenis === 'dana') {
      if (!/^\d{4}$/.test(b.tahun)) galat.push(`${no}: tahun harus 4 digit.`)
      if (Number.isNaN(angkaRupiah(b.pagu))) galat.push(`${no}: pagu harus angka bulat.`)
      if (b.realisasi && Number.isNaN(angkaRupiah(b.realisasi))) galat.push(`${no}: realisasi harus angka bulat.`)
    }
  })
  return galat
}

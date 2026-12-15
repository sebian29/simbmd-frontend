/** Mock kodefikasi barang (Permendagri 108/2016): daftar dengan filter di server, CRUD, dan impor bertahap. */
import { ApiError } from '$lib/api/errors'
import type { QueryParams } from '$lib/api/http'
import type { HasilImpor } from '$lib/impor'
import { canAddMasterData } from '$lib/master-data-permissions'
import { KODEFIKASI_LEVEL_LABEL, KODEFIKASI_LEVEL_ORDER } from '$lib/types'
import type { KodefikasiBarang, KodefikasiBarangCreate, KodefikasiBarangUpdate, KodefikasiLevel, UserRole } from '$lib/types'
import { assets, kodefikasiBarang } from './db'

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })
const POLA_KODE = /^\d+(\.\d+)*$/
const indeksLevel = (l: KodefikasiLevel) => KODEFIKASI_LEVEL_ORDER.indexOf(l)
const sekarang = () => new Date().toISOString()

let urutan = 0
const idBaru = () => `kfb-${Date.now().toString(36)}-${(urutan++).toString(36)}`

/** 1.3.2 sebelum 1.3.10, bukan urutan huruf. */
const bandingKode = (a: string, b: string): number => {
  const x = a.split('.')
  const y = b.split('.')
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return -1
    if (y[i] === undefined) return 1
    const d = Number(x[i]) - Number(y[i])
    if (d) return d
  }
  return 0
}

const periksaPeran = (role: UserRole) => {
  if (!canAddMasterData(role)) throw tolak(403, 'Tidak berwenang', 'Kodefikasi barang hanya bisa diubah Super Admin dan Admin BMD.')
}

const perbaruiPath = (item: KodefikasiBarang) => {
  const induk = item.parentId ? kodefikasiBarang.find((k) => k.id === item.parentId) : null
  item.path = induk ? `${induk.path}/${item.kode}` : item.kode
  for (const anak of kodefikasiBarang) if (anak.parentId === item.id) perbaruiPath(anak)
}

const pakaiInduk = (item: KodefikasiBarang): KodefikasiBarang => {
  const induk = item.parentId ? kodefikasiBarang.find((k) => k.id === item.parentId) : undefined
  return induk ? { ...item, parentKode: induk.kode, parentNama: induk.nama } : { ...item }
}

const cekIndukSah = (level: KodefikasiLevel, induk: KodefikasiBarang | undefined | null) => {
  if (level === 'AKUN') {
    if (induk) throw tolak(400, 'Akun tidak punya induk.')
  } else {
    if (!induk) throw tolak(400, 'Induk wajib dipilih untuk level ini.')
    if (indeksLevel(induk.level) !== indeksLevel(level) - 1) {
      throw tolak(400, 'Induk tidak sesuai tingkatan.', `Level ${KODEFIKASI_LEVEL_LABEL[level]} harus berinduk ${KODEFIKASI_LEVEL_LABEL[KODEFIKASI_LEVEL_ORDER[indeksLevel(level) - 1]]}.`)
    }
  }
}

interface BarisKirim {
  kode?: string
  nama?: string
  level?: string
  kodeInduk?: string | null
  satuan?: string
  uraian?: string
  aktif?: boolean
}

/**
 * Baris yang ditolak dilaporkan per indeks dan tidak menggagalkan baris lain. Induk dicari di data
 * yang sudah ada, termasuk batch sebelumnya, jadi klien mengirim level teratas lebih dulu.
 */
function imporKodefikasi(payload: Record<string, unknown>): HasilImpor {
  const baris = (Array.isArray(payload.baris) ? payload.baris : []) as BarisKirim[]
  if (!baris.length) throw tolak(400, 'Impor ditolak', 'Tidak ada baris data.')
  if (baris.length > 500) throw tolak(400, 'Impor ditolak', 'Maksimal 500 baris per permintaan.')

  const perKode = new Map(kodefikasiBarang.map((k) => [k.kode, k]))
  const hasil: HasilImpor = { ditambahkan: 0, diperbarui: 0, galat: [] }
  const gagal = (indeks: number, pesan: string) => hasil.galat!.push({ indeks, pesan })

  baris.forEach((b, i) => {
    const kode = String(b.kode ?? '').trim()
    const nama = String(b.nama ?? '').trim()
    const level = b.level as KodefikasiLevel
    if (!POLA_KODE.test(kode) || !nama) return gagal(i, 'Kode atau nama tidak valid.')
    if (!KODEFIKASI_LEVEL_ORDER.includes(level)) return gagal(i, `Level ${String(b.level)} tidak dikenal.`)
    const kodeInduk = b.kodeInduk ? String(b.kodeInduk).trim() : null
    const induk = kodeInduk ? perKode.get(kodeInduk) : undefined

    const ada = perKode.get(kode)
    if (ada) {
      if (ada.level !== level) return gagal(i, `Kode ${kode} sudah terdaftar sebagai ${KODEFIKASI_LEVEL_LABEL[ada.level]}.`)
      const indukLama = ada.parentId ? kodefikasiBarang.find((k) => k.id === ada.parentId)?.kode ?? null : null
      if (indukLama !== kodeInduk) return gagal(i, `Kode ${kode} sudah berinduk ${indukLama ?? 'tanpa induk'}; induk tidak diubah lewat impor.`)
      ada.nama = nama
      if (b.satuan) ada.satuan = String(b.satuan)
      if (b.uraian) ada.uraian = String(b.uraian)
      if (typeof b.aktif === 'boolean') ada.aktif = b.aktif
      ada.updatedAt = sekarang()
      hasil.diperbarui++
      return
    }

    if (kodeInduk && !induk) return gagal(i, `Induk ${kodeInduk} belum terdaftar.`)
    try {
      cekIndukSah(level, induk)
    } catch (err) {
      return gagal(i, (err as ApiError).detail || (err as ApiError).title)
    }
    const waktu = sekarang()
    const baru: KodefikasiBarang = {
      id: idBaru(),
      kode,
      nama,
      level,
      parentId: induk?.id ?? null,
      path: induk ? `${induk.path}/${kode}` : kode,
      isLeaf: level === KODEFIKASI_LEVEL_ORDER[KODEFIKASI_LEVEL_ORDER.length - 1],
      aktif: typeof b.aktif === 'boolean' ? b.aktif : true,
      ...(b.uraian && { uraian: String(b.uraian) }),
      ...(b.satuan && { satuan: String(b.satuan) }),
      createdAt: waktu,
      updatedAt: waktu,
      createdBy: 'Impor berkas',
    }
    kodefikasiBarang.push(baru)
    perKode.set(kode, baru)
    if (induk) induk.isLeaf = false
    hasil.ditambahkan++
  })
  return hasil
}

/** Kembalian berupa array berarti daftar yang masih perlu diurutkan dan dipaginasi oleh pemanggil. */
export function mockKodefikasi(method: string, path: string, payload: Record<string, unknown>, query: QueryParams, role: UserRole): unknown {
  const tulis = method !== 'GET'
  if (tulis) periksaPeran(role)

  if (path === '/kodefikasi-barang' && method === 'GET') {
    const q = String(query.q ?? '').toLowerCase().trim()
    const level = String(query.level ?? '')
    const parentId = String(query.parentId ?? '')
    const aktif = String(query.aktif ?? '')
    const urut = String(query.sort ?? 'kode,asc')
    const [kolom, arah] = urut.split(',')
    const hasil = kodefikasiBarang
      .filter((k) => {
        if (q && !`${k.kode} ${k.nama}`.toLowerCase().includes(q)) return false
        if (level && k.level !== level) return false
        if (parentId && k.parentId !== parentId) return false
        if (aktif !== '' && String(k.aktif) !== aktif) return false
        return true
      })
      .sort((a, b) => (kolom === 'nama' ? a.nama.localeCompare(b.nama, 'id') : bandingKode(a.kode, b.kode)) || bandingKode(a.kode, b.kode))
    if (arah === 'desc') hasil.reverse()
    return hasil.map(pakaiInduk)
  }

  if (path === '/kodefikasi-barang/tree' && method === 'GET') {
    const anak = new Map<string, KodefikasiBarang[]>()
    for (const k of kodefikasiBarang) if (k.parentId) anak.set(k.parentId, [...(anak.get(k.parentId) ?? []), k])
    const bangun = (k: KodefikasiBarang): unknown => ({ ...k, children: (anak.get(k.id) ?? []).sort((a, b) => bandingKode(a.kode, b.kode)).map(bangun) })
    return kodefikasiBarang.filter((k) => !k.parentId).sort((a, b) => bandingKode(a.kode, b.kode)).map(bangun)
  }

  if (path === '/kodefikasi-barang/levels' && method === 'GET') {
    return KODEFIKASI_LEVEL_ORDER.map((level, index) => ({ level, label: KODEFIKASI_LEVEL_LABEL[level], index }))
  }

  if (path === '/kodefikasi-barang/export' && method === 'GET') {
    const kutip = (s: string) => `"${s.replace(/"/g, '""')}"`
    const baris = [...kodefikasiBarang].sort((a, b) => bandingKode(a.kode, b.kode)).map((k) => {
      const induk = k.parentId ? kodefikasiBarang.find((p) => p.id === k.parentId)?.kode ?? '' : ''
      return [k.kode, kutip(k.nama), KODEFIKASI_LEVEL_LABEL[k.level], induk, k.satuan ?? '', kutip(k.uraian ?? ''), k.aktif ? 'Aktif' : 'Nonaktif'].join(';')
    })
    return { csv: ['kode;nama;level;kode_induk;satuan;uraian;status', ...baris].join('\r\n'), filename: `kodefikasi-barang-${sekarang().slice(0, 10)}.csv` }
  }

  if (path === '/kodefikasi-barang/import' && method === 'POST') return imporKodefikasi(payload)

  if (path === '/kodefikasi-barang' && method === 'POST') {
    const input = payload as unknown as KodefikasiBarangCreate
    const kode = String(input.kode ?? '').trim()
    const nama = String(input.nama ?? '').trim()
    if (!kode || !nama || !input.level) throw tolak(400, 'Kode, nama, dan level wajib diisi.')
    if (!POLA_KODE.test(kode)) throw tolak(400, 'Kode tidak valid.', 'Pakai angka yang dipisah titik, contoh 1.3.2.02.')
    if (!KODEFIKASI_LEVEL_ORDER.includes(input.level)) throw tolak(400, 'Level tidak dikenal.')
    if (kodefikasiBarang.some((k) => k.kode === kode)) throw tolak(409, 'Kode rekening sudah digunakan.')
    const induk = input.parentId ? kodefikasiBarang.find((k) => k.id === input.parentId) : null
    if (input.parentId && !induk) throw tolak(400, 'Induk tidak ditemukan.')
    cekIndukSah(input.level, induk)
    const waktu = sekarang()
    const baru: KodefikasiBarang = {
      id: idBaru(),
      kode,
      nama,
      level: input.level,
      parentId: induk?.id ?? null,
      path: induk ? `${induk.path}/${kode}` : kode,
      isLeaf: input.level === KODEFIKASI_LEVEL_ORDER[KODEFIKASI_LEVEL_ORDER.length - 1],
      aktif: input.aktif ?? true,
      uraian: input.uraian,
      satuan: input.satuan,
      createdAt: waktu,
      updatedAt: waktu,
      createdBy: 'Sistem',
    }
    kodefikasiBarang.push(baru)
    if (induk) induk.isLeaf = false
    return pakaiInduk(baru)
  }

  const satu = path.match(/^\/kodefikasi-barang\/([^/]+)$/)
  if (!satu) throw tolak(404, 'Endpoint tidak ditemukan')
  const item = kodefikasiBarang.find((k) => k.id === satu[1])
  if (!item) throw tolak(404, 'Kodefikasi tidak ditemukan')

  if (method === 'GET') return pakaiInduk(item)

  if (method === 'PUT' || method === 'PATCH') {
    const u = payload as unknown as KodefikasiBarangUpdate
    const kode = u.kode === undefined ? item.kode : String(u.kode).trim()
    if (!kode || !POLA_KODE.test(kode)) throw tolak(400, 'Kode tidak valid.', 'Pakai angka yang dipisah titik, contoh 1.3.2.02.')
    if (kode !== item.kode && kodefikasiBarang.some((k) => k.kode === kode)) throw tolak(409, 'Kode rekening sudah digunakan.')
    const parentId = u.parentId === undefined ? item.parentId : u.parentId || null
    if (parentId === item.id) throw tolak(400, 'Tidak dapat menjadi induk dari diri sendiri.')
    const induk = parentId ? kodefikasiBarang.find((k) => k.id === parentId) : null
    if (parentId && !induk) throw tolak(400, 'Induk tidak ditemukan.')
    for (let p = induk; p; p = p.parentId ? kodefikasiBarang.find((k) => k.id === p!.parentId) ?? null : null) {
      if (p.id === item.id) throw tolak(400, 'Induk tidak boleh berasal dari turunan kode ini.')
    }
    cekIndukSah(item.level, induk)
    if (u.nama !== undefined && !String(u.nama).trim()) throw tolak(400, 'Nama wajib diisi.')
    Object.assign(item, {
      kode,
      parentId,
      ...(u.nama !== undefined && { nama: String(u.nama).trim() }),
      ...(u.uraian !== undefined && { uraian: u.uraian }),
      ...(u.satuan !== undefined && { satuan: u.satuan }),
      ...(u.aktif !== undefined && { aktif: u.aktif }),
      updatedAt: sekarang(),
    })
    perbaruiPath(item)
    return pakaiInduk(item)
  }

  if (method === 'DELETE') {
    if (kodefikasiBarang.some((k) => k.parentId === item.id)) throw tolak(400, 'Tidak dapat menghapus kodefikasi yang masih memiliki turunan.')
    if (assets.some((a) => a.kodefikasiId === item.id)) throw tolak(409, 'Kode masih dipakai aset.', 'Pindahkan aset ke kode lain lewat reklasifikasi, atau nonaktifkan kode ini.')
    kodefikasiBarang.splice(kodefikasiBarang.indexOf(item), 1)
    return undefined
  }

  throw tolak(405, 'Metode tidak didukung')
}

/**
 * Mock aturan umur ekonomis per kodefikasi dan proses hitung ulang di latar belakang.
 * Server asli sebaiknya menjalankan proses ini sebagai job antrean, bukan di thread request.
 */
import { segarkanPenyusutan } from '$lib/penyusutan'
import { ApiError } from '$lib/api/errors'
import { KODEFIKASI_LEVEL_LABEL, KODEFIKASI_LEVEL_ORDER } from '$lib/types'
import type { Asset, AturanUmurEkonomis, KodefikasiLevel, ProsesHitungUlang, UserRole } from '$lib/types'
import { hitungUlangUmur, sisaWaktuMs, umurDariKodefikasi } from '$lib/umur-ekonomis'
import { assets, kodefikasiBarang, mutations } from './db'

export const LEVEL_UMUR_BAWAAN: KodefikasiLevel = 'RINCIAN_OBJEK'

/** Ukuran batch dan jeda dibuat lambat agar progres terlihat pada data demo yang kecil. */
const UKURAN_BATCH = 4
const JEDA_MS = 150

/** Nilai awal diambil dari umur yang paling sering dipakai aset contoh pada tiap kode. */
const nilaiAwal = (): Record<string, number> => {
  const hitung = new Map<string, Map<number, number>>()
  for (const aset of assets) {
    if (!aset.kodefikasiId) continue
    const perUmur = hitung.get(aset.kodefikasiId) ?? new Map<number, number>()
    perUmur.set(aset.umurEkonomis, (perUmur.get(aset.umurEkonomis) ?? 0) + 1)
    hitung.set(aset.kodefikasiId, perUmur)
  }
  return Object.fromEntries(
    [...hitung].map(([id, perUmur]) => [id, [...perUmur].sort((a, b) => b[1] - a[1])[0][0]]),
  )
}

export const aturanUmur: AturanUmurEkonomis = {
  level: LEVEL_UMUR_BAWAAN,
  nilai: nilaiAwal(),
  diperbaruiPada: new Date().toISOString(),
  diperbaruiOleh: 'Sistem',
  proses: null,
}

/** Umur dasar dari aturan yang berlaku, atau null bila kode belum punya aturan. */
export const umurAturan = (kodefikasiId: string | undefined): number | null =>
  umurDariKodefikasi(kodefikasiId, kodefikasiBarang, aturanUmur.level, aturanUmur.nilai, KODEFIKASI_LEVEL_ORDER)

const ikutHitungUlang = (aset: Asset): boolean =>
  aset.kib !== 'A' &&
  aset.posReklasifikasi !== 'BERSEJARAH' &&
  aset.status !== 'DIHAPUSKAN' &&
  aset.status !== 'DIMUSNAHKAN'

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })

const jalankan = (oleh: string): ProsesHitungUlang => {
  const antrean = assets.filter(ikutHitungUlang)
  // Data masif diproses dalam potongan lebih besar agar selesai dalam hitungan menit.
  const perLangkah = Math.max(UKURAN_BATCH, Math.ceil(antrean.length / 500))
  let posisi = 0
  const mulai = Date.now()
  const proses: ProsesHitungUlang = {
    id: `hu-${mulai.toString(36)}`,
    status: 'BERJALAN',
    total: antrean.length,
    diproses: 0,
    diubah: 0,
    dimulaiPada: new Date(mulai).toISOString(),
  }
  const labelLevel = KODEFIKASI_LEVEL_LABEL[aturanUmur.level]

  const langkah = () => {
    try {
      const sekarang = new Date()
      for (const aset of antrean.slice(posisi, (posisi += perLangkah))) {
        proses.diproses++
        // Aset bisa dihapus atau direklasifikasi saat proses berjalan.
        if (!ikutHitungUlang(aset)) continue
        const umurDasar = umurAturan(aset.kodefikasiId)
        if (umurDasar === null) continue
        const hasil = hitungUlangUmur(aset, umurDasar)
        if (!hasil) continue
        const umurLama = aset.umurEkonomis
        // Bulan-bulan yang sudah lewat tidak dihitung ulang; umur baru berlaku mulai bulan ini.
        aset.umurEkonomis = hasil.umurEkonomis
        aset.penyesuaian = [
          ...(aset.penyesuaian ?? []),
          { tanggal: sekarang.toISOString(), nilai: 0, tambahTahun: hasil.umurEkonomis - umurLama, keterangan: 'Perubahan aturan umur ekonomis' },
        ]
        segarkanPenyusutan(aset, sekarang)
        aset.umurEkonomisDiubahPada = sekarang.toISOString()
        aset.updatedAt = sekarang.toISOString()
        proses.diubah++
        // push, bukan unshift: urutan ditentukan saat dibaca, dan unshift pada sejuta baris terlalu lambat.
        mutations.push({
          id: `mut-${proses.id}-${aset.id}`,
          assetId: aset.id,
          tanggal: sekarang.toISOString(),
          jenis: 'PENYUSUTAN',
          keterangan: `Umur ekonomis ${umurLama} menjadi ${hasil.umurEkonomis} tahun mengikuti aturan level ${labelLevel}`,
          oleh,
        })
      }
      const sisa = sisaWaktuMs(mulai, proses.diproses, proses.total, Date.now())
      proses.estimasiSelesaiPada = sisa === null ? undefined : new Date(Date.now() + sisa).toISOString()
      if (posisi < antrean.length) {
        setTimeout(langkah, JEDA_MS)
        return
      }
      proses.status = 'SELESAI'
      proses.selesaiPada = new Date().toISOString()
      proses.estimasiSelesaiPada = proses.selesaiPada
    } catch (err) {
      proses.status = 'GAGAL'
      proses.selesaiPada = new Date().toISOString()
      proses.pesan = err instanceof Error ? err.message : 'Proses berhenti karena galat tak dikenal.'
    }
  }
  setTimeout(langkah, JEDA_MS)
  return proses
}

const salin = (): AturanUmurEkonomis => structuredClone(aturanUmur)

export function mockUmurEkonomis(
  method: string,
  path: string,
  payload: Record<string, unknown>,
  user: { role: UserRole; nama: string },
): unknown {
  if (path === '/master/umur-ekonomis/proses' && method === 'GET') {
    return aturanUmur.proses ? { ...aturanUmur.proses } : null
  }
  if (path !== '/master/umur-ekonomis') throw tolak(404, 'Endpoint tidak ditemukan')
  if (method === 'GET') return salin()
  if (method !== 'PUT') throw tolak(405, 'Metode tidak didukung')

  if (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN_BMD') {
    throw tolak(403, 'Tidak berwenang', 'Hanya Super Admin dan Admin BMD yang dapat mengubah aturan umur ekonomis.')
  }
  if (aturanUmur.proses?.status === 'BERJALAN') {
    throw tolak(409, 'Hitung ulang masih berjalan', 'Tunggu proses hitung ulang penyusutan selesai sebelum mengubah aturan lagi.')
  }
  const level = String(payload.level ?? '') as KodefikasiLevel
  if (!KODEFIKASI_LEVEL_ORDER.includes(level)) throw tolak(400, 'Level kodefikasi tidak valid')
  const nilai: Record<string, number> = {}
  for (const [id, raw] of Object.entries((payload.nilai ?? {}) as Record<string, unknown>)) {
    if (raw === null || raw === '' || raw === undefined) continue
    const umur = Number(raw)
    if (!Number.isInteger(umur) || umur < 0 || umur > 100) {
      throw tolak(400, 'Umur ekonomis tidak valid', 'Umur ekonomis berupa bilangan bulat 0 sampai 100 tahun.')
    }
    if (!kodefikasiBarang.some((k) => k.id === id)) throw tolak(400, 'Kode barang tidak ditemukan')
    nilai[id] = umur
  }

  const berubah = level !== aturanUmur.level || JSON.stringify(nilai) !== JSON.stringify(aturanUmur.nilai)
  aturanUmur.level = level
  aturanUmur.nilai = nilai
  aturanUmur.diperbaruiPada = new Date().toISOString()
  aturanUmur.diperbaruiOleh = user.nama
  if (berubah) aturanUmur.proses = jalankan(user.nama)
  return salin()
}

/** Mock mutasi barang: perpindahan antar SKPD dan antar ruangan. */
import { ApiError } from '$lib/api/errors'
import { alasanTolakMutasi, aksiMutasi, MUTASI_JENIS_LABEL } from '$lib/mutasi'
import { aksiPersetujuan, pengajuanBerjalan, type Pelaku } from '$lib/persetujuan'
import { posAset } from '$lib/reklasifikasi'
import type { Asset, MutasiBarang, MutasiCreate, PenempatanAset, PersetujuanAksi } from '$lib/types'
import { assets, disposals, locations, mutations, skpdList } from './db'
import { registerDiperbarui } from './register'

const daftar: MutasiBarang[] = []
export const daftarMutasi = daftar

export const mutasiBerjalan = (assetId: string): boolean =>
  daftar.some((m) => pengajuanBerjalan(m) && m.aset.some((a) => a.assetId === assetId))

export const penghapusanBerjalan = (assetId: string): boolean =>
  disposals.some((d) => d.asetId === assetId && ['DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI'].includes(d.status))

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })
const tolakAkses = () => tolak(403, 'Tidak berwenang', 'Peran atau SKPD Anda tidak berhak melakukan tindakan ini.')

const penempatan = (a: Asset): PenempatanAset => ({
  skpdId: a.skpdId,
  skpdNama: a.skpdNama,
  lokasiId: a.lokasiId,
  lokasiNama: a.lokasiNama,
  ruangan: a.ruangan,
  penanggungJawab: a.penanggungJawab,
})

const teksTempat = (p: PenempatanAset): string => [p.lokasiNama, p.ruangan].filter(Boolean).join(', ')

const periksaAset = (aset: Asset, jenis: MutasiBarang['jenis'], adaReklas: (id: string) => boolean): void => {
  const alasan =
    alasanTolakMutasi(aset, jenis) ??
    (adaReklas(aset.id) ? 'Aset masih dalam pengajuan reklasifikasi.' : null) ??
    (penghapusanBerjalan(aset.id) ? 'Aset masih dalam usulan penghapusan.' : null)
  if (alasan) throw tolak(409, `${aset.nama} tidak dapat dimutasi`, alasan)
}

const terapkan = (item: MutasiBarang, oleh: string): void => {
  const antar = item.jenis === 'ANTAR_SKPD'
  const penerima = skpdList.find((s) => s.id === item.tujuan.skpdId)
  const waktu = new Date().toISOString()
  for (const butir of item.aset) {
    const aset = assets.find((a) => a.id === butir.assetId)
    if (!aset) continue
    if (antar) {
      const pengirim = skpdList.find((s) => s.id === aset.skpdId)
      if (pengirim) {
        pengirim.jumlahAset -= 1
        pengirim.nilaiAset -= aset.nilaiPerolehan
      }
      if (penerima) {
        penerima.jumlahAset += 1
        penerima.nilaiAset += aset.nilaiPerolehan
        aset.pengurusBarang = penerima.pengurusBarang
      }
    }
    Object.assign(aset, {
      ...item.tujuan,
      penanggungJawab: item.tujuan.penanggungJawab ?? (antar ? undefined : aset.penanggungJawab),
      updatedAt: waktu,
    })
    aset.kodeRegister = registerDiperbarui(aset, penerima ?? skpdList.find((s) => s.id === aset.skpdId)!, locations.find((l) => l.id === aset.lokasiId))
    mutations.unshift({
      id: `mut-${item.id}-${aset.id}`,
      assetId: aset.id,
      tanggal: item.tanggal,
      jenis: antar ? 'PINDAH_SKPD' : 'MUTASI_INTERNAL',
      keterangan: `${item.nomor}: ${MUTASI_JENIS_LABEL[item.jenis]}. ${item.alasan}`,
      dari: antar ? butir.asal.skpdNama : teksTempat(butir.asal),
      ke: antar ? item.tujuan.skpdNama : teksTempat(item.tujuan),
      nilai: aset.nilaiPerolehan,
      oleh,
      skpdTerkait: antar ? [item.asalSkpdId, item.tujuan.skpdId] : [item.asalSkpdId],
      asetNama: aset.nama,
      kodeRegister: aset.kodeRegister,
      kib: posAset(aset),
    })
  }
}

export function mockMutasi(
  method: string,
  path: string,
  payload: Record<string, unknown>,
  user: Pelaku & { nama: string },
  adaReklas: (assetId: string) => boolean,
): unknown {
  const terikat = ['PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'].includes(user.role)
  const catatan = String(payload.catatan ?? '').trim()
  const catat = (item: MutasiBarang, aksi: PersetujuanAksi) =>
    item.riwayat.push({ at: new Date().toISOString(), userId: user.id, oleh: user.nama, role: user.role, aksi, catatan: catatan || undefined })

  if (path === '/mutasi' && method === 'GET') {
    return daftar.filter((m) => !terikat || m.asalSkpdNama === user.skpdNama || m.tujuan.skpdNama === user.skpdNama)
  }

  if (path === '/mutasi' && method === 'POST') {
    const input = payload as unknown as MutasiCreate
    if (input.jenis !== 'ANTAR_SKPD' && input.jenis !== 'INTERNAL') throw tolak(400, 'Jenis mutasi tidak valid')
    const ids = [...new Set(input.assetIds ?? [])]
    if (!ids.length) throw tolak(400, 'Pilih minimal satu aset')
    const terpilih = ids.map((id) => {
      const aset = assets.find((a) => a.id === id)
      if (!aset) throw tolak(404, 'Aset tidak ditemukan')
      return aset
    })
    const asal = terpilih[0]
    if (terpilih.some((a) => a.skpdId !== asal.skpdId)) throw tolak(400, 'Semua aset harus dari SKPD yang sama')
    if (!aksiPersetujuan(user, asal.skpdNama).includes('AJUKAN')) throw tolakAkses()
    for (const aset of terpilih) {
      periksaAset(aset, input.jenis, adaReklas)
      if (mutasiBerjalan(aset.id)) throw tolak(409, `${aset.nama} masih punya pengajuan mutasi berjalan`)
    }

    const antar = input.jenis === 'ANTAR_SKPD'
    const skpd = skpdList.find((s) => s.id === (antar ? input.skpdId : asal.skpdId))
    if (!skpd || (antar && skpd.id === asal.skpdId)) throw tolak(400, 'Pilih SKPD penerima yang berbeda dari SKPD asal')
    const lokasi = locations.find((l) => l.id === input.lokasiId && l.skpdNama === skpd.nama)
    if (!lokasi) throw tolak(400, 'Pilih lokasi milik SKPD tujuan')
    const tanggal = String(input.tanggal ?? '')
    const d = new Date()
    if (!tanggal || tanggal > new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)) {
      throw tolak(400, 'Isi tanggal yang tidak melewati hari ini')
    }
    if (antar && !input.dokumenNomor?.trim()) throw tolak(400, 'Nomor BAST wajib diisi')
    if (!input.alasan?.trim()) throw tolak(400, 'Alasan mutasi wajib diisi')
    const tujuan: PenempatanAset = {
      skpdId: skpd.id,
      skpdNama: skpd.nama,
      lokasiId: lokasi.id,
      lokasiNama: lokasi.nama,
      ruangan: input.ruangan?.trim() || undefined,
      penanggungJawab: input.penanggungJawab?.trim() || undefined,
    }
    if (!antar && terpilih.every((a) => a.lokasiId === tujuan.lokasiId && (a.ruangan ?? '') === (tujuan.ruangan ?? ''))) {
      throw tolak(400, 'Lokasi dan ruangan tujuan sama dengan tempat sekarang')
    }

    const urut = daftar.length + 1
    const item: MutasiBarang = {
      id: `mts-${urut}`,
      nomor: `MTS/${d.getFullYear()}/${String(urut).padStart(4, '0')}`,
      jenis: input.jenis,
      asalSkpdId: asal.skpdId,
      asalSkpdNama: asal.skpdNama,
      tujuan,
      aset: terpilih.map((a) => ({
        assetId: a.id,
        assetNama: a.nama,
        kodeRegister: a.kodeRegister,
        nilaiPerolehan: a.nilaiPerolehan,
        asal: penempatan(a),
      })),
      tanggal,
      dokumenNomor: input.dokumenNomor?.trim() || undefined,
      alasan: input.alasan.trim(),
      status: antar ? 'DIAJUKAN' : 'SELESAI',
      riwayat: [],
    }
    catat(item, 'AJUKAN')
    if (!antar) terapkan(item, user.nama)
    daftar.unshift(item)
    return item
  }

  const cocok = path.match(/^\/mutasi\/([^/]+)$/)
  if (cocok && method === 'PATCH') {
    const item = daftar.find((m) => m.id === cocok[1])
    if (!item) throw tolak(404, 'Mutasi tidak ditemukan')
    const aksi = payload.aksi as PersetujuanAksi
    if (!aksiMutasi(user, item).includes(aksi)) throw tolakAkses()
    if (aksi === 'TOLAK') {
      if (!catatan) throw tolak(400, 'Alasan penolakan wajib diisi')
      item.status = 'DITOLAK'
    } else {
      for (const butir of item.aset) {
        const aset = assets.find((a) => a.id === butir.assetId)
        if (!aset || aset.skpdId !== item.asalSkpdId) {
          throw tolak(409, 'Data aset berubah sejak diajukan', 'Tolak pengajuan ini, lalu ajukan ulang.')
        }
        periksaAset(aset, item.jenis, adaReklas)
      }
      if (aksi === 'VERIFIKASI') item.status = 'DIVERIFIKASI'
      else {
        terapkan(item, user.nama)
        item.status = 'SELESAI'
      }
    }
    catat(item, aksi)
    return item
  }

  throw tolak(404, 'Endpoint tidak ditemukan')
}

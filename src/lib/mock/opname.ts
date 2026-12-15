/**
 * Mock KIR dan opname fisik. KIR disusun dari aset yang ada; sesi opname menyimpan
 * foto keadaan pembukuan saat dibuat, lalu hasilnya diterapkan ke aset ketika sesi diselesaikan.
 */
import { ApiError } from '$lib/api/errors'
import { KONDISI_LABEL } from '$lib/types'
import type {
  Kondisi,
  KirItem,
  OpnameCreate,
  OpnameDetail,
  OpnamePeriksa,
  OpnameSession,
  OpnameTemuanCreate,
  RoomInventoryDetail,
  UserRole,
} from '$lib/types'
import {
  asetUntukOpname,
  belumDiperiksa,
  bolehKelolaOpname,
  butirOpname,
  cakupanBentrok,
  kunciRuangan,
  masihDicatat,
  namaRuangan,
  ringkasOpname,
  selisihButir,
  susunKir,
  terikatSkpd,
} from '$lib/opname'
import { assets, mutations, skpdList } from './db'

export const sesiOpname: OpnameDetail[] = []

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })

const segarkan = (sesi: OpnameDetail): OpnameDetail => {
  Object.assign(sesi, ringkasOpname(sesi.items, sesi.temuan.length))
  return sesi
}

const tanpaButir = ({ items: _items, temuan: _temuan, ...sesi }: OpnameDetail): OpnameSession => ({ ...sesi })

const nomorBerikut = (tahun: number) =>
  `OPN/${tahun}/${String(sesiOpname.filter((s) => s.nomor.startsWith(`OPN/${tahun}/`)).length + 1).padStart(3, '0')}`

const buatSesi = (input: OpnameCreate, oleh: string, sekarang: Date): OpnameDetail => {
  const skpd = skpdList.find((s) => s.id === input.skpdId)
  if (!skpd) throw tolak(400, 'SKPD tidak ditemukan')
  const ruangan = input.ruangan?.trim() || undefined
  const lokasiId = ruangan ? input.lokasiId : undefined
  const butir = asetUntukOpname(assets, skpd.id, ruangan, lokasiId).map(butirOpname)
  if (!butir.length) throw tolak(400, 'Tidak ada barang untuk diperiksa', 'SKPD atau ruangan ini belum punya aset yang tercatat.')
  return segarkan({
    id: `opn-${sekarang.getTime().toString(36)}-${sesiOpname.length + 1}`,
    nomor: nomorBerikut(sekarang.getFullYear()),
    periode: input.periode.trim(),
    skpdId: skpd.id,
    skpdNama: skpd.nama,
    ruangan,
    lokasiId,
    status: 'BERJALAN',
    deadline: new Date(input.deadline).toISOString(),
    dibuatOleh: oleh,
    dibuatPada: sekarang.toISOString(),
    items: butir,
    temuan: [],
    totalAset: 0,
    sudahDicek: 0,
    ditemukan: 0,
    tidakDitemukan: 0,
    kondisiBerbeda: 0,
    ruanganBerbeda: 0,
    jumlahTemuan: 0,
    selisihNilai: 0,
  })
}

/** Satu sesi berjalan untuk demo: separuh barang sudah diperiksa, sebagian dengan selisih. */
const semai = () => {
  const jumlahPerSkpd = new Map<string, number>()
  for (const a of assets) if (masihDicatat(a)) jumlahPerSkpd.set(a.skpdId, (jumlahPerSkpd.get(a.skpdId) ?? 0) + 1)
  // Akun demo Pengurus Barang berada di Dinas Pendidikan, jadi sesi contoh dibuat untuk SKPD itu.
  const demo = skpdList.find((s) => s.nama === 'Dinas Pendidikan')?.id
  const skpdId = demo && jumlahPerSkpd.has(demo) ? demo : [...jumlahPerSkpd].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (!skpdId) return
  const sekarang = new Date()
  const sesi = buatSesi(
    {
      periode: `Semester II ${sekarang.getFullYear()}`,
      skpdId,
      // Satu SKPD berisi puluhan ribu barang pada data masif; contohnya cukup satu ruangan.
      ruangan: (jumlahPerSkpd.get(skpdId) ?? 0) > 1000 ? assets.find((a) => a.skpdId === skpdId && a.ruangan)?.ruangan : undefined,
      deadline: new Date(sekarang.getTime() + 21 * 86_400_000).toISOString(),
    },
    'Sistem',
    sekarang,
  )
  const diperiksa = Math.floor(sesi.items.length / 2)
  sesi.items.slice(0, diperiksa).forEach((butir, i) => {
    butir.hasil = i === 1 ? 'TIDAK_DITEMUKAN' : 'DITEMUKAN'
    if (butir.hasil === 'DITEMUKAN') {
      butir.kondisiFisik = i === 2 ? 'RUSAK_RINGAN' : butir.kondisiTercatat
      butir.ruanganFisik = butir.ruanganTercatat
    }
    butir.diperiksaOleh = 'Sistem'
    butir.diperiksaPada = sekarang.toISOString()
  })
  sesiOpname.push(segarkan(sesi))
}
semai()

const detailKir = (id: string, sekarang: Date): RoomInventoryDetail => {
  const ruang = susunKir(assets, sekarang).find((r) => r.id === id)
  if (!ruang) throw tolak(404, 'Kartu inventaris tidak ditemukan')
  const items: KirItem[] = assets
    .filter((a) => masihDicatat(a) && kunciRuangan(a) === id)
    .sort((a, b) => a.kodeRegister.localeCompare(b.kodeRegister, 'id'))
    .map((a) => ({
      assetId: a.id,
      kodeRegister: a.kodeRegister,
      nama: a.nama,
      kodeRekening: a.kodeRekening,
      merkTipe: [a.merk, a.tipe].filter(Boolean).join(' / ') || undefined,
      ukuran: a.ukuran,
      bahan: a.bahan,
      tahunPerolehan: new Date(a.tanggalPerolehan).getFullYear(),
      kondisi: a.kondisi,
      nilaiPerolehan: a.nilaiPerolehan,
      nilaiBuku: a.nilaiBuku,
      opnameTerakhir: a.opnameTerakhir,
      opnameTidakDitemukan: a.opnameTidakDitemukan,
    }))
  return { ...ruang, items }
}

interface Pengguna {
  role: UserRole
  nama: string
  skpdNama: string
}

const bolehLihat = (pengguna: Pengguna, skpdNama: string) => !terikatSkpd(pengguna.role) || pengguna.skpdNama === skpdNama

const cari = (teks: string, ...bagian: (string | undefined)[]) =>
  !teks || bagian.some((b) => b?.toLowerCase().includes(teks))

const periksaKondisi = (nilai: unknown): Kondisi | undefined => {
  if (nilai === undefined || nilai === null || nilai === '') return undefined
  if (typeof nilai !== 'string' || !(nilai in KONDISI_LABEL)) throw tolak(400, 'Kondisi tidak valid')
  return nilai as Kondisi
}

/** Terapkan hasil opname ke aset. Nilai buku dan akumulasi tidak disentuh. */
const terapkan = (sesi: OpnameDetail, oleh: string, sekarang: Date) => {
  const waktu = sekarang.toISOString()
  for (const butir of sesi.items) {
    const aset = assets.find((a) => a.id === butir.assetId)
    if (!aset || !masihDicatat(aset)) continue
    const selisih = selisihButir(butir)
    if (selisih.hilang) {
      aset.opnameTidakDitemukan = true
      aset.updatedAt = waktu
      continue
    }
    aset.opnameTerakhir = waktu
    aset.opnameTidakDitemukan = false
    if (selisih.kondisiBeda && butir.kondisiFisik) {
      mutations.unshift({
        id: `mut-${sesi.id}-${aset.id}-kondisi`,
        assetId: aset.id,
        tanggal: waktu,
        jenis: 'OPNAME',
        keterangan: `Kondisi disesuaikan dengan hasil opname ${sesi.nomor}`,
        dari: KONDISI_LABEL[aset.kondisi],
        ke: KONDISI_LABEL[butir.kondisiFisik],
        oleh,
      })
      aset.kondisi = butir.kondisiFisik
    }
    if (selisih.ruanganBeda && butir.ruanganFisik) {
      mutations.unshift({
        id: `mut-${sesi.id}-${aset.id}-ruangan`,
        assetId: aset.id,
        tanggal: waktu,
        jenis: 'MUTASI_INTERNAL',
        keterangan: `Ruangan disesuaikan dengan hasil opname ${sesi.nomor}`,
        dari: butir.ruanganTercatat,
        ke: namaRuangan(butir.ruanganFisik),
        oleh,
      })
      aset.ruangan = namaRuangan(butir.ruanganFisik) === 'Tanpa ruangan' ? undefined : butir.ruanganFisik.trim()
    }
    aset.updatedAt = waktu
  }
}

/** Daftar dikembalikan sebagai array agar pemanggil yang menangani urutan dan paginasi. */
export function mockOpname(
  method: string,
  path: string,
  payload: Record<string, unknown>,
  query: Record<string, unknown>,
  pengguna: Pengguna,
): unknown {
  const sekarang = new Date()
  const teks = String(query.q ?? '').toLowerCase().trim()
  const status = String(query.status ?? '')

  if (path === '/inventory/rooms' && method === 'GET') {
    return susunKir(assets, sekarang).filter(
      (r) =>
        bolehLihat(pengguna, r.skpdNama) &&
        (!query.skpdId || r.skpdId === query.skpdId) &&
        (!status || r.status === status) &&
        cari(teks, r.skpdNama, r.ruangan, r.lokasiNama, r.penanggungJawab),
    )
  }

  const kir = path.match(/^\/inventory\/rooms\/([^/]+)$/)
  if (kir && method === 'GET') {
    const detail = detailKir(decodeURIComponent(kir[1]), sekarang)
    if (!bolehLihat(pengguna, detail.skpdNama)) throw tolak(403, 'Tidak berwenang', 'KIR ini milik SKPD lain.')
    return detail
  }

  if (path === '/inventory/opname' && method === 'GET') {
    return sesiOpname
      .filter(
        (s) =>
          bolehLihat(pengguna, s.skpdNama) &&
          (!status || s.status === status) &&
          cari(teks, s.skpdNama, s.nomor, s.periode, s.ruangan),
      )
      .map(tanpaButir)
  }

  const kelola = () => {
    if (!bolehKelolaOpname(pengguna.role)) {
      throw tolak(403, 'Tidak berwenang', 'Peran Anda tidak dapat mengelola opname.')
    }
  }
  const ambil = (id: string): OpnameDetail => {
    const sesi = sesiOpname.find((s) => s.id === id)
    if (!sesi) throw tolak(404, 'Sesi opname tidak ditemukan')
    if (!bolehLihat(pengguna, sesi.skpdNama)) throw tolak(403, 'Tidak berwenang', 'Sesi ini milik SKPD lain.')
    return sesi
  }
  const ambilTerbuka = (id: string): OpnameDetail => {
    kelola()
    const sesi = ambil(id)
    if (sesi.status !== 'BERJALAN') throw tolak(409, 'Sesi sudah selesai', 'Hasil opname yang sudah selesai tidak dapat diubah.')
    return sesi
  }

  if (path === '/inventory/opname' && method === 'POST') {
    kelola()
    const input = payload as unknown as OpnameCreate
    if (!input.periode?.trim()) throw tolak(400, 'Periode wajib diisi')
    if (Number.isNaN(new Date(input.deadline).getTime())) throw tolak(400, 'Tenggat tidak valid')
    if (!input.skpdId) throw tolak(400, 'SKPD wajib dipilih')
    const skpd = skpdList.find((s) => s.id === input.skpdId)
    if (skpd && !bolehLihat(pengguna, skpd.nama)) throw tolak(403, 'Tidak berwenang', 'Anda hanya dapat membuat opname untuk SKPD sendiri.')
    const bentrok = sesiOpname.find(
      (s) => s.status === 'BERJALAN' && cakupanBentrok(s, { skpdId: input.skpdId, ruangan: input.ruangan, lokasiId: input.lokasiId }),
    )
    if (bentrok) {
      throw tolak(409, 'Sudah ada sesi yang berjalan', `Sesi ${bentrok.nomor} masih berjalan untuk cakupan yang sama. Selesaikan dulu sebelum membuat sesi baru.`)
    }
    const sesi = buatSesi(input, pengguna.nama, sekarang)
    sesiOpname.unshift(sesi)
    return sesi
  }

  const sesiPath = path.match(/^\/inventory\/opname\/([^/]+)(?:\/(.+))?$/)
  if (!sesiPath) throw tolak(404, 'Endpoint tidak ditemukan')
  const [, id, sub] = sesiPath

  if (!sub && method === 'GET') return segarkan(ambil(id))

  const periksa = sub?.match(/^items\/([^/]+)$/)
  if (periksa && method === 'PUT') {
    const sesi = ambilTerbuka(id)
    const butir = sesi.items.find((b) => b.assetId === periksa[1])
    if (!butir) throw tolak(404, 'Barang tidak ada dalam sesi ini')
    const input = payload as unknown as OpnamePeriksa
    if (input.hasil !== null && input.hasil !== 'DITEMUKAN' && input.hasil !== 'TIDAK_DITEMUKAN') {
      throw tolak(400, 'Hasil pemeriksaan tidak valid')
    }
    butir.hasil = input.hasil
    if (input.hasil === 'DITEMUKAN') {
      butir.kondisiFisik = periksaKondisi(input.kondisiFisik) ?? butir.kondisiTercatat
      butir.ruanganFisik = input.ruanganFisik?.trim() ? namaRuangan(input.ruanganFisik) : butir.ruanganTercatat
    } else {
      butir.kondisiFisik = undefined
      butir.ruanganFisik = undefined
    }
    butir.catatan = input.hasil === null ? undefined : input.catatan?.trim() || undefined
    butir.diperiksaOleh = input.hasil === null ? undefined : pengguna.nama
    butir.diperiksaPada = input.hasil === null ? undefined : sekarang.toISOString()
    return segarkan(sesi)
  }

  if (sub === 'tandai-sesuai' && method === 'POST') {
    const sesi = ambilTerbuka(id)
    for (const butir of sesi.items) {
      if (butir.hasil !== null) continue
      butir.hasil = 'DITEMUKAN'
      butir.kondisiFisik = butir.kondisiTercatat
      butir.ruanganFisik = butir.ruanganTercatat
      butir.diperiksaOleh = pengguna.nama
      butir.diperiksaPada = sekarang.toISOString()
    }
    return segarkan(sesi)
  }

  if (sub === 'temuan' && method === 'POST') {
    const sesi = ambilTerbuka(id)
    const input = payload as unknown as OpnameTemuanCreate
    if (!input.nama?.trim() || !input.ruangan?.trim()) throw tolak(400, 'Nama barang dan ruangan wajib diisi')
    sesi.temuan.push({
      id: `tmn-${sekarang.getTime().toString(36)}-${sesi.temuan.length + 1}`,
      nama: input.nama.trim(),
      ruangan: input.ruangan.trim(),
      kondisi: periksaKondisi(input.kondisi) ?? 'BAIK',
      catatan: input.catatan?.trim() || undefined,
      dicatatOleh: pengguna.nama,
      dicatatPada: sekarang.toISOString(),
    })
    return segarkan(sesi)
  }

  const hapusTemuan = sub?.match(/^temuan\/([^/]+)$/)
  if (hapusTemuan && method === 'DELETE') {
    const sesi = ambilTerbuka(id)
    const index = sesi.temuan.findIndex((t) => t.id === hapusTemuan[1])
    if (index < 0) throw tolak(404, 'Temuan tidak ditemukan')
    sesi.temuan.splice(index, 1)
    return segarkan(sesi)
  }

  if (sub === 'selesai' && method === 'POST') {
    const sesi = ambilTerbuka(id)
    const sisa = belumDiperiksa(sesi.items)
    if (sisa > 0) throw tolak(409, 'Pemeriksaan belum lengkap', `${sisa} barang belum diperiksa. Tandai ditemukan atau tidak ditemukan untuk semuanya.`)
    terapkan(sesi, pengguna.nama, sekarang)
    sesi.status = 'SELESAI'
    sesi.selesaiPada = sekarang.toISOString()
    return segarkan(sesi)
  }

  throw tolak(404, 'Endpoint tidak ditemukan')
}

/**
 * Pembuat aset contoh. Teks yang berulang (SKPD, jenis, tanggal, spesifikasi) dibagi antar aset
 * agar satu juta baris tetap muat di memori peramban.
 */
import type { Asset, KibCode, Location, Skpd } from '$lib/types'
import { posisiPenyusutan } from '$lib/penyusutan'
import { labelBaru, registerBaru } from './register'

export const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

interface Template {
  nama: string
  jenis: string
  /** Id kodefikasi; golongan aset mengikuti kode rekeningnya. */
  kode: string
  min: number
  max: number
  umur: number
  merk?: [string, string][]
  luas?: [number, number]
  isi?: Partial<Asset>
}

const KENDARAAN = (merk: [string, string][], cc: number): Partial<Template> => ({ merk, isi: { cc, bahan: 'Besi', warnaTnkb: 'Merah' } })

const TEMPLATE: Record<KibCode, Template[]> = {
  A: [
    { nama: 'Tanah Kantor', jenis: 'Tanah Bangunan Kantor Pemerintah', kode: 'kfb-00010', min: 400_000_000, max: 9_000_000_000, umur: 0, luas: [200, 4800], isi: { penggunaanTanah: 'Halaman dan bangunan kantor' } },
    { nama: 'Tanah Sekolah', jenis: 'Tanah Bangunan Pendidikan', kode: 'kfb-00010', min: 250_000_000, max: 4_500_000_000, umur: 0, luas: [400, 6000], isi: { penggunaanTanah: 'Gedung sekolah' } },
    { nama: 'Tanah Lapangan', jenis: 'Tanah Lapangan Olahraga', kode: 'kfb-00010', min: 180_000_000, max: 2_200_000_000, umur: 0, luas: [800, 9000], isi: { penggunaanTanah: 'Lapangan olahraga' } },
  ],
  B: [
    { nama: 'Laptop', jenis: 'Komputer Jinjing', kode: 'kfb-00040', min: 9_500_000, max: 28_000_000, umur: 5, merk: [['Lenovo', 'ThinkPad E14'], ['ASUS', 'ExpertBook B1'], ['HP', 'ProBook 440']], isi: { bahan: 'Aluminium', ukuran: '14 inci' } },
    { nama: 'PC Desktop', jenis: 'Komputer Desktop', kode: 'kfb-00041', min: 7_500_000, max: 18_000_000, umur: 5, merk: [['Dell', 'OptiPlex 7010'], ['HP', 'ProDesk 400']], isi: { ukuran: 'Tower' } },
    { nama: 'Printer Laser', jenis: 'Peralatan Cetak', kode: 'kfb-00042', min: 2_800_000, max: 12_500_000, umur: 4, merk: [['Canon', 'LBP6030'], ['Brother', 'HL-L2375DW']], isi: { ukuran: 'A4' } },
    { nama: 'AC Split', jenis: 'Pendingin Ruangan', kode: 'kfb-00020', min: 4_200_000, max: 9_800_000, umur: 5, merk: [['Daikin', 'FTC35'], ['Panasonic', 'CS-PN12']], isi: { ukuran: '1,5 PK' } },
    { nama: 'Proyektor', jenis: 'Alat Presentasi', kode: 'kfb-00020', min: 6_500_000, max: 22_000_000, umur: 5, merk: [['Epson', 'EB-X500'], ['BenQ', 'MX560']] },
    { nama: 'Meja Kerja', jenis: 'Mebel Kantor', kode: 'kfb-00033', min: 1_500_000, max: 6_500_000, umur: 8, merk: [['Olympic', 'Biro 1/2']], isi: { bahan: 'Kayu lapis', ukuran: '120 x 60 cm' } },
    { nama: 'Kursi Rapat', jenis: 'Mebel Kantor', kode: 'kfb-00033', min: 750_000, max: 2_800_000, umur: 8, merk: [['Chitose', 'Yamato']], isi: { bahan: 'Besi', ukuran: 'Standar' } },
    { nama: 'Kendaraan Roda Empat', jenis: 'Kendaraan Dinas', kode: 'kfb-00023', min: 185_000_000, max: 480_000_000, umur: 8, ...KENDARAAN([['Toyota', 'Avanza 1.5 G'], ['Mitsubishi', 'Xpander'], ['Daihatsu', 'Gran Max']], 1496) },
    { nama: 'Sepeda Motor', jenis: 'Kendaraan Dinas', kode: 'kfb-00023', min: 22_000_000, max: 42_000_000, umur: 8, ...KENDARAAN([['Honda', 'Vario 160'], ['Yamaha', 'NMAX']], 155) },
    { nama: 'Server Rack', jenis: 'Peralatan Jaringan', kode: 'kfb-00032', min: 45_000_000, max: 180_000_000, umur: 5, merk: [['Dell', 'PowerEdge R750'], ['HPE', 'ProLiant DL380']] },
    { nama: 'CCTV', jenis: 'Peralatan Keamanan', kode: 'kfb-00032', min: 3_500_000, max: 14_000_000, umur: 5, merk: [['Hikvision', 'DS-2CE']] },
    { nama: 'Genset', jenis: 'Peralatan Listrik', kode: 'kfb-00022', min: 28_000_000, max: 120_000_000, umur: 10, merk: [['Perkins', '60 kVA']], isi: { bahan: 'Besi' } },
  ],
  C: [
    { nama: 'Gedung Kantor', jenis: 'Gedung Kantor Pemerintah', kode: 'kfb-00034', min: 1_200_000_000, max: 18_000_000_000, umur: 40, luas: [300, 4800], isi: { bertingkat: true, beton: true, jumlahLantai: 3 } },
    { nama: 'Ruang Kelas', jenis: 'Gedung Pendidikan', kode: 'kfb-00012', min: 380_000_000, max: 2_400_000_000, umur: 30, luas: [60, 600], isi: { bertingkat: false, beton: true, jumlahLantai: 1 } },
    { nama: 'Gudang Arsip', jenis: 'Gedung Gudang', kode: 'kfb-00012', min: 260_000_000, max: 1_800_000_000, umur: 30, luas: [80, 900], isi: { bertingkat: false, beton: false, jumlahLantai: 1 } },
    { nama: 'Aula Serbaguna', jenis: 'Gedung Pertemuan', kode: 'kfb-00012', min: 620_000_000, max: 4_200_000_000, umur: 30, luas: [200, 1500], isi: { bertingkat: false, beton: true, jumlahLantai: 1 } },
  ],
  D: [
    { nama: 'Jalan Lingkungan', jenis: 'Jalan Kabupaten/Kota', kode: 'kfb-00091', min: 850_000_000, max: 12_000_000_000, umur: 15, luas: [900, 9000], isi: { konstruksi: 'Aspal hotmix', panjangJalan: 850, lebarJalan: 5, jenisJalan: 'Jalan lingkungan', statusJalan: 'Jalan kabupaten' } },
    { nama: 'Jembatan', jenis: 'Jembatan', kode: 'kfb-00091', min: 1_400_000_000, max: 9_500_000_000, umur: 30, isi: { konstruksi: 'Beton bertulang', panjangJalan: 45, lebarJalan: 7 } },
    { nama: 'Saluran Irigasi', jenis: 'Jaringan Irigasi', kode: 'kfb-00092', min: 320_000_000, max: 3_800_000_000, umur: 25, isi: { konstruksi: 'Pasangan batu', panjangJalan: 1200, lebarJalan: 2 } },
    { nama: 'Jaringan Air Bersih', jenis: 'Jaringan Air Minum', kode: 'kfb-00094', min: 540_000_000, max: 4_600_000_000, umur: 25, isi: { konstruksi: 'Pipa HDPE', panjangJalan: 2400 } },
    { nama: 'Penerangan Jalan', jenis: 'Instalasi Penerangan', kode: 'kfb-00093', min: 120_000_000, max: 1_100_000_000, umur: 10, isi: { konstruksi: 'Tiang galvanis', panjangJalan: 600 } },
  ],
  E: [
    { nama: 'Koleksi Buku', jenis: 'Buku Umum', kode: 'kfb-00071', min: 45_000_000, max: 320_000_000, umur: 5, isi: { judul: 'Koleksi perpustakaan umum', pencipta: 'Berbagai pengarang', bahan: 'Kertas' } },
    { nama: 'Alat Olahraga', jenis: 'Peralatan Olahraga', kode: 'kfb-00072', min: 18_000_000, max: 145_000_000, umur: 6, isi: { bahan: 'Campuran', ukuran: 'Satu set' } },
    { nama: 'Gamelan', jenis: 'Kesenian Daerah', kode: 'kfb-00072', min: 22_000_000, max: 180_000_000, umur: 6, isi: { judul: 'Gamelan slendro', pencipta: 'Perajin daerah', bahan: 'Perunggu', ukuran: 'Satu set' } },
  ],
  F: [
    { nama: 'Pembangunan Gedung Kantor', jenis: 'Konstruksi Dalam Pengerjaan', kode: 'kfb-00095', min: 2_400_000_000, max: 24_000_000_000, umur: 0, luas: [400, 3000], isi: { bertingkat: true, beton: true, persentaseKemajuan: 45, pelaksanaKontrak: 'PT Karya Nusantara' } },
    { nama: 'Rehabilitasi Jalan', jenis: 'Konstruksi Dalam Pengerjaan', kode: 'kfb-00095', min: 1_100_000_000, max: 8_500_000_000, umur: 0, isi: { persentaseKemajuan: 70, pelaksanaKontrak: 'CV Prima Jaya' } },
  ],
  G: [
    { nama: 'Lisensi Perangkat Lunak', jenis: 'Lisensi', kode: 'kfb-00082', min: 5_000_000, max: 85_000_000, umur: 5, isi: { judul: 'Lisensi aplikasi perkantoran', pencipta: 'Penyedia perangkat lunak' } },
    { nama: 'Aplikasi Sistem Informasi', jenis: 'Perangkat Lunak', kode: 'kfb-00082', min: 40_000_000, max: 450_000_000, umur: 5, isi: { judul: 'Sistem informasi pelayanan', pencipta: 'Dinas Komunikasi dan Informatika' } },
  ],
}

const BOBOT: [KibCode, number][] = [['A', 4], ['B', 66], ['C', 8], ['D', 6], ['E', 10], ['F', 2], ['G', 4]]

const HARI = 86_400_000
const RENTANG_HARI = 4200

export interface BahanAset {
  jumlah: number
  skpd: Skpd[]
  lokasi: Location[]
  kodefikasi: { id: string; kode: string; nama: string }[]
  ruangan: string[]
  komptabilitas: (kib: KibCode, nilai: number) => Asset['komptabilitas']
}

/** Mengembalikan fungsi yang membuat aset ke-`i`; urutan panggilan menentukan hasil. */
export function pembuatAset(bahan: BahanAset): (i: number) => Asset {
  const rnd = mulberry32(470_2021)
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]
  const int = (min: number, max: number) => Math.floor(rnd() * (max - min + 1)) + min

  const sekarang = new Date()
  const tengahHari = Date.UTC(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate(), 5)
  const tanggal = Array.from({ length: RENTANG_HARI + 40 }, (_, umurHari) => new Date(tengahHari - umurHari * HARI).toISOString())
  // Sebelum siang, "tengah hari ini" masih di masa depan dan akan menimpa urutan data yang baru dicatat.
  const sejamLalu = new Date(sekarang.getTime() - 3_600_000).toISOString()
  const lampau = (iso: string) => (iso < sejamLalu ? iso : sejamLalu)
  const lokasiPer = new Map(bahan.skpd.map((s) => [s.id, bahan.lokasi.filter((l) => l.skpdNama === s.nama)]))
  const rekening = new Map(bahan.kodefikasi.map((k) => [k.id, k]))
  const unit = new Map(bahan.skpd.map((s) => [s.id, ['Sekretariat', 'Bidang Umum', 'Bidang Keuangan', 'Sub Bagian Aset', 'UPTD'].map((u) => `${s.singkatan}, ${u}`)]))
  const nomorDokumen = new Map<string, string>()
  const totalBobot = BOBOT.reduce((t, [, b]) => t + b, 0)

  return (i) => {
    let r = rnd() * totalBobot
    const kib = (BOBOT.find(([, bobot]) => (r -= bobot) <= 0) ?? BOBOT[1])[0]
    const tpl = pick(TEMPLATE[kib])
    const skpd = pick(bahan.skpd)
    const lokasi = pick(lokasiPer.get(skpd.id)!.length ? lokasiPer.get(skpd.id)! : bahan.lokasi)
    const kode = rekening.get(tpl.kode)!

    // Konstruksi yang belum selesai selalu baru; lainnya condong ke perolehan beberapa tahun terakhir.
    const umurHari = kib === 'F' ? int(20, 500) : Math.floor(Math.abs(rnd() - rnd()) * RENTANG_HARI)
    const perolehan = tanggal[umurHari]
    const dokumen = tanggal[Math.max(0, umurHari - 2)]
    const tahun = Number(perolehan.slice(0, 4))
    const nilai = Math.round((rnd() * (tpl.max - tpl.min) + tpl.min) / 1000) * 1000
    const susut = posisiPenyusutan({ tanggalPerolehan: perolehan, nilaiPerolehan: nilai, umurEkonomis: tpl.umur }, sekarang)

    const acakStatus = rnd()
    const status: Asset['status'] =
      kib === 'F' || acakStatus < 0.86 ? 'AKTIF'
        : acakStatus < 0.92 ? 'IDLE'
        : acakStatus < 0.94 ? 'DIPINJAMKAN'
        : acakStatus < 0.96 ? 'DISEWA'
        : acakStatus < 0.98 ? 'DALAM_PEMELIHARAAN'
        : kib === 'B' ? (acakStatus < 0.995 ? 'DIHAPUSKAN' : 'DIMUSNAHKAN') : 'AKTIF'
    const acakKondisi = rnd()
    const kondisi: Asset['kondisi'] =
      status === 'DIHAPUSKAN' || status === 'DIMUSNAHKAN' ? 'RUSAK_BERAT'
        : kib === 'A' || kib === 'F' || acakKondisi < 0.8 ? 'BAIK'
        : acakKondisi < 0.93 ? 'RUSAK_RINGAN' : 'RUSAK_BERAT'
    const cara = rnd()
    const caraPerolehan: Asset['caraPerolehan'] =
      cara < 0.7 ? 'APBD' : cara < 0.8 ? 'APBN' : cara < 0.88 ? 'HIBAH' : cara < 0.95 ? 'APBD_PROVINSI' : 'PENGADAAN_MANDIRI'
    let noDok = nomorDokumen.get(dokumen)
    if (!noDok) nomorDokumen.set(dokumen, (noDok = `BAST/${dokumen.slice(0, 4)}/${dokumen.slice(5, 7)}${dokumen.slice(8, 10)}`))

    const seq = String(i + 1).padStart(bahan.jumlah > 9999 ? 7 : 4, '0')
    const aset: Asset = {
      id: `ast-${seq}`,
      kodeRegister: '',
      nama: `${tpl.nama} ${skpd.singkatan} ${seq}`,
      kib,
      golongan: kode.kode,
      jenis: tpl.jenis,
      kodefikasiId: kode.id,
      kodeRekening: kode.kode,
      namaRekening: kode.nama,
      skpdId: skpd.id,
      skpdNama: skpd.nama,
      unitKerja: pick(unit.get(skpd.id)!),
      lokasiId: lokasi.id,
      lokasiNama: lokasi.nama,
      ruangan: kib === 'B' || kib === 'E' ? pick(bahan.ruangan) : undefined,
      alamat: lokasi.alamat,
      tanggalPerolehan: perolehan,
      tanggalPemakaian: perolehan,
      tanggalDokumen: dokumen,
      nomorDokumen: noDok,
      nilaiPerolehan: nilai,
      akumulasiPenyusutan: susut.akumulasiPenyusutan,
      nilaiBuku: susut.nilaiBuku,
      umurEkonomis: tpl.umur,
      masaManfaatSisa: Math.round((susut.sisaBulan / 12) * 10) / 10,
      kondisi,
      status,
      caraPerolehan,
      sumberDana: SUMBER_DANA[caraPerolehan],
      komptabilitas: bahan.komptabilitas(kib, nilai),
      pengurusBarang: skpd.pengurusBarang,
      penanggungJawab: pick(['Kepala Dinas', 'Sekretaris', 'Kasubbag Umum', 'Kepala UPTD']),
      createdAt: perolehan,
      updatedAt: lampau(tanggal[int(0, Math.min(39, umurHari))]),
      createdBy: skpd.pengurusBarang,
    }

    aset.kodeRegister = registerBaru(aset, skpd, lokasi)
    aset.nibar = aset.kodeRegister
    aset.kodeLabel = labelBaru(aset.kib, aset.createdAt)

    if (tpl.isi) Object.assign(aset, tpl.isi)
    if (tpl.luas) {
      aset.luas = int(tpl.luas[0], tpl.luas[1])
      aset.satuanLuas = 'm²'
    }
    if (tpl.merk) {
      const [merk, tipe] = pick(tpl.merk)
      aset.merk = merk
      aset.tipe = tipe
      aset.spesifikasi = `${merk} ${tipe}`
      aset.tahunPembuatan = tahun
      aset.nomorPabrik = `SN${seq}`
    }
    if (tpl.nama.startsWith('Kendaraan') || tpl.nama === 'Sepeda Motor') {
      aset.platNo = `B ${1000 + (i % 9000)} ${pick(['PQA', 'PQB', 'SJR', 'TQA'])}`
      aset.noRangka = `MH1${seq}RK`
      aset.noMesin = `E15${seq}`
      aset.nomorBpkb = `BPKB-${seq}`
    }
    if (kib === 'A') {
      aset.statusTanah = pick(['Hak Pakai', 'Hak Pakai', 'Hak Pengelolaan'])
      aset.noSertifikat = `10.${seq}`
      aset.tanggalSertifikat = dokumen.slice(0, 10)
      aset.koordinat = { lat: -6.9175 + rnd() * 0.05, lng: 107.6191 + rnd() * 0.05 }
    }
    if (kib === 'C' || kib === 'D' || kib === 'F') aset.statusTanah = 'Tanah milik Pemda'
    if (kib === 'F') {
      aset.nilaiKontrak = Math.round(nilai * 1.2)
      aset.lokasiProyek = lokasi.alamat
      aset.targetSelesai = `${tahun + 1}-12-31`
    }
    return aset
  }
}

const SUMBER_DANA: Record<Asset['caraPerolehan'], string> = {
  APBD: 'APBD Kabupaten Sejahtera',
  APBD_PROVINSI: 'APBD Provinsi',
  APBN: 'APBN / DAK Fisik',
  HIBAH: 'Hibah Pemerintah Pusat',
  KERJA_SAMA: 'Kerja Sama Pihak Ketiga',
  PENGADAAN_MANDIRI: 'Pengadaan Mandiri BLUD',
  LAINNYA: 'Lainnya',
}

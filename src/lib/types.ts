/**
 * Model domain SIMBMD.
 * Struktur DTO dibuat selaras dengan konvensi Spring Boot 4 / Jackson 3
 * (camelCase, tanggal ISO-8601, enum UPPER_SNAKE_CASE).
 */

/* ─────────────────────────── Referensi ─────────────────────────── */

/** Kode Inventaris Barang sesuai Permendagri 47/2021 (Lampiran I). */
import type { LevelUnit } from './organisasi'

export type KibCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'

export const KIB_REF: Record<KibCode, { kode: string; nama: string; singkat: string }> = {
  A: { kode: '1.3.1', nama: 'Tanah', singkat: 'KIB A' },
  B: { kode: '1.3.2', nama: 'Peralatan dan Mesin', singkat: 'KIB B' },
  C: { kode: '1.3.3', nama: 'Gedung dan Bangunan', singkat: 'KIB C' },
  D: { kode: '1.3.4', nama: 'Jalan, Jaringan, dan Irigasi', singkat: 'KIB D' },
  E: { kode: '1.3.5', nama: 'Aset Tetap Lainnya', singkat: 'KIB E' },
  F: { kode: '1.3.6', nama: 'Konstruksi Dalam Pengerjaan', singkat: 'KIB F' },
  G: { kode: '1.5.3', nama: 'Aset Tak Berwujud', singkat: 'KIB G' },
}

/** Golongan yang boleh didaftarkan sekaligus banyak unit dengan data identik. */
export const KIB_MASSAL: KibCode[] = ['B', 'E', 'G']
export const MAKS_JUMLAH_ASET = 500

export type Kondisi = 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT'

export const KONDISI_LABEL: Record<Kondisi, string> = {
  BAIK: 'Baik',
  RUSAK_RINGAN: 'Rusak Ringan',
  RUSAK_BERAT: 'Rusak Berat',
}

export type AssetStatus =
  | 'AKTIF'
  | 'IDLE'
  | 'DIPINJAMKAN'
  | 'DISEWA'
  | 'DALAM_PEMELIHARAAN'
  | 'DIHAPUSKAN'
  | 'DIMUSNAHKAN'

export const STATUS_LABEL: Record<AssetStatus, string> = {
  AKTIF: 'Aktif Digunakan',
  IDLE: 'Idle / Tidak Digunakan',
  DIPINJAMKAN: 'Dipinjamkan',
  DISEWA: 'Disewa Pihak Lain',
  DALAM_PEMELIHARAAN: 'Dalam Pemeliharaan',
  DIHAPUSKAN: 'Dihapuskan',
  DIMUSNAHKAN: 'Dimusnahkan',
}

export type CaraPerolehan =
  | 'APBD'
  | 'APBD_PROVINSI'
  | 'APBN'
  | 'HIBAH'
  | 'KERJA_SAMA'
  | 'PENGADAAN_MANDIRI'
  | 'LAINNYA'

export const CARA_PEROLEHAN_LABEL: Record<CaraPerolehan, string> = {
  APBD: 'APBD Kabupaten/Kota',
  APBD_PROVINSI: 'APBD Provinsi',
  APBN: 'APBN / DAK',
  HIBAH: 'Hibah',
  KERJA_SAMA: 'Kerja Sama',
  PENGADAAN_MANDIRI: 'Pengadaan Mandiri',
  LAINNYA: 'Lainnya',
}

/** Pencatatan aset pada neraca (intrakomptabel) atau hanya pada KIB (ekstrakomptabel). */
export type Komptabilitas = 'INTRAKOMPTABEL' | 'EKSTRAKOMPTABEL'

export const KOMPTABILITAS_LABEL: Record<Komptabilitas, string> = {
  INTRAKOMPTABEL: 'Intrakomptabel',
  EKSTRAKOMPTABEL: 'Ekstrakomptabel',
}

export type KomptabilitasMode = 'OTOMATIS' | Komptabilitas

export const KOMPTABILITAS_MODE_LABEL: Record<KomptabilitasMode, string> = {
  OTOMATIS: 'Ikuti ambang nilai',
  INTRAKOMPTABEL: 'Selalu intrakomptabel',
  EKSTRAKOMPTABEL: 'Selalu ekstrakomptabel',
}

export interface KomptabilitasConfig {
  ambangNilai: number
  aturan: Record<KibCode, KomptabilitasMode>
  diperbaruiPada: string
  diperbaruiOleh: string
  /** Konfigurasi perhitungan pemeliharaan aset. */
  pemeliharaanMatriks: MatriksPemeliharaanPerKib
}

/** Tanah tidak disusutkan sehingga tidak punya matriks. */
export type KibPemeliharaan = Exclude<KibCode, 'A'>

export interface MatriksPemeliharaan {
  /** Berurutan; batas bawah tiap baris adalah batas atas baris sebelumnya, baris terakhir 100. */
  rentang: { sampaiPersen: number; tambahTahun: number }[]
  /** Persen dari masa manfaat, dipakai bila biaya pemeliharaan melebihi nilai aset. */
  maksPersenMasaManfaat: number
}

export type MatriksPemeliharaanPerKib = Record<KibPemeliharaan, MatriksPemeliharaan>

/** Komponen biaya yang membentuk nilai perolehan aset. */
export interface NilaiKomponen {
  hargaBeli: number
  pengiriman: number
  penyiapan: number
  pengujian: number
  profesional: number
  administrasi: number
  lainnya: number
}

export const NILAI_KOMPONEN_LABEL: Record<keyof NilaiKomponen, string> = {
  hargaBeli: 'Harga beli / nilai kontrak',
  pengiriman: 'Biaya pengiriman dan penanganan',
  penyiapan: 'Biaya penyiapan tempat dan pemasangan',
  pengujian: 'Biaya pengujian awal',
  profesional: 'Fee atau jasa profesional',
  administrasi: 'Biaya administrasi',
  lainnya: 'Biaya lainnya',
}

export const NILAI_KOMPONEN_KEYS: (keyof NilaiKomponen)[] = [
  'hargaBeli',
  'pengiriman',
  'penyiapan',
  'pengujian',
  'profesional',
  'administrasi',
  'lainnya',
]

/* ─────────────────────────── Aset / BMD ─────────────────────────── */

export const JENIS_DOKUMEN_LABEL = {
  BAST: 'Berita Acara Serah Terima (BAST)',
  SP2D: 'SP2D',
  SERTIFIKAT: 'Sertifikat',
  IMB: 'IMB / PBG',
  KONTRAK: 'Kontrak / SPK',
  FAKTUR: 'Faktur / Kuitansi',
  BPKB: 'BPKB',
  STNK: 'STNK',
  BERITA_ACARA: 'Berita Acara Lain',
  FOTO: 'Foto',
  LAINNYA: 'Dokumen Lainnya',
} as const

export type JenisDokumen = keyof typeof JENIS_DOKUMEN_LABEL

export interface AssetDocument {
  id: string
  nama: string
  jenis: JenisDokumen
  url: string
  ukuran?: number
  diunggahPada: string
}

export interface Asset {
  /** Diisi bila aset masuk lewat impor: penanda pekerjaan impor dan nomor baris di berkas. */
  imporId?: string
  imporBaris?: number
  id: string
  kodeRegister: string
  nibar?: string
  /** Penanda pendek pada label; ditetapkan server saat dicatat dan tidak pernah berubah. */
  kodeLabel?: string
  nama: string
  kib: KibCode
  golongan: string
  jenis: string
  skpdId: string
  skpdNama: string
  unitKerja: string
  lokasiId: string
  lokasiNama: string
  ruangan?: string
  alamat?: string
  koordinat?: { lat: number; lng: number }
  tanggalPerolehan: string
  tanggalPemakaian?: string
  nilaiPerolehan: number
  akumulasiPenyusutan: number
  nilaiBuku: number
  umurEkonomis: number
  masaManfaatSisa: number
  kondisi: Kondisi
  status: AssetStatus
  caraPerolehan: CaraPerolehan
  sumberDana: string
  nomorDokumen?: string
  tanggalDokumen?: string
  /** Komponen biaya perolehan awal. Biaya pemeliharaan tidak masuk sini, lihat nilaiPemeliharaan. */
  komponenNilai?: NilaiKomponen
  /** Riwayat yang mengubah dasar penyusutan: kapitalisasi pemeliharaan dan perubahan umur ekonomis. */
  penyesuaian?: import('./penyusutan').PenyesuaianAset[]
  /** Total biaya pemeliharaan yang dikapitalisasi. nilaiPerolehan = komponenNilai + nilaiPemeliharaan. */
  nilaiPemeliharaan?: number
  /** Total masa manfaat (tahun) yang bertambah karena pemeliharaan. */
  masaManfaatPemeliharaan?: number
  /** Waktu umur ekonomis terakhir diubah oleh hitung ulang aturan umur per kodefikasi. */
  umurEkonomisDiubahPada?: string
  /** Waktu opname fisik terakhir yang menemukan barang ini. */
  opnameTerakhir?: string
  /** Opname terakhir tidak menemukan barang ini; perlu tindak lanjut penghapusan atau pencarian. */
  opnameTidakDitemukan?: boolean
  komptabilitas?: Komptabilitas
  /** Referensi ke master kodefikasi barang (Permendagri 108/2016). */
  kodefikasiId?: string
  kodeRekening?: string
  namaRekening?: string
  /** Diisi bila reklasifikasi memindahkan aset keluar dari pos asalnya. */
  posReklasifikasi?: 'ASET_LAINNYA' | 'BERSEJARAH'
  /** Kode asal aset hilang, dipakai saat ditemukan kembali. */
  hilang?: { kodefikasiId?: string; kodeRekening?: string; namaRekening?: string; golongan: string; jenis?: string }
  pengurusBarang?: string
  penanggungJawab?: string
  luas?: number
  satuanLuas?: string
  spesifikasi?: string
  /** Field teknis sesuai golongan KIB (Permendagri 47/2021). */
  merk?: string
  tipe?: string
  platNo?: string
  noRangka?: string
  noMesin?: string
  warnaTnkb?: string
  tahunPembuatan?: number
  cc?: number
  bertingkat?: boolean
  beton?: boolean
  statusTanah?: string
  jumlahLantai?: number
  /** KIB D: Jalan, Jaringan, dan Irigasi. */
  panjangJalan?: number
  lebarJalan?: number
  jenisJalan?: string
  statusJalan?: string
  /** KIB E: Aset Tetap Lainnya. */
  warna?: string
  ukuran?: string
  bahan?: string
  /** KIB F: Konstruksi Dalam Pengerjaan. */
  nilaiKontrak?: number
  pelaksanaKontrak?: string
  lokasiProyek?: string
  targetSelesai?: string
  persentaseKemajuan?: number
  /** Bukti kepemilikan tanah (KIB A). */
  noSertifikat?: string
  tanggalSertifikat?: string
  penggunaanTanah?: string
  /** KIB B. */
  nomorPabrik?: string
  nomorBpkb?: string
  /** KIB D. */
  konstruksi?: string
  /** KIB E dan G. */
  judul?: string
  pencipta?: string
  fotoUrl?: string
  dokumen?: AssetDocument[]
  createdAt: string
  updatedAt: string
  createdBy?: string
}

export interface AssetMutation {
  id: string
  assetId: string
  tanggal: string
  jenis:
    | 'PEROLEHAN'
    | 'MUTASI_INTERNAL'
    | 'PINDAH_SKPD'
    | 'REVALUASI'
    | 'REKLASIFIKASI'
    | 'PENYUSUTAN'
    | 'PEMELIHARAAN'
    | 'PEMANFAATAN'
    | 'PENGHAPUSAN'
    | 'OPNAME'
  keterangan: string
  nilai?: number
  dari?: string
  ke?: string
  oleh: string
  /** Diisi pada mutasi antar SKPD agar laporan SKPD asal tetap memuatnya. */
  skpdTerkait?: string[]
  asetNama?: string
  kodeRegister?: string
  kib?: PosAset
}

/* ───────────────────── Perencanaan (RKBMD) ───────────────────── */

export type WorkflowStatus =
  | 'DRAFT'
  | 'DIAJUKAN'
  | 'DIVERIFIKASI'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'SELESAI'

export const WORKFLOW_STATUS_LABEL: Record<WorkflowStatus, string> = {
  DRAFT: 'Draft',
  DIAJUKAN: 'Diajukan',
  DIVERIFIKASI: 'Diverifikasi',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  SELESAI: 'Selesai',
}

export type WorkflowModule =
  | 'RKBMD'
  | 'PENGADAAN'
  | 'PEMANFAATAN'
  | 'PEMELIHARAAN'
  | 'PENGHAPUSAN'

export type WorkflowAction =
  | 'AJUKAN'
  | 'VERIFIKASI'
  | 'SETUJUI'
  | 'TOLAK'
  | 'SELESAIKAN'

export interface WorkflowHistoryEntry {
  id: string
  at: string
  oleh: string
  role: UserRole
  aksi: WorkflowAction | 'BUAT'
  dari: WorkflowStatus | null
  ke: WorkflowStatus
  catatan?: string
}

/** Kolom yang dipakai bersama oleh semua dokumen yang mengikuti alur kerja. */
export interface WorkflowFields {
  workflowHistory?: WorkflowHistoryEntry[]
  catatanWorkflow?: string
  diajukanOleh?: string
  diajukanPada?: string
  disetujuiOleh?: string
  disetujuiPada?: string
}

export type RkbmdJenis = 'PENGADAAN' | 'PEMELIHARAAN' | 'PEMANFAATAN' | 'PEMINDAHTANGANAN' | 'PENGHAPUSAN'

/** Satu baris usulan RKBMD. Format resminya tidak memuat biaya. */
export interface RkbmdItem extends WorkflowFields {
  id: string
  nomor: string
  tahunAnggaran: number
  skpdNama: string
  jenis: RkbmdJenis
  kodeBarang: string
  namaBarang: string
  kib: KibCode
  jumlah: number
  satuan: string
  status: WorkflowStatus
  diajukanOleh: string
  diajukanPada: string
  catatan?: string
  keterangan?: string
  /** Barang pada daftar barang; wajib untuk semua jenis selain pengadaan. */
  asetId?: string
  asetKodeRegister?: string
  asetNama?: string
  /** Pengadaan dan pemeliharaan: dari Rencana Kerja SKPD. */
  program?: string
  /** Pengadaan. */
  kebutuhanMaksimum?: number
  jumlahOptimalisasi?: number
  kebutuhanRiil?: number
  /** Pemeliharaan. */
  statusBarang?: string
  kondisi?: Kondisi
  namaPemeliharaan?: string
  /** Pemanfaatan, pemindahtanganan, dan penghapusan. */
  spesifikasi?: string
  nibar?: string
  lokasi?: string
  peruntukan?: string
  bentuk?: string
  jangkaWaktu?: string
  nilaiPerolehan?: number
  alasan?: string
}

/* ───────────────────────── Pengadaan ───────────────────────── */

export interface Procurement extends WorkflowFields {
  id: string
  /** Usulan RKBMD yang menjadi dasar paket. */
  rkbmdId?: string
  rkbmdNomor?: string
  namaBarang?: string
  jumlah?: number
  satuan?: string
  nomor: string
  paket: string
  skpdNama: string
  metode: 'PENUNJUKAN_LANGSUNG' | 'PENGADAAN_LANGSUNG' | 'TENDER' | 'E_PURCHASING' | 'SWAKELOLA'
  nilaiKontrak: number
  penyedia: string
  mulai: string
  selesai: string
  progres: number
  /** Status pelaksanaan kontrak. */
  status: 'DRAFT' | 'BERJALAN' | 'SELESAI' | 'DIBATALKAN'
  /** Posisi dokumen pada alur persetujuan. */
  workflowStatus: WorkflowStatus
}

/* ───────────────────────── Pemanfaatan ───────────────────────── */

export interface Utilization extends WorkflowFields {
  id: string
  asetId?: string
  asetKodeRegister?: string
  nomor: string
  skpdNama: string
  bentuk: 'SEWA' | 'PINJAM_PAKAI' | 'KSP' | 'BOT' | 'KSPI' | 'KERJA_SAMA_PEMANFAATAN'
  objek: string
  mitra: string
  nilai: number
  periodeMulai: string
  periodeSelesai: string
  /** Status perjanjian. */
  status: 'DRAFT' | 'BERJALAN' | 'BERAKHIR' | 'DIBATALKAN'
  workflowStatus: WorkflowStatus
  kontribusiTahunan?: number
}

/* ──────────────────────── Pemeliharaan ──────────────────────── */

export interface Maintenance extends WorkflowFields {
  id: string
  nomor: string
  asetNama: string
  kodeRegister: string
  skpdNama: string
  /** Aset BMD yang dilakukan pemeliharaan. */
  asetId?: string
  jenis: 'BERKALA' | 'PERBAIKAN' | 'REHABILITASI'
  pelaksana: string
  biaya: number
  tanggalMulai: string
  tanggalSelesai?: string
  kondisiSetelah?: Kondisi
  /** Waktu pekerjaan dicatat, diisi server. Dasar urutan bawaan daftar. */
  dibuatPada?: string
  /** Nilai tambahan yang ditambahkan ke aset setelah pemeliharaan selesai. */
  nilaiTambahan?: number
  /** Masa manfaat tambahan (tahun) yang ditambahkan ke aset setelah pemeliharaan selesai. */
  umurTambahan?: number
  status: 'DIRENCANAKAN' | 'BERJALAN' | 'SELESAI' | 'GAGAL'
  workflowStatus: WorkflowStatus
}

/* ─────────────────── Penghapusan & Pemusnahan ─────────────────── */

export interface BeritaAcara {
  nomor: string
  tanggal: string
  nama: string
  url: string
  ukuran: number
}

export interface Disposal extends WorkflowFields {
  /** Wajib ada sebelum usulan pemusnahan diselesaikan. */
  beritaAcara?: BeritaAcara & { diunggahPada: string; diunggahOleh: string }
  id: string
  asetId?: string
  nomor: string
  asetNama: string
  kodeRegister: string
  skpdNama: string
  cara: 'PENJUALAN' | 'TUKAR_MENUKAR' | 'HIBAH' | 'PEMUSNAHAN' | 'SEBAB_LAIN'
  alasan: string
  nilaiBuku: number
  nilaiJual?: number
  status: WorkflowStatus
  tanggalUsulan: string
  nomorPersetujuan?: string
}

/* ─────────────────────── Alur kerja gabungan ─────────────────────── */

export interface WorkflowItem {
  module: WorkflowModule
  id: string
  nomor: string
  judul: string
  keterangan?: string
  skpdNama?: string
  nilai?: number
  status: WorkflowStatus
  diajukanOleh?: string
  diajukanPada?: string
  diperbaruiPada?: string
  catatanWorkflow?: string
  history: WorkflowHistoryEntry[]
  detail: { label: string; value: string }[]
}

export interface WorkflowSummary {
  total: number
  tugasSaya: number
  perStatus: Record<WorkflowStatus, number>
  perModule: Record<WorkflowModule, number>
}

export interface WorkflowTransitionRequest {
  action: WorkflowAction
  catatan?: string
}

/* ───────────────────── Penatausahaan / KIR ───────────────────── */

export interface RoomInventory {
  /** Kunci stabil: skpdId|lokasiId|ruangan. Dikodekan saat dipakai di URL. */
  id: string
  skpdId: string
  skpdNama: string
  lokasiNama: string
  ruangan: string
  penanggungJawab: string
  jumlahItem: number
  nilai: number
  /** Kosong bila belum satu pun barang di ruangan ini pernah diopname. */
  terakhirOpname?: string
  status: 'LENGKAP' | 'BELUM_LENGKAP' | 'SELISIH'
}

export interface KirItem {
  assetId: string
  kodeRegister: string
  nama: string
  kodeRekening?: string
  merkTipe?: string
  ukuran?: string
  bahan?: string
  tahunPerolehan: number
  kondisi: Kondisi
  nilaiPerolehan: number
  nilaiBuku: number
  opnameTerakhir?: string
  opnameTidakDitemukan?: boolean
}

export interface RoomInventoryDetail extends RoomInventory {
  items: KirItem[]
}

export type HasilOpname = 'DITEMUKAN' | 'TIDAK_DITEMUKAN'

export interface OpnameItem {
  assetId: string
  kodeRegister: string
  nama: string
  lokasiNama: string
  /** Keadaan menurut pembukuan saat sesi dibuat. */
  ruanganTercatat: string
  kondisiTercatat: Kondisi
  nilaiBuku: number
  /** null berarti belum diperiksa. */
  hasil: HasilOpname | null
  kondisiFisik?: Kondisi
  ruanganFisik?: string
  catatan?: string
  diperiksaOleh?: string
  diperiksaPada?: string
}

/** Barang yang ada secara fisik tetapi belum tercatat sebagai aset. */
export interface OpnameTemuan {
  id: string
  nama: string
  ruangan: string
  kondisi: Kondisi
  catatan?: string
  dicatatOleh: string
  dicatatPada: string
}

export interface OpnameRingkas {
  totalAset: number
  sudahDicek: number
  ditemukan: number
  tidakDitemukan: number
  kondisiBerbeda: number
  ruanganBerbeda: number
  jumlahTemuan: number
  /** Nilai buku barang yang tidak ditemukan, bernilai negatif. */
  selisihNilai: number
}

export interface OpnameSession extends OpnameRingkas {
  id: string
  nomor: string
  periode: string
  skpdId: string
  skpdNama: string
  /** Kosong berarti seluruh SKPD. */
  ruangan?: string
  lokasiId?: string
  status: 'BERJALAN' | 'SELESAI'
  deadline: string
  dibuatOleh: string
  dibuatPada: string
  selesaiPada?: string
}

export interface OpnameDetail extends OpnameSession {
  items: OpnameItem[]
  temuan: OpnameTemuan[]
}

export interface OpnameCreate {
  periode: string
  skpdId: string
  ruangan?: string
  /** Membedakan ruangan bernama sama di lokasi lain; hanya dipakai bersama `ruangan`. */
  lokasiId?: string
  deadline: string
}

export interface OpnamePeriksa {
  hasil: HasilOpname | null
  kondisiFisik?: Kondisi
  ruanganFisik?: string
  catatan?: string
}

export interface OpnameTemuanCreate {
  nama: string
  ruangan: string
  kondisi: Kondisi
  catatan?: string
}

/* ─────────────────────── Master data ─────────────────────── */

export interface UnitOrganisasi {
  id: string
  /** Kode lengkap bertitik, misalnya 01.01.01 (SKPD) atau 01.01.01.00001 (kuasa pengguna). */
  kode: string
  nama: string
  level: LevelUnit
  parentId: string | null
  aktif: boolean
  singkatan?: string
  kepala?: string
  pengurusBarang?: string
  alamat?: string
  telepon?: string
  jumlahAset?: number
  nilaiAset?: number
}

/** `segmen` adalah kode milik unit itu sendiri; kode lengkapnya disusun server dari induk. */
export interface UnitOrganisasiInput {
  parentId: string | null
  segmen: string
  nama: string
  singkatan?: string
  kepala?: string
  pengurusBarang?: string
  alamat?: string
  telepon?: string
  aktif: boolean
}

/** Unit organisasi pada level pengguna barang. */
export interface Skpd {
  id: string
  /** Bidang yang membawahi. */
  parentId?: string | null
  kode: string
  nama: string
  singkatan: string
  kepala: string
  pengurusBarang: string
  jumlahAset: number
  nilaiAset: number
  aktif: boolean
  /** Alamat kantor untuk kop dokumen tingkat SKPD. Kosong berarti alamat daerah. */
  alamat?: string
  telepon?: string
}

export interface Location {
  id: string
  nama: string
  alamat: string
  skpdNama: string
  jenis: 'GEDUNG' | 'TANAH' | 'RUANGAN' | 'GUDANG' | 'LAINNYA'
  luas?: number
  koordinat?: { lat: number; lng: number }
  /** Unit kuasa atau sub kuasa pemakai lokasi. Kosong berarti di bawah SKPD langsung. */
  unitId?: string
  /** Turunan dari unit, diisi server. */
  unitNama?: string
  kodeKuasa?: string
  kodeSubKuasa?: string
}

export interface FundingSource {
  id: string
  kode: string
  nama: string
  tahun: number
  /** Kategori sumber dana, sama dengan cara perolehan pada aset. */
  jenis: CaraPerolehan
  /** 0 untuk sumber yang tidak dianggarkan (hibah, kerja sama, lainnya). */
  pagu: number
  /** Dihitung server dari nilai perolehan aset pada tahun tersebut; tidak pernah dikirim klien. */
  realisasi: number
}

export type SkpdCreate = Pick<Skpd, 'kode' | 'nama' | 'singkatan' | 'kepala' | 'pengurusBarang' | 'alamat' | 'telepon'>
export type LocationCreate = Pick<Location, 'nama' | 'alamat' | 'skpdNama' | 'jenis'> & Pick<Location, 'luas' | 'koordinat' | 'unitId'>
export type FundingSourceCreate = Omit<FundingSource, 'id' | 'realisasi'>

/* ─────────────────────── Kodefikasi Barang (Permendagri 108/2016) ─────────────────────── */

export type KodefikasiLevel =
  | 'AKUN'
  | 'KELOMPOK'
  | 'JENIS'
  | 'OBJEK'
  | 'RINCIAN_OBJEK'
  | 'SUB_RINCIAN_OBJEK'
  | 'SUB_SUB_RINCIAN_OBJEK'

export const KODEFIKASI_LEVEL_LABEL: Record<KodefikasiLevel, string> = {
  AKUN: 'Akun',
  KELOMPOK: 'Kelompok',
  JENIS: 'Jenis',
  OBJEK: 'Objek',
  RINCIAN_OBJEK: 'Rincian Objek',
  SUB_RINCIAN_OBJEK: 'Sub Rincian Objek',
  SUB_SUB_RINCIAN_OBJEK: 'Sub-sub Rincian Objek',
}

export const KODEFIKASI_LEVEL_ORDER: KodefikasiLevel[] = [
  'AKUN',
  'KELOMPOK',
  'JENIS',
  'OBJEK',
  'RINCIAN_OBJEK',
  'SUB_RINCIAN_OBJEK',
  'SUB_SUB_RINCIAN_OBJEK',
]

/** Aturan umur ekonomis yang melekat pada kodefikasi barang. */
export interface AturanUmurEkonomis {
  /** Tingkat kodefikasi paling rinci yang menentukan umur. Kode yang lebih rinci mengikuti induknya di level ini. */
  level: KodefikasiLevel
  /** Umur ekonomis dasar (tahun) per id kodefikasi. Kode tanpa nilai mengikuti induknya. */
  nilai: Record<string, number>
  diperbaruiPada: string
  diperbaruiOleh: string
  /** Proses hitung ulang terakhir, atau null bila belum pernah berjalan. */
  proses: ProsesHitungUlang | null
}

export interface ProsesHitungUlang {
  id: string
  status: 'BERJALAN' | 'SELESAI' | 'GAGAL'
  total: number
  diproses: number
  /** Jumlah aset yang umurnya benar-benar berubah. */
  diubah: number
  dimulaiPada: string
  selesaiPada?: string
  /** Taksiran dari laju pemrosesan sejauh ini; kosong sebelum ada aset yang selesai diproses. */
  estimasiSelesaiPada?: string
  pesan?: string
}

export interface KodefikasiBarang {
  id: string
  kode: string
  nama: string
  level: KodefikasiLevel
  parentId: string | null
  /** Materialized path (e.g. "1/1.1/1.1.1") untuk pencarian dan subtree cepat. */
  path: string
  isLeaf: boolean
  aktif: boolean
  uraian?: string
  satuan?: string
  createdAt: string
  updatedAt: string
  createdBy?: string
  /** Diisi server pada daftar, supaya induk bisa ditampilkan tanpa memuat semua kode. */
  parentKode?: string
  parentNama?: string
}

export interface KodefikasiBarangTree extends KodefikasiBarang {
  children: KodefikasiBarangTree[]
}

export type KodefikasiBarangCreate = Pick<
  KodefikasiBarang,
  'kode' | 'nama' | 'level' | 'parentId' | 'uraian' | 'satuan' | 'aktif'
>

export type KodefikasiBarangUpdate = Partial<
  Pick<KodefikasiBarang, 'kode' | 'nama' | 'level' | 'parentId' | 'uraian' | 'satuan' | 'aktif'>
>

/** Tambahkan field kodefikasi ke Asset. */
export interface AssetKodefikasiFields {
  kodefikasiId?: string
  kodeRekening?: string
  namaRekening?: string
}

export interface AppUser {
  id: string
  nama: string
  nip: string
  username: string
  email: string
  role: UserRole
  skpdNama: string
  aktif: boolean
  terakhirMasuk?: string
  /** Hanya ada pada response pembuatan pengguna. */
  passwordSementara?: string
}

export type UserMutation = Pick<AppUser, 'nama' | 'nip' | 'username' | 'email' | 'role' | 'skpdNama' | 'aktif'>
export type UserCreate = UserMutation
export type UserUpdate = UserMutation

export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN_BMD'
  | 'PENGURUS_BARANG'
  | 'PENYIMPAN_BARANG'
  | 'KEPALA_SKPD'
  | 'AUDITOR'
  | 'VIEWER'

export const ROLE_LABEL: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN_BMD: 'Admin BMD',
  PENGURUS_BARANG: 'Pengurus Barang',
  PENYIMPAN_BARANG: 'Penyimpan Barang',
  KEPALA_SKPD: 'Kepala SKPD',
  AUDITOR: 'Auditor / Inspektorat',
  VIEWER: 'Viewer',
}

/* ─────────────────────────── Auth ─────────────────────────── */

export interface AuthUser {
  id: string
  nama: string
  nip: string
  username: string
  email: string
  role: UserRole
  skpdNama: string
  avatarUrl?: string
  permissions: string[]
  /** Pengguna harus mengganti password sementara sebelum memakai aplikasi. */
  wajibGantiPassword?: boolean
}

export interface LoginRequest {
  username: string
  password: string
  remember?: boolean
}

export interface LoginResponse {
  accessToken: string
  refreshToken?: string
  tokenType?: string
  expiresIn?: number
  user: AuthUser
}

/* ─────────────────────── Dashboard ─────────────────────── */

export interface DashboardAlert {
  id: string
  level: 'INFO' | 'WARNING' | 'DANGER'
  judul: string
  pesan: string
  modul: string
  tanggal: string
}

export interface ActivityItem {
  id: string
  aktor: string
  aksi: string
  objek: string
  waktu: string
  modul: string
}

export interface DashboardSummary {
  totalAset: number
  totalNilaiPerolehan: number
  totalNilaiBuku: number
  totalPenyusutan: number
  totalSkpd: number
  asetBaruTahunIni: number
  asetRusak: number
  asetIdle: number
  rkbmTotal: number
  rkbmDisetujui: number
  opnameProgress: number
  perKib: { kib: PosAset; label: string; jumlah: number; nilai: number }[]
  perSkpd: { nama: string; jumlah: number; nilai: number }[]
  trenPerolehan: { tahun: number; jumlah: number; nilai: number }[]
  alerts: DashboardAlert[]
  aktivitas: ActivityItem[]
}

/* ─────────────────────── Paginasi ─────────────────────── */

export interface PageMeta {
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface Page<T> {
  content: T[]
  page: PageMeta
}

export const emptyPage = <T>(size = 10): Page<T> => ({
  content: [],
  page: { page: 0, size, totalElements: 0, totalPages: 0 },
})

export interface PageQuery {
  page?: number
  size?: number
  sort?: string
  q?: string
  [key: string]: string | number | boolean | undefined
}

/* ─────────────────────────── Persetujuan berjenjang ─────────────────────────── */

export type PersetujuanStatus = 'DIAJUKAN' | 'DIVERIFIKASI' | 'SELESAI' | 'DITOLAK'
export type PersetujuanAksi = 'AJUKAN' | 'VERIFIKASI' | 'SETUJUI' | 'TOLAK'

export interface PersetujuanRiwayat {
  at: string
  userId: string
  oleh: string
  role: UserRole
  aksi: PersetujuanAksi
  catatan?: string
}

/* ─────────────────────────── Reklasifikasi ─────────────────────────── */

export type ReklasifikasiSebab =
  | 'KESALAHAN_KODE' | 'PERUBAHAN_FUNGSI' | 'RUSAK_BERAT' | 'HILANG'
  | 'BERSEJARAH' | 'KETENTUAN' | 'LAINNYA'

export type ReklasifikasiTujuan = 'KODE_LAIN' | 'ASET_LAINNYA' | 'BERSEJARAH' | 'KEMBALI' | 'KOMPTABILITAS'

/** Golongan KIB, atau pos hasil reklasifikasi: Aset Lainnya (LAIN) dan aset bersejarah (SEJARAH). */
export type PosAset = KibCode | 'LAIN' | 'SEJARAH'

export interface DokumenSumber {
  jenis: string
  nomor: string
  tanggal: string
}

/** Posisi pencatatan aset, sebelum dan sesudah reklasifikasi (Format II.F). */
export interface ReklasifikasiPosisi {
  kib: KibCode
  kodeBarang: string
  namaBarang: string
  pos: string
  komptabilitas?: Komptabilitas
  nilaiPerolehan: number
  akumulasiPenyusutan: number
  nilaiBuku: number
}

export interface Reklasifikasi {
  id: string
  nomor: string
  assetId: string
  assetNama: string
  nibar?: string
  kodeRegister: string
  skpdId: string
  skpdNama: string
  sebab: ReklasifikasiSebab
  tujuan: ReklasifikasiTujuan
  kodefikasiId?: string
  dokumen: DokumenSumber
  dokumenPendukung?: string
  keterangan?: string
  sebelum: ReklasifikasiPosisi
  sesudah: ReklasifikasiPosisi
  status: PersetujuanStatus
  riwayat: PersetujuanRiwayat[]
}

export interface ReklasifikasiCreate {
  assetId: string
  sebab: ReklasifikasiSebab
  tujuan: ReklasifikasiTujuan
  kodefikasiId?: string
  dokumen: DokumenSumber
  dokumenPendukung?: string
  keterangan?: string
}

/* ─────────────────────────── Mutasi Barang ─────────────────────────── */

/** Antar SKPD mengalihkan status penggunaan; internal hanya memindahkan tempat dalam satu SKPD. */
export type MutasiJenis = 'ANTAR_SKPD' | 'INTERNAL'

export interface PenempatanAset {
  skpdId: string
  skpdNama: string
  lokasiId: string
  lokasiNama: string
  ruangan?: string
  penanggungJawab?: string
}

export interface MutasiAset {
  assetId: string
  assetNama: string
  kodeRegister: string
  nilaiPerolehan: number
  asal: PenempatanAset
}

export interface MutasiBarang {
  id: string
  nomor: string
  jenis: MutasiJenis
  asalSkpdId: string
  asalSkpdNama: string
  tujuan: PenempatanAset
  aset: MutasiAset[]
  /** Tanggal serah terima atau pemindahan. */
  tanggal: string
  /** Nomor BAST; wajib untuk antar SKPD. */
  dokumenNomor?: string
  alasan: string
  status: PersetujuanStatus
  riwayat: PersetujuanRiwayat[]
}

export interface MutasiCreate {
  jenis: MutasiJenis
  assetIds: string[]
  /** SKPD penerima; hanya untuk antar SKPD. */
  skpdId?: string
  lokasiId: string
  ruangan?: string
  penanggungJawab?: string
  tanggal: string
  dokumenNomor?: string
  alasan: string
}

/** Angka ringkas daftar Pengadaan, Pemanfaatan, dan Pemeliharaan. */
export interface RingkasanModul {
  jumlah: number
  perStatus: Partial<Record<WorkflowStatus, number>>
  /** Jumlah rupiah utama modul. */
  nilai: number
  /** Angka kedua: progres rata-rata, kontribusi tahunan, atau biaya selesai. */
  tambahan: number
  /** Dokumen lewat jadwal atau segera berakhir. */
  perhatian: number
}

/** RKBMD pengadaan disetujui yang masih bisa dibuatkan paket. */
export interface RkbmdTersedia {
  id: string
  nomor: string
  skpdNama: string
  tahunAnggaran: number
  kodeBarang: string
  namaBarang: string
  program?: string
  jumlah: number
  /** Jumlah yang belum dipakai paket lain. */
  sisa: number
  satuan: string
}

export interface ProcurementCreate {
  rkbmdId: string
  paket: string
  metode: Procurement['metode']
  penyedia: string
  jumlah: number
  nilaiKontrak: number
  mulai: string
  selesai: string
}

export interface UtilizationCreate {
  asetId: string
  bentuk: Utilization['bentuk']
  mitra: string
  nilai: number
  kontribusiTahunan?: number
  periodeMulai: string
  periodeSelesai: string
}

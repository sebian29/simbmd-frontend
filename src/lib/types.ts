/**
 * Model domain SIMBMD.
 * Struktur DTO dibuat selaras dengan konvensi Spring Boot 4 / Jackson 3
 * (camelCase, tanggal ISO-8601, enum UPPER_SNAKE_CASE).
 */

/* ─────────────────────────── Referensi ─────────────────────────── */

/** Kode Inventaris Barang sesuai Permendagri 47/2021 (Lampiran I). */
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

export interface AssetDocument {
  id: string
  nama: string
  jenis: 'BAST' | 'FAKTUR' | 'SERTIFIKAT' | 'FOTO' | 'BERITA_ACARA' | 'LAINNYA'
  url: string
  ukuran?: number
  diunggahPada: string
}

export interface Asset {
  id: string
  kodeRegister: string
  nibar?: string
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
  komponenNilai?: NilaiKomponen
  komptabilitas?: Komptabilitas
  /** Referensi ke master kodefikasi barang (Permendagri 108/2016). */
  kodefikasiId?: string
  kodeRekening?: string
  namaRekening?: string
  /** Diisi bila reklasifikasi memindahkan aset keluar dari pos asalnya. */
  posReklasifikasi?: 'ASET_LAINNYA' | 'BERSEJARAH'
  /** Kode asal aset hilang, dipakai saat ditemukan kembali. */
  hilang?: { kodefikasiId?: string; kodeRekening?: string; namaRekening?: string; golongan: string }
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
  keterangan: string
  nilai?: number
  dari?: string
  ke?: string
  oleh: string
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

export interface RkbmdItem extends WorkflowFields {
  id: string
  nomor: string
  tahunAnggaran: number
  skpdNama: string
  namaBarang: string
  kib: KibCode
  jenis: 'BARU' | 'PENGGANTIAN' | 'PEMELIHARAAN' | 'PEMANFAATAN'
  jumlah: number
  satuan: string
  estimasiBiaya: number
  sumberDana: string
  prioritas: 'TINGGI' | 'SEDANG' | 'RENDAH'
  status: WorkflowStatus
  diajukanOleh: string
  diajukanPada: string
  catatan?: string
  /** Aset BMD yang dikaitkan dengan usulan ini (wajib untuk pemeliharaan, penghapusan, pemanfaatan). */
  asetId?: string
  asetKodeRegister?: string
  asetNama?: string
}

/* ───────────────────────── Pengadaan ───────────────────────── */

export interface Procurement extends WorkflowFields {
  id: string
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

export interface Disposal extends WorkflowFields {
  id: string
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
  id: string
  skpdNama: string
  ruangan: string
  penanggungJawab: string
  jumlahItem: number
  nilai: number
  terakhirOpname: string
  status: 'LENGKAP' | 'BELUM_LENGKAP' | 'SELISIH'
}

export interface OpnameSession {
  id: string
  periode: string
  skpdNama: string
  totalAset: number
  sudahDicek: number
  ditemukan: number
  tidakDitemukan: number
  selisihNilai: number
  status: 'BERJALAN' | 'SELESAI'
  deadline: string
}

/* ─────────────────────── Master data ─────────────────────── */

export interface Skpd {
  id: string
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
}

export interface FundingSource {
  id: string
  kode: string
  nama: string
  tahun: number
  pagu: number
  realisasi: number
}

export type SkpdCreate = Pick<Skpd, 'kode' | 'nama' | 'singkatan' | 'kepala' | 'pengurusBarang' | 'alamat' | 'telepon'>
export type SkpdUpdate = Pick<Skpd, 'kepala' | 'pengurusBarang' | 'alamat' | 'telepon'>
export type LocationCreate = Pick<Location, 'nama' | 'alamat' | 'skpdNama' | 'jenis'> & Pick<Location, 'luas' | 'koordinat'>
export type FundingSourceCreate = Omit<FundingSource, 'id'>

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

export interface KodefikasiImportResult {
  total: number
  imported: number
  skipped: number
  errors: Array<{ baris: number; pesan: string }>
}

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

/* ─────────────────────────── Tutup buku ─────────────────────────── */

export type TutupBukuStatus = 'DIAJUKAN' | 'DIVERIFIKASI' | 'SELESAI' | 'DITOLAK'
export type TutupBukuAksi = 'AJUKAN' | 'VERIFIKASI' | 'SETUJUI' | 'TOLAK'

export interface TutupBukuRingkasan {
  jumlahAset: number
  totalNilaiPerolehan: number
  totalAkumulasiPenyusutan: number
  totalNilaiBuku: number
  perKib: { kib: PosAset; jumlah: number; nilai: number }[]
}

export interface TutupBukuRiwayat {
  at: string
  userId: string
  oleh: string
  role: UserRole
  aksi: TutupBukuAksi
  catatan?: string
}

export interface TutupBuku {
  id: string
  tahun: number
  skpdId: string
  skpdNama: string
  status: TutupBukuStatus
  /** Posisi nilai saat diajukan; harus tetap sama sampai persetujuan akhir. */
  ringkasan: TutupBukuRingkasan
  /** Terisi setelah persetujuan akhir. */
  saldoAwal?: { tahun: number; nilai: number; jumlahAset: number }
  riwayat: TutupBukuRiwayat[]
}

export interface TutupBukuPosisi {
  skpdId: string
  skpdNama: string
  /** Tahun buku yang berikutnya harus ditutup. */
  tahun: number
  ringkasan: TutupBukuRingkasan
  saldoAwal?: { tahun: number; nilai: number; jumlahAset: number }
  tahunTerakhirDitutup?: number
  daftar: TutupBuku[]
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
  status: TutupBukuStatus
  riwayat: TutupBukuRiwayat[]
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

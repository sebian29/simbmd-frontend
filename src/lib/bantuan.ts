/** Isi menu Bantuan. Perbarui VERSI dan CATATAN_RILIS setiap kali ada rilis. */
import type { UserRole } from './types'

export const VERSI = '1.3.1'

export const CATATAN_RILIS: { versi: string; tanggal: string; butir: string[] }[] = [
  {
    versi: '1.3.1',
    tanggal: '2026-12-15',
    butir: [
      'Impor aset menolak baris duplikat dan menyebutkan alasannya pada daftar baris ditolak.',
      'Aset hasil impor tampil di baris teratas Data Aset.',
      'Data contoh mendapat RKBMD pengadaan Dinas Pendidikan yang sudah disetujui.',
    ],
  },
  {
    versi: '1.3.0',
    tanggal: '2026-12-15',
    butir: [
      'Data aset dapat diimpor dari CSV atau Excel. Impor berjalan di latar dengan bilah kemajuan, dan baris yang ditolak bisa diunduh beserta alasannya.',
      'Ambang, aturan klasifikasi, dan matriks pemeliharaan disatukan di menu Komptabilitas.',
      'Modul Laporan dirapikan, dan kolom nominal cetak laporan resmi disesuaikan untuk dua angka di belakang koma.',
    ],
  },
  {
    versi: '1.2.0',
    tanggal: '2026-12-15',
    butir: [
      'Setiap aset mendapat kode label pendek untuk ditempel pada barang dan dicari. NIBAR dan kode register tetap dipakai pada dokumen resmi.',
      'Pengadaan dapat ditambahkan dari RKBMD yang disetujui, dan pemanfaatan dari aset yang dipilih.',
      'Semua nominal ditampilkan dan diisi dengan dua angka di belakang koma.',
      'Logo, gambar latar, dan teks halaman login dapat diatur di Pengaturan.',
      'Halaman login mendapat pilihan tema terang atau gelap.',
    ],
  },
  {
    versi: '1.1.0',
    tanggal: '2026-12-15',
    butir: [
      'Kode register dan NIBAR ikut dikoreksi saat kode unit pada master organisasi diubah.',
      'Daftar Pengadaan, Pemanfaatan, dan Pemeliharaan mendapat angka ringkas, saringan status, dan saringan dokumen yang perlu ditindaklanjuti.',
      'Detail KIR dapat dicari, disaring menurut kondisi, dan dibagi per halaman.',
      'Sesi opname memilih periode, lokasi, dan ruangan dari data yang sudah tercatat.',
      'Formulir aset menerima dokumen pendukung seperti sertifikat, IMB, SP2D, dan BAST.',
      'Super Admin dapat mengosongkan database dan mengulang setup awal.',
      'Menu Bantuan berisi versi, catatan rilis, tanya jawab, dan tutorial.',
    ],
  },
  { versi: '1.0.0', tanggal: '2026-12-05', butir: ['Rilis awal SIMBMD.'] },
]

export const TANYA_JAWAB: { tanya: string; jawab: string }[] = [
  {
    tanya: 'Bagaimana mengimpor banyak aset sekaligus?',
    jawab: 'Buka Data Aset, pilih Impor, lalu unduh templat Excel atau CSV. Impor berjalan di latar, jadi Anda boleh membuka menu lain selama tab tidak ditutup atau dimuat ulang. Baris yang ditolak, termasuk duplikat, dapat diunduh beserta alasannya.',
  },
  {
    tanya: 'Apa fungsi kode label?',
    jawab: 'Kode pendek untuk label barang dan pencarian: golongan KIB, waktu pendaftaran (tahun, bulan, tanggal, jam, menit, detik), lalu nomor urut enam digit. Kode ini tidak berubah saat barang dimutasi. Dokumen resmi tetap memakai NIBAR dan kode register.',
  },
  {
    tanya: 'Apa bedanya NIBAR dan kode register?',
    jawab: 'Kode register mengikuti keadaan barang sekarang, jadi berubah saat barang dimutasi atau direklasifikasi. NIBAR adalah kode register saat perolehan awal dan tetap, kecuali kode unit pada master organisasi dikoreksi.',
  },
  {
    tanya: 'Bagaimana susunan kode register?',
    jawab: 'Kode lokasi, kode barang tujuh tingkat, tahun perolehan, lalu nomor urut enam digit, dipisah garis miring. Nomornya ditetapkan sistem.',
  },
  {
    tanya: 'Mengapa label perlu dicetak ulang setelah kode SKPD diubah?',
    jawab: 'Kode SKPD menjadi bagian dari kode register dan NIBAR. Label lama masih memuat kode sebelumnya.',
  },
  {
    tanya: 'Dari mana nilai realisasi sumber dana?',
    jawab: 'Dihitung otomatis dari nilai perolehan aset yang memakai sumber dana tersebut pada tahun yang sama. Tidak diisi manual.',
  },
  {
    tanya: 'Berkas apa yang bisa diunggah sebagai dokumen aset?',
    jawab: 'PDF, JPG, atau PNG sampai 5 MB per berkas. Dokumen boleh disusulkan lewat ubah aset.',
  },
  {
    tanya: 'Saya lupa password. Apa yang harus dilakukan?',
    jawab: 'Minta Super Admin atau Admin BMD meresetnya di menu Pengguna & Peran. Anda diminta mengganti password sementara saat masuk.',
  },
  {
    tanya: 'Siapa yang boleh mengosongkan database?',
    jawab: 'Hanya Super Admin, lewat menu Pengaturan. Seluruh data dan akun terhapus dan tidak dapat dikembalikan.',
  },
]

export interface LangkahTur {
  rute: string
  /** Elemen yang disorot. Tanpa sasaran, penjelasan tampil di tengah layar. */
  sasaran?: string
  judul: string
  isi: string
}

export interface ModulTur {
  id: string
  judul: string
  ringkasan: string
  peran?: UserRole[]
  langkah: LangkahTur[]
}

export const MODUL_TUR: ModulTur[] = [
  {
    id: 'kenalan',
    judul: 'Mengenal aplikasi',
    ringkasan: 'Menu, pencarian, pemberitahuan, dan akun.',
    langkah: [
      { rute: '/', sasaran: '.sidebar__nav', judul: 'Menu utama', isi: 'Menu dikelompokkan menurut pekerjaan: pengelolaan, penatausahaan, pelaporan, referensi, dan sistem.' },
      { rute: '/', sasaran: '.topbar__search', judul: 'Pencarian aset', isi: 'Ketik nama barang, kode register, atau NIBAR, lalu tekan Enter.' },
      { rute: '/', sasaran: '.topbar__actions', judul: 'Tema, pemberitahuan, dan akun', isi: 'Ganti tema, lihat pemberitahuan, atau keluar dari sini.' },
    ],
  },
  {
    id: 'aset',
    judul: 'Mencatat aset baru',
    ringkasan: 'Dari daftar aset sampai dokumen pendukung.',
    langkah: [
      { rute: '/aset', sasaran: '.page-head__actions', judul: 'Mulai dari Data Aset', isi: 'Tombol tambah membuka formulir aset baru.' },
      { rute: '/aset/baru', sasaran: '#bagian-identitas', judul: 'Identitas barang', isi: 'Pilih golongan KIB dan kode barang. Umur ekonomis mengikuti kode barang.' },
      { rute: '/aset/baru', sasaran: '#bagian-lokasi', judul: 'Lokasi', isi: 'SKPD dan lokasi menentukan kode lokasi pada kode register.' },
      { rute: '/aset/baru', sasaran: '#bagian-nilai', judul: 'Perolehan dan nilai', isi: 'Isi tanggal, cara perolehan, sumber dana, dan nilai.' },
      { rute: '/aset/baru', sasaran: '#bagian-dokumen', judul: 'Dokumen pendukung', isi: 'Unggah BAST, sertifikat, SP2D, IMB, atau dokumen lain.' },
    ],
  },
  {
    id: 'alur',
    judul: 'Pemeliharaan dan alur persetujuan',
    ringkasan: 'Membaca status dan menindaklanjuti dokumen.',
    langkah: [
      { rute: '/pemeliharaan', sasaran: '.ringkas', judul: 'Angka ringkas', isi: 'Biaya diusulkan, biaya selesai, dan pekerjaan yang lewat jadwal.' },
      { rute: '/pemeliharaan', sasaran: '.status', judul: 'Saring menurut status', isi: 'Setiap tombol menunjukkan jumlah dokumen pada tahap itu.' },
      { rute: '/pemeliharaan', sasaran: '.page-head__actions', judul: 'Tambah pekerjaan', isi: 'Pekerjaan baru berstatus Draft sampai diajukan.' },
      { rute: '/alur-kerja', sasaran: '.page-head', judul: 'Kotak masuk persetujuan', isi: 'Dokumen dari semua modul yang menunggu verifikasi atau persetujuan terkumpul di sini.' },
    ],
  },
  {
    id: 'opname',
    judul: 'KIR dan opname',
    ringkasan: 'Kartu inventaris ruangan dan pemeriksaan fisik.',
    langkah: [
      { rute: '/penatausahaan', sasaran: '.tabs', judul: 'Dua bagian', isi: 'KIR menampilkan barang per ruangan. Opname berisi sesi pemeriksaan fisik.' },
      { rute: '/penatausahaan', sasaran: '.page-head__actions', judul: 'Buat sesi opname', isi: 'Pilih SKPD, periode, cakupan, dan tenggat. Daftar barang diambil dari pembukuan.' },
    ],
  },
  {
    id: 'master',
    judul: 'Data rujukan',
    ringkasan: 'Organisasi, lokasi, sumber dana, dan kodefikasi.',
    langkah: [
      { rute: '/master', sasaran: '.tabs', judul: 'Empat rujukan', isi: 'Formulir lain mengambil pilihannya dari sini.' },
      { rute: '/master', sasaran: '.page-head__actions', judul: 'Menambah data', isi: 'Mengubah kode unit akan menyusun ulang kode register dan NIBAR aset terkait.' },
    ],
  },
  {
    id: 'laporan',
    judul: 'Laporan dan label',
    ringkasan: 'Mencetak dokumen resmi dan stiker QR.',
    langkah: [
      { rute: '/laporan', sasaran: '.page-head__actions', judul: 'Cetak laporan', isi: 'Pilih jenis laporan dan saringannya, periksa pratinjau, lalu cetak.' },
      { rute: '/label-aset', sasaran: '.page-head', judul: 'Label aset', isi: 'Pilih barang, lalu cetak stiker QR untuk ditempel pada fisiknya.' },
    ],
  },
]

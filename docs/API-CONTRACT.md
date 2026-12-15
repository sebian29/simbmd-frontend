# SIMBMD — Kontrak API Frontend ⇄ Backend

Dokumen ini menjelaskan bentuk request/response yang **diharapkan frontend**. Backend
Spring Boot 4 cukup menyediakan endpoint dengan bentuk data seperti di bawah; frontend
melakukan normalisasi untuk beberapa variasi umum (lihat [Paginasi](#paginasi)).

- **Base URL**: `VITE_API_BASE_URL` + `VITE_API_PREFIX` (default `/api/v1`)
- **Content-Type**: `application/json` (unggah berkas: `multipart/form-data`)
- **Autentikasi**: `Authorization: Bearer <accessToken>`
- **Penamaan**: `camelCase`
- **Tanggal**: ISO-8601 (`2026-11-28T10:15:30Z`, tanggal saja `2026-11-28`)
- **Enum**: `UPPER_SNAKE_CASE`

---

## Daftar Isi

1. [Autentikasi](#1-autentikasi)
2. [Format Error](#2-format-error)
3. [Paginasi](#3-paginasi)
4. [Dashboard](#4-dashboard)
5. [Aset / BMD](#5-aset--bmd)
6. [Perencanaan (RKBMD)](#6-perencanaan-rkbmd)
7. [Pengadaan](#7-pengadaan)
8. [Pemanfaatan](#8-pemanfaatan)
9. [Pemeliharaan](#9-pemeliharaan)
10. [Penghapusan](#10-penghapusan)
11. [Penatausahaan](#11-penatausahaan)
12. [Master Data](#12-master-data)
13. [Pengguna](#13-pengguna)
14. [Health & Meta](#14-health--meta)
15. [Laporan](#15-laporan)
16. [Alur Kerja](#16-alur-kerja)
17. [Referensi Enum](#17-referensi-enum)

Bagian tambahan di akhir dokumen: [Reklasifikasi](#reklasifikasi-bmd).

---

## 1. Autentikasi

### `POST /auth/login`

Request:

```json
{
  "username": "admin",
  "password": "admin123"
}
```

Response `200`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": "usr-001",
    "nama": "Administrator BMD",
    "nip": "198001012005011001",
    "username": "admin",
    "email": "admin@simbmd.go.id",
    "role": "SUPER_ADMIN",
    "skpdNama": "Badan Pengelolaan Keuangan dan Aset Daerah",
    "avatarUrl": null,
    "permissions": ["asset.read", "asset.write", "user.manage"]
  }
}
```

Jika kredensial salah → `401` dengan Problem Details (lihat [Format Error](#2-format-error)).

### `POST /auth/refresh`

Request:

```json
{ "refreshToken": "eyJhbGciOiJIUzI1NiJ9..." }
```

Response `200`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 3600
}
```

Frontend memanggil ini **otomatis satu kali** ketika menerima `401` pada request
terautentikasi. Jika refresh gagal, sesi dibersihkan dan pengguna diarahkan ke login.

### `POST /auth/logout`

Request: `{}` (opsional). Response: `204` atau `200`.

### `GET /auth/me`

Response `200` — objek `AuthUser` yang sama seperti pada `login.user`.

---

## 2. Format Error

Gunakan **Problem Details RFC 9457** (`Content-Type: application/problem+json`).

```json
{
  "type": "about:blank",
  "title": "Data tidak valid",
  "status": 400,
  "detail": "Nilai perolehan harus lebih dari 0",
  "instance": "/api/v1/assets",
  "code": "VALIDATION_ERROR",
  "traceId": "6f1c2a9e",
  "errors": [
    {
      "field": "nilaiPerolehan",
      "defaultMessage": "harus lebih dari 0",
      "rejectedValue": 0
    }
  ]
}
```

Pemetaan di frontend (`src/lib/api/errors.ts`):

| Bagian | Perilaku UI |
| --- | --- |
| `errors[].field` + `defaultMessage`/`message` | Pesan di bawah input terkait |
| `detail` | Teks utama toast / catatan |
| `title` | Judul cadangan bila `detail` kosong |
| `code`, `traceId` | Disimpan untuk diagnosis |
| `401` | Sesi berakhir → coba refresh → bila gagal, ke login |
| `403` | Toast “tidak memiliki hak akses” |
| `5xx` | Pesan umum kesalahan server |

Contoh `@RestControllerAdvice` agar `errors[]` terisi:

```java
@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

  @Override
  protected ResponseEntity<Object> handleMethodArgumentNotValid(
      MethodArgumentNotValidException ex, HttpHeaders headers,
      HttpStatusCode status, WebRequest request) {

    ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, "Data yang dikirim tidak valid");
    pd.setTitle("Data tidak valid");
    pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
        .map(fe -> Map.of(
            "field", fe.getField(),
            "defaultMessage", fe.getDefaultMessage(),
            "rejectedValue", fe.getRejectedValue() == null ? "" : fe.getRejectedValue()))
        .toList());
    return ResponseEntity.status(status).body(pd);
  }
}
```

---

## 3. Paginasi

### Request

```
GET /assets?page=0&size=10&sort=updatedAt,desc&q=laptop&kib=B&status=AKTIF
```

| Parameter | Arti |
| --- | --- |
| `page` | Halaman berbasis 0 |
| `size` | Jumlah baris per halaman |
| `sort` | `field,asc` atau `field,desc` (dapat diulang) |
| `q` | Pencarian teks bebas |

### Response (bentuk utama — `PagedModel`)

```json
{
  "content": [
    { "id": "ast-0001", "nama": "Laptop Lenovo ThinkPad T14" }
  ],
  "page": {
    "page": 0,
    "size": 10,
    "totalElements": 148,
    "totalPages": 15
  }
}
```

### Bentuk lain yang juga diterima

```jsonc
// Spring Data Page klasik
{ "content": [], "number": 0, "size": 10, "totalElements": 148, "totalPages": 15 }

// HAL
{ "_embedded": { "assets": [] }, "page": { "number": 0, "size": 10, "totalElements": 148 } }

// Kustom
{ "items": [], "page": 0, "size": 10, "total": 148 }

// Array polos (tanpa paginasi)
[ { "id": "ast-0001" } ]
```

Aktifkan bentuk utama di `application.yml`:

```yaml
spring:
  data:
    web:
      pageable:
        serialization-mode: paged-model
        default-page-size: 10
        max-page-size: 100
```

---

## 4. Dashboard

### `GET /dashboard/summary`

Response `200`:

```json
{
  "totalAset": 148,
  "totalNilaiPerolehan": 224621252000,
  "totalNilaiBuku": 193215840000,
  "totalPenyusutan": 31405412000,
  "totalSkpd": 10,
  "asetBaruTahunIni": 20,
  "asetRusak": 22,
  "asetIdle": 15,
  "rkbmTotal": 26,
  "rkbmDisetujui": 9,
  "opnameProgress": 62,
  "perKib": [
    { "kib": "A", "label": "Tanah", "jumlah": 17, "nilai": 41100000000 },
    { "kib": "B", "label": "Peralatan dan Mesin", "jumlah": 67, "nilai": 3800000000 }
  ],
  "perSkpd": [
    { "nama": "Dinas Pendidikan", "jumlah": 28, "nilai": 57300000000 }
  ],
  "trenPerolehan": [
    { "tahun": 2021, "jumlah": 7, "nilai": 12000000000 }
  ],
  "alerts": [
    {
      "id": "alt-1",
      "level": "WARNING",
      "judul": "Opname fisik belum selesai",
      "pesan": "3 SKPD belum menyelesaikan opname Semester II 2026.",
      "modul": "Penatausahaan",
      "tanggal": "2026-11-28T07:00:00Z"
    }
  ],
  "aktivitas": [
    {
      "id": "act-1",
      "aktor": "Dedi Kurniawan",
      "aksi": "memperbarui",
      "objek": "Genset DINKES 0041",
      "waktu": "2026-11-28T09:15:00Z",
      "modul": "Data Aset"
    }
  ]
}
```

`level` alert: `INFO` | `WARNING` | `DANGER`.

`perKib[].kib` bernilai `A` sampai `G`, `LAIN` (label `Aset Lainnya`, untuk
`posReklasifikasi = ASET_LAINNYA`), atau `SEJARAH` (label `Aset Bersejarah`, untuk
`posReklasifikasi = BERSEJARAH`, nilai `0`). Aset tersebut tidak dihitung di KIB asalnya. Baris
`LAIN` dan `SEJARAH` hanya dikirim bila jumlahnya lebih dari nol. `totalAset` tetap mencakup semuanya.

---

## 5. Aset / BMD

### Model `Asset`

```json
{
  "id": "ast-0001",
  "kodeRegister": "12.01.32.99.010201.00000.00000/1.3.1.01.01.01.001/2021/000001",
  "nibar": "12.01.32.99.010201.00000.00000/1.3.1.01.01.01.001/2021/000001",
  "nama": "Tanah Lapangan DINKES 0001",
  "kib": "A",
  "golongan": "1.3.1.02.01",
  "jenis": "Tanah Lapangan Olahraga",
  "skpdId": "skpd-dinkes",
  "skpdNama": "Dinas Kesehatan",
  "unitKerja": "DINKES — Bidang Umum",
  "lokasiId": "loc-0001",
  "lokasiNama": "Gedung B DINKES",
  "ruangan": "Ruang Server",
  "alamat": "Jl. Merdeka No. 13, Kecamatan Kota, Kabupaten Sejahtera",
  "koordinat": { "lat": -6.9147, "lng": 107.6098 },
  "tanggalPerolehan": "2024-08-19T00:00:00Z",
  "tanggalPemakaian": "2024-09-01T00:00:00Z",
  "nilaiPerolehan": 1340205000,
  "akumulasiPenyusutan": 0,
  "nilaiBuku": 1340205000,
  "umurEkonomis": 0,
  "masaManfaatSisa": 0,
  "kondisi": "BAIK",
  "status": "AKTIF",
  "caraPerolehan": "APBD",
  "sumberDana": "APBD Kabupaten Sejahtera",
  "nomorDokumen": "SP2D/2024/898",
  "pengurusBarang": "Dedi Kurniawan, S.Kom.",
  "penanggungJawab": "Kasubbag Umum",
  "luas": 1204,
  "satuanLuas": "m²",
  "spesifikasi": "Tanah kering, sertifikat HM No. 112",
  "fotoUrl": null,
  "dokumen": [
    {
      "id": "doc-1",
      "nama": "Sertifikat Tanah.pdf",
      "jenis": "SERTIFIKAT",
      "url": "/files/doc-1",
      "ukuran": 482113,
      "diunggahPada": "2024-08-20T09:00:00Z"
    }
  ],
  "createdAt": "2024-08-19T10:00:00Z",
  "updatedAt": "2026-11-28T00:02:00Z",
  "createdBy": "Dedi Kurniawan, S.Kom."
}
```

Field tambahan hasil reklasifikasi (hanya diisi server):

| Field | Keterangan |
| --- | --- |
| `posReklasifikasi` | `ASET_LAINNYA` atau `BERSEJARAH`; kosong untuk aset pada pos KIB-nya |
| `hilang` | `{ kodefikasiId, kodeRekening, namaRekening, golongan }` asal aset hilang, dipakai saat ditemukan kembali |

### `GET /assets`

Query: `page`, `size`, `sort`, `q`, `kib`, `skpdId`, `kondisi`, `status`, `tahun`.

`kib` bernilai `A` sampai `G`, `LAIN` (Aset Lainnya), atau `SEJARAH` (aset bersejarah). Filter `A`
sampai `G` tidak menyertakan aset yang `posReklasifikasi`-nya terisi. Berlaku juga untuk
`GET /reports/mutations`.
Response: [paginasi](#3-paginasi) berisi `Asset[]`.

### `GET /assets/{id}`

Response `200`: `Asset`. `404` bila tidak ada.

### `POST /assets`

Body: `Asset` tanpa `id`, `createdAt`, `updatedAt`, `nilaiBuku`, `akumulasiPenyusutan`
(field turunan boleh diabaikan backend). Response `201` + header `Location` + `Asset` baru.

```json
{
  "nama": "Laptop Lenovo ThinkPad T14",
  "kodeRegister": "1.3.2.02.01.001.0001",
  "kib": "B",
  "golongan": "1.3.2.02.01",
  "jenis": "Komputer Jinjing",
  "skpdId": "skpd-dinkes",
  "skpdNama": "Dinas Kesehatan",
  "unitKerja": "Sub Bagian Umum",
  "lokasiId": "loc-0001",
  "lokasiNama": "Gedung B DINKES",
  "tanggalPerolehan": "2026-11-28T00:00:00.000Z",
  "nilaiPerolehan": 18500000,
  "umurEkonomis": 5,
  "kondisi": "BAIK",
  "status": "AKTIF",
  "caraPerolehan": "APBD",
  "sumberDana": "APBD Kabupaten Sejahtera"
}
```

### `POST /assets/batch`

Membuat beberapa aset dengan data identik. Hanya KIB `B`, `E`, `G`; `jumlah` 1 sampai 500.

```json
{ "jumlah": 5, "aset": { "...": "body yang sama dengan POST /assets" } }
```

Response `201`: `{ "jumlah": 5, "items": [Asset] }`. Setiap aset mendapat `id` dan
`kodeRegister` sendiri (berurutan); field lain sama. Operasi harus atomik (semua atau tidak sama sekali).

### `POST /assets/import`

Impor aset dari CSV atau Excel. Berkas diurai di peramban, lalu dikirim bertahap (200 baris per permintaan,
paling banyak 500). Semua nilai berupa teks mentah per kolom.

```json
{ "imporId": "imp-abc123", "awal": 0, "izinkanKembar": false,
  "baris": [ { "nama": "Laptop Staf", "kode": "1.3.2.02.01.01.01.01", "skpd": "DISDIK", "lokasi": "Gedung A DISDIK",
  "tanggal_perolehan": "2026-03-15", "nilai_perolehan": "14.500.000,00" } ] }
```

Response `200`: `{ "ditambahkan": 1, "galat": [ { "indeks": 0, "pesan": "..." } ] }`. `indeks` dihitung dari 0
di dalam kiriman. Baris sah tetap disimpan walaupun baris lain ditolak.

Peran: `SUPER_ADMIN`, `ADMIN_BMD`, `PENGURUS_BARANG`, `PENYIMPAN_BARANG`; dua peran terakhir hanya untuk SKPD
sendiri. Aturan baris ada di `src/lib/impor-aset.ts` dan wajib diulang di server: kode barang aktif pada master
kodefikasi, lokasi milik SKPD, tanggal tidak melewati hari ini, nilai lebih dari nol.

Duplikat ditolak lewat `galat`, dengan pesan yang diawali `Duplikat`. Dua aset duplikat bila nama, kode barang,
SKPD, lokasi, ruangan, tanggal perolehan, nilai, nomor dokumen, merk, tipe, dan spesifikasinya sama (tanpa
membedakan huruf besar dan spasi ganda; lihat `kunciAset`). `imporId` sama untuk semua permintaan satu berkas dan
`awal` adalah indeks baris pertama kiriman, sehingga pesan bisa menyebut nomor baris kembarannya. Bila
`izinkanKembar` bernilai `true`, baris kembar di dalam satu berkas diterima; yang sudah terdaftar sebelumnya tetap ditolak.

`GET /assets` tanpa `sort` diurutkan `updatedAt,desc`, sehingga aset yang baru diimpor tampil paling atas.

### Kode register dan NIBAR

Keduanya ditetapkan server; nilai `kodeRegister` dan `nibar` dari klien diabaikan.

`kodeRegister` = kode lokasi `/` kode barang `/` tahun perolehan `/` nomor urut pendaftaran (6 digit).

| Bagian | Susunan (Lampiran Permendagri 108/2016) |
|---|---|
| Kode lokasi, 24 digit | kepemilikan (2: provinsi `11`, kabupaten/kota `12`), intra `01` atau ekstra `02` (2), provinsi (2), kabupaten/kota (2, `00` pada tingkat provinsi), pengguna = kode SKPD (6), kuasa pengguna (5), sub kuasa (5), dipisah titik |
| Kode barang | 7 level dengan lebar 1.1.1.2.2.2.3; level yang tidak ada diisi nol |

- Nomor urut dihitung per unit (pengguna, kuasa, sub kuasa) dan kode barang, dimulai `000001`.
- `nibar` sama dengan `kodeRegister` saat perolehan awal (Permendagri 47/2021). Mutasi, reklasifikasi, dan perubahan data aset tidak mengubahnya; satu-satunya pengecualian adalah koreksi kode unit pada master organisasi (Pasal 46 ayat 5).
- `kodeRegister` disusun ulang oleh server setelah mutasi, reklasifikasi, atau perubahan tahun perolehan dan komptabilitas. Selama unit dan kode barang tetap, nomor urutnya dipertahankan.

### Kode label

`Asset.kodeLabel` ditetapkan server saat aset dicatat dan tidak pernah berubah, termasuk saat mutasi, reklasifikasi, dan koreksi kode SKPD. Nilai dari klien diabaikan. Susunan tanpa pemisah: huruf golongan KIB saat dicatat, waktu pencatatan `yyMMddHHmmss`, nomor urut 6 digit per golongan, misalnya `B261215090507000123`. NIBAR dan `kodeRegister` tetap dipakai pada dokumen resmi. Parameter `q` pada `GET /assets` juga mencari `kodeLabel`.

### `GET /assets/next-register`

Query: `skpdId`, `lokasiId`, `kodefikasiId`, `komptabilitas`, `tanggalPerolehan`. Response `200`: `{ "kodeRegister": "..." }`, string kosong bila isian belum cukup. Hanya pratinjau: nomor tidak dipesan.

### `PUT /assets/{id}`

Body sama seperti `POST` (partial update diperbolehkan). Response `200`: `Asset`.

`kib`, `golongan`, `kodefikasiId`, `kodeRekening`, dan `namaRekening` tidak boleh berubah lewat
endpoint ini; nilai yang berbeda ditolak `409` (`Gunakan reklasifikasi`). Mengirim nilai yang sama
diperbolehkan. Aset lama yang belum punya `kodeRekening` boleh diisi satu kali (`kib` tetap terkunci).

### `DELETE /assets/{id}`

Response `204`. Bila aset masih terkait transaksi lain → `409` dengan `detail` penjelasan.

### `GET /assets/{id}/mutations`

Response `200`: `AssetMutation[]` (tanpa paginasi).

```json
[
  {
    "id": "mut-1",
    "assetId": "ast-0001",
    "tanggal": "2026-11-20T10:00:00Z",
    "jenis": "MUTASI_INTERNAL",
    "keterangan": "Perpindahan ruang dari Ruang 102 ke Ruang Server",
    "nilai": null,
    "dari": "Ruang 102",
    "ke": "Ruang Server",
    "oleh": "Dedi Kurniawan, S.Kom."
  }
]
```

`jenis`: `PEROLEHAN` | `MUTASI_INTERNAL` | `PINDAH_SKPD` | `REVALUASI` | `REKLASIFIKASI` |
`PENYUSUTAN` | `PEMELIHARAAN` | `PEMANFAATAN` | `PENGHAPUSAN`.

### `POST /assets/{id}/documents`

`multipart/form-data` dengan field `file`. Response `201`: `AssetDocument`.

### Rincian teknis per KIB

Semua opsional, disimpan apa adanya pada `POST`, `PUT`, dan `POST /assets/batch`. Daftar per golongan ada di `src/lib/aset-field.ts`.
Tambahan terbaru: `noSertifikat`, `tanggalSertifikat`, `penggunaanTanah` (A); `nomorPabrik`, `nomorBpkb` (B);
`konstruksi` (D); `judul`, `pencipta` (E, G). `golongan` diisi kode rekening yang dipilih.
`GET /assets` perlu menyertakan `fotoUrl` untuk thumbnail daftar; tanpa itu dipakai gambar bawaan.

---

## 6. Perencanaan (RKBMD)

### Model `RkbmdItem`

Lima jenis rencana menurut Permendagri 19/2016 jo. 7/2024. Format resminya tidak memuat biaya.

```json
{
  "id": "rkbm-001",
  "nomor": "RKBMD/DPUPR/022/2026",
  "tahunAnggaran": 2026,
  "skpdNama": "Dinas Pekerjaan Umum dan Penataan Ruang",
  "jenis": "PEMANFAATAN",
  "kodeBarang": "1.3.3.01.01",
  "namaBarang": "Bangunan Gedung Kantor",
  "kib": "C",
  "jumlah": 120,
  "satuan": "m²",
  "asetId": "ast-0007",
  "nibar": "NIBAR-20210007",
  "lokasi": "Jl. Merdeka No. 10",
  "peruntukan": "Kantin pegawai",
  "bentuk": "Sewa",
  "jangkaWaktu": "3 tahun",
  "status": "DIAJUKAN",
  "diajukanOleh": "Administrator BMD",
  "diajukanPada": "2026-10-02T08:00:00Z"
}
```

`jenis`: `PENGADAAN` | `PEMELIHARAAN` | `PEMANFAATAN` | `PEMINDAHTANGANAN` | `PENGHAPUSAN`
`status`: `DRAFT` | `DIAJUKAN` | `DIVERIFIKASI` | `DISETUJUI` | `DITOLAK` | `SELESAI`

| Jenis | Wajib selain `skpdNama` dan `jumlah` |
| --- | --- |
| `PENGADAAN` | `program`, `kodeBarang`, `kebutuhanMaksimum`, `jumlahOptimalisasi` (kurang dari maksimum) |
| `PEMELIHARAAN` | `asetId`, `program`, `namaPemeliharaan` |
| `PEMANFAATAN` | `asetId`, `peruntukan`, `bentuk`, `jangkaWaktu` |
| `PEMINDAHTANGANAN` | `asetId`, `bentuk`, `alasan` |
| `PENGHAPUSAN` | `asetId`, `alasan` |

Server menolak (409) barang milik SKPD lain, barang yang sudah dihapus, dan usulan pemeliharaan untuk barang rusak berat atau objek pemanfaatan (Pasal 25).

### Endpoint

| Metode | Path | Body / Query | Response |
| --- | --- | --- | --- |
| `GET` | `/rkbmds` | `page`, `size`, `sort`, `q`, `status` | `Page<RkbmdItem>` |
| `POST` | `/rkbmds` | `RkbmdItem` (tanpa `id`) | `201` + `RkbmdItem` |
| `PATCH` | `/rkbmds/{id}/status` | `{ "status": "DISETUJUI" }` | `RkbmdItem` |

---

## 7. Pengadaan

### Model `Procurement`

```json
{
  "id": "prc-001",
  "nomor": "PRC/DPUPR/001/2026",
  "paket": "Rehabilitasi Gedung Kantor DPUPR",
  "skpdNama": "Dinas Pekerjaan Umum dan Penataan Ruang",
  "metode": "TENDER",
  "nilaiKontrak": 4850000000,
  "penyedia": "PT Karya Bangun Sejahtera",
  "mulai": "2026-03-01T00:00:00Z",
  "selesai": "2026-09-30T00:00:00Z",
  "progres": 78,
  "status": "BERJALAN"
}
```

`metode`: `PENUNJUKAN_LANGSUNG` | `PENGADAAN_LANGSUNG` | `TENDER` | `E_PURCHASING` | `SWAKELOLA`
`status`: `DRAFT` | `BERJALAN` | `SELESAI` | `DIBATALKAN`

`GET /procurements` — query `page`, `size`, `sort`, `q`, `status` → `Page<Procurement>`.

---

## 8. Pemanfaatan

### Model `Utilization`

```json
{
  "id": "utl-001",
  "nomor": "UTL/SETDA/001/2025",
  "bentuk": "SEWA",
  "objek": "Gedung Serbaguna SETDA",
  "mitra": "PT Event Nusantara",
  "nilai": 240000000,
  "periodeMulai": "2025-01-01T00:00:00Z",
  "periodeSelesai": "2026-12-31T00:00:00Z",
  "status": "BERJALAN",
  "kontribusiTahunan": 120000000
}
```

`bentuk`: `SEWA` | `PINJAM_PAKAI` | `KSP` | `BOT` | `KSPI` | `KERJA_SAMA_PEMANFAATAN`
`status`: `DRAFT` | `BERJALAN` | `BERAKHIR` | `DIBATALKAN`

`GET /utilizations` — query `page`, `size`, `sort`, `q`, `status` → `Page<Utilization>`.

---

## 9. Pemeliharaan

### Model `Maintenance`

```json
{
  "id": "mnt-001",
  "nomor": "MNT/DINKES/001/2026",
  "asetNama": "Genset DINKES 0041",
  "kodeRegister": "1.3.2.1.3.2.08.01.DIN.0041",
  "jenis": "PERBAIKAN",
  "pelaksana": "CV Teknik Mandiri",
  "biaya": 12500000,
  "tanggalMulai": "2026-05-10T00:00:00Z",
  "tanggalSelesai": "2026-05-18T00:00:00Z",
  "kondisiSetelah": "BAIK",
  "status": "SELESAI"
}
```

`jenis`: `BERKALA` | `PERBAIKAN` | `REHABILITASI`
`status`: `DIRENCANAKAN` | `BERJALAN` | `SELESAI` | `GAGAL`

`GET /maintenances` — query `page`, `size`, `sort` (bawaan `dibuatPada,desc`, terbaru di atas), `q`, `status` → `Page<Maintenance>`.

`POST /maintenances` — body `Maintenance` tanpa `id`; `asetId` dan `biaya > 0` wajib. Server mengisi data aset dan membuat status `DRAFT`. Response `201`: `Maintenance`.

---

## 10. Penghapusan

### Model `Disposal`

```json
{
  "id": "dsp-001",
  "nomor": "DSP/DINKES/001/2026",
  "asetNama": "Printer Laser DINKES 0077",
  "kodeRegister": "1.3.2.1.3.2.05.01.DIN.0077",
  "skpdNama": "Dinas Kesehatan",
  "cara": "PEMUSNAHAN",
  "alasan": "Rusak berat dan tidak ekonomis untuk diperbaiki",
  "nilaiBuku": 0,
  "nilaiJual": null,
  "status": "DIAJUKAN",
  "tanggalUsulan": "2026-10-15T00:00:00Z",
  "nomorPersetujuan": null
}
```

`cara`: `PENJUALAN` | `TUKAR_MENUKAR` | `HIBAH` | `PEMUSNAHAN` | `SEBAB_LAIN`
`status`: sama dengan `WorkflowStatus`.

| Metode | Path | Body / Query | Response |
| --- | --- | --- | --- |
| `GET` | `/disposals` | `page`, `size`, `sort`, `q`, `status` | `Page<Disposal>` |
| `PATCH` | `/disposals/{id}/status` | `{ "status": "DISETUJUI" }` | `Disposal` |


### Usulan baru dan penyelesaian

`POST /disposals`: `{ asetId, cara, alasan, nilaiJual?, tanggalUsulan, status: DRAFT | DIAJUKAN }` menghasilkan
`Disposal`. Server mengisi nomor, data aset, dan `nilaiBuku`. Peran terikat SKPD hanya boleh mengusulkan aset
SKPD-nya (`403`). Aset yang sudah dihapus atau masih punya usulan berjalan ditolak (`409`).

Aksi alur kerja `SELESAIKAN` mengubah status aset menjadi `DIMUSNAHKAN` (cara `PEMUSNAHAN`) atau
`DIHAPUSKAN`, menghentikan penyusutan, dan mencatat mutasi `PENGHAPUSAN`. Aset tersebut tidak ikut laporan
daftar barang.

`PUT /disposals/{id}/berita-acara`: `{ nomor, tanggal, nama, url, ukuran }`, hanya untuk cara `PEMUSNAHAN`
(`400`) berstatus `DISETUJUI` (`409`), oleh peran yang boleh menyelesaikan (`403`). Berkas PDF, JPG, atau PNG
maksimal 5 MB. Mock menerima data URL; server asli sebaiknya menyimpan berkas dan mengembalikan URL unduhan.
`SELESAIKAN` pada pemusnahan tanpa berita acara ditolak (`400`) dan status tidak berubah.

---

## 11. Penatausahaan: KIR dan opname fisik

### Hak akses

- Baca: semua peran. `PENGURUS_BARANG`, `PENYIMPAN_BARANG`, dan `KEPALA_SKPD` hanya melihat data SKPD sendiri.
- Tulis (buat sesi, periksa barang, catat temuan, selesaikan): `SUPER_ADMIN`, `ADMIN_BMD`, `PENGURUS_BARANG`, `PENYIMPAN_BARANG`. Dua peran terakhir dibatasi ke SKPD sendiri. Server wajib memeriksa ini; menyembunyikan tombol di frontend bukan kontrol akses.

### KIR (Kartu Inventaris Ruangan)

KIR tidak disimpan sebagai entitas terpisah. Server menyusunnya dari aset yang masih tercatat (status bukan `DIHAPUSKAN`/`DIMUSNAHKAN`), dikelompokkan per `skpdId`, `lokasiId`, dan `ruangan`. Aset tanpa ruangan masuk ruangan bernama `Tanpa ruangan`.

`GET /inventory/rooms`: query `page`, `size`, `sort`, `q`, `status` → `Page<RoomInventory>`.

```json
{
  "id": "skpd-dinkes|loc-01|Ruang 101",
  "skpdId": "skpd-dinkes",
  "skpdNama": "Dinas Kesehatan",
  "lokasiNama": "Gedung Utama",
  "ruangan": "Ruang 101",
  "penanggungJawab": "Dedi Kurniawan, S.Kom.",
  "jumlahItem": 78,
  "nilai": 829335000,
  "terakhirOpname": "2026-09-28T00:00:00Z",
  "status": "LENGKAP"
}
```

`id` dikodekan dengan `encodeURIComponent` saat dipakai di path. `terakhirOpname` kosong bila belum ada barang di ruangan itu yang pernah diopname.

`status`:
- `SELISIH`: ada barang dengan `opnameTidakDitemukan = true`.
- `LENGKAP`: semua barang punya `opnameTerakhir` dalam 365 hari terakhir.
- `BELUM_LENGKAP`: selain itu.

`GET /inventory/rooms/{id}` → `RoomInventoryDetail` (`RoomInventory` + `items: KirItem[]`). Kolom `KirItem` mengikuti format KIR: nama, merk/model, ukuran, bahan, tahun perolehan, kode barang, register, kondisi, serta `opnameTerakhir` dan `opnameTidakDitemukan`.

### Opname fisik

Sesi opname menyimpan foto pembukuan saat dibuat (ruangan, kondisi, dan nilai buku tiap barang). Barang yang ditambahkan ke SKPD setelah sesi dibuat tidak masuk sesi itu.

| Metode | Path | Body | Response |
| --- | --- | --- | --- |
| `GET` | `/inventory/opname` | query `page`, `size`, `sort`, `q`, `status` | `Page<OpnameSession>` |
| `POST` | `/inventory/opname` | `{ periode, skpdId, ruangan?, lokasiId?, deadline }` | `OpnameDetail` |
| `GET` | `/inventory/opname/{id}` | | `OpnameDetail` |
| `PUT` | `/inventory/opname/{id}/items/{assetId}` | `{ hasil, kondisiFisik?, ruanganFisik?, catatan? }` | `OpnameDetail` |
| `POST` | `/inventory/opname/{id}/tandai-sesuai` | | `OpnameDetail` |
| `POST` | `/inventory/opname/{id}/temuan` | `{ nama, ruangan, kondisi, catatan? }` | `OpnameDetail` |
| `DELETE` | `/inventory/opname/{id}/temuan/{temuanId}` | | `OpnameDetail` |
| `POST` | `/inventory/opname/{id}/selesai` | | `OpnameDetail` |

`OpnameSession`:

```json
{
  "id": "opn-001",
  "nomor": "OPN/2026/001",
  "periode": "Semester II 2026",
  "skpdId": "skpd-dinkes",
  "skpdNama": "Dinas Kesehatan",
  "ruangan": null,
  "totalAset": 82,
  "sudahDicek": 74,
  "ditemukan": 71,
  "tidakDitemukan": 3,
  "kondisiBerbeda": 2,
  "ruanganBerbeda": 1,
  "jumlahTemuan": 1,
  "selisihNilai": -4250000,
  "status": "BERJALAN",
  "deadline": "2026-12-15T00:00:00Z",
  "dibuatOleh": "Dedi Kurniawan, S.Kom.",
  "dibuatPada": "2026-11-15T03:00:00Z"
}
```

`OpnameDetail` menambahkan `items: OpnameItem[]` dan `temuan: OpnameTemuan[]`. `selisihNilai` adalah jumlah nilai buku barang yang tidak ditemukan, bernilai negatif. Angka ringkasan dihitung server dari `items` dan `temuan`, bukan dikirim klien.

Aturan:
- `GET /inventory/rooms` juga menerima `skpdId`; formulir sesi opname memakainya sebagai rujukan lokasi dan ruangan.
- `POST /inventory/opname`: `ruangan` kosong berarti seluruh SKPD; `lokasiId` menyertai `ruangan` agar ruangan bernama sama di lokasi lain tidak ikut. Ditolak `400` bila tidak ada barang dalam cakupan, dan `409` bila sudah ada sesi `BERJALAN` dengan cakupan yang tumpang tindih (SKPD sama, dan salah satunya seluruh SKPD atau ruangannya sama).
- `PUT .../items/{assetId}`: `hasil` berupa `DITEMUKAN`, `TIDAK_DITEMUKAN`, atau `null` (batalkan pemeriksaan). Pada `DITEMUKAN`, `kondisiFisik` dan `ruanganFisik` bawaannya sama dengan catatan pembukuan. Sesi `SELESAI` ditolak `409`.
- `POST .../tandai-sesuai`: menandai semua barang yang belum diperiksa sebagai ditemukan dengan kondisi dan ruangan sesuai pembukuan.
- `POST .../selesai`: ditolak `409` selama masih ada barang belum diperiksa. Bila lolos, dalam satu transaksi server:
  - mengisi `opnameTerakhir` dan mengosongkan `opnameTidakDitemukan` pada barang yang ditemukan;
  - mengubah `kondisi` aset bila `kondisiFisik` berbeda, dengan mutasi `OPNAME` (`dari`, `ke` berisi label kondisi);
  - mengubah `ruangan` aset bila `ruanganFisik` berbeda, dengan mutasi `MUTASI_INTERNAL`;
  - menandai `opnameTidakDitemukan = true` pada barang yang tidak ditemukan;
  - mengubah `status` sesi menjadi `SELESAI` dan mengisi `selesaiPada`.
- Penyelesaian opname tidak mengubah `nilaiBuku`, `akumulasiPenyusutan`, maupun status aset. Barang tidak ditemukan tidak dihapus otomatis; tindak lanjutnya lewat modul Penghapusan.
- Barang di `temuan` (ada fisik, belum tercatat) tidak otomatis menjadi aset. Pengurus Barang mendaftarkannya lewat Data Aset.

Field baru pada `Asset`: `opnameTerakhir?: string`, `opnameTidakDitemukan?: boolean`. Jenis mutasi baru: `OPNAME`.

---

## 12. Master Data

Penambahan data master diizinkan untuk `ADMIN_BMD` dan `SUPER_ADMIN`. Backend wajib memeriksa otorisasi pada setiap endpoint `POST`; penyembunyian tombol di frontend bukan pengganti kontrol akses server.

### `GET /master/skpd`

Query `size` (frontend memakai `size=200`) → `Page<Skpd>`.

```json
{
  "id": "skpd-dinkes",
  "kode": "010201",
  "nama": "Dinas Kesehatan",
  "singkatan": "DINKES",
  "kepala": "dr. Siti Aminah, M.Kes.",
  "pengurusBarang": "Dedi Kurniawan, S.Kom.",
  "jumlahAset": 32,
  "nilaiAset": 41200000000,
  "aktif": true
}
```

`/master/skpd` hanya memuat level pengguna barang (urut kode) dan hanya untuk dibaca. Perubahan lewat `/master/organisasi`.

### Organisasi berjenjang

Adjacency list: `parentId` menunjuk induk.

| `level` | Kode lengkap | Induk |
|---|---|---|
| `URUSAN` | `01` | tidak ada |
| `BIDANG` | `01.01` | urusan |
| `PENGGUNA` (SKPD) | `01.01.01` | bidang |
| `KUASA` | `01.01.01.00001` | SKPD |
| `SUB_KUASA` | `01.01.01.00001.00001` | kuasa |

Tiga segmen pertama menjadi kode pengguna 6 digit pada kode lokasi; kuasa dan sub kuasa masing-masing 5 digit.

- `GET /master/organisasi` → `UnitOrganisasi[]` seluruh pohon, urut kode.
- `POST /master/organisasi`, `PUT /master/organisasi/{id}`: `{ parentId, segmen, nama, singkatan, kepala, pengurusBarang, alamat, telepon, aktif }`. `segmen` hanya kode unit itu sendiri; server menyusun kode lengkap. Level ditentukan induk dan tidak boleh berubah saat ubah. SKPD wajib punya `singkatan` dan nama unik.
- `DELETE /master/organisasi/{id}`: `409` bila masih punya bawahan, dipakai lokasi, atau (SKPD) punya aset, pengguna, atau dokumen.

Hanya `SUPER_ADMIN` dan `ADMIN_BMD` yang boleh mengubah.

Akibat perubahan, dalam satu transaksi di server:

- Nama SKPD berubah: salinan nama pada aset, lokasi, pengguna, dan seluruh dokumen ikut berubah.
- Kode berubah: kode seluruh bawahan ikut; `kodeRegister` dan `nibar` aset terkait disusun ulang dengan nomor urut tetap, termasuk salinannya pada dokumen. Ini juga berlaku pada `nibar` aset yang sudah dimutasi ke unit lain tetapi masih memuat kode lama. Riwayat mutasi tidak berubah. Label yang sudah dicetak perlu dicetak ulang.

### `GET /master/locations`

Query `size` (frontend memakai `size=300`) → `Page<Location>`.

```json
{
  "id": "loc-0001",
  "nama": "Gedung B DINKES",
  "alamat": "Jl. Merdeka No. 13, Kecamatan Kota",
  "skpdNama": "Dinas Kesehatan",
  "jenis": "GEDUNG",
  "luas": 2400
}
```

`jenis`: `GEDUNG` | `TANAH` | `RUANGAN` | `GUDANG` | `LAINNYA`

`koordinat` opsional dan berbentuk `{ lat, lng }`. Jika diisi, latitude harus berada pada rentang -90 sampai 90 dan longitude -180 sampai 180.

### `POST /master/locations`

Body wajib: `nama`, `alamat`, `skpdNama`, dan `jenis`; `luas`, `koordinat`, dan `unitId` (unit `KUASA` atau `SUB_KUASA` milik SKPD itu) opsional. Server mengisi `unitNama`, `kodeKuasa`, dan `kodeSubKuasa` dari unit; tanpa unit bernilai `00000`. `koordinat`, jika dikirim, harus memuat latitude dan longitude yang valid. Response `201`: `Location` yang dibuat.

### `GET /master/funding-sources`

Response `200`: `FundingSource[]` (tanpa paginasi).

```json
[
  {
    "id": "fs-1",
    "kode": "1.01",
    "nama": "APBD Kabupaten Sejahtera",
    "tahun": 2026,
    "jenis": "APBD",
    "pagu": 450000000000,
    "realisasi": 312000000000
  }
]
```

### `POST /master/funding-sources`

`realisasi` dihitung server: jumlah `nilaiPerolehan` dikurangi `nilaiPemeliharaan` dari aset yang `sumberDana`-nya sama dengan `nama` dan tahun perolehannya sama dengan `tahun`. Angka ini bukan pengganti Laporan Realisasi Anggaran dari sistem keuangan.

`jenis` memakai enum cara perolehan. `APBD`, `APBD_PROVINSI`, `APBN`, dan `PENGADAAN_MANDIRI` wajib punya `pagu` lebih dari nol; jenis lain disimpan dengan `pagu` 0.

Body wajib: `kode`, `nama`, `tahun`, `jenis`, dan `pagu` sesuai aturan di atas. `realisasi` tidak diterima. Response `201`: `FundingSource` yang dibuat. Kombinasi kode dan tahun harus unik.

### `GET /master/kib`

Response `200`: `KibRef[]` (tanpa paginasi).

```json
[
  { "kode": "1.3.1", "nama": "Tanah", "singkat": "KIB A", "jumlah": 17 },
  { "kode": "1.3.2", "nama": "Peralatan dan Mesin", "singkat": "KIB B", "jumlah": 67 }
]
```

> Catatan: `kode` di sini adalah **kode golongan** (`1.3.1`), bukan huruf KIB.
> Huruf KIB diturunkan frontend dari peta `KIB_REF`.

---

## 13. Pengguna

### `GET /users`

Query `page`, `size`, `sort`, `q` → `Page<AppUser>`.

```json
{
  "id": "usr-001",
  "nama": "Administrator BMD",
  "nip": "198001012005011001",
  "username": "admin",
  "email": "admin@simbmd.go.id",
  "role": "SUPER_ADMIN",
  "skpdNama": "Badan Pengelolaan Keuangan dan Aset Daerah",
  "aktif": true,
  "terakhirMasuk": "2026-11-28T01:30:00Z"
}
```

`role`: `SUPER_ADMIN` | `ADMIN_BMD` | `PENGURUS_BARANG` | `PENYIMPAN_BARANG` |
`KEPALA_SKPD` | `AUDITOR` | `VIEWER`

### `PATCH /users/{id}/status`

Request: `{ "aktif": false }` → Response `200`: `AppUser` terbaru.

---

## 14. Health & Meta

### `GET /health`

Digunakan tombol **Uji Koneksi** di halaman Pengaturan. Tidak memerlukan autentikasi.

```json
{
  "status": "UP",
  "mode": "production",
  "version": "1.0.0",
  "database": "PostgreSQL 17",
  "timestamp": "2026-11-28T10:00:00Z"
}
```

`status` dianggap sehat bila bernilai `UP`.

### `GET /meta`

Opsional, tidak memerlukan autentikasi.

```json
{
  "appName": "SIMBMD",
  "tahunAnggaran": 2026,
  "serverTime": "2026-11-28T10:00:00Z"
}
```

---

## 15. Laporan

Halaman **Laporan BMD** menyusun dokumen Permendagri 47/2021 di frontend
menggunakan data dari endpoint aset, mutasi, opname, pemanfaatan, dan
penghapusan. PDF dihasilkan melalui dialog cetak browser (A4 portrait).

Saat laporan dipindahkan ke backend Spring Boot, endpoint di bawah dapat
diganti dengan endpoint proyeksi laporan tanpa mengubah kontrak data utama.

### `GET /reports/mutations`

Mengembalikan seluruh mutasi aset yang lolos filter aset yang sama dengan
`GET /assets`.

Query: `skpdId`, `kib`, `tahun`, `dari` (`YYYY-MM-DD`), `sampai`
(`YYYY-MM-DD`), `sort` (default `tanggal,desc`).

Response `200`:

```json
[
  {
    "id": "mut-ast-0001-1",
    "assetId": "ast-0001",
    "tanggal": "2024-03-18T00:00:00.000Z",
    "jenis": "REVALUASI",
    "keterangan": "Revaluasi nilai aset",
    "nilai": 4950000000,
    "oleh": "Budi Santoso, S.E."
  }
]
```

### Jenis laporan `PENYUSUTAN` (Lampiran VII)

Laporan **Penyusutan Aset** menampilkan jadwal penyusutan dan nilai buku aset tetap
per tahun perolehan, dihitung dengan metode garis lurus (`nilai perolehan ÷ umur ekonomis`).

Dokumen berisi dua tabel:
- **A. Rincian Penyusutan per Aset** — kode register, nama, KIB, SKPD, tanggal perolehan, nilai perolehan, umur ekonomis, penyusutan per tahun, akumulasi penyusutan, nilai buku, masa manfaat sisa, kondisi.
- **B. Ringkasan Penyusutan per Tahun Perolehan** — pengelompokan per tahun perolehan dengan jumlah aset, total nilai perolehan, dan total penyusutan per tahun.

Filter yang berlaku: `skpdId`, `kib`, serta rentang tahun perolehan `tahunDari` dan `tahunSampai`. Jika keduanya diisi, aset difilter berdasarkan tahun perolehan yang berada di dalam rentang tersebut (difilter sisi klien karena endpoint aset hanya mendukung `tahun` tunggal).

Filter tahun tunggal (`tahun`) tidak berlaku pada jenis laporan ini; gunakan `tahunDari`/`tahunSampai` sebagai gantinya.

---

## 16. Alur Kerja

Semua modul pengelolaan BMD (RKBMD, Pengadaan, Pemanfaatan, Pemeliharaan, Penghapusan)
mengikuti alur kerja dokumen:

```
DRAFT → DIAJUKAN → DIVERIFIKASI → DISETUJUI/DITOLAK → SELESAI
```

### Model `WorkflowItem`

```json
{
  "module": "RKBMD",
  "id": "rkbm-001",
  "nomor": "RKBMD/DIN/001/2026",
  "judul": "Laptop untuk bidang pelayanan",
  "keterangan": "Kebutuhan perangkat kantor",
  "skpdNama": "Dinas Pendidikan",
  "nilai": 15000000,
  "status": "DIAJUKAN",
  "diajukanOleh": "Budi Santoso",
  "diajukanPada": "2026-10-28T08:00:00Z",
  "diperbaruiPada": "2026-10-28T08:00:00Z",
  "catatanWorkflow": null,
  "history": [
    {
      "id": "hist-1",
      "at": "2026-10-28T08:00:00Z",
      "oleh": "Budi Santoso",
      "role": "PENGURUS_BARANG",
      "aksi": "AJUKAN",
      "dari": "DRAFT",
      "ke": "DIAJUKAN",
      "catatan": null
    }
  ],
  "detail": [
    { "label": "Unit / SKPD", "value": "Dinas Pendidikan" },
    { "label": "Estimasi biaya", "value": "Rp 15.000.000" }
  ]
}
```

`status`: `DRAFT` | `DIAJUKAN` | `DIVERIFIKASI` | `DISETUJUI` | `DITOLAK` | `SELESAI`

`aksi`: `BUAT` | `AJUKAN` | `VERIFIKASI` | `SETUJUI` | `TOLAK` | `SELESAIKAN`

### Endpoint

| Metode | Path | Body / Query | Response |
| --- | --- | --- | --- |
| `GET` | `/workflow/summary` | - | `WorkflowSummary` |
| `GET` | `/workflow/items` | `page`, `size`, `sort`, `q`, `module`, `status`, `scope` | `Page<WorkflowItem>` |
| `GET` | `/workflow/items/{module}/{id}` | - | `WorkflowItem` |
| `PATCH` | `/workflow/{module}/{id}` | `{ "action": "SETUJUI", "catatan": "..." }` | `WorkflowItem` |

`module`: `RKBMD` | `PENGADAAN` | `PEMANFAATAN` | `PEMELIHARAAN` | `PENGHAPUSAN`

`scope`: `all` (default) atau `mine` (hanya dokumen yang memerlukan tindakan dari peran login)

### Matriks kewenangan peran

| Aksi | Dari status | Ke status | Peran yang diizinkan |
| --- | --- | --- | --- |
| AJUKAN | DRAFT | DIAJUKAN | PENGURUS_BARANG, PENYIMPAN_BARANG, ADMIN_BMD, SUPER_ADMIN |
| VERIFIKASI | DIAJUKAN | DIVERIFIKASI | ADMIN_BMD, SUPER_ADMIN |
| SETUJUI | DIVERIFIKASI | DISETUJUI | KEPALA_SKPD, ADMIN_BMD, SUPER_ADMIN |
| TOLAK | DIAJUKAN / DIVERIFIKASI | DITOLAK | KEPALA_SKPD, ADMIN_BMD, SUPER_ADMIN |
| SELESAIKAN | DISETUJUI | SELESAI | PENGURUS_BARANG, PENYIMPAN_BARANG, ADMIN_BMD, SUPER_ADMIN |

Catatan:
- `TOLAK` memerlukan `catatan` (alasan penolakan).
- `SETUJUI` dan `TOLAK` pada modul PEMANFAATAN dan PENGHAPUSAN tidak dapat dilakukan oleh KEPALA_SKPD (kewenangan Pengelola Barang / ADMIN_BMD).
- Pengguna non-SUPER_ADMIN/ADMIN_BMD/AUDITOR/VIEWER hanya melihat dokumen milik SKPD tempatnya bertugas.

---

## 17. Referensi Enum

### KIB

| Kode | Huruf | Golongan |
| --- | --- | --- |
| `1.3.1` | `A` | Tanah |
| `1.3.2` | `B` | Peralatan dan Mesin |
| `1.3.3` | `C` | Gedung dan Bangunan |
| `1.3.4` | `D` | Jalan, Jaringan, dan Irigasi |
| `1.3.5` | `E` | Aset Tetap Lainnya |
| `1.3.6` | `F` | Konstruksi Dalam Pengerjaan |
| `1.5.3` | `G` | Aset Tak Berwujud |

### Kondisi

| Nilai | Label |
| --- | --- |
| `BAIK` | Baik |
| `RUSAK_RINGAN` | Rusak Ringan |
| `RUSAK_BERAT` | Rusak Berat |

### Status penggunaan aset

| Nilai | Label |
| --- | --- |
| `AKTIF` | Aktif Digunakan |
| `IDLE` | Idle / Tidak Digunakan |
| `DIPINJAMKAN` | Dipinjamkan |
| `DISEWA` | Disewa Pihak Lain |
| `DALAM_PEMELIHARAAN` | Dalam Pemeliharaan |
| `DIHAPUSKAN` | Dihapuskan |
| `DIMUSNAHKAN` | Dimusnahkan |

### Cara perolehan

`APBD` · `APBD_PROVINSI` · `APBN` · `HIBAH` · `KERJA_SAMA` ·
`PENGADAAN_MANDIRI` · `LAINNYA`

### Status alur kerja

`DRAFT` · `DIAJUKAN` · `DIVERIFIKASI` · `DISETUJUI` · `DITOLAK` · `SELESAI`

---

## Reklasifikasi BMD

Dasar: Permendagri 47/2021 Pasal 19 sampai 25 dan Lampiran huruf F (Format II.F). Persetujuan
berjenjang adalah kontrol internal aplikasi, bukan ketentuan pada bagian reklasifikasi tersebut.

| Endpoint | Fungsi |
| --- | --- |
| `GET /reklasifikasi` | `Reklasifikasi[]`; peran terikat SKPD hanya melihat SKPD-nya |
| `POST /reklasifikasi` | `ReklasifikasiCreate` mengajukan |
| `PATCH /reklasifikasi/{id}` | `{ aksi: VERIFIKASI | SETUJUI | TOLAK, catatan? }` |

```json
{
  "assetId": "ast-0052",
  "sebab": "RUSAK_BERAT",
  "tujuan": "ASET_LAINNYA",
  "kodefikasiId": null,
  "dokumen": { "jenis": "Berita acara pemeriksaan perubahan kondisi fisik", "nomor": "BA/12/2026", "tanggal": "2026-12-01" },
  "dokumenPendukung": null,
  "keterangan": null
}
```

`Reklasifikasi` memuat isian di atas ditambah `id`, `nomor`, `assetNama`, `nibar`, `kodeRegister`,
`skpdId`, `skpdNama`, `status` (`DIAJUKAN` | `DIVERIFIKASI` | `SELESAI` | `DITOLAK`), `riwayat`,
serta `sebelum` dan `sesudah`: `{ kib, kodeBarang, namaBarang, pos, komptabilitas, nilaiPerolehan,
akumulasiPenyusutan, nilaiBuku }`.

| `sebab` | `tujuan` yang sah |
| --- | --- |
| `KESALAHAN_KODE`, `KETENTUAN` | `KODE_LAIN` |
| `PERUBAHAN_FUNGSI` | `KODE_LAIN`, `ASET_LAINNYA` (aset tetap) |
| `RUSAK_BERAT`, `HILANG` | `ASET_LAINNYA` (aset tetap) |
| `HILANG` pada aset hilang yang ditemukan | `KEMBALI` |
| `BERSEJARAH` | `BERSEJARAH` (aset tetap) |
| `LAINNYA` | `KOMPTABILITAS`, `KODE_LAIN` |

Aturan yang wajib ditegakkan backend (lihat `src/lib/reklasifikasi.ts`):

- Jenjang (lihat `src/lib/persetujuan.ts`): AJUKAN (PENGURUS_BARANG SKPD terkait), VERIFIKASI (ADMIN_BMD),
  SETUJUI (KEPALA_SKPD terkait). SUPER_ADMIN boleh menggantikan, tetapi satu pengguna hanya boleh mengisi
  satu jenjang. `TOLAK` wajib `catatan`.
- Aset tetap berarti KIB A sampai F. Aset `DIHAPUSKAN`, `DIMUSNAHKAN`, atau bersejarah tidak dapat diajukan.
  Aset di Aset Lainnya hanya dapat `KEMBALI` bila sebelumnya hilang.
- Dokumen sumber wajib lengkap. Satu aset hanya boleh punya satu pengajuan berjalan (`409`).
- Verifikasi dan persetujuan ditolak (`409`) bila data aset berubah sejak diajukan.
- Aset baru berubah saat `SETUJUI`, dalam satu transaksi database, dan dicatat sebagai mutasi `REKLASIFIKASI`.
- `ASET_LAINNYA`: kode `1.5.4.01`, status `IDLE`, `posReklasifikasi` diisi, `kib` asal tetap tersimpan.
  Sebab `RUSAK_BERAT` juga mengubah kondisi menjadi `RUSAK_BERAT`.
- `BERSEJARAH`: nilai perolehan, akumulasi penyusutan, dan nilai buku menjadi `0`.
- `KODE_LAIN`: `kib` mengikuti awalan kode tujuan. `NIBAR` dan kode register tetap.

---

## Matriks Pemeliharaan

`GET /master/komptabilitas` memuat `pemeliharaanMatriks`; `PUT` menerimanya (opsional, bila tidak
dikirim nilainya tetap). Field lama `pemeliharaanNilaiTambahanPersen` dan
`pemeliharaanUmurTambahanTahun` dihapus.

```json
{
  "pemeliharaanMatriks": {
    "B": {
      "rentang": [{ "sampaiPersen": 25, "tambahTahun": 1 }, { "sampaiPersen": 100, "tambahTahun": 4 }],
      "maksPersenMasaManfaat": 50
    }
  }
}
```

Kunci wajib `B` sampai `G` (tanah tidak punya matriks). `sampaiPersen` naik dan berakhir di `100`,
`tambahTahun` bilangan bulat `>= 0`, `maksPersenMasaManfaat` `0` sampai `100`. Salah isi: `400`.

Saat `PATCH /workflow/PEMELIHARAAN/{id}` dengan `action: SELESAIKAN`, backend dalam satu transaksi:

1. `persen = biaya / nilaiPerolehan aset saat itu x 100`.
2. `persen <= 100`: tambahan tahun dari baris pertama dengan `persen <= sampaiPersen`.
   `persen > 100`: `round(umurEkonomis x maksPersenMasaManfaat / 100)`.
3. `nilaiPerolehan += biaya`, `nilaiPemeliharaan += biaya`, `umurEkonomis` dan `masaManfaatSisa`
   bertambah, `masaManfaatPemeliharaan` bertambah sebesar tambahan tahun. `nilaiBuku` dihitung ulang,
   `akumulasiPenyusutan` tidak berubah. Tanah dan aset tanpa masa manfaat hanya bertambah nilainya.
   Aset bersejarah tidak berubah.
4. Isi `nilaiTambahan` dan `umurTambahan` pada pekerjaan, catat mutasi `PEMELIHARAAN`
   (`nilai` = biaya, `keterangan` diawali nomor pekerjaan diikuti `:`). `tanggal` mutasi =
   `tanggalSelesai` pekerjaan bila ada, selain itu `tanggalMulai`; bukan waktu aksi diklik.

Pada `Asset`, `komponenNilai` hanya memuat biaya perolehan awal dan `nilaiPemeliharaan` memuat total
biaya pemeliharaan, sehingga `nilaiPerolehan = total komponenNilai + nilaiPemeliharaan`. Saat
`PUT /assets/{id}` mengirim `komponenNilai`, backend menjumlahkan keduanya, jadi nilai pemeliharaan
tidak hilang. Reklasifikasi ke aset bersejarah mengosongkan `nilaiPemeliharaan` dan
`masaManfaatPemeliharaan`.

### Penyusutan (wajib dipenuhi backend, lihat `src/lib/penyusutan.ts`)

- Garis lurus per bulan. Bulan perolehan dihitung penuh; posisi suatu tanggal memuat penyusutan sampai akhir
  bulan sebelumnya. `akumulasiPenyusutan`, `nilaiBuku`, dan `masaManfaatSisa` (tahun, satu desimal) harus
  diperbarui tiap bulan.
- Pemeliharaan selesai dan perubahan umur ekonomis dicatat di `Asset.penyesuaian[]`:
  `{ tanggal, nilai, tambahTahun }`. Berlaku mulai bulan `tanggal`: nilai buku saat itu + `nilai`, dibagi sisa
  bulan lama + `tambahTahun` x 12. Bulan sebelumnya tidak dihitung ulang. Sisa habis tetapi nilai buku masih
  ada: dihabiskan dalam 12 bulan.
- Tanggal pemeliharaan = `tanggalSelesai` yang diinput pengguna, bila kosong `tanggalMulai`.
- Aset bersejarah tidak disusutkan. Aset dihapus atau dimusnahkan berhenti disusutkan.

---

## Umur ekonomis per kodefikasi

Umur ekonomis melekat pada kode barang. `level` adalah tingkat kodefikasi paling rinci yang boleh
membedakan umur (bawaan `RINCIAN_OBJEK`, dipilih saat setup lewat `levelUmurEkonomis`).

Umur dasar aset dicari dari `kodefikasiId` aset ke atas lewat `parentId`: kode yang lebih rinci dari
`level` dilewati, lalu dipakai nilai pertama yang ada. Kode tanpa nilai mengikuti induknya. Bila tidak
ada nilai sampai akar, kode itu belum punya aturan dan umur diisi manual seperti biasa.
`umurEkonomis` aset = umur dasar + `masaManfaatPemeliharaan`.

### `GET /master/umur-ekonomis`

```json
{
  "level": "RINCIAN_OBJEK",
  "nilai": { "kfb-00020": 5, "kfb-00012": 30 },
  "diperbaruiPada": "2026-12-11T08:00:00Z",
  "diperbaruiOleh": "Administrator BMD",
  "proses": null
}
```

`nilai` dikunci per id kodefikasi, umur dalam tahun (bilangan bulat 0-100). Nilai pada kode yang lebih
rinci dari `level` tetap disimpan tetapi tidak dipakai, sehingga kembali ke level semula tidak
menghilangkan isian.

### `PUT /master/umur-ekonomis`

Hanya `SUPER_ADMIN` dan `ADMIN_BMD` (`403`). Body `{ "level": "...", "nilai": { ... } }` menggantikan
seluruh aturan. `400` bila level atau umur tidak valid, `409` bila hitung ulang sebelumnya masih
berjalan. Response sama dengan `GET`; bila aturan berubah, `proses` berisi job baru berstatus `BERJALAN`.

Hitung ulang wajib berjalan sebagai job latar belakang (antrean atau worker), bukan di thread request,
dan memproses aset per batch dengan transaksi pendek agar operasional lain tidak terkunci. Untuk tiap
aset selain KIB A, aset bersejarah, dan aset berstatus `DIHAPUSKAN`/`DIMUSNAHKAN` yang kodenya punya
aturan:

1. `umurBaru = umurDasar + masaManfaatPemeliharaan`. Bila sama dengan `umurEkonomis`, lewati.
2. `umurEkonomis = umurBaru`, `masaManfaatSisa` mengikuti bagian Penyusutan,
   isi `umurEkonomisDiubahPada`, lalu hitung ulang posisi penyusutan.
3. Tambahkan `{ tanggal, nilai: 0, tambahTahun }` ke `penyesuaian`; penyusutan bulan yang sudah lewat tidak
   dihitung ulang.
4. Catat mutasi `PENYUSUTAN` dengan keterangan umur lama dan baru, tanpa `nilai`.

Aset yang dihapus atau direklasifikasi saat job berjalan dibaca ulang pada gilirannya. Aset baru yang
dibuat saat job berjalan langsung memakai aturan baru. `POST /assets` memakai umur dari aturan bila ada
dan mengabaikan `umurEkonomis` kiriman; `PUT /assets/{id}` mengabaikan `umurEkonomis` bila kode aset
punya aturan.

### `GET /master/umur-ekonomis/proses`

Ringan untuk dipanggil berkala (frontend memanggil tiap detik selama `BERJALAN`). Response `null`
atau:

```json
{
  "id": "hu-m4x9k2",
  "status": "BERJALAN",
  "total": 1200,
  "diproses": 300,
  "diubah": 87,
  "dimulaiPada": "2026-12-11T08:00:00Z",
  "estimasiSelesaiPada": "2026-12-11T08:03:00Z"
}
```

`status`: `BERJALAN` | `SELESAI` | `GAGAL` (`pesan` berisi alasannya). `estimasiSelesaiPada` ditaksir
dari laju sejauh ini: `sekarang + (waktu berjalan / diproses) x (total - diproses)`; kosong sebelum ada
aset yang diproses. Progres harus tersimpan di database agar tetap terbaca setelah server dimulai ulang.

## Setup awal dan identitas instansi

Satu instalasi melayani satu pemerintah daerah.

### `GET /setup/status` (tanpa autentikasi)

```json
{ "selesai": false, "instansi": null, "tahunAnggaran": null }
```

Setelah selesai, `instansi` berisi `InstansiProfil` (dipakai halaman masuk, kop laporan, dan label) dan `tahunAnggaran` menggantikan `VITE_APP_TAHUN_ANGGARAN`. Data pejabat dan akun tidak boleh ikut di endpoint publik ini.

`InstansiProfil`: `tingkat` (`PROVINSI` | `KABUPATEN` | `KOTA`), `namaDaerah`, `provinsi`, `ibuKota`, `alamat`, `kodePos`, `telepon`, `email`, `logo` (data URL PNG/JPG/WEBP maksimal 2 MB, atau `null`).

### `POST /setup/verifikasi-kode` (tanpa autentikasi)

Body `{ "kodeAktivasi": "..." }`. `204` bila benar, `403` bila salah, `409` bila setup sudah selesai.

### `POST /setup` (tanpa autentikasi, sekali saja)

Body: `kodeAktivasi`, `superAdmin`, `adminBmd` (boleh `null`), `instansi`, `pejabat`, `tahunAnggaran`, `komptabilitas` (`ambangNilai`, `aturan`, `pemeliharaanMatriks`), `levelUmurEkonomis` (`KodefikasiLevel`). Akun: `nama`, `nip`, `email`, `username`, `password`.

`skpd`: minimal satu `SkpdCreate` (`kode`, `nama`, `singkatan` wajib; `kepala`, `pengurusBarang`, `alamat`, `telepon` pilihan).

`pejabat`: `kepalaDaerahNama`, `pengelolaNama`, `pengelolaNip`, `penatausahaanNama`, `penatausahaanNip`.

Response `200`: sama dengan `GET /setup/status`. Gagal: `400` validasi, `403` kode salah, `409` sudah selesai.

Validasi: NIP 18 digit; username minimal 4 karakter `[a-z0-9._-]` dan unik; password minimal 12 karakter memuat huruf dan angka; `tahunAnggaran` dalam rentang tahun berjalan +/- 1.

Wajib di server (tidak bisa dijamin frontend):

- Kode aktivasi dibuat acak di server, hanya terlihat oleh pengelola server, sekali pakai, dan percobaan salah dibatasi.
- Penyimpanan atomik dalam satu transaksi, termasuk cek "belum selesai", agar dua permintaan bersamaan tidak sama-sama berhasil.
- Password disimpan sebagai hash.
- Seluruh validasi diulang di server.

### `GET /settings/instansi`

Pengguna terautentikasi. Response: `{ "instansi": InstansiProfil, "pejabat": ..., "tahunAnggaran": 2026 }`.

### `PUT /settings/instansi`

Hanya `SUPER_ADMIN` dan `ADMIN_BMD` (`403` selain itu). Body sama dengan response `GET`.

`InstansiProfil` memuat `kodeProvinsi` (2 digit) dan `kodeKabKota` (2 digit, kosong pada tingkat provinsi) untuk kode lokasi barang.

---

## Impor referensi dan data kantor SKPD

Hanya `SUPER_ADMIN` dan `ADMIN_BMD` (`403` selain itu).

`Skpd` bertambah `alamat` dan `telepon` (boleh kosong). Kop dokumen tingkat SKPD memakai nilai ini; bila kosong dipakai alamat dan telepon daerah.

### `POST /master/skpd/import`, `/master/locations/import`, `/master/funding-sources/import`

Body `{ "baris": [ { "<kolom>": "<teks>" } ], "dryRun": false }`. Berkas CSV atau Excel (`.xlsx`, sheet pertama) dibaca di frontend; server memvalidasi ulang. Frontend mengirim berkas dalam batch maksimal 500 baris (bawaan 250) dan batas 2000 baris per berkas.

Alur frontend: seluruh batch dikirim dulu dengan `dryRun: true`, lalu dikirim lagi tanpa `dryRun` bila semuanya lolos. Dengan `dryRun: true` server menjalankan validasi yang sama dan menghitung hasil, tetapi **tidak menulis apa pun**. Dalam satu permintaan, semua baris diterima atau seluruhnya ditolak (`400`, `detail` menyebut nomor baris relatif terhadap batch).

| Sumber | Wajib | Pilihan | Kunci pembaruan |
|---|---|---|---|
| Organisasi (`/master/skpd/import`) | `kode`, `nama` | `singkatan` (wajib untuk SKPD), `kepala`, `pengurus_barang`, `alamat`, `telepon` | `kode` |
| Lokasi | `nama`, `skpd` (nama SKPD terdaftar), `jenis` | `alamat`, `luas`, `kode_unit` | `skpd` + `nama` |
| Sumber dana | `kode`, `nama`, `tahun`, `jenis` | `pagu` (wajib untuk jenis berpagu) | `kode` + `tahun` |

Kolom pilihan yang kosong tidak menimpa data lama. Level unit mengikuti bentuk `kode`; urusan dan bidang yang belum ada dibuat otomatis, sedangkan kuasa dan sub kuasa butuh induk. Frontend mengirim baris urut kode. Nama unit tidak boleh berubah lewat impor. Hanya `SUPER_ADMIN` dan `ADMIN_BMD` (`403` selain itu). Response `200`: `{ "ditambahkan": 2, "diperbarui": 1 }` (dengan `dryRun`, jumlah yang akan terjadi).

## Kodefikasi barang

Master kode barang (Permendagri 108/2016) dalam 7 tingkatan: `AKUN`, `KELOMPOK`, `JENIS`, `OBJEK`, `RINCIAN_OBJEK`, `SUB_RINCIAN_OBJEK`, `SUB_SUB_RINCIAN_OBJEK`. Kode dua ruas (`1.3`) adalah akun; tiap ruas tambahan turun satu tingkat.

### `GET /kodefikasi-barang`

Paginasi dan penyaringan **di server**; daftar bisa berisi puluhan ribu kode, jadi frontend tidak memuat semuanya. Query: `q` (cocok sebagian pada kode atau nama), `level`, `parentId`, `aktif` (`true`/`false`), `page`, `size`, `sort` (`kode,asc` bawaan, atau `nama`). Urutan `kode` bersifat numerik per ruas (`1.3.2` sebelum `1.3.10`), bukan urutan huruf.

Tiap item menyertakan `parentKode` dan `parentNama` supaya induk tampil tanpa memuat kode lain.

### `POST /kodefikasi-barang`, `PUT /kodefikasi-barang/{id}`, `DELETE /kodefikasi-barang/{id}`

Hanya `SUPER_ADMIN` dan `ADMIN_BMD`. `kode` hanya angka dipisah titik dan unik (`409` bila sudah dipakai). Induk wajib ada dan berlevel tepat satu tingkat di atas; `AKUN` tidak boleh berinduk (`400`). Induk tidak boleh diri sendiri atau turunannya. Mengubah `kode` atau `parentId` memperbarui `path` seluruh turunan. Level tidak bisa diubah. `DELETE` ditolak (`400`) bila masih punya turunan dan (`409`) bila dipakai aset.

### `POST /kodefikasi-barang/import`

Body `{ "baris": [ { "kode", "nama", "level", "kodeInduk", "satuan?", "uraian?", "aktif?" } ] }`, maksimal 500 baris per permintaan. Frontend sudah menentukan `level` dan `kodeInduk` (dari kolom berkas atau dari bentuk kode) dan mengirim tingkat teratas lebih dulu, sehingga induk sudah tersimpan oleh batch sebelumnya. Berkas boleh sampai 20.000 baris.

Berbeda dari impor referensi lain, **baris yang ditolak tidak menggagalkan baris lain** dan tidak ada `dryRun`: kode yang gagal dilaporkan, sisanya disimpan. Impor ulang berkas yang sama aman karena kode yang sudah ada hanya diperbarui.

| Kasus | Perlakuan |
|---|---|
| Kode belum ada | Dibuat. `aktif` bawaan `true`. |
| Kode sudah ada, level dan induk sama | `nama` diperbarui; `satuan`, `uraian`, `aktif` hanya bila dikirim. |
| Kode sudah ada, level atau induk beda | Ditolak; induk dan level tidak diubah lewat impor. |
| `kodeInduk` tidak terdaftar atau levelnya tidak pas | Ditolak. |

Response `200`: `{ "ditambahkan": 120, "diperbarui": 4, "galat": [ { "indeks": 7, "pesan": "Induk 1.3.2 belum terdaftar." } ] }`, dengan `indeks` dihitung dari 0 di dalam `baris` yang dikirim. `400` hanya untuk body yang rusak atau lebih dari 500 baris; `403` selain `SUPER_ADMIN` dan `ADMIN_BMD`.

Kolom berkas (CSV atau Excel, baris pertama judul): `kode`, `nama` wajib; `level` (nama, label, atau 1 sampai 7), `kode_induk`, `satuan`, `uraian`, `status` (`Aktif`/`Nonaktif`) pilihan. `GET /kodefikasi-barang/export` menghasilkan CSV dengan kolom yang sama sehingga hasil ekspor bisa diedit lalu diimpor kembali.

## Wajib ganti password

`AuthUser.wajibGantiPassword` bernilai `true` untuk akun yang password-nya ditetapkan orang lain: Admin BMD yang dibuat saat setup dan akun dari `POST /users`.

`POST /users` mengembalikan `passwordSementara` satu kali. Server wajib membuatnya acak per akun (mock memakai nilai tetap).

### `POST /auth/ganti-password`

Body `{ "passwordLama": "...", "passwordBaru": "..." }`. `204` bila berhasil, `400` bila password lama salah atau password baru tidak memenuhi syarat (minimal 12 karakter, huruf dan angka, berbeda dari yang lama).

Selama `wajibGantiPassword` bernilai `true`, server wajib menolak (`403`) semua endpoint selain `/auth/*` dan `/setup/status`.

### `POST /users/{id}/reset-password`

Hanya `SUPER_ADMIN` dan `ADMIN_BMD`. Akun `SUPER_ADMIN` hanya bisa direset oleh `SUPER_ADMIN`, dan akun sendiri tidak bisa direset (`403`). `404` bila pengguna tidak ada.

Response `200`: `{ "passwordSementara": "..." }`, ditampilkan sekali. Akun tersebut menjadi `wajibGantiPassword = true`.

Wajib di server: password sementara acak, disimpan sebagai hash dan diberi masa berlaku; seluruh access dan refresh token milik akun itu dicabut (permintaan berikutnya dan `POST /auth/refresh` menjawab `401`), termasuk setelah username diganti; reset dicatat di jejak audit; permintaan dibatasi.

## Akun nonaktif dan alasan sesi berakhir

- `POST /auth/login` untuk akun nonaktif dengan password benar: `401`, `code: "AKUN_NONAKTIF"`. Password salah tetap dijawab seperti akun lain agar status akun tidak bisa ditebak.
- Menonaktifkan akun (`PATCH /users/{id}/status` atau `PUT /users/{id}` dengan `aktif: false`) mencabut seluruh access dan refresh token. Mengaktifkan kembali tidak menghidupkan sesi lama.
- Respons `401` karena sesi dicabut, termasuk dari `POST /auth/refresh`, menyertakan `code` pada Problem Details:

| `code` | Sebab |
|---|---|
| `SESI_PASSWORD_DIRESET` | Password direset administrator |
| `SESI_AKUN_NONAKTIF` | Akun dinonaktifkan |
| `SESI_USERNAME_DIUBAH` | Username diubah administrator |
| `SESI_BERAKHIR` atau kosong | Kedaluwarsa, akun dihapus, dan sebab lain |

Frontend menampilkan kalimat sesuai `code` di halaman masuk.

Penolakan menonaktifkan (`403`, berlaku untuk `PATCH /users/{id}/status` dan `PUT /users/{id}` dengan `aktif: false`; tidak ada field yang berubah):

- akun sendiri;
- akun `SUPER_ADMIN` oleh selain `SUPER_ADMIN`;
- pelaku selain `SUPER_ADMIN` dan `ADMIN_BMD`.

Server memeriksa peran target yang tersimpan, bukan yang dikirim di body.

## Perlindungan akun

Dijawab `403` tanpa ada data yang berubah:

- `PUT /users/{id}`, `PATCH /users/{id}`, `PATCH /users/{id}/status`, `POST /users/{id}/reset-password`, dan `DELETE /users/{id}` terhadap akun `SUPER_ADMIN` oleh selain `SUPER_ADMIN`, termasuk mengubah perannya atau mengaktifkannya kembali;
- `DELETE /users/{id}` terhadap akun sendiri, apa pun perannya.
- semua penulisan pada `/users` (`POST`, `PUT`, `PATCH`, `DELETE`) oleh selain `SUPER_ADMIN` dan `ADMIN_BMD`;
- `POST /users`, `PUT /users/{id}`, atau `PATCH /users/{id}` dengan `role: "SUPER_ADMIN"` oleh selain `SUPER_ADMIN`, termasuk menaikkan peran akun sendiri.

## Endpoint publik

Hanya pasangan berikut yang dilayani tanpa token. Semua permintaan lain tanpa token, termasuk ke alamat yang tidak ada, dijawab `401` dengan `code: "SESI_BERAKHIR"`.

| Method | Path |
|---|---|
| `GET` | `/health`, `/actuator/health`, `/meta`, `/setup/status` |
| `POST` | `/setup/verifikasi-kode`, `/setup` (keduanya dilindungi kode aktivasi) |
| `POST` | `/auth/login`, `/auth/refresh`, `/auth/logout` |

## Mutasi barang

| Metode | Path | Keterangan |
| --- | --- | --- |
| GET | `/mutasi` | Daftar mutasi. Peran terikat SKPD melihat mutasi yang SKPD-nya menjadi asal atau tujuan. |
| POST | `/mutasi` | `MutasiCreate`. `INTERNAL` langsung berlaku; `ANTAR_SKPD` berstatus `DIAJUKAN`. |
| PATCH | `/mutasi/{id}` | `{ aksi: VERIFIKASI \| SETUJUI \| TOLAK, catatan? }` |

Aturan yang wajib ditegakkan server:
- Semua aset satu dokumen berasal dari SKPD yang sama. Lokasi tujuan milik SKPD tujuan.
- `ANTAR_SKPD`: nomor BAST wajib; Admin BMD memverifikasi, Kepala SKPD penerima menyetujui; satu orang satu jenjang.
- Ditolak (409) bila aset sudah dihapus, hilang, sedang disewakan atau dipinjamkan (antar SKPD), atau masih dalam pengajuan reklasifikasi, penghapusan, atau mutasi lain.
- `PUT /assets/{id}` menolak (409) perubahan `skpdId`, `lokasiId`, dan `ruangan` yang sudah terisi.
- Mutasi antar SKPD mencatat `skpdTerkait` pada riwayat mutasi agar `/reports/mutations` memuatnya untuk kedua SKPD.

## Reklasifikasi: aturan tambahan

- Persetujuan memeriksa ulang kelayakan aset. Perubahan akumulasi penyusutan karena waktu tidak membatalkan pengajuan.
- Pindah kode barang menerapkan umur ekonomis kode tujuan mulai bulan persetujuan; pindah ke KIB A menghentikan penyusutan. Ditolak bila aset tidak disusutkan dan kode tujuan belum punya aturan umur.
- Tanggal dokumen sumber tidak boleh di masa depan.

## Dokumen laporan

`GET /reports/dokumen?jenis=&skpdId=&kib=&tahun=&tahunDari=&tahunSampai=&tahunPelaporan=&dari=&sampai=`
mengembalikan `LaporanDokumen` (lihat `src/lib/utils/laporan.ts`): filter, ringkasan, tabel, dan tanda tangan.
Jumlah serta total dihitung dari seluruh data; baris rincian dibatasi (mock: 2.000 per tabel) dan `note`
tabel menyebutkan bila ada baris yang tidak ditampilkan. Saat ini hanya mode mock yang memakai endpoint ini;
mode backend masih menyusun laporan di frontend dari endpoint daftar, maksimal 50.000 aset.

## Daftar Pengadaan, Pemanfaatan, dan Pemeliharaan

`GET /procurements`, `/utilizations`, `/maintenances` menerima tambahan query:

- `jenis`: metode pengadaan, bentuk pemanfaatan, atau jenis pekerjaan.
- `perhatian=true`: hanya dokumen lewat jadwal (pengadaan, pemeliharaan) atau berjalan dan berakhir dalam 90 hari (pemanfaatan).

`GET /{modul}/ringkasan` (query `q`, `jenis`) response `200`:

```json
{ "jumlah": 18, "perStatus": { "DRAFT": 2, "DIAJUKAN": 5 }, "nilai": 1250000000, "tambahan": 40, "perhatian": 3 }
```

| Modul | `nilai` | `tambahan` |
|---|---|---|
| Pengadaan | nilai kontrak, tanpa yang ditolak | rata-rata progres (%) paket berjalan |
| Pemanfaatan | nilai perjanjian berjalan | kontribusi tahunan perjanjian berjalan |
| Pemeliharaan | biaya, tanpa yang ditolak | biaya pekerjaan selesai |

## Dokumen aset

`Asset.dokumen[].jenis`: `BAST`, `SP2D`, `SERTIFIKAT`, `IMB`, `KONTRAK`, `FAKTUR`, `BPKB`, `STNK`, `BERITA_ACARA`, `FOTO`, `LAINNYA`. Nilai lain disimpan sebagai `LAINNYA`.

Formulir aset menerima PDF, JPG, dan PNG sampai 5 MB per berkas. Mock menerima isi berkas sebagai data URL pada `dokumen[].url` di `POST`/`PUT /assets`. Backend sebaiknya memakai unggahan multipart (`POST /assets/{id}/documents`), memeriksa ulang tipe dan ukuran, lalu mengembalikan URL berkas.

## Kosongkan database

`POST /settings/kosongkan-data`, hanya `SUPER_ADMIN` (`403` untuk peran lain), body `{ "konfirmasi": true }`, response `200` tanpa isi. Menghapus seluruh data, akun, dan pengaturan instansi; kodefikasi barang tetap ada. Setelahnya `GET /setup/status` mengembalikan `selesai: false`.

Backend sebaiknya juga meminta ulang password, membuat cadangan sebelum menghapus, dan mencatat pelaku di log yang tidak ikut terhapus.

## Membuat pengadaan dan pemanfaatan

Dokumen baru berstatus `DRAFT`. Hanya peran yang boleh mengajukan (Pengurus Barang, Penyimpan Barang, Admin BMD, Super Admin); peran SKPD hanya untuk SKPD sendiri. Nomor ditetapkan server.

| Method | Path | Body | Catatan |
|---|---|---|---|
| `GET` | `/procurements/rkbmd-tersedia` | | RKBMD jenis `PENGADAAN` berstatus `DISETUJUI`/`SELESAI` yang `sisa`-nya masih ada |
| `POST` | `/procurements` | `{ rkbmdId, paket, metode, penyedia, jumlah, nilaiKontrak, mulai, selesai }` | `400` bila `jumlah` melebihi sisa; `penyedia` wajib kecuali `SWAKELOLA` |
| `POST` | `/utilizations` | `{ asetId, bentuk, mitra, nilai, kontribusiTahunan?, periodeMulai, periodeSelesai }` | `409` bila barang sudah dihapus, sedang dimanfaatkan, dalam pemeliharaan, atau sudah ada pada perjanjian lain yang belum berakhir |

`sisa` = jumlah usulan dikurangi jumlah seluruh paket dari usulan itu yang tidak ditolak.

## Tampilan halaman login

| Metode | Path | Akses |
| --- | --- | --- |
| GET | `/settings/login` | Tanpa token |
| PUT | `/settings/login` | SUPER_ADMIN, ADMIN_BMD |

Isi: `{ logo, latar, judul, deskripsi }`. `logo` dan `latar` berupa data URL PNG, JPG, atau WEBP, atau `null`. Batas: logo 512 KB, latar 1,5 MB (browser memperkecilnya lebih dulu), judul 120 karakter, deskripsi 300 karakter. Teks kosong berarti memakai bawaan. Mengosongkan database ikut mengembalikan tampilan bawaan.

## Nominal

Semua nilai uang disimpan dengan dua angka di belakang koma (tipe `numeric(18,2)`), dan dikirim sebagai angka JSON dengan titik desimal. Antarmuka menampilkannya dengan koma desimal. CSV juga memakai koma desimal.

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

Bagian tambahan di akhir dokumen: [Tutup Buku](#tutup-buku-tahunan-per-skpd) dan [Reklasifikasi](#reklasifikasi-bmd).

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
  "kodeRegister": "1.3.1.1.3.1.02.01.DIN.0001",
  "nibar": "NIBAR-20210000",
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

---

## 6. Perencanaan (RKBMD)

### Model `RkbmdItem`

```json
{
  "id": "rk-001",
  "nomor": "RKBMD/DPUPR/022/2026",
  "tahunAnggaran": 2026,
  "skpdNama": "Dinas Pekerjaan Umum dan Penataan Ruang",
  "namaBarang": "Saluran Irigasi",
  "kib": "F",
  "jenis": "PEMELIHARAAN",
  "jumlah": 23,
  "satuan": "Buah",
  "estimasiBiaya": 7360000000,
  "sumberDana": "APBD",
  "prioritas": "RENDAH",
  "status": "DIVERIFIKASI",
  "diajukanOleh": "Administrator BMD",
  "diajukanPada": "2026-10-02T08:00:00Z",
  "catatan": null
}
```

`jenis`: `BARU` | `PENGGANTIAN` | `PEMELIHARAAN` | `PEMANFAATAN`
`prioritas`: `TINGGI` | `SEDANG` | `RENDAH`
`status`: `DRAFT` | `DIAJUKAN` | `DIVERIFIKASI` | `DISETUJUI` | `DITOLAK` | `SELESAI`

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

---

## 11. Penatausahaan

### `GET /inventory/rooms`

Query `page`, `size`, `sort`, `q` → `Page<RoomInventory>`.

```json
{
  "id": "room-001",
  "skpdNama": "Dinas Lingkungan Hidup",
  "ruangan": "Ruang Rapat 213",
  "penanggungJawab": "Budi Santoso, S.E.",
  "jumlahItem": 78,
  "nilai": 829335000,
  "terakhirOpname": "2026-09-28T00:00:00Z",
  "status": "LENGKAP"
}
```

`status`: `LENGKAP` | `BELUM_LENGKAP` | `SELISIH`

### `GET /inventory/opname`

Query `page`, `size`, `sort`, `q` → `Page<OpnameSession>`.

```json
{
  "id": "opn-001",
  "periode": "Semester II 2026",
  "skpdNama": "Dinas Kesehatan",
  "totalAset": 82,
  "sudahDicek": 74,
  "ditemukan": 71,
  "tidakDitemukan": 3,
  "selisihNilai": -4250000,
  "status": "BERJALAN",
  "deadline": "2026-12-15T00:00:00Z"
}
```

`status`: `BERJALAN` | `SELESAI`

---

## 12. Master Data

Penambahan data master diizinkan untuk `ADMIN_BMD` dan `SUPER_ADMIN`. Backend wajib memeriksa otorisasi pada setiap endpoint `POST`; penyembunyian tombol di frontend bukan pengganti kontrol akses server.

### `GET /master/skpd`

Query `size` (frontend memakai `size=200`) → `Page<Skpd>`.

```json
{
  "id": "skpd-dinkes",
  "kode": "1.01.02",
  "nama": "Dinas Kesehatan",
  "singkatan": "DINKES",
  "kepala": "dr. Siti Aminah, M.Kes.",
  "pengurusBarang": "Dedi Kurniawan, S.Kom.",
  "jumlahAset": 32,
  "nilaiAset": 41200000000,
  "aktif": true
}
```

### `POST /master/skpd`

Body wajib: `kode`, `nama`, `singkatan`, `kepala`, dan `pengurusBarang`. Response `201`: `Skpd` yang dibuat. Backend mengisi `id`, `jumlahAset` (awal `0`), `nilaiAset` (awal `0`), dan `aktif` (awal `true`). Kode harus unik.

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

Body wajib: `nama`, `alamat`, `skpdNama`, dan `jenis`; `luas` dan `koordinat` opsional. `koordinat`, jika dikirim, harus memuat latitude dan longitude yang valid. Response `201`: `Location` yang dibuat.

### `GET /master/funding-sources`

Response `200`: `FundingSource[]` (tanpa paginasi).

```json
[
  {
    "id": "fs-1",
    "kode": "APBD",
    "nama": "APBD Kabupaten Sejahtera",
    "tahun": 2026,
    "pagu": 450000000000,
    "realisasi": 312000000000
  }
]
```

### `POST /master/funding-sources`

Body wajib: `kode`, `nama`, `tahun`, `pagu`, dan `realisasi`. Response `201`: `FundingSource` yang dibuat. Kombinasi kode dan tahun harus unik.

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

## Tutup Buku Tahunan (per SKPD)

| Endpoint | Fungsi |
| --- | --- |
| `GET /tutup-buku` | Pengajuan yang masih berjalan (`DIAJUKAN`, `DIVERIFIKASI`) |
| `GET /tutup-buku/posisi?skpdId=` | `TutupBukuPosisi`: tahun yang harus ditutup, ringkasan nilai, saldo awal, riwayat |
| `POST /tutup-buku` | `{ skpdId, tahun, catatan? }` mengajukan |
| `PATCH /tutup-buku/{id}` | `{ aksi: VERIFIKASI | SETUJUI | TOLAK, catatan? }` |

Aturan yang wajib ditegakkan backend (lihat `src/lib/tutup-buku.ts`):

- Jenjang: AJUKAN (PENGURUS_BARANG SKPD terkait), VERIFIKASI (ADMIN_BMD), SETUJUI (KEPALA_SKPD terkait).
  SUPER_ADMIN boleh menggantikan, tetapi satu pengguna hanya boleh mengisi satu jenjang.
- `TOLAK` wajib disertai `catatan`.
- Verifikasi dan persetujuan ditolak (`409`) bila jumlah aset atau total nilai perolehan berubah sejak diajukan.
- Setelah `SETUJUI`: status `SELESAI`, `saldoAwal = { tahun: tahun + 1, nilai: total nilai perolehan, jumlahAset }`.
  Aset `DIHAPUSKAN`/`DIMUSNAHKAN` tidak dihitung.
- Periode sampai tahun yang ditutup terkunci: tambah, hapus, serta ubah nilai, tanggal perolehan,
  atau SKPD aset pada periode itu ditolak (`409`).
- `ringkasan.perKib[].kib` bernilai `A` sampai `G`, `LAIN` (Aset Lainnya), atau `SEJARAH` (Aset
  Bersejarah). Pemisahan ini hanya pada rincian; total, saldo awal, dan syarat persetujuan tidak berubah.
- Respons harus dalam satu transaksi database.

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

- Jenjang dan larangan satu pengguna mengisi dua jenjang sama dengan tutup buku. `TOLAK` wajib `catatan`.
- Aset tetap berarti KIB A sampai F. Aset `DIHAPUSKAN`, `DIMUSNAHKAN`, atau bersejarah tidak dapat diajukan.
  Aset di Aset Lainnya hanya dapat `KEMBALI` bila sebelumnya hilang.
- Dokumen sumber wajib lengkap. Satu aset hanya boleh punya satu pengajuan berjalan (`409`).
- Pengajuan, verifikasi, dan persetujuan ditolak (`409`) bila buku tahun transaksi sudah ditutup.
  Verifikasi dan persetujuan ditolak bila data aset berubah sejak diajukan.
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
3. `nilaiPerolehan += biaya` (juga ke `komponenNilai.lainnya`), `umurEkonomis` dan `masaManfaatSisa`
   bertambah. Tanah dan aset tanpa masa manfaat hanya bertambah nilainya. Aset bersejarah tidak berubah.
4. Isi `nilaiTambahan` dan `umurTambahan` pada pekerjaan, catat mutasi `PEMELIHARAAN`.

Bila periode perolehan aset sudah tutup buku, aksi ditolak `409` dan status alur kerja tidak berubah.

---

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

Body: `kodeAktivasi`, `superAdmin`, `adminBmd` (boleh `null`), `instansi`, `pejabat`, `tahunAnggaran`, `komptabilitas` (`ambangNilai`, `aturan`, `pemeliharaanMatriks`). Akun: `nama`, `nip`, `email`, `username`, `password`.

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

---

## Impor referensi dan data kantor SKPD

Hanya `SUPER_ADMIN` dan `ADMIN_BMD` (`403` selain itu).

`Skpd` bertambah `alamat` dan `telepon` (boleh kosong). Kop dokumen tingkat SKPD memakai nilai ini; bila kosong dipakai alamat dan telepon daerah.

### `PUT /master/skpd/{id}`

Body: `kepala`, `pengurusBarang`, `alamat`, `telepon`. Response `200`: `Skpd`.

### `POST /master/skpd/import`, `/master/locations/import`, `/master/funding-sources/import`

Body `{ "baris": [ { "<kolom>": "<teks>" } ] }`. CSV dibaca di frontend; server memvalidasi ulang. Semua baris diterima atau seluruhnya ditolak (`400`). Maksimal 2000 baris.

| Sumber | Wajib | Pilihan | Kunci pembaruan |
|---|---|---|---|
| SKPD | `kode`, `nama`, `singkatan` | `kepala`, `pengurus_barang`, `alamat`, `telepon` | `kode` |
| Lokasi | `nama`, `skpd` (nama SKPD terdaftar), `jenis` | `alamat`, `luas` | `skpd` + `nama` |
| Sumber dana | `kode`, `nama`, `tahun`, `pagu` | `realisasi` | `kode` + `tahun` |

Kolom pilihan yang kosong tidak menimpa data lama. Nama SKPD tidak boleh berubah lewat impor. Response `200`: `{ "ditambahkan": 2, "diperbarui": 1 }`.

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

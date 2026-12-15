# SIMBMD — Frontend

Aplikasi web **Sistem Informasi Manajemen Barang Milik Daerah (SIMBMD)** untuk pengelolaan
aset daerah sesuai **Permendagri No. 47 Tahun 2021** tentang Tata Cara Pengelolaan Barang
Milik Daerah.

Antarmuka dibangun dengan **Svelte 5 + Vite 8 + TypeScript** tanpa pustaka UI, router,
maupun chart pihak ketiga — semuanya ditulis sendiri agar ringan dan cepat. Aplikasi siap
dihubungkan ke backend **Spring Boot 4** melalui REST API, dan dapat dijalankan **tanpa
backend** menggunakan mode demo (mock in-memory).

---

## Daftar Isi

- [Fitur](#fitur)
- [Teknologi](#teknologi)
- [Menjalankan Aplikasi](#menjalankan-aplikasi)
- [Akun Demo](#akun-demo)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Menghubungkan ke Backend Spring Boot 4](#menghubungkan-ke-backend-spring-boot-4)
- [Kontrak API](#kontrak-api)
- [Struktur Proyek](#struktur-proyek)
- [Perintah NPM](#perintah-npm)
- [Deployment](#deployment)
- [Pemetaan Modul ke Permendagri 47/2021](#pemetaan-modul-ke-permendagri-472021)

---

## Fitur

| Modul | Cakupan |
| --- | --- |
| **Dashboard** | Ringkasan total aset & nilai, komposisi per KIB, tren perolehan, nilai per SKPD, peringatan tindak lanjut, aktivitas terbaru, progres penatausahaan |
| **Data Aset** | Daftar aset dengan pencarian, filter KIB/SKPD/kondisi/status, pengurutan, paginasi, pilih massal, hapus massal, ekspor CSV |
| **Detail Aset** | Identitas, pengguna & lokasi, perolehan, nilai buku, proyeksi penyusutan garis lurus, riwayat mutasi, dokumen |
| **Tambah/Ubah Aset** | Formulir tervalidasi dengan relasi SKPD → lokasi, kodefikasi KIB, dan pemetaan error per field |
| **Perencanaan (RKBMD)** | Daftar usulan, filter status, tambah usulan, persetujuan |
| **Pengadaan** | Paket pengadaan, metode, nilai kontrak, progres, status |
| **Pemanfaatan** | Sewa, pinjam pakai, KSP, BOT, KSPI beserta periode dan peringatan berakhir |
| **Pemeliharaan** | Pemeliharaan berkala, perbaikan, rehabilitasi, biaya, jadwal, status |
| **Penghapusan** | Usulan penghapusan (penjualan, tukar menukar, hibah, pemusnahan) dan persetujuan |
| **Penatausahaan** | Kartu Inventaris Ruangan (KIR) dan sesi opname fisik |
| **Master Data** | Referensi SKPD, lokasi, sumber dana, dan kodefikasi KIB; penambahan SKPD/lokasi/sumber dana untuk Admin BMD dan Super Admin |
| **Pengguna & Peran** | Daftar pengguna, peran, status aktif/nonaktif |
| **Pengaturan** | Status koneksi backend, uji `/health`, contoh konfigurasi Spring Boot, daftar endpoint, tema, reset sesi |

Fitur lintas aplikasi:

- **Mode demo** — seluruh endpoint dilayani mock in-memory (148 aset contoh, data modul lengkap).
- **Tema terang/gelap** — preferensi disimpan di perangkat.
- **Router hash** — tidak memerlukan konfigurasi rewrite di server statis.
- **Autentikasi JWT** — Bearer token, refresh otomatis sekali saat 401, guard rute.
- **Pencarian global** dan **notifikasi** di topbar.
- **Responsif** dan mendukung `prefers-reduced-motion` serta navigasi keyboard.
- **Ekspor CSV** data aset (UTF-8 + BOM agar terbaca benar di Excel).

---

## Teknologi

| Bagian | Pilihan |
| --- | --- |
| Framework | [Svelte 5](https://svelte.dev) (runes: `$state`, `$derived`, `$effect`, `$props`) |
| Build tool | [Vite 8](https://vite.dev) |
| Bahasa | TypeScript 6 (strict) |
| Styling | CSS murni dengan design token (`src/app.css`), tanpa framework CSS |
| Ikon | SVG inline (`src/lib/components/icons.ts`) |
| Grafik | SVG buatan sendiri (`DonutChart`, `BarChart`) |
| Router | Hash router kustom (`src/lib/router.svelte.ts`) |
| HTTP | `fetch` + `AbortController` (`src/lib/api/http.ts`) |
| Pemeriksaan tipe | `svelte-check` + `tsc` |

Hasil build produksi saat ini: **± 52 KB JS (gzip)** dan **± 8 KB CSS (gzip)**.

---

## Menjalankan Aplikasi

### Prasyarat

- **Node.js 20.19+** atau **22.12+** (persyaratan Vite 8)
- npm 10+

### Langkah

```bash
# 1. Masuk ke folder proyek
cd simbmd-frontend

# 2. Pasang dependensi
npm install

# 3. Jalankan server development
npm run dev
```

Buka <http://localhost:5173>. Aplikasi langsung berjalan dalam **mode demo** dengan data contoh.

### Build produksi

```bash
npm run build      # hasil di folder dist/
npm run preview    # pratinjau hasil build di http://localhost:4173
```

> `npm run build` memakai `.env.production` yang menetapkan `VITE_USE_MOCK=false`.
> Agar pratinjau tetap memakai data demo, jalankan
> `npm run build -- --mode development` lalu `npm run preview`.

### Pemeriksaan tipe dan tes

```bash
npm run check
npm test
```

---

## Demo di GitHub Pages

<https://sebian29.github.io/simbmd-frontend/> berjalan dengan data contoh (`.env.pages`), tanpa backend. Semua
perubahan hilang saat halaman dimuat ulang. Setiap push ke `main` menerbitkan ulang lewat
`.github/workflows/pages.yml`.

## Akun Demo

Mode demo menyediakan akun berikut (password mengikuti kolom terakhir):

| Username | Password | Peran |
| --- | --- | --- |
| `admin` | `admin123` | Super Admin |
| `kabid.aset` | `admin123` | Admin BMD |
| `pengurus` | `pengurus123` | Pengurus Barang |
| `sri.wahyuni` | `pengurus123` | Pengurus Barang |
| `dedi.k` | `pengurus123` | Penyimpan Barang |
| `kepala.dpupr` | `kepala123` | Kepala SKPD |
| `auditor` | `auditor123` | Auditor / Inspektorat |
| `operator` | `operator123` | Viewer |

Tombol **Isi** pada kartu akun demo di halaman login akan mengisi kredensial secara otomatis.

> Data demo disimpan di memori browser dan **kembali ke kondisi awal setiap halaman dimuat ulang**.
> Gunakan **Pengaturan → Reset sesi & preferensi** untuk membersihkan sesi dan tema.

---

## Konfigurasi Environment

Semua variabel harus berawalan `VITE_` agar terbaca di browser. Salin `.env.example`
menjadi `.env.local` untuk menimpa nilai bawaan:

```bash
cp .env.example .env.local
```

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `VITE_APP_NAME` | `SIMBMD` | Nama pendek aplikasi |
| `VITE_APP_LONG_NAME` | `Sistem Informasi Manajemen Barang Milik Daerah` | Nama lengkap |
| `VITE_APP_INSTANSI` | `Pemerintah Daerah` | Nama instansi pada kop/UI |
| `VITE_APP_TAHUN_ANGGARAN` | `2026` | Tahun anggaran aktif |
| `VITE_API_BASE_URL` | *(kosong)* | Base URL backend tanpa trailing slash. Kosong = same-origin / proxy Vite |
| `VITE_PROXY_TARGET` | `http://localhost:8080` | Target proxy dev untuk `/api` |
| `VITE_API_PREFIX` | `/api/v1` | Prefix seluruh endpoint REST |
| `VITE_REQUEST_TIMEOUT` | `20000` | Timeout request (ms) |
| `VITE_AUTH_MODE` | `jwt` | `jwt` (Bearer) atau `session` (cookie + CSRF) |
| `VITE_WITH_CREDENTIALS` | `false` | Kirim cookie lintas origin (`credentials: include`) |
| `VITE_RESPONSE_ENVELOPE` | `auto` | `auto` \| `data` \| `none` — cara membuka pembungkus `{ "data": ... }` |
| `VITE_EXTRA_HEADERS` | *(kosong)* | Header tambahan, format `Key:Value,Key2:Value2` |
| `VITE_USE_MOCK` | `true` (dev) | `true` = data mock, `false` = backend asli |
| `VITE_MOCK_DELAY` | `280` | Simulasi latensi mock (ms) |
| `VITE_DEV_PORT` | `5173` | Port server dev |
| `VITE_BUILD_SOURCEMAP` | `false` | Aktifkan sourcemap produksi |

Catatan:

- `.env.development` aktif saat `npm run dev` (mock **true**).
- `.env.production` dipakai saat `npm run build` (mock **false**).
- `.env.local` selalu menimpa keduanya dan **tidak** ikut ter-commit.

---

## Menghubungkan ke Backend Spring Boot 4

### 1. Aktifkan mode API

Di `.env.local`:

```dotenv
VITE_USE_MOCK=false

# Development: biarkan kosong agar memakai proxy Vite (tanpa CORS)
VITE_API_BASE_URL=
VITE_PROXY_TARGET=http://localhost:8080
VITE_API_PREFIX=/api/v1
```

Jalankan ulang `npm run dev` (Vite hanya membaca env saat start).

### 2. Development tanpa CORS

Vite meneruskan setiap request `/api/*` ke `VITE_PROXY_TARGET`, sehingga browser melihat
origin yang sama dan backend **tidak perlu** konfigurasi CORS saat development.

### 3. Produksi

Dua pilihan:

1. **Reverse proxy same-origin (disarankan).** Sajikan `dist/` dan teruskan `/api` ke
   Spring Boot melalui nginx/Apache. Tidak ada CORS, cookie aman.
2. **Beda origin.** Isi `VITE_API_BASE_URL=https://api.domain.go.id` dan aktifkan CORS di
   backend untuk origin frontend.

### 4. Konfigurasi backend yang disarankan

`application.yml`:

```yaml
spring:
  application:
    name: simbmd-api
  datasource:
    url: jdbc:postgresql://localhost:5432/simbmd
    username: simbmd
    password: ${DB_PASSWORD}
  jpa:
    hibernate:
      ddl-auto: validate
    open-in-view: false
  jackson:
    default-property-inclusion: non_null
    serialization:
      write-dates-as-timestamps: false
  data:
    web:
      pageable:
        default-page-size: 10
        max-page-size: 100
        serialization-mode: paged-model   # { content, page: { ... } }

server:
  port: 8080
```

CORS (hanya bila beda origin):

```java
@Configuration
class WebConfig implements WebMvcConfigurer {
  @Override
  public void addCorsMappings(CorsRegistry registry) {
    registry.addMapping("/api/**")
        .allowedOrigins("http://localhost:5173", "https://simbmd.domain.go.id")
        .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
        .allowedHeaders("*")
        .exposedHeaders("Location")
        .maxAge(3600);
  }
}
```

Keamanan JWT (Spring Security 7 / Boot 4):

```java
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
  return http
      .csrf(csrf -> csrf.disable())
      .cors(Customizer.withDefaults())
      .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
      .authorizeHttpRequests(auth -> auth
          .requestMatchers("/api/v1/auth/login", "/api/v1/auth/refresh", "/actuator/health").permitAll()
          .requestMatchers(HttpMethod.GET, "/api/v1/**").hasAnyAuthority("SCOPE_bmd.read", "ROLE_ADMIN_BMD")
          .anyRequest().authenticated())
      .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
      .build();
}
```

### 5. Format error

Backend cukup mengembalikan **Problem Details (RFC 9457)** — sudah otomatis di Spring Boot 4:

```json
{
  "type": "about:blank",
  "title": "Data tidak valid",
  "status": 400,
  "detail": "Nilai perolehan harus lebih dari 0",
  "instance": "/api/v1/assets",
  "errors": [
    { "field": "nilaiPerolehan", "defaultMessage": "harus lebih dari 0" }
  ]
}
```

Frontend memetakan `errors[].field` → pesan di bawah input yang bersangkutan, dan
`detail`/`title` → toast. Untuk menghasilkan array `errors`, tambahkan
`@RestControllerAdvice` yang meng-override `handleMethodArgumentNotValid`.

### 6. Konvensi data

| Aspek | Konvensi |
| --- | --- |
| Penamaan JSON | `camelCase` |
| Tanggal/waktu | ISO-8601 string (`2026-11-28T10:15:30Z`) |
| Enum | `UPPER_SNAKE_CASE` (mis. `RUSAK_RINGAN`, `DALAM_PEMELIHARAAN`) |
| Paginasi | `?page=0&size=10&sort=updatedAt,desc` → `{ content, page: { page, size, totalElements, totalPages } }` |
| Otorisasi | Header `Authorization: Bearer <accessToken>` |

Frontend juga menerima bentuk paginasi Spring `Page` klasik, HAL `_embedded`, dan
`{ items, total, page, size }` berkat normalisasi di `src/lib/api/pagination.ts`.

---

## Kontrak API

Dokumentasi lengkap (contoh request/response per endpoint, enum, filter, dan bentuk error)
ada di **[`docs/API-CONTRACT.md`](docs/API-CONTRACT.md)**.

Ringkasan endpoint yang dipanggil frontend (relatif terhadap `VITE_API_PREFIX`, default `/api/v1`):

| Metode | Path | Keterangan |
| --- | --- | --- |
| `POST` | `/auth/login` | Autentikasi → access & refresh token |
| `POST` | `/auth/refresh` | Perbarui access token |
| `POST` | `/auth/logout` | Akhiri sesi |
| `GET` | `/auth/me` | Profil pengguna aktif |
| `GET` | `/dashboard/summary` | Agregat dashboard |
| `GET` | `/assets` | Daftar aset (paginasi + filter) |
| `GET` | `/assets/{id}` | Detail aset |
| `POST` | `/assets` | Tambah aset |
| `PUT` | `/assets/{id}` | Ubah aset |
| `DELETE` | `/assets/{id}` | Hapus aset |
| `GET` | `/assets/{id}/mutations` | Riwayat mutasi aset |
| `POST` | `/assets/{id}/documents` | Unggah dokumen (multipart) |
| `GET` | `/rkbmds` | Daftar usulan RKBMD |
| `POST` | `/rkbmds` | Buat usulan RKBMD |
| `PATCH` | `/rkbmds/{id}/status` | Ubah status usulan |
| `GET` | `/procurements` | Daftar pengadaan |
| `GET` | `/utilizations` | Daftar pemanfaatan |
| `GET` | `/maintenances` | Daftar pemeliharaan |
| `GET` | `/disposals` | Daftar penghapusan |
| `PATCH` | `/disposals/{id}/status` | Ubah status penghapusan |
| `GET` | `/inventory/rooms` | Kartu Inventaris Ruangan |
| `GET` | `/inventory/opname` | Sesi opname fisik |
| `GET` | `/master/skpd` | Referensi SKPD |
| `GET` | `/master/locations` | Referensi lokasi |
| `GET` | `/master/funding-sources` | Referensi sumber dana |
| `GET` | `/master/kib` | Kodefikasi KIB + jumlah aset |
| `GET` | `/users` | Daftar pengguna |
| `PATCH` | `/users/{id}/status` | Aktif/nonaktifkan pengguna |
| `GET` | `/health` | Health check untuk halaman Pengaturan |

Filter daftar aset: `q`, `kib`, `skpdId`, `kondisi`, `status`, `tahun`, `page`, `size`, `sort`.

---

## Struktur Proyek

```
simbmd-frontend/
├─ public/
│  └─ favicon.svg
├─ docs/
│  └─ API-CONTRACT.md          # kontrak API rinci + contoh JSON
├─ src/
│  ├─ app.css                  # design system (token, layout, komponen, tema)
│  ├─ App.svelte               # shell aplikasi, sidebar, topbar, tabel rute, guard
│  ├─ main.ts
│  ├─ lib/
│  │  ├─ api/
│  │  │  ├─ http.ts            # fetch wrapper, timeout, refresh-on-401, envelope
│  │  │  ├─ index.ts           # permukaan API terketik (api.assets, api.planning, …)
│  │  │  ├─ errors.ts          # Problem Details → ApiError + fieldErrors
│  │  │  └─ pagination.ts      # normalisasi berbagai bentuk paginasi
│  │  ├─ components/           # DataTable, Modal, Pagination, StatCard, chart, badge, …
│  │  ├─ mock/
│  │  │  ├─ db.ts              # data demo deterministik (148 aset + modul lain)
│  │  │  └─ handlers.ts        # router mock + simulasi latensi
│  │  ├─ stores/               # auth, toast, theme (Svelte 5 runes)
│  │  ├─ utils/                # format angka/tanggal, pager, unduh CSV
│  │  ├─ config.ts             # pembacaan env + konstanta
│  │  ├─ nav.ts                # struktur menu sidebar
│  │  ├─ router.svelte.ts      # hash router + query string
│  │  └─ types.ts              # model domain & label
│  └─ routes/
│     ├─ Login.svelte
│     ├─ Dashboard.svelte
│     ├─ NotFound.svelte
│     ├─ assets/               # AssetList, AssetDetail, AssetForm
│     ├─ planning/             # RKBMD
│     ├─ procurement/
│     ├─ utilization/
│     ├─ maintenance/
│     ├─ disposal/
│     ├─ administration/       # KIR & opname
│     ├─ master/
│     ├─ users/
│     └─ settings/
├─ .env.example
├─ .env.development
├─ .env.production
├─ vite.config.ts              # alias $lib/$routes, proxy /api, chunking
└─ tsconfig.app.json
```

Rute aplikasi (hash):

```
#/                     Dashboard
#/aset                 Data Aset
#/aset/baru            Tambah Aset
#/aset/:id             Detail Aset
#/aset/:id/ubah        Ubah Aset
#/perencanaan          RKBMD
#/pengadaan            Pengadaan
#/pemanfaatan          Pemanfaatan
#/pemeliharaan         Pemeliharaan
#/penghapusan          Penghapusan
#/penatausahaan        KIR & Opname
#/master               Master Data
#/pengguna             Pengguna & Peran
#/pengaturan           Pengaturan
#/login                Login
```

---

## Perintah NPM

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server development dengan HMR |
| `npm run build` | Build produksi ke `dist/` |
| `npm run preview` | Sajikan hasil build secara lokal |
| `npm run check` | `svelte-check` + TypeScript untuk seluruh proyek |

---

## Deployment

Karena router memakai **hash** (`#/...`), aplikasi dapat disajikan sebagai berkas statis
tanpa aturan rewrite. Cukup unggah isi `dist/` ke hosting statis (nginx, Apache, Netlify,
Vercel, object storage, dsb.).

Contoh nginx (same-origin + proxy API):

```nginx
server {
    listen 80;
    server_name simbmd.domain.go.id;
    root /var/www/simbmd;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> Jika memilih beda origin, set `VITE_API_BASE_URL` **saat build** dan pastikan CORS
> backend mengizinkan origin frontend.

---

## Pemetaan Modul ke Permendagri 47/2021

| Tahapan pengelolaan BMD | Modul aplikasi |
| --- | --- |
| Perencanaan kebutuhan | **Perencanaan (RKBMD)** |
| Pengadaan | **Pengadaan** |
| Penggunaan | **Data Aset**, **Detail Aset**, status penggunaan |
| Pemanfaatan | **Pemanfaatan** (sewa, pinjam pakai, KSP, BOT, KSPI) |
| Pemeliharaan | **Pemeliharaan** |
| Penghapusan | **Penghapusan & Pemusnahan** |
| Penatausahaan (pembukuan, inventarisasi, pelaporan) | **Penatausahaan** (KIR, opname), **Data Aset**, KIB |
| Pembinaan, pengawasan, pengendalian | **Pengguna & Peran**, **Pengaturan**, jejak audit |

Kodefikasi golongan barang mengikuti Lampiran I:

| KIB | Kode | Golongan |
| --- | --- | --- |
| A | 1.3.1 | Tanah |
| B | 1.3.2 | Peralatan dan Mesin |
| C | 1.3.3 | Gedung dan Bangunan |
| D | 1.3.4 | Jalan, Jaringan, dan Irigasi |
| E | 1.3.5 | Aset Tetap Lainnya |
| F | 1.3.6 | Konstruksi Dalam Pengerjaan |

---

## Catatan Pengembangan

- Seluruh komponen memakai sintaks **Svelte 5** (`onclick`, `$props()`, `{@render}`,
  snippet) — bukan sintaks Svelte 4 (`on:click`, slot).
- State lintas komponen memakai kelas dengan runes di `src/lib/stores/*.svelte.ts`.
- Tidak ada dependensi runtime selain Svelte; ikon, chart, tabel, modal, dan router
  ditulis sendiri agar bundel tetap kecil.
- Untuk menambah halaman: buat komponen di `src/routes/`, daftarkan di tabel rute
  `src/App.svelte`, dan tambahkan menu di `src/lib/nav.ts`.
- Untuk menambah endpoint: tambahkan metode di `src/lib/api/index.ts`, lalu (opsional)
  handler padanannya di `src/lib/mock/handlers.ts` agar mode demo tetap berfungsi.

# API Flow Runner

Single-page API testing automation tool berbasis React + Vite.

Aplikasi ini dibuat untuk menjalankan skenario API **berurutan per step** (misalnya login -> ambil profile -> update data), dengan runtime context tanpa database.

## Fitur Utama

- Step-by-step API flow runner (sequential).
- Visual builder untuk:
  - Headers
  - Body
  - Assertions
  - Save Variables
- Runtime context antar step (`{{variableName}}`).
- Auto capture variable dari response (contoh token, userId).
- Auto inject `Authorization: Bearer <token>` untuk step berikutnya.
- Drag & drop reorder step.
- Step collapse/expand.
- Execution history.
- Dev Proxy mode untuk bantu issue CORS saat development.
- Semua state disimpan di `localStorage` (tanpa database).

## Instalasi & Menjalankan

```bash
npm install
npm run dev
```

Build production:

```bash
npm run build
npm run preview
```

## Cara Pakai Cepat

1. Isi `Base URL` API.
2. Isi `Base Variables (JSON)` untuk variable awal, contoh:

```json
{
  "email": "user@mail.com",
  "password": "secret123"
}
```

3. Buat step login (POST `/auth/login`).
4. Di body step login, pakai variable: `{{email}}`, `{{password}}`.
5. Jalankan step login sampai `PASS`.
6. Tambah step berikutnya (misalnya profile).
7. Step berikutnya otomatis bisa pakai token dari runtime context.

## Runtime Variable & Referensi

- Penulisan variable di input: `{{token}}`
- Save variable pakai source path, contoh:
  - `body.token`
  - `body.user.id`
  - `headers.authorization`
  - `status`

Contoh save map:

- `token` <- `body.token`
- `userId` <- `body.user.id`

## Auto Bearer Auth

Jika toggle **Auto Bearer Auth** aktif:

- App akan mencari token dari runtime vars (`authToken`, `token`, `accessToken`).
- Jika header `Authorization` belum diisi manual, app akan otomatis menambahkan:

`Authorization: Bearer <token>`

Jika Anda sudah isi `Authorization` sendiri di Headers Builder, nilai manual tidak akan ditimpa.

## Auto Capture Session Data

Setelah response diterima, app akan mencoba menangkap field umum secara otomatis, seperti:

- `body.token`
- `body.access_token`
- `body.accessToken`
- `headers.authorization`
- `body.user.id`

Lalu disimpan ke runtime context (contoh `authToken`, `token`, `accessToken`, `userId`).

## Assertions

Operator assertion yang tersedia:

- `eq`, `neq`
- `exists`, `not_exists`
- `contains`
- `gt`, `gte`, `lt`, `lte`
- `match` (regex)

Contoh:

- `status` `eq` `200`
- `body.user.id` `exists`
- `body.message` `contains` `success`

## Troubleshooting

### Response body berisi HTML Vite (`/@vite/client`)

Artinya request menuju frontend dev server, bukan API.

Periksa:

- `Base URL` harus host API yang benar.
- Path endpoint tidak salah.

### `Failed to fetch`

Biasanya karena CORS, HTTPS, DNS, atau network policy.

Coba:

- Aktifkan `Use Dev Proxy` saat `npm run dev`.
- Pastikan API bisa diakses dari browser mesin yang sama.

## Penyimpanan Data

Aplikasi menyimpan konfigurasi di browser `localStorage`:

- Base URL
- Base variables
- Steps
- Runtime history
- Toggle settings (proxy, auto auth)

Gunakan tombol **Reset Session** untuk reset status flow/runtime.

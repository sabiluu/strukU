<div align="center">

# strukU

**Aplikasi kasir Android offline untuk toko komputer, software, dan jasa service.**

Cetak struk ke printer thermal Bluetooth · Diskon grosir otomatis · Lisensi software · Order service

[![CI](https://github.com/sabiluu/strukU/actions/workflows/ci.yml/badge.svg)](https://github.com/sabiluu/strukU/actions/workflows/ci.yml)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

</div>

> [!NOTE]
> Proyek ini sedang dalam pengembangan aktif. Lihat [Roadmap](#roadmap) untuk status tiap tahap.

## Latar Belakang

Toko kecil yang menjual perangkat keras, software buatan sendiri, dan jasa service sering mencatat transaksi secara manual. Diskon grosir dihitung di kepala, struk tidak konsisten, dan data garansi atau lisensi tersebar di buku catatan.

strukU dirancang untuk berjalan **sepenuhnya offline di satu HP Android**, tanpa komputer, dengan target transaksi 3 item selesai **di bawah 30 detik**.

## Fitur

| Modul                       | Kemampuan                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| 🛒 **Kasir**                | Barang, software, dan jasa dalam satu struk; total dan diskon dihitung otomatis             |
| 🏷️ **Diskon grosir**        | Aturan bertingkat per produk (persen, potongan per item, harga grosir) dengan periode aktif |
| 💳 **Pembayaran**           | Tunai dengan kembalian, transfer/QRIS manual, DP dan pelunasan                              |
| 🔢 **Nomor seri & garansi** | Dicatat per unit, bisa dicari kapan saja                                                    |
| 🔑 **Lisensi software**     | Stok kunci, paket sekali bayar/langganan, pengingat masa aktif                              |
| 🔧 **Service**              | Tanda terima, status pengerjaan, kabar via WhatsApp, tagihan dikurangi DP                   |
| 🧾 **Struk**                | Cetak ESC/POS via Bluetooth (58/80 mm) dan struk digital (PNG/PDF)                          |
| 📊 **Laporan**              | Omzet harian/bulanan, produk terlaris, riwayat transaksi                                    |
| 💾 **Cadangan**             | Ekspor/impor data terenkripsi                                                               |

Spesifikasi lengkap ada di [Product Requirements Document](docs/PRD.md).

## Tech Stack

| Lapisan        | Teknologi                                                   |
| -------------- | ----------------------------------------------------------- |
| Aplikasi       | [Expo](https://expo.dev) (React Native) + TypeScript strict |
| Navigasi       | Expo Router (Stack + Tabs)                                  |
| Database lokal | `expo-sqlite` (WAL mode, migrasi transaksional)             |
| Keamanan       | `expo-crypto` (SHA-256 salted PIN) + `expo-secure-store`    |
| Logika bisnis  | TypeScript murni di `src/domain` — tanpa ketergantungan UI  |
| Kualitas       | ESLint, Prettier, Jest                                      |
| CI             | GitHub Actions (lint, format, typecheck, test)              |

## Arsitektur

```text
src/
├── app/          # Layar & navigasi (Expo Router)
├── components/   # Komponen UI bersama (PinGate, Button)
├── db/           # Skema SQLite, migrasi, repository, penyimpanan PIN
├── domain/       # Aturan bisnis murni: uang, diskon, keranjang, garansi, struk
│   └── __tests__/
├── state/        # State keranjang aktif (CartContext)
└── theme/        # Token warna, spasi, dan ukuran sentuh
docs/
└── PRD.md        # Kebutuhan produk
```

Prinsip utama:

- **Uang selalu bilangan bulat rupiah** — tidak ada floating point untuk nominal.
- **Logika bisnis terpisah dari UI** — mesin diskon dan perhitungan total adalah fungsi murni yang diuji dengan tabel contoh dari PRD.
- **Snapshot transaksi** — harga dan diskon disalin saat transaksi disimpan, sehingga riwayat tidak berubah ketika produk atau aturan diubah.

## Menjalankan Proyek

**Prasyarat:** Node.js 24 (lihat `.nvmrc`).

```bash
git clone https://github.com/sabiluu/strukU.git
cd strukU
npm install
npm start
```

| Perintah            | Fungsi                         |
| ------------------- | ------------------------------ |
| `npm start`         | Menjalankan dev server Expo    |
| `npm test`          | Menjalankan unit test          |
| `npm run lint`      | Memeriksa kode dengan ESLint   |
| `npm run typecheck` | Memeriksa tipe TypeScript      |
| `npm run format`    | Merapikan kode dengan Prettier |

> [!IMPORTANT]
> Fitur Bluetooth printer memerlukan **development build** (tidak bisa di Expo Go).

## Roadmap

- [x] **M0** — PRD, setup proyek, CI, mesin diskon & keranjang teruji
- [ ] **M0** — Uji cetak ESC/POS ke printer thermal asli
- [x] **M1** — PIN owner, pengaturan toko & printer, produk & stok masuk
- [x] **M2** — Kasir, pembayaran, nomor seri & garansi, struk 58/80 mm, riwayat & void
- [x] **M3** — Menu diskon grosir bertingkat dengan simulasi langsung
- [x] **M4** — Lisensi software, impor kunci, paket langganan & pengingat H-7/H-1
- [x] **M5** — Service (tanda terima `SRV-…`, riwayat status, WA, tagihan dikurangi DP)
- [x] **M6** — Laporan omzet harian/bulanan, produk terlaris & cadangan terenkripsi AES-256
- [ ] **M7** — Uji coba di toko & rilis APK v1.0

## Lisensi

[MIT](LICENSE) © 2026 Sabilu Rosyada

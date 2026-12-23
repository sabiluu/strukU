# PRD — strukU: Aplikasi Kasir Android Offline

| | |
| --- | --- |
| **Versi dokumen** | 2.0 (revisi dari Draf 1) |
| **Tanggal** | 23 Desember 2026 |
| **Status** | Disetujui untuk pengerjaan |
| **Platform** | Android (HP), offline-first |

---

## 1. Ringkasan

strukU adalah aplikasi kasir Android untuk toko kecil yang menjual **komputer, aksesori, sparepart, software buatan sendiri**, dan menerima **jasa service**. Aplikasi berjalan sepenuhnya **offline** di satu HP, mencetak struk ke **printer thermal Bluetooth (ESC/POS)**, mengirim **struk digital** lewat WhatsApp, menghitung **diskon grosir** otomatis, dan mengelola **lisensi software** serta **order service**.

## 2. Masalah dan Tujuan

**Masalah:** pencatatan penjualan dan service masih manual, diskon grosir dihitung manual (rawan salah), struk tidak konsisten, dan data lisensi/garansi sulit dilacak.

**Tujuan versi 1:**

| ID | Tujuan | Ukuran berhasil |
| --- | --- | --- |
| G1 | Transaksi cepat | Transaksi 3 item (produk sudah ada) selesai < 30 detik dari layar kasir sampai struk tercetak |
| G2 | Perhitungan selalu benar | 100% test otomatis mesin diskon & total lulus; 0 selisih saat uji coba di toko |
| G3 | Owner mandiri | Owner bisa membuat/mengubah aturan diskon tanpa bantuan dalam < 2 menit |
| G4 | Data aman | Cadangan dapat dipulihkan utuh di HP lain |

## 3. Pengguna

| Peran | Versi 1 | Keterangan |
| --- | --- | --- |
| Owner | ✅ | Satu pengguna, akses semua fitur, aplikasi dikunci PIN |
| Kasir | ❌ (nanti) | Akun terpisah dengan hak terbatas, jika aplikasi dipakai/dijual ke orang lain |

**Perangkat acuan:** Samsung Galaxy A13 (Android 12+, RAM 4 GB). Semua target performa diukur di perangkat ini.

## 4. Ruang Lingkup

### 4.1 Termasuk versi 1

| ID | Modul | Ringkasan |
| --- | --- | --- |
| F1 | Keamanan & Pengaturan | PIN, profil toko, pengaturan printer |
| F2 | Produk & Stok | Barang, software, jasa; kategori; stok barang |
| F3 | Transaksi (Kasir) | Keranjang campuran, diskon otomatis, simpan |
| F4 | Pembayaran | Tunai + kembalian, transfer/QRIS manual, DP & pelunasan |
| F5 | Diskon Grosir | Aturan bertingkat per produk |
| F6 | Nomor Seri & Garansi | Dicatat per unit barang yang terjual |
| F7 | Lisensi Software | Stok kunci, paket sekali bayar/langganan, pengingat |
| F8 | Service | Tanda terima, status, tagihan dikurangi DP |
| F9 | Struk Cetak | Cetak otomatis, cetak ulang, tanda terima service |
| F10 | Struk Digital | Gambar/PDF via WhatsApp atau menu bagikan |
| F11 | Riwayat & Laporan | Riwayat, omzet, terlaris, cari nomor seri |
| F12 | Cadangan & Pulihkan | Ekspor/impor data |

### 4.2 Di luar versi 1

Banyak cabang · sinkronisasi antar perangkat / cloud · QRIS otomatis · scan barcode · program member · pencatatan utang/piutang · aktivasi lisensi otomatis · multi-user · retur sebagian · laporan laba (HPP) · pajak (PPN).

---

## 5. Kebutuhan Fungsional

Format: setiap kebutuhan punya **kriteria penerimaan (KP)** yang bisa diuji.

### F1 — Keamanan & Pengaturan

- **F1.1** Aplikasi meminta PIN 6 digit saat dibuka dan setelah 5 menit tidak aktif di background.
  - KP: 5× salah PIN → jeda 30 detik.
- **F1.2** Profil toko: nama, alamat, nomor WA, logo (opsional), catatan kaki struk.
- **F1.3** Pengaturan printer: pilih printer Bluetooth yang sudah di-pair, lebar kertas (58/80 mm), tombol **Tes Cetak**.

### F2 — Produk & Stok

| Field | Barang | Software | Jasa |
| --- | :-: | :-: | :-: |
| Nama, kategori, harga jual | ✅ | ✅ | ✅ |
| Stok | ✅ | ❌ | ❌ |
| Wajib nomor seri (ya/tidak) | ✅ | ❌ | ❌ |
| Lama garansi (hari/bulan, boleh 0) | ✅ | ❌ | ❌ |
| Versi, paket lisensi, masa dukungan | ❌ | ✅ | ❌ |
| Aktif/nonaktif (arsip) | ✅ | ✅ | ✅ |

- **F2.1** Produk tidak dihapus permanen jika sudah pernah terjual — hanya diarsipkan.
- **F2.2** Stok masuk dicatat lewat menu **Stok Masuk** (jumlah, tanggal, catatan).
- **F2.3** Penjualan barang mengurangi stok. Jika stok tidak cukup, aplikasi menolak dan menawarkan koreksi stok.
- **F2.4** Pencarian produk instan (nama/kategori) dan daftar **Produk Favorit** di layar kasir untuk mengejar target G1.

### F3 — Transaksi (Kasir)

- **F3.1** Satu transaksi boleh berisi barang, software, dan jasa sekaligus.
- **F3.2** Setiap perubahan jumlah langsung menghitung ulang diskon dan total.
- **F3.3** Harga, nama produk, dan diskon **disalin (snapshot)** ke baris transaksi saat disimpan. Perubahan produk/aturan diskon tidak mengubah transaksi lama.
- **F3.4** Nomor transaksi berurutan per hari: `TRX-YYYYMMDD-NNN` (contoh `TRX-20261223-001`). Service: `SRV-YYYYMMDD-NNN`.
- **F3.5** **Batalkan transaksi** (void) oleh owner dengan alasan wajib. Transaksi tidak dihapus, statusnya menjadi *Dibatalkan*, stok dikembalikan, dan tidak dihitung di laporan.
- **F3.6** Diskon manual per transaksi (opsional, nominal rupiah) dengan catatan alasan.

### F4 — Pembayaran

- **F4.1** Metode: Tunai, Transfer, QRIS (dua terakhir dicatat manual, tanpa integrasi).
- **F4.2** Satu transaksi boleh punya **beberapa pembayaran** (contoh: DP tunai, pelunasan transfer).
- **F4.3** Tunai: input uang diterima → kembalian otomatis; tombol cepat nominal (Uang pas, 50rb, 100rb).
- **F4.4** Status transaksi: *Lunas* atau *Belum Lunas* (hanya untuk service/DP).

### F5 — Diskon Grosir

Owner membuat aturan di menu **Diskon**:

| Field | Keterangan |
| --- | --- |
| Produk | Satu produk per aturan |
| Minimal beli | Bilangan bulat ≥ 2 |
| Jenis potongan | Persen (%) · Potongan Rp per item · Harga grosir per item |
| Nilai | Sesuai jenis |
| Periode | Tanggal mulai & selesai (opsional) |
| Status | Aktif / nonaktif |

**Aturan bisnis:**

1. **Minimal beli** bersifat inklusif: "minimal 6" berlaku mulai 6 item.
2. Potongan berlaku untuk **semua item** produk itu di transaksi, bukan hanya kelebihannya.
3. Jika beberapa aturan aktif terpenuhi, dipakai aturan dengan **minimal beli tertinggi** (tingkat tertinggi). Jika minimal belinya sama, dipakai yang **paling menguntungkan pembeli**. Aturan tidak dijumlahkan.
4. Jumlah dihitung per produk dalam satu transaksi (baris produk yang sama digabung).
5. Harga setelah diskon tidak boleh negatif atau di atas harga normal (divalidasi saat menyimpan aturan).
6. **Pembulatan:** semua uang disimpan sebagai **bilangan bulat rupiah**. Potongan persen dihitung per baris: `potongan = round(harga × jumlah × persen / 100)` dengan pembulatan setengah ke atas.

**Contoh uji:**

| Harga | Aturan | Jumlah | Total |
| --- | --- | --- | --- |
| Rp10.000 | min 6, 10% | 5 | Rp50.000 |
| Rp10.000 | min 6, 10% | 6 | Rp54.000 |
| Rp10.000 | min 6 → 10%; min 12 → 15% | 12 | Rp102.000 |
| Rp10.000 | min 6, potong Rp1.500/item | 6 | Rp51.000 |
| Rp10.000 | min 6, harga grosir Rp8.500 | 6 | Rp51.000 |
| Rp9.999 | min 3, 10% | 3 | Rp26.997 (potongan 2.999,7 → 3.000) |

### F6 — Nomor Seri & Garansi

- **F6.1** Untuk barang bertanda *wajib nomor seri*, kasir mengisi satu nomor seri **per unit** sebelum bisa menyimpan transaksi.
- **F6.2** Garansi berakhir = tanggal transaksi + lama garansi produk (snapshot).
- **F6.3** Pencarian nomor seri menampilkan transaksi, pembeli (jika ada), dan status garansi (aktif/habis).

### F7 — Lisensi Software

- **F7.1** Paket per software: nama paket, tipe (*sekali bayar* / *langganan*), durasi (untuk langganan: bulan/tahun), harga.
- **F7.2** Owner mengimpor daftar kunci lisensi (ketik atau tempel banyak baris). Kunci duplikat ditolak.
- **F7.3** Penjualan software yang **lunas** mengambil satu kunci yang belum terpakai secara otomatis. Jika kunci habis, kasir diberi peringatan dan transaksi tetap bisa disimpan dengan status lisensi *Menunggu Kunci*.
- **F7.4** Data yang dicatat: pembeli, nomor WA, kunci, paket, tanggal mulai & berakhir.
- **F7.5** Kunci **tidak dicetak** di struk kertas, hanya dikirim lewat struk digital.
- **F7.6** Pengingat langganan: notifikasi lokal **H-7 dan H-1** sebelum berakhir, plus daftar *Akan Berakhir* di beranda.
- **F7.7** Perpanjangan = transaksi baru yang memperpanjang tanggal berakhir lisensi yang sama (kunci tetap).
- **F7.8** Jika transaksi dibatalkan, kunci yang **belum dikirim** kembali ke stok; kunci yang **sudah dikirim** ditandai *Dicabut* dan tidak dipakai lagi.

> Pemeriksaan kunci dan penguncian saat langganan habis dilakukan di dalam software yang dijual, bukan di aplikasi kasir.

### F8 — Service

**Status:** `Diterima → Dikerjakan → Selesai → Diambil`, dan `Dibatalkan` dari status mana pun sebelum *Diambil*.

- **F8.1** Penerimaan: nama & WA pelanggan, jenis perangkat, keluhan (teks bebas), kelengkapan (pilihan cepat + teks), perkiraan biaya, DP (opsional).
- **F8.2** Cetak **tanda terima service** berisi nomor `SRV-…`, data di atas, dan syarat singkat.
- **F8.3** Setiap perubahan status tercatat dengan waktu (riwayat status).
- **F8.4** Saat *Selesai*: tombol **Kabari via WhatsApp** membuka chat dengan template pesan.
- **F8.5** Saat *Diambil*: kasir menambahkan biaya jasa dan sparepart (sparepart mengurangi stok) → menjadi transaksi, otomatis dikurangi DP.
- **F8.6** Jika *Dibatalkan* dan ada DP: owner memilih *DP dikembalikan* atau *DP ditahan* (biaya cek), tercatat di laporan.

### F9 — Struk Cetak

- **F9.1** Struk tercetak otomatis setelah transaksi disimpan; tombol **Cetak Ulang** di riwayat.
- **F9.2** Isi: profil toko, nomor transaksi, tanggal & jam, item (jumlah × harga, potongan), nomor seri & garansi, subtotal, total potongan, total, pembayaran, kembalian/sisa tagihan, catatan kaki.
- **F9.3** Jika printer gagal: transaksi **tetap tersimpan**, muncul peringatan dengan tombol *Coba Lagi*.
- **F9.4** Tata letak mendukung 58 mm (32 karakter) dan 80 mm (48 karakter).

### F10 — Struk Digital

- **F10.1** Buat struk sebagai **gambar (PNG)** atau **PDF** dengan isi yang sama + kunci lisensi (jika lunas).
- **F10.2** Kirim via **menu bagikan Android** (WhatsApp, dll.).
- **F10.3** Tombol **Kirim ke WhatsApp** membuka chat ke nomor pembeli (`wa.me`) berisi ringkasan teks; file gambar/PDF dilampirkan lewat menu bagikan.

> Catatan teknis: WhatsApp tidak menyediakan cara resmi melampirkan file langsung ke nomor tertentu tanpa API bisnis. Pendekatan di atas adalah jalur resmi yang andal.

### F11 — Riwayat & Laporan

- **F11.1** Riwayat transaksi dengan filter tanggal, status, metode bayar; pencarian nomor transaksi/nama pembeli.
- **F11.2** Omzet harian & bulanan, dipisah **penjualan** vs **service**, dan per metode bayar.
- **F11.3** Produk terlaris (jumlah & nilai) per periode.
- **F11.4** Pencarian nomor seri (lihat F6.3).
- **F11.5** Transaksi dibatalkan tidak dihitung dalam omzet.

### F12 — Cadangan & Pulihkan

- **F12.1** Ekspor seluruh data ke satu file `.strukU-backup` lalu disimpan/dibagikan (Google Drive, WA ke diri sendiri, dll.).
- **F12.2** Pulihkan dari file cadangan dengan konfirmasi (data saat ini akan ditimpa).
- **F12.3** File cadangan **dienkripsi** dengan PIN/kata sandi karena berisi data pelanggan dan kunci lisensi.
- **F12.4** Pengingat cadangan jika belum dicadangkan selama 7 hari.

---

## 6. Alur Utama

```mermaid
flowchart LR
    A[Pilih produk & jumlah] --> B[Diskon & total dihitung otomatis]
    B --> C{Barang bernomor seri?}
    C -- Ya --> D[Isi nomor seri per unit]
    C -- Tidak --> E[Input pembayaran]
    D --> E
    E --> F[Simpan transaksi]
    F --> G[Cetak struk otomatis]
    G -- Gagal --> H[Peringatan + Coba Lagi]
    F --> I[Opsional: kirim struk digital]
```

```mermaid
stateDiagram-v2
    [*] --> Diterima
    Diterima --> Dikerjakan
    Dikerjakan --> Selesai
    Selesai --> Diambil
    Diambil --> [*]
    Diterima --> Dibatalkan
    Dikerjakan --> Dibatalkan
    Selesai --> Dibatalkan
```

---

## 7. Kebutuhan Non-Fungsional

| Kategori | Kebutuhan |
| --- | --- |
| Offline | Semua fitur berjalan tanpa internet (kecuali membuka WhatsApp) |
| Performa | Buka aplikasi < 3 dtk; cari produk < 200 ms dengan 2.000 produk; simpan transaksi < 500 ms |
| Keandalan | Penyimpanan transaksi bersifat atomik (semua atau tidak sama sekali); tidak ada data hilang jika aplikasi tertutup paksa |
| Keamanan | PIN di-hash; kunci lisensi & cadangan dienkripsi |
| Kegunaan | Tombol minimal 48 dp, font besar, bahasa Indonesia sederhana, mode portrait |
| Kompatibilitas | Android 8.0+ (API 26), printer ESC/POS 58/80 mm |
| Kualitas kode | Logika bisnis (diskon, total, lisensi) terpisah dari UI dan diuji otomatis |

---

## 8. Model Data (Ringkas)

```mermaid
erDiagram
    PRODUCT ||--o{ DISCOUNT_RULE : has
    PRODUCT ||--o{ STOCK_MOVEMENT : has
    PRODUCT ||--o{ LICENSE_PLAN : has
    LICENSE_PLAN ||--o{ LICENSE_KEY : has
    TRANSACTION ||--|{ TRANSACTION_ITEM : contains
    TRANSACTION ||--o{ PAYMENT : has
    TRANSACTION_ITEM ||--o{ SERIAL_UNIT : records
    TRANSACTION_ITEM ||--o| LICENSE_KEY : assigns
    SERVICE_ORDER ||--o{ SERVICE_STATUS_LOG : logs
    SERVICE_ORDER ||--o| TRANSACTION : billed_as
    CUSTOMER ||--o{ TRANSACTION : makes
    CUSTOMER ||--o{ SERVICE_ORDER : requests
```

---

## 9. Tahapan Pengerjaan

| Tahap | Isi | Hasil |
| --- | --- | --- |
| M0 | Setup proyek, CI, struktur, **spike cetak ESC/POS** ke printer asli | Tes cetak berhasil (risiko terbesar) |
| M1 | Pengaturan, PIN, produk & stok | Bisa kelola produk |
| M2 | Kasir, pembayaran, nomor seri & garansi, struk cetak | Bisa jualan end-to-end |
| M3 | Mesin diskon grosir + menu Diskon | Diskon otomatis teruji |
| M4 | Lisensi software + pengingat | Jual software lengkap |
| M5 | Service | Alur service lengkap |
| M6 | Struk digital, riwayat, laporan, cadangan | Fitur v1 lengkap |
| M7 | Uji coba di toko, perbaikan, rilis APK v1.0 | Rilis |

## 10. Risiko

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Printer tidak kompatibel / koneksi BT tidak stabil | Tinggi | Spike di M0 dengan printer asli; reconnect otomatis; fallback cetak ulang |
| Data hilang karena HP rusak | Tinggi | Cadangan terenkripsi + pengingat mingguan |
| Salah hitung diskon | Tinggi | Mesin diskon murni + unit test berbasis tabel contoh |
| HP spesifikasi menengah lambat | Sedang | Database lokal ber-indeks, uji performa di Galaxy A13 |

## 11. Keputusan Terselesaikan

| # | Pertanyaan | Keputusan |
| --- | --- | --- |
| 1 | Stok boleh minus? | **Tidak.** Penjualan ditolak jika stok kurang; owner bisa koreksi stok langsung dari peringatan. |
| 2 | Harga modal & laporan laba di v1? | **Tidak.** Masuk versi berikutnya. |
| 3 | Simpan data pelanggan? | **Ya, opsional** (nama + WA), bisa dipilih ulang di kasir, service, dan lisensi. |
| 4 | Model printer | **Menyusul.** Kandidat uji M0: printer **HPRT** yang ada di rumah (perlu cek model & dukungan ESC/POS). |
| 5 | Format nomor transaksi | `TRX-YYYYMMDD-NNN` dan `SRV-YYYYMMDD-NNN`. |

## 12. Keputusan Bawaan

- Printer thermal 58 mm, Bluetooth, ESC/POS (80 mm didukung lewat pengaturan).
- Jenis perangkat & keluhan service diketik bebas; DP opsional.
- Paket langganan software (nama, durasi, harga) diatur owner.
- Mata uang Rupiah tanpa desimal; tanpa PPN.

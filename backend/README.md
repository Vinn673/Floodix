# Backend Floodix

Catatan untuk Zaza. Frontend memilih foto dan lokasi secara manual, lalu otomatis meminta segmentasi **DINOv2 M4 + PyTorch**. Flask menerbitkan pin setelah pengguna mengklik **Tandai genangan**. Dashboard mengambil laporan baru setiap 5 detik selama peta terbuka.

## Urutan integrasi

1. Jalankan `python predict.py --model m4 --cek` dengan paket Jerome. Setelah cocok dengan hasil referensi, sambungkan `FloodPredictor` ke `POST /api/predict`. Sertakan `analysis_id` bersama hasil segmentasi agar frontend bisa menerbitkan pin dari analisis itu.
2. Implementasikan `POST /api/reports` untuk menerbitkan pin, `GET /api/reports` untuk daftar pin, dan rute media agar pengawas bisa membuka foto serta overlay dari perangkat lain.
3. Jalankan frontend dengan `VITE_USE_DEMO=false`. Uji satu laporan dari HP dan buka peta di laptop. Pastikan pin serta overlay tampil pada pembaruan berikutnya, tanpa refresh manual.

Alur simulasi sudah diuji di browser. Uji DINOv2 dan sinkronisasi lintas perangkat menunggu API Flask. Pencarian Jakarta dari indeks lokal bisa dipakai pada tes pertama. Tambahkan proxy geocoding bila perlu cakupan alamat yang lebih luas.

Pencarian wilayah, jalan, dan tempat di Jakarta bisa memakai [indeks OpenStreetMap di frontend](../src/data/README.md) tanpa endpoint baru. Saat memilih wilayah atau nama jalan, pengguna tetap mengetuk titik kejadian secara spesifik di peta.

Untuk pencarian online dengan cakupan alamat yang lebih luas, tambahkan endpoint Flask `GET /api/geocode?q=...`. Teruskan `q`, `lat`, `lon`, `countrycode`, dan `limit` yang dikirim React ke geocoder yang kompatibel dengan [Photon](https://github.com/komoot/photon/blob/master/docs/api-v1.md). Batasi panjang `q` hingga 160 karakter dan jumlah hasil hingga enam. Kembalikan GeoJSON `FeatureCollection` dengan `geometry.coordinates` berurutan `[longitude, latitude]`, serta `properties` yang berisi nama, jenis tempat, dan alamat yang tersedia. Simpan API key di environment Flask jika provider memerlukannya. Kembalikan `503` jika provider tidak tersedia supaya frontend bisa memakai indeks lokal.

Untuk mengaktifkan proxy saat build, set `VITE_GEOCODER_URL=/api/geocode`. Kontrak `POST /api/predict`, `POST /api/reports`, dan `GET /api/reports` tetap sama. Pembaruan pin lintas perangkat berjalan melalui API laporan, terpisah dari pencarian alamat.

## Siapkan dan cek model Jerome

Ambil paket dari [folder backend Jerome](https://drive.google.com/drive/folders/1Y42ndCJhpYYiucYgKmEAsX-nUZIxTbWG). Pertahankan letak `model/` dan `contoh/` relatif terhadap `predict.py`, karena kode paket membaca berkas dari lokasi tersebut.

```text
backend/
  predict.py
  requirements.txt
  app_spec.json
  model/
    dinov2_small_config.json
    dinov2-s_frozen_f2_p100_s42_best.pt
  contoh/
    input/
    expected_m4/
```

`app_spec.json` menunjuk checkpoint M4 yang sudah dilatih. Paket juga punya M2 sebagai cadangan melalui `app_spec_m2.json` dan `model_cadangan/`. Pakai M4 untuk demo utama.

Dari folder `backend` di CMD, pasang dependensi paket sesuai panduan Jerome, lalu jalankan pengecekan referensi:

```cmd
python predict.py --model m4 --cek
```

Pastikan hasilnya menampilkan `SEMUA OK` sebelum mengetes lewat Flask. Skrip membandingkan persentase genangan dan penanda kondisi gelap dengan hasil referensi di `contoh/expected_m4/`, serta menampilkan tingkat kecocokan mask.

## Kontrak API

`POST /api/predict` menerima `multipart/form-data` dengan satu field `photo`. Terima JPEG, PNG, dan WebP yang bisa didekode, maksimal 10 MB (10.000.000 byte). Validasi format dari isi file.

Respons `200 OK` berisi empat field berikut.

| Field | Bentuk |
| --- | --- |
| `overlay_data_url` | Gabungkan `out["mask"]` dengan foto asli, kodekan sebagai PNG, lalu kirim sebagai string dengan awalan `data:image/png;base64,`. |
| `flood_percentage` | Ambil dari `out["flood_percent"]`. Nilainya sudah berupa angka 0–100 dan piksel padding sudah dikecualikan. |
| `is_low_light` | Ambil dari `out["is_dark"]` sebagai boolean. |
| `analysis_id` | ID string untuk hasil analisis yang disimpan sementara oleh backend. Frontend mengirim ID ini saat pengguna menandai genangan. |

Gunakan respons error JSON yang konsisten, misalnya `{"detail":"Foto tidak bisa dibaca."}`. Pakai `413` untuk foto terlalu besar, `415` untuk format di luar yang didukung, `422` kalau field `photo` hilang atau file rusak, dan `503` jika model belum siap atau inferensi gagal.

### Simpan laporan dan tampilkan pin

- `POST /api/reports` menerima JSON `{"analysis_id":"analysis-123","latitude":-6.20201,"longitude":106.78113}`. Validasi koordinat numerik pada rentang −90 sampai 90 dan −180 sampai 180. Ambil foto, mask, dan persentase dari hasil analisis di server. Tolak hasil tanpa piksel genangan (`flood_percentage` bernilai 0) dan laporkan `404` bila ID analisis tidak ditemukan atau sudah kedaluwarsa.
- Kembalikan `201` dengan objek laporan di bawah. Untuk permintaan ulang dengan ID analisis yang sama, kembalikan laporan yang sudah terbit agar percobaan ulang tidak membuat pin duplikat.
- `GET /api/reports` mengembalikan `200` dengan array objek laporan yang sudah diterbitkan, terbaru lebih dulu, atau `[]` kalau belum ada. Frontend memanggil endpoint saat peta dibuka dan mengulanginya tiap 5 detik. Gunakan `Cache-Control: no-store` untuk daftar laporan.

```json
{
  "id": "report-123",
  "latitude": -6.20201,
  "longitude": 106.78113,
  "flood_percentage": 35.2,
  "photo_url": "/api/media/report-123/photo.jpg",
  "overlay_url": "/api/media/report-123/overlay.png"
}
```

Sajikan kedua URL media sebagai gambar dari Flask. Simpan laporan dan file yang sudah diterbitkan di penyimpanan persisten, misalnya SQLite dan folder media pada volume yang sama. Analisis sementara yang belum diterbitkan bisa dibersihkan setelah kedaluwarsa. Untuk demo publik, gunakan foto uji yang boleh dibagikan.

## Inferensi DINOv2

1. Buat satu `FloodPredictor()` dari `predict.py` saat proses Flask mulai. Secara default, class itu membaca `app_spec.json` dan memilih CPU atau CUDA sesuai lingkungan.
2. Dekode unggahan menjadi gambar RGB, lalu panggil `out = predictor.predict(img_rgb, with_attention=False)`. Konversikan BGR ke RGB kalau dekode fotonya memakai OpenCV. `FloodPredictor` sudah menangani resize, letterbox, normalisasi, ambang mask 0,5, pelepasan padding, dan pengembalian mask ke ukuran foto asli.
3. Beri warna pada piksel yang mask-nya `True` untuk membuat overlay. Simpan sementara foto dan hasil analisis agar dapat diambil memakai `analysis_id` saat pengguna menerbitkan laporan. Kembalikan empat field sesuai kontrak API.

## Sambungkan frontend

- **Mode demo** merupakan default. React membuat overlay contoh dan menyimpan pin hanya di tab yang sedang dibuka. Pin simulasi hilang setelah reload.
- **Mode API lokal** menggunakan `VITE_USE_DEMO=false`. Dengan Flask di `http://127.0.0.1:8000`, Vite meneruskan request `/api` ke Flask.
- **Build untuk demo akhir** menggunakan `VITE_USE_DEMO=false` saat menjalankan `npm.cmd run build`. Atur Flask untuk menyajikan `dist/index.html` di `/` serta semua isi `dist/assets/` di `/assets/`, termasuk indeks lokasi `.json` yang dimuat saat pertama kali dicari. React memanggil API dari URL Flask yang sama.

Dengan Flask sudah berjalan di port `8000`, jalankan frontend dari **root repo** di CMD:

```cmd
set "VITE_USE_DEMO=false"
npm run dev
```

Untuk cek integrasi, pilih foto referensi dan lokasi, lalu pastikan analisis otomatis menghasilkan persentase yang cocok dengan `--cek`. Klik **Tandai genangan** dan buka peta dari perangkat lain di URL Flask yang sama. Pin seharusnya muncul pada siklus pembaruan berikutnya. Cek juga bahwa 0% tidak membuat pin, unggahan rusak menghasilkan pesan error, dan laporan yang sama tidak terbit dua kali.

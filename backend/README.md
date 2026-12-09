# Backend Floodix

Catatan untuk Zaza. Backend **Python + Flask** menerima satu foto, menjalankan segmentasi dengan **DINOv2 M4 + PyTorch**, lalu mengembalikan overlay ke React. Tab **Peta demo** memakai titik contoh yang dikelola frontend.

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

Respons `200 OK` berisi tiga field berikut.

| Field | Bentuk |
| --- | --- |
| `overlay_data_url` | Gabungkan `out["mask"]` dengan foto asli, kodekan sebagai PNG, lalu kirim sebagai string dengan awalan `data:image/png;base64,`. |
| `flood_percentage` | Ambil dari `out["flood_percent"]`. Nilainya sudah berupa angka 0–100 dan piksel padding sudah dikecualikan. |
| `is_low_light` | Ambil dari `out["is_dark"]` sebagai boolean. |

Gunakan respons error JSON yang konsisten, misalnya `{"detail":"Foto tidak bisa dibaca."}`. Pakai `413` untuk foto terlalu besar, `415` untuk format di luar yang didukung, `422` kalau field `photo` hilang atau file rusak, dan `503` jika model belum siap atau inferensi gagal.

## Inferensi DINOv2

1. Buat satu `FloodPredictor()` dari `predict.py` saat proses Flask mulai. Secara default, class itu membaca `app_spec.json` dan memilih CPU atau CUDA sesuai lingkungan.
2. Dekode unggahan menjadi gambar RGB, lalu panggil `out = predictor.predict(img_rgb, with_attention=False)`. Konversikan BGR ke RGB kalau dekode fotonya memakai OpenCV. `FloodPredictor` sudah menangani resize, letterbox, normalisasi, ambang mask 0,5, pelepasan padding, dan pengembalian mask ke ukuran foto asli.
3. Beri warna pada piksel yang mask-nya `True` untuk membuat overlay. Kembalikan PNG dan kedua nilai lain sesuai kontrak API. Frontend menerima foto asli dari unggahan pengguna.

## Sambungkan frontend

- **Mode demo** merupakan default. React membuat overlay contoh di browser dan memberi label **Simulasi**.
- **Mode API lokal** menggunakan `VITE_USE_DEMO=false`. Dengan Flask di `http://127.0.0.1:8000`, Vite meneruskan request `/api` ke Flask.
- **Build untuk demo akhir** menggunakan `VITE_USE_DEMO=false` saat menjalankan `npm.cmd run build`. Atur Flask untuk menyajikan `dist/index.html` di `/` serta `dist/assets/` di `/assets/`. React memanggil `/api/predict` di URL Flask yang sama.

Dengan Flask sudah berjalan di port `8000`, jalankan frontend dari **root repo** di CMD:

```cmd
set "VITE_USE_DEMO=false"
npm run dev
```

Untuk cek integrasi, analisis satu foto referensi di browser dan cocokkan persentasenya dengan hasil `--cek`. Pastikan overlay mengikuti mask pada foto dan label simulasi hilang dari halaman analisis. Coba juga unggahan rusak dan pastikan UI menampilkan pesan error. Ulangi alur dari URL Flask setelah build produksi.

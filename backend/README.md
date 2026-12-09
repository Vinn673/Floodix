# Backend Floodix

Floodix memakai **Python, Flask, PyTorch, dan checkpoint DINOv2 M4**. Alur demo terdiri dari unggah satu foto, segmentasi, dan tampilan hasil. Peta hanya menampilkan pin contoh yang ada di frontend. Request analisis cukup membawa foto dan tidak perlu menyimpan laporan atau hasil ke database.

## Kontrak API

`POST /api/predict` menerima `multipart/form-data` dengan satu field `photo`. Terima JPEG, PNG, dan WebP yang bisa didekode, maksimal 10 MB (10.000.000 byte). Validasi format dari isi file.

Respons `200 OK` berisi tiga field berikut.

| Field | Bentuk |
| --- | --- |
| `overlay_data_url` | String `data:image/png;base64,...` berisi PNG foto yang sudah diberi warna mask. |
| `flood_percentage` | Angka 0–100. Hitung `100 × jumlah piksel genangan / jumlah piksel valid` tanpa memasukkan padding. |
| `is_low_light` | Boolean berdasarkan ambang kecerahan di konfigurasi eksperimen. |

Gunakan respons error JSON yang konsisten, misalnya `{"detail":"Foto tidak bisa dibaca."}`. Pakai `413` untuk foto terlalu besar, `415` untuk format di luar yang didukung, `422` kalau field `photo` hilang atau file rusak, dan `503` jika model belum siap atau inferensi gagal.

## Inferensi DINOv2

1. Muat backbone DINOv2 dan checkpoint decoder M4 sekali saat proses Flask mulai. Gunakan `results/app/app_spec.json` untuk mengikuti konfigurasi preprocessing eksperimen.
2. Terapkan resize, padding dan normalisasi sesuai konfigurasi. Gunakan sigmoid dan ambang 0,5 untuk membuat mask. Lepas padding lalu kembalikan mask ke ukuran foto asli untuk overlay.
3. Kodekan overlay langsung sebagai PNG di respons JSON. Untuk video demo, gunakan foto contoh yang berizin dan aman ditampilkan.

## Sambungkan frontend

- **Mode demo** merupakan default. React membuat overlay contoh di browser dan memberi label **Simulasi**.
- **Mode API lokal** menggunakan `VITE_USE_DEMO=false`. Dengan Flask di `http://127.0.0.1:8000`, Vite meneruskan request `/api` ke Flask.
- **Build untuk demo akhir** menggunakan `VITE_USE_DEMO=false` saat menjalankan `npm.cmd run build`. Atur Flask untuk menyajikan `dist/index.html` di `/` serta `dist/assets/` di `/assets/`. React memanggil `/api/predict` di URL Flask yang sama.

Contoh PowerShell untuk menguji hasil model dari Vite.

```powershell
$env:VITE_USE_DEMO = 'false'
npm.cmd run dev
```

Untuk cek integrasi, analisis foto dari browser Flask dan pastikan overlay serta persentase tampil tanpa label simulasi. Coba juga unggahan rusak dan cek UI menampilkan pesan error.

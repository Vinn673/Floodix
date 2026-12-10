# Floodix Backend API

Floodix memakai **FastAPI dan PyTorch** untuk menjalankan segmentasi genangan dengan checkpoint **DINOv2 M4**. Detail model dan preprocessing ada di [README_model.md](README_model.md).

## Jalankan backend lokal

Dari folder `backend`, pasang dependensi dan cek hasil checkpoint terhadap foto referensi.

```cmd
python -m pip install -r requirements.txt
python predict.py --model m4 --cek
```

Setelah pengecekan menampilkan `SEMUA OK`, jalankan API.

```cmd
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Buka `http://127.0.0.1:8000/health` untuk cek apakah model sudah dimuat, atau `http://127.0.0.1:8000/docs` untuk mencoba API lewat browser.

## Endpoint analisis

`POST /api/predict` menerima satu file di field `photo` melalui `multipart/form-data`. Batas unggahan adalah **10 MiB**.

| Field respons | Isi |
| --- | --- |
| `overlay_data_url` | Foto dengan area genangan disorot, sebagai PNG data URL. |
| `flood_percentage` | Persentase area foto yang diprediksi tergenang, dari 0 sampai 100. |
| `is_low_light` | Boolean yang menandai kondisi foto gelap. |

Respons juga berisi metadata model, tingkat keyakinan, kecerahan, peringatan, dan waktu inferensi. File yang gagal didekode menghasilkan `400`. File yang melebihi batas menghasilkan `413`.

### Tes API lokal

Biarkan Uvicorn berjalan. Buka CMD lain di folder `backend`, lalu jalankan:

```cmd
python -m pip install requests
python cek_api.py
```

Skrip mengirim foto referensi ke API, membandingkan persentase genangan dengan toleransi **0,5 poin persentase**, dan memeriksa status kondisi gelap. Pastikan ringkasannya menampilkan `SEMUA OK`.

## Sambungkan frontend lokal

Mode demo aktif secara default. Untuk mengetes analisis dari backend, biarkan API berjalan di port `8000`. Dari folder utama repo, jalankan perintah ini di CMD:

```cmd
set "VITE_USE_DEMO=false"
npm run dev
```

Vite meneruskan request `/api` ke `http://127.0.0.1:8000`. Pilih foto referensi dan lokasi di browser, lalu cocokkan persentase hasil analisis dengan hasil tes API dan periksa apakah overlay mengikuti area yang terdeteksi.

## Rencana lanjutan untuk laporan dan pin

Fitur **Tandai genangan** dan pembaruan pin lintas perangkat memerlukan dukungan API berikut. Implementasinya masih dalam rencana.

- Tambahkan `analysis_id` bertipe string pada respons `POST /api/predict`. Backend menyimpan sementara foto dan hasil analisis dengan ID tersebut.
- `POST /api/reports` menerima `analysis_id`, `latitude`, dan `longitude`. Validasi koordinat, ambil hasil analisis dari server, dan tolak laporan jika persentase genangan `0`. Kembalikan `404` jika ID analisis tidak ditemukan atau sudah kedaluwarsa. Untuk pengiriman ulang dengan ID yang sama, kembalikan laporan yang sudah ada agar pin tidak duplikat.
- `GET /api/reports` mengembalikan array laporan terbaru lebih dulu, atau `[]` jika belum ada. Gunakan `Cache-Control: no-store`. Frontend mengambil laporan setiap 5 detik selama peta terbuka.
- Sediakan URL foto dan overlay yang bisa dibuka dari perangkat lain. Simpan laporan dan media yang sudah diterbitkan di penyimpanan persisten.

Contoh objek laporan yang dikembalikan API:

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

Setelah API laporan siap, uji dengan mengirim laporan dari HP dan membuka peta di laptop. Pastikan pin, foto, dan overlay muncul pada pembaruan berikutnya tanpa refresh manual.

## Pencarian lokasi

Frontend memakai [indeks OpenStreetMap lokal](../src/data/README.md) untuk mencari wilayah, jalan, dan tempat di Jakarta. Pengguna bisa mengetuk peta untuk menentukan titik kejadian yang lebih spesifik.

Jika perlu cakupan lebih luas, backend bisa menambahkan `GET /api/geocode` sebagai proxy ke penyedia yang kompatibel dengan [Photon](https://github.com/komoot/photon/blob/master/docs/api-v1.md). Teruskan parameter `q`, `lat`, `lon`, `countrycode`, dan `limit`. Batasi `q` hingga 160 karakter dan hasil hingga enam. Kembalikan GeoJSON `FeatureCollection` dengan koordinat `[longitude, latitude]`. Jika penyedia gagal, kembalikan `503` agar frontend bisa memakai indeks lokal. Aktifkan proxy dari frontend dengan `VITE_GEOCODER_URL=/api/geocode`.

## CORS untuk deployment

Secara default, API mengizinkan origin `http://localhost:5173`. Jika frontend dan backend dihosting terpisah, isi `CORS_ORIGINS` di backend dengan origin frontend, misalnya `https://nama-aplikasi.vercel.app`. Gunakan origin tanpa path.
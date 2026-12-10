# Floodix Backend API

Backend ini memakai FastAPI dan PyTorch untuk menjalankan segmentasi genangan dengan checkpoint DINOv2 M4. Detail model dan preprocessing ada di [README_model.md](README_model.md).

## Jalankan lokal

Dari folder `backend`, pasang dependensi dan verifikasi checkpoint:

```bash
python -m pip install -r requirements.txt
python predict.py --model m4 --cek
```

Jalankan API:

```bash
uvicorn app:app --host 127.0.0.1 --port 8000
```

Cek `http://127.0.0.1:8000/health` atau dokumentasi interaktif di `http://127.0.0.1:8000/docs`.

## Endpoint analisis

`POST /api/predict` menerima `multipart/form-data` dengan field `photo`. Ukuran unggahan maksimum 10 MiB. Respons sukses mencakup:

- `overlay_data_url`: foto dengan mask genangan disorot, sebagai PNG data URL.
- `flood_percentage`: persentase area foto yang diprediksi tergenang.
- `is_low_light`: boolean penanda kondisi foto gelap.

API juga mengembalikan metadata model, keyakinan, kecerahan, peringatan, dan waktu inferensi.

## Tes API lokal

Dengan Uvicorn masih berjalan, buka terminal lain di folder `backend` dan jalankan:

```bash
python cek_api.py
```

Skrip mengirim lima foto referensi ke API lokal dan membandingkan persentase dengan hasil yang diharapkan (toleransi 0,5 poin) serta status kondisi gelap.

## Sambungkan frontend lokal

Jalankan backend di port 8000. Dari root repo, aktifkan mode API lalu jalankan Vite:

```bash
VITE_USE_DEMO=false npm run dev
```

Vite meneruskan `/api` ke `http://127.0.0.1:8000`. Untuk PowerShell, gunakan `$env:VITE_USE_DEMO="false"` sebelum `npm run dev`.

## CORS untuk deployment

Secara default, CORS mengizinkan `http://localhost:5173`. Saat frontend dideploy, atur environment variable `CORS_ORIGINS` pada backend ke origin Vercel yang tepat, misalnya `https://nama-aplikasi.vercel.app`. Cantumkan origin saja, tanpa path.
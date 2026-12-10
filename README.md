# Floodix

Floodix adalah aplikasi web untuk mendeteksi area genangan pada foto. Unggah foto JPEG, PNG, atau WebP hingga 10 MB, lalu pilih lokasi kejadian di peta atau cari nama lokasi di Jakarta. Analisis berjalan otomatis setelah foto dan lokasi dipilih. Hasilnya berupa foto dengan area genangan disorot dan persentase piksel yang terdeteksi tergenang.

Antarmuka memakai React dan Vite. Peta memakai React Leaflet dan OpenStreetMap. Backend memakai FastAPI dan PyTorch dengan model DINOv2 M4.

## Jalankan di Windows

Siapkan Node.js 22.12 atau lebih baru dan Python 3.13. Kalau belum punya salinan kode, jalankan dari CMD:

```cmd
git clone https://github.com/Vinn673/Floodix.git
cd Floodix
```

Dari folder proyek, jalankan backend di CMD pertama:

```cmd
cd backend
py -3.13 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Cek `http://127.0.0.1:8000/health`. Model siap saat respons menampilkan `"loaded": true`.

Buka CMD kedua dari folder utama proyek dan jalankan frontend:

```cmd
npm ci
set "VITE_USE_DEMO=false"
npm run dev
```

Buka alamat yang ditampilkan Vite, biasanya `http://localhost:5173`. Klik **Pilih foto** atau tarik foto ke area unggah, lalu pilih lokasi. Vite meneruskan permintaan analisis ke backend di port `8000`.

## Mode simulasi dan laporan

Mode simulasi aktif secara default saat frontend dijalankan tanpa `VITE_USE_DEMO=false`. Pengguna tetap mengunggah foto sendiri dan memilih lokasi untuk mencoba alur analisis.

Deteksi dan overlay dari model sudah tersedia di mode API. Penyimpanan laporan lewat tombol **Tandai genangan** dan sinkronisasi pin antarperangkat masih dalam pengembangan.

- [Panduan dan kontrak API backend](backend/README.md)
- [Sumber data pencarian lokasi](src/data/README.md)

# Floodix

Floodix adalah aplikasi web untuk melihat area genangan pada foto. Pengguna mengunggah satu foto, menjalankan analisis, lalu membandingkan gambar asli dan overlay. Persentase hasil menunjukkan proporsi piksel yang terdeteksi tergenang di dalam foto.

## Fitur prototipe

- Unggah atau tarik-lepas foto JPEG, PNG, atau WebP dengan ukuran maksimal 10 MB.
- Coba foto ilustrasi bawaan dan lihat overlay serta persentase yang diberi label **Simulasi**.
- Buka **Peta demo** untuk memilih salah satu dari tiga titik contoh di Parepare dan melihat panel detail. Titik dan persentasenya merupakan data contoh.

Frontend memakai React, Vite, dan CSS. Peta memakai React Leaflet dengan data peta OpenStreetMap. Analisis model asli memerlukan backend Flask, PyTorch, dan checkpoint DINOv2 M4. Implementasi backend masih dalam pengembangan.

## Jalankan frontend di Windows

Siapkan Node.js 22.12 atau lebih baru. Buka **Command Prompt (CMD)** dari folder repo. Kalau folder belum ada di komputermu, clone dulu:

```cmd
git clone https://github.com/Vinn673/Floodix.git
cd Floodix
```

Pasang dependensi dan jalankan frontend:

```cmd
npm ci
npm run dev
```

Buka URL **Local** yang ditampilkan Vite, biasanya `http://localhost:5173`. Coba **Mulai analisis → Coba foto contoh → Analisis foto**. Mode simulasi aktif secara default dan berjalan langsung di browser.

## Sambungkan ke backend Flask

Setelah backend berjalan di `http://127.0.0.1:8000`, jalankan perintah ini di CMD dari folder repo:

```cmd
set "VITE_USE_DEMO=false"
npm run dev
```

Vite meneruskan `POST /api/predict` ke Flask. Format unggahan, respons, dan langkah integrasi model ada di [README backend](backend/README.md).

Untuk demo dengan satu URL, jalankan `npm run build` dengan `VITE_USE_DEMO=false`. Flask menyajikan halaman dan aset dari `dist/` sekaligus menerima request ke `/api/predict`.

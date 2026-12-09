# Data pencarian Jakarta

`jakarta-locations.json` adalah indeks nama jalan, wilayah, dan tempat umum untuk pencarian lokal Floodix. Data ini diekstrak dari [OpenStreetMap Jakarta, rilis 7 Desember 2026](https://download.openstreetmap.fr/extracts/asia/indonesia/). Data © [kontributor OpenStreetMap](https://www.openstreetmap.org/copyright), tersedia di bawah [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Lisensi ini berlaku pada indeks data turunan.

Indeks menyimpan nama, lintang, bujur, jenis lokasi, dan alamat jika tersedia dalam data sumber. Jalan diwakili titik acuan dan pencarian lokal tidak menjamin cakupan sampai nomor rumah.

Regenerasi indeks dengan [osmium](https://pypi.org/project/osmium/) dan skrip repo dari root proyek:

```cmd
python scripts/index-jakarta.py jakarta-latest.osm.pbf src/data/jakarta-locations.json
```

Titik acuan Jakarta Barat dan Jakarta Utara di `src/locations.js` diambil dari [Mapcarta Jakarta Barat](https://mapcarta.com/Jakarta/West) dan [Mapcarta Jakarta Utara](https://mapcarta.com/Jakarta/North). Titik cabang Kopi Kenangan mengikuti [data alamat SPBU Jalan Panjang](https://eatout.id/tempat/kopi-kenangan-spbu-jalan-panjang-kebon-jeruk).

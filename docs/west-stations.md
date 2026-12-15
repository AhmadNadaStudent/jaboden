# Lintas barat Jaboden

Pilih **Lin Rangkasbitung** atau **Lin Tangerang** di menu perjalanan. Kedua arah dapat dimulai dari stasiun antara. Tanah Abang dan Duri memiliki entri terpisah untuk peron Lin Cikarang. Berpindah lintas lewat menu mengganti lokasi dan jadwal tanpa memuat ulang halaman.

## Geometri dan perlintasan

Jalur horizontal berasal dari © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Importir mengurutkan simpul rel yang bersambungan, menghitung jarak pada elipsoid WGS84, dan memproyeksikan posisi berhenti arah balik ke lintas utama. Titik tengah Tangerang mengikuti peron [787308982](https://www.openstreetmap.org/way/787308982). Kurva gerak dihaluskan di sekitar posisi rel. Kode stasiun dan angka jarak simulasi dihitung terpisah dari kilometer patok jalur.

| Lintas | Relasi arah luar dan balik | Bentang bertanda bridge | Titik palang |
| --- | --- | ---: | ---: |
| Rangkasbitung | [15094546](https://www.openstreetmap.org/relation/15094546) dan [2922215](https://www.openstreetmap.org/relation/2922215) | 36 | 7 |
| Tangerang | [17193463](https://www.openstreetmap.org/relation/17193463) dan [2922235](https://www.openstreetmap.org/relation/2922235) | 7 | 11 |

Hanya perlintasan dengan tag palang yang jelas diaktifkan. Dua simpul pada satu jalan dikelompokkan dalam jarak 18 m. Titik lain disimpan di `unverifiedCrossings` atau `ungatedCrossings`. Panjang bentang berasal dari rel di peta. Bentuk jembatan, permukaan di bawahnya, jalan, batas sawah, gedung, dan lokasi sinyal merupakan interpretasi visual.

## Stasiun

Profil jalur dan elevasi stasiun dirangkum dari informasi stasiun publik. Sebagai contoh, lihat [Palmerah](https://id.wikipedia.org/wiki/Stasiun_Palmerah), [Kebayoran](https://id.wikipedia.org/wiki/Stasiun_Kebayoran), [Jatake](https://id.wikipedia.org/wiki/Stasiun_Jatake), [Citeras](https://id.wikipedia.org/wiki/Stasiun_Citeras), [Batuceper](https://id.wikipedia.org/wiki/Stasiun_Batuceper), dan [Tangerang](https://id.wikipedia.org/wiki/Stasiun_Tangerang). Ketinggian antarstasiun diinterpolasi. Lebar peron, gradien, warna, posisi wesel, dan alokasi jalur merupakan pendekatan.

- Di [Tanah Abang](https://www.kemenhub.go.id/index.php/post/read/presiden-prabowo-subianto-resmikan-stasiun-tanah-abang-baru) terdapat enam jalur dan empat peron. Model memakai sepasang jalur untuk lalu lintas Lin Rangkasbitung. Pemakaian jalur berubah sesuai operasi lapangan.
- Jembatan penumpang dan aula atas membedakan Palmerah, Cisauk dan [Jatake](https://www.kemenhub.go.id/index.php/post/read/pembangunan-stasiun-jatake-dimulai). Stasiun kecil memakai variasi atap dan bangunan sisi. [Rangkasbitung](https://id.wikipedia.org/wiki/Stasiun_Rangkasbitung) memakai sembilan jalur dan empat peron.
- Di [Duri](https://en.wikipedia.org/wiki/Duri_railway_station), kereta Tangerang memakai jalur 5 pada kedua arah. Mendekati Batuceper terdapat empat jalur. Perjalanan KA Bandara dan Lin Merak belum disimulasikan di sini.

## Jadwal dan audio

Data dasar memakai [GAPEKA Jawa 2026, KP-DJKA 116](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf). Pemberhentian bertanda *Berh Sb* dilengkapi dari jadwal [Rangkasbitung](https://168railway.com/gapeka-2026/krl/rangkasbitung) dan [Tangerang](https://168railway.com/gapeka-2026/krl/tangerang) di 168Railway. Tabel KA 1615 tidak memuat baris Jatake. Model mengikuti waktu 04.52 di 168Railway. Lihat [catatan taspat](taspat.md).

Menu dan kereta lawan arah menggunakan 193 perjalanan Rangkasbitung dan 121 perjalanan Tangerang. Perjalanan fakultatif, perjalanan di luar lintas, serta KA 1607 dan 2114 yang tidak berhenti di semua stasiun dikecualikan. Ada 55 perjalanan penuh dari Tanah Abang, 52 dari Rangkasbitung, 60 dari Duri dan 61 dari Tangerang. Gerak di antara waktu keberangkatan dihitung oleh simulasi. Rekaman transit Tanah Abang dan Duri dipakai kembali dari koleksi SFX. Di stasiun tanpa rekaman nama, game memakai bunyi kedatangan dan pengumuman pintu sesuai pengaturan.

## Reproduksi

1. Simpan data OSM dari `https://api.openstreetmap.org/api/0.6/relation/{id}/full.json` sebagai `work/west-osm-{id}.json` untuk empat relasi di atas. Jalankan `node scripts/import-west.mjs`.
2. Siapkan ekstraksi halaman PDF sebagai pasangan nomor halaman dan teks di `work/jabodetabek-pages.json`, serta HTML kedua jadwal 168Railway sebagai `work/west-time-rk.html` dan `work/west-time-tng.html`. Jalankan `node scripts/import-west-timetable.mjs`. Berkas hasil di `src` disertakan dalam proyek, jadi langkah ini hanya diperlukan untuk memperbarui data.
3. Jalankan `npm run dev`. Dengan Chrome terpasang, `node scripts/west-check.mjs` memeriksa geometri, pasangan keberangkatan, peron, NPC, simulasi perjalanan lengkap, dan menu. Untuk memeriksa gambar, jalankan `node scripts/station-review.mjs west --west`.

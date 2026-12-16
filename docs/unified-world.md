# Dunia lintas Jaboden

Enam lintas memakai satu ruang 3D dalam meter. Titik acuan berada di peron atas Manggarai. `linePoint` mengubah jarak sepanjang lintas menjadi posisi di dunia, sedangkan `sceneToMap` dan `mapToScene` menghubungkan ruang 3D dengan peta. Model peron, rel, dan kereta memakai transformasi yang sama.

## Geometri dan pemuatan

`spatial.ts` membagi koridor menjadi petak dan mengindeksnya dalam kisi 512 m. Bogor dan Nambo berbagi rel sampai wesel Citayam. Dua bagian perjalanan Loop Line yang melewati petak Jatinegara–Cikarang memakai satu set rel fisik. Peron bersama dibuat sekali di Jakarta Kota, Duri, Tanah Abang, dan Manggarai. Kampung Bandan memiliki peron atas dan bawah yang terpisah.

| Jarak dari kamera | Geometri |
| --- | --- |
| 0–300 m | Model penuh, penumpang, interior dan bayangan |
| 300–800 m | Bangunan, kanopi, tiang listrik dan rangkaian sederhana |
| 800 m–2 km | Badan jalan rel, bangunan dan kereta berpoligon rendah |
| 2–5 km | Siluet perkotaan, stasiun dan tengaran |
| Di atas 5 km | Jadwal dan posisi kereta saja |

Jarak dihitung dari perkiraan batas terdekat petak. Margin perpindahan tingkat detail mengurangi pemuatan berulang saat kamera di sekitar ambang. Kabut membatasi jarak gambar efektif. Saat kamera naik, jarak pandang meningkat. Cache menyimpan maksimal 16 petak detail di desktop dan 8 pada perangkat dengan input sentuh utama.

## Waktu dan operasi

Jam berjalan selama pengguna berjalan atau mengemudi. Peta, jeda, dan menu awal membekukan waktu. Teleportasi mempertahankan jam simulasi. Memilih jadwal keberangkatan secara eksplisit mengatur ulang jam sesuai jadwal tersebut.

`network.ts` menyatukan posisi KRL, KA antarkota, dan KA Bandara. Nomor KA yang sama hanya masuk sekali per waktu simulasi. Kereta di luar jarak gambar tetap bisa dilihat di peta. Posisi di antara titik jadwal dihitung dengan interpolasi. Pemilihan sarana, jalur masuk stasiun, dan profil elevasi merupakan pendekatan visual.

Jadwal Bandara berasal dari [GAPEKA Jawa 2026, tabel 17](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf#page=850). Skrip `scripts/import-airport.mjs` memasangkan nomor perjalanan reguler di Duri. Pemberhentian BNI City diinterpolasi karena tabel tidak memuat jamnya. Simulasi 3D mencakup bagian yang memiliki rel di Jaboden sampai Batuceper.

## Pemeriksaan pengembang

Jalankan `node scripts/alignment-check.mjs` untuk menguji jarak, titik sambung, dan perpindahan KA antarjalur tanpa browser.

Jalankan `npm run dev`, lalu `node scripts/unified-check.mjs` dan `node scripts/service-check.mjs`. Variabel lingkungan `JABODEN_URL` dapat menunjuk ke port Vite lain. Skrip pertama mengukur waktu render beserta pembacaan piksel, membandingkan jumlah tekstur dan geometri setelah dua putaran, dan memeriksa posisi kereta saat berpindah koridor. Pengujian sentuh di Chromium menggunakan emulasi ukuran layar dan input. Ukur kembali di perangkat Android fisik sebelum menetapkan target FPS.

## Melaporkan lokasi dan memeriksa model

Buka `/world` pada server pengembangan. Tekan **Esc** untuk melepaskan kursor, lalu pilih **Salin Posisi**. Tautan menyimpan posisi kamera dalam meter, sudut pandang, zoom, dan waktu simulasi. X dan Z adalah koordinat horizontal dunia Three.js, Y adalah elevasi relatif terhadap titik acuan Manggarai. CH mengikuti lintas terdekat dan bisa berubah ketika kamera melintasi percabangan. Gunakan tautan lengkap untuk mereproduksi sudut kamera. Klik minimap atau tekan **M** untuk membuka peta.

**Ekspor GLB** menyimpan model statis di sekitar kamera. Setelah memilih stasiun atau menekan **Home**, pusat ekspor ada di tengah stasiun. Radiusnya 220 m di desktop dan 105 m dalam mode seluler. Objek dipilih berdasarkan titik tengah masing-masing. Di Blender, buka **File → Import → glTF 2.0** dan pilih berkas `.glb`. Objek menggunakan satuan meter, dikelompokkan menurut material, dengan titik asal Three.js di properti `origin`. Ekspor mengikuti tingkat detail yang dimuat dan menggunakan material standar. Animasi, jadwal, lapisan peta udara, dan efek shader khusus tetap dijalankan oleh game.

`node scripts/clearance-check.mjs` membandingkan volume bangunan, tembok, tiang, dan rangkaian parkir dengan sampel koridor kereta di empat tingkat detail. Sampel tidak mencakup setiap segitiga, aksesori kecil atau konflik antarbangunan. `node scripts/world-check.mjs` menguji kamera Jatinegara, pemulihan tautan, minimap, tata letak layar kecil, dan hasil ekspor di `work/`.

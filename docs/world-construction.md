# Membangun dunia Jaboden

Jalankan `npm run dev` lalu buka `/world?edit=1`. Tombol Tab berpindah antara freecam dan editor. Rute editor hanya tersedia di server pengembangan. Simulator juga memuat hasil edit yang disertakan saat build.

## Memindahkan satu rakitan

Klik bagian mana pun dari lampu tepi rel untuk memilih tiang, lengan, rumah lampu, dan diffuser. Tekan **G → X → 2 → Enter** untuk memindahkannya 2 meter. Pencahayaan malam mengikuti diffuser saat lampu masuk jangkauan kumpulan sumber cahaya. Lampu hasil generator menggunakan material bercahaya.

| Tindakan | Kontrol |
| --- | --- |
| Menambah atau mengurangi seleksi | Shift + klik |
| Mengelompokkan / memisahkan | Ctrl + G / Ctrl + Shift + G |
| Memilih komponen | Klik dua kali atau pilih mode Edit |
| Kembali ke rakitan | Mode Objek |
| Geser, putar, skala | G, R, S lalu X, Y atau Z |
| Duplikasi mandiri / tertaut | Shift + D / Alt + D |
| Membatalkan gerakan atau duplikasi | Esc |
| Mengembalikan objek tersembunyi | Alt + H |
| Fokus kamera | F |
| Undo / redo | Ctrl + Z / Ctrl + Shift + Z |
| Menyimpan dengan backup | Ctrl + S |

Grup manual memakai pivot bersama. **Pusatkan pivot** dan **Pivot ke dasar** memindahkan pusat transformasi tanpa menggeser isi grup. Memindahkan pivot grup tertaut memutus tautan. Grup disimpan sebagai daftar datar. Menggabungkan beberapa grup membuat satu grup baru.

Rakitan otomatis mencakup lampu tepi rel, lampu dan kendaraan tertentu di flyover, bangku, rambu pemberhentian, papan informasi, serta bagian pagar dan kanal yang sudah diberi penanda. Komponen lama yang belum punya penanda dapat dikelompokkan dengan Shift + klik. Muat seluruh rakitan di sekitar kamera sebelum mengeditnya. Objek bawaan tetap mengikuti area streaming asal.

## Prefab

1. Pilih komponen atau grup lalu gunakan **Simpan prefab**.
2. Klik namanya di **Pustaka prefab** untuk menempatkan salinan tertaut. Mode Objek mengubah transformasi salinan itu saja.
3. Di mode Edit pilih komponen salinan, ubah transformasi atau material, dan periksa salinan tertaut lainnya. Gunakan **Putus tautan** sebelum membuat variasi mandiri.

Prefab menyimpan bentuk dasar, transformasi lokal, warna, kekasaran, dan metalness. Untuk rakitan bawaan, prefab menangkap bentuk dasar dan warna komponen sebagai templat baru. Tekstur papan, shader khusus, perilaku kendaraan, dan sumber cahaya dinamis tidak ikut diduplikasi. Objek custom sumber dapat langsung ditautkan.

## Menggambar kurva

Gunakan **Shift + A** atau **Kurva baru** di panel Transform. Pilih Rel, Jalan, Sungai, Pagar, LAA, Lampu, Vegetasi, atau Prefab. Buat prefab lebih dulu untuk distribusi rakitan.

- **Objek** memindahkan bentuk utuh. Rotasi dan skala mengubah tata letak titik. Ukuran profil diatur tersendiri.
- **Edit** menampilkan titik putih dan gagang tangen biru. Pilih lalu seret gizmo atau gunakan G. Ctrl + klik tanah menyambung kurva. Panel juga menyediakan Sisip, Perpanjang, Hapus titik, Tempel ke tanah, dan pengaturan koordinat. Matikan Bézier untuk garis patah.
- **Prosedural** menampilkan parameter generator. Pada rel baru, aktifkan balas, bantalan, LAA, pagar kiri atau kanan dan lampu sesuai kebutuhan. Jarak dan lebar dalam meter. Bukaan pagar dihitung dari awal kurva.

Selama penyeretan, garis pratinjau bergerak. Mesh final dibangun setelah konfirmasi. Panjang dan pembagian area mengikuti posisi titik. Perubahan panjang dapat menggeser distribusi objek di hilir. Kurva panjang menggunakan pembagian adaptif, cache per ruas dan penyederhanaan detail jauh.

Pilih bagian pagar tepi rel atau jalan dan air kanal yang ditandai lalu gunakan **Ubah ruas menjadi kurva**. Konversi berlaku pada rangkaian yang tersambung di area tersebut. Objek asal disembunyikan. Tombol **Pulihkan** pada kurva membuka kembali objek asal. Tampilan hasil konversi mengikuti profil generator. Jalan dan air pada tekstur peta udara tetap merupakan bagian dari peta.

## Lintasan kereta aktif

**Rel** di menu tambah membuat jalur dekorasi. Untuk memengaruhi lintasan kereta, pilih kepala rel yang ditandai lalu **Edit lintasan aktif**, atau gunakan **Rel aktif terdekat** untuk mencari ruas yang memenuhi syarat dalam radius 600 m. Periksa nama ruas dan posisi kamera sebelum mengubahnya.

Koreksi diterapkan pada sampel posisi bersama yang dipakai kereta dan geometri rel. Tiga titik interior dapat bergeser hingga 3 m per titik, kedua ujung dikunci. Ruas dekat peron, wesel atau perlintasan disaring untuk mengurangi risiko sambungan putus. Periksa jarak bebas dan kemiringan setelah mengedit. Fitur ini tidak membuat layanan baru, memindahkan stasiun, menghitung ulang jarak perjalanan, atau merancang ulang wesel.

## Penyimpanan dan pengujian

Autosave menggunakan `src/world-overrides.json`. Format lama tetap dibaca. Grup, prefab, kurva dan pilihan pisahkan rakitan ikut dalam ekspor JSON, draft dan backup. Muat ulang simulator setelah menyimpan perubahan.

- `node scripts/world-storage-check.mjs` memeriksa simpan dan restore pada proyek sementara.
- `node scripts/world-construction-check.mjs` menjalankan uji editor di Chrome headless, dengan penulisan dialihkan ke memori.
- `node scripts/world-benchmark.mjs work/world-bench.json` mengukur renderer. Atur `BENCH_CURVES=1` untuk menguji enam kurva tambahan beserta gizmo.
- Tes browser menggunakan `JABODEN_URL` atau `http://127.0.0.1:5173` jika variabel tersebut kosong.

## Hasil benchmark lokal, 17 Desember 2026

Chrome 159 headless, ANGLE D3D11, GeForce RTX 5060 Ti, preset Medium, 1280 × 720, DPR 1. Baseline memakai salinan sumber lokal sebelum implementasi, termasuk edit yang belum di-commit. Kedua versi memuat dua override yang sama. Tiga pasangan pengujian dijalankan bergantian. Tiap mode mendapatkan 24 frame pemanasan dan 5 batch berisi masing-masing 24 frame. Pembacaan piksel di akhir setiap batch menunggu kerja GPU. FPS tabel adalah median dari 15 batch per versi.

| Adegan | FPS awal | FPS sesudah | Selisih | Draw call kedua versi | Segitiga kedua versi |
| --- | ---: | ---: | ---: | ---: | ---: |
| Freecam Jatinegara–Matraman | 109,69 | 104,85 | −4,4% | 1.520 | 2.254.729 |
| Editor area yang sama tanpa seleksi | 110,40 | 105,96 | −4,0% | 1.520 | 2.254.729 |
| Simulator di Manggarai | 112,89 | 118,17 | +4,7% | 1.475 | 2.181.205 |

Pada satu uji tambahan di versi baru, editor tanpa seleksi mencapai 107,29 FPS. Setelah menambahkan enam kurva pendek di lokasi awal yang sama (rel, jalan, sungai, pagar, pohon, dan lampu) dengan gizmo aktif, hasilnya 101,74 FPS, 1.558 draw call dan 2.256.865 segitiga. Angka tambahan tersebut mencakup overlay seleksi.

Ini pengukuran laju render setelah pemanasan dengan pergerakan kamera yang diulang dan jam simulasi tetap. Uji tidak mengukur batas refresh layar, waktu memuat, penggunaan RAM, atau latensi menyeret titik. Laju render bervariasi antarbatch. Untuk editor, rentang sebelum 100,13–118,52 FPS dan sesudah 91,67–110,96 FPS. Hasil satu mesin tidak menjamin dampak yang sama pada GPU lain. Lihat [sampel mentah](world-benchmark.json).

Pada kurva garis patah, **Radius tikungan** membulatkan sudut selama panjang segmen mencukupi. Generator rel menyediakan jarak tiang LAA, pagar, dan lampu secara terpisah. Lampu dapat berbalik sisi atau memakai dua lengan. Generator sungai menyediakan lebar tepian.

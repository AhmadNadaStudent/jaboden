# Catatan visual Lin Bogor, Cikarang dan Tanjung Priuk

## Dukuh Atas dan Metland

- Di [Dukuh Atas](https://www.openstreetmap.org/#map=17/-6.2029/106.8219), posisi relatif menggunakan proyeksi objek © kontributor OpenStreetMap (ODbL) ke sumbu rel. Patokan nol berada di titik Sudirman. Saat menghadap Tanah Abang, Kanal Banjir Barat ada di kiri. Gedung [Sudirman](https://www.openstreetmap.org/way/605550229), [JPM](https://www.openstreetmap.org/way/1330926130), [Transport Hub](https://www.openstreetmap.org/way/303431059) dan [BNI City](https://www.openstreetmap.org/way/625878921) menentukan letak massa bangunan. Titik tengah peron model masing-masing 23 dan 525 m ke barat dari patokan. Angka ini termasuk koreksi dari posisi berhenti ujung rangkaian.
- [Suasana Sudirman, Maret 2025](https://news.detik.com/berita/d-7844970/saat-stasiun-sudirman-dirasakan-begitu-lengang-h-4-lebaran), [foto BNI City](https://commons.wikimedia.org/wiki/Category:BNI_City_Station) dan [keterangan KAI tentang akses Karet](https://news.detik.com/berita/d-8641237/stasiun-karet-ditutup-mulai-1-september-penumpang-dialihkan-ke-bni-city) digunakan untuk membedakan kedua stasiun. Panjang selasar, profil atap, tinggi lantai, fasad, lokasi tangga serta gedung latar merupakan pendekatan visual.
- Di arah Metland, jembatan sungai sekitar 417 m dan jembatan irigasi sekitar 1.993 m dihitung dari geometri [relasi OSM](https://www.openstreetmap.org/relation/15094545) di `src/cikarang.json`. Bentang rel balik diproyeksikan terpisah. [Catatan lokasi RED](https://redigest.web.id/2017/08/spot-fotografi-sepur-yang-menarik-di-2/) menjelaskan sawah di sebelah timur dan barat saluran. [Dokumentasi Hardi Cikarang, 16 Juni 2026](https://www.youtube.com/watch?v=2r1sx8Ty1bE) masih menunjukkan lokasi persawahan Telaga Murni. Peralihan kampung, sawah dan perumahan pada 0,96–3,48 km adalah perkiraan untuk simulator. Luasan sawah per bidang belum diukur. Penempatan pohon, saung dan rumah bersifat prosedural.
- Untuk perbandingan visual, jalankan Vite dan `node scripts/station-review.mjs audit`. Hasil dan statistik render berada di `work/stations-audit`. Gunakan `--quick` untuk membatasi pemeriksaan pada tiga kawasan di atas. Variabel `JABODEN_URL` dapat digunakan untuk alamat Vite lain.

## Daftar acuan

Foto berfungsi sebagai pembanding saat pembuatan model. Game hanya memuat geometri lokal, tekstur dan rekaman audio. Tanggal 2025–2026 mengacu pada waktu unggah. Tanggal pengambilan gambar bisa lebih lama.

Tabel ini mencantumkan 30 foto stasiun dari 168Railway. Untuk tiga stasiun layang tanpa foto yang sesuai dalam kumpulan itu, warna mengikuti [liputan Metro TV](https://www.metrotvnews.com/play/NQACRoVl-jelajah-6-stasiun-krl-di-jakarta-dengan-warna-warna-estetik), [RRI](https://rri.co.id/jakarta/regional/2695692/warna-warni-stasiun-kereta-di-jakarta) dan [galeri detikTravel](https://travel.detik.com/fototravel/d-8142986/potret-warna-warni-stasiun-krl-rute-manggarai-jakarta-kota). Bentuk dasar peron layang menggunakan modul bersama.

| Lokasi | Foto 168Railway | Interpretasi dalam simulasi |
|---|---|---|
| Jakarta Kota | [5825](https://www.168railway.com/galeri/foto/station/5825), [7753](https://www.168railway.com/galeri/foto/station/7753), [7755](https://www.168railway.com/galeri/foto/station/7755), [7636](https://www.168railway.com/galeri/foto/station/7636), [6158](https://www.168railway.com/galeri/foto/station/6158), [6129](https://www.168railway.com/galeri/foto/station/6129), [5493](https://www.168railway.com/galeri/foto/station/5493), [4671](https://www.168railway.com/galeri/foto/station/4671) | Ujung sepur, kanopi terpisah dengan talang tengah, siku lengkung, kolom pelat, papan vertikal dan aula melintang. Fasad luar dan jalur menuju depo belum dimodelkan secara rinci. |
| Jayakarta | Liputan di atas | Rangka merah muda dan peron samping di atas jalan. |
| Mangga Besar | Liputan di atas | Kolom dan dinding jingga, atap bentang lebar. |
| Sawah Besar | Liputan di atas | Warna ungu muda mengikuti liputan Metro TV. RRI menyebut krem. |
| Juanda | [1927](https://www.168railway.com/galeri/foto/station/1927) | Tiang silinder biru dengan kaki lebar dan rangka atap tinggi. |
| Gambir | [7731](https://www.168railway.com/galeri/foto/station/7731), [7013](https://www.168railway.com/galeri/foto/station/7013), [2092](https://www.168railway.com/galeri/foto/station/2092) | Peron pulau, tiang hijau tua, kereta antarkota dan pepohonan sisi barat. KRL melintas. |
| Gondangdia | [258](https://www.168railway.com/galeri/foto/station/258) | Balok kuning dengan bukaan lengkung di puncak atap. |
| Cikini | [69](https://www.168railway.com/galeri/foto/station/69) | Atap berangka rapat dan aksen cokelat. |
| Manggarai | [64](https://168railway.com/galeri/foto/station/64), [5206](https://168railway.com/galeri/foto/station/5206), [7909](https://168railway.com/galeri/foto/station/7909) | Jalur 9–12 mengapit dua peron pulau. Atap lengkung menaungi bagian tengah dan kanopi sempit memanjang di kedua ujung. |
| Tebet | [70](https://www.168railway.com/galeri/foto/station/70) | Lis merah, tepi peron dan pagar. |
| Cawang | [3856](https://www.168railway.com/galeri/foto/station/3856) | Pilar lebih gelap, bentang jembatan serta petunjuk menuju LRT Cikoko. |
| Duren Kalibata | [2308](https://www.168railway.com/galeri/foto/station/2308) | Pagar jeruji, tiang terang, kanopi miring. |
| Pasar Minggu Baru | [3612](https://www.168railway.com/galeri/foto/station/3612) | Ujung peron terbuka dan pepohonan dekat rel. |
| Pasar Minggu | [2588](https://www.168railway.com/galeri/foto/station/2588) | Dua jalur lurus di tengah, jalur luar dengan peron dan rangkaian yang menunggu. |
| Tanjung Barat | [3197](https://www.168railway.com/galeri/foto/station/3197) | Massa bangunan di atas lintasan dan tangga. |
| Lenteng Agung | [68](https://www.168railway.com/galeri/foto/station/68) | Atap dengan balok merah, tiang putih dan ruang tunggu di satu sisi. |
| Universitas Pancasila | [2984](https://www.168railway.com/galeri/foto/station/2984) | Nama pendek pada papan biru putih dan deretan kolom. |
| Universitas Indonesia | [6662](https://www.168railway.com/galeri/foto/station/6662) | Bangku merah dan kawasan rimbun di sisi rel. |
| Pondok Cina | [213](https://www.168railway.com/galeri/foto/station/213) | Papan arah lintas dan akses atas. Blok apartemen di sekitar stasiun berupa ilustrasi. |
| Depok Baru | [4152](https://www.168railway.com/galeri/foto/station/4152), [2062](https://www.168railway.com/galeri/foto/station/2062), [6636](https://www.168railway.com/galeri/foto/station/6636) | Atap tinggi, jalur tengah dan petunjuk KA Bandara. |
| Depok | [1574](https://www.168railway.com/galeri/foto/station/1574), [163](https://www.168railway.com/galeri/foto/station/163) | Dua peron pulau, kaki tiang merah, kereta di jalur sebelah dan vegetasi tepi emplasemen. |

## Setelah Depok

Dua cabang berbagi lintasan hingga Citayam. Model menggunakan [lintasan Bogor](https://www.openstreetmap.org/relation/16877210) dan [lintasan Nambo](https://www.openstreetmap.org/relation/16877211). [Jadwal Bogor](https://www.168railway.com/gapeka-2026/krl/stasiun/bogor) dan [jadwal Nambo](https://www.168railway.com/gapeka-2026/krl/stasiun/nambo) menjadi acuan waktu layanan.

| Stasiun | Detail model |
|---|---|
| Citayam | Dua jalur dan dua peron sisi. Percabangan berada di luar peron. [Foto](https://www.168railway.com/galeri/foto/station/76) |
| Bojong Gede | Jembatan penghubung ke terminal dengan rangka diagonal |
| Cilebut | Kanopi rendah, genteng merah dan rumpun pohon |
| Bogor | Delapan jalur, area tunggu di ujung rel, lengkung dan kolom. [KAI Commuter mengoperasikan peron barat pada Juli 2026](https://www.kaicommuter.com/informasi-publik/berita/layanan-pengguna-commuter-line-di-sisi-barat-stasiun-bogor-mulai-beroperasi-kai-commuter-tegaskan-komitmen-maksimalkan-layanan.html). |
| Pondok Rajeg | Peron sisi tunggal dan gedung dua tingkat, mengacu pada [dokumentasi BPTJ](https://ppid.kemenhub.go.id/fileupload/informasi-berkala/20250508143913.LKIP_BPTJ_2024_compressed-dikompresi_%281%29.pdf#page=89) |
| Cibinong | Jalur silang dan fasad memanjang dengan kanopi miring |
| Nambo | Sepur simpan, rangkaian angkutan semen dan silo industri |

Bangunan, emplasemen, sinyal, elevasi dan posisi berhenti merupakan pendekatan visual. Posisi perjalanan lain di antara waktu terjadwal diinterpolasi. Di lintas tunggal, kereta lawan hanya ditampilkan pada daerah jalur terpisah. Simulasi belum mengatur persilangan dinamis jika pemain terlambat.

## Tata jalur dan operasi

Diagram publik menjadi acuan jumlah jalur di [Jakarta Kota](https://id.wikipedia.org/wiki/Stasiun_Jakarta_Kota), [Gambir](https://id.wikipedia.org/wiki/Stasiun_Gambir), [Pasar Minggu](https://id.wikipedia.org/wiki/Stasiun_Pasar_Minggu), [Depok Baru](https://id.wikipedia.org/wiki/Stasiun_Depok_Baru) dan [Depok](https://id.wikipedia.org/wiki/Stasiun_Depok). Jarak antarsumbu jalur, letak wesel, tinggi peron, titik berhenti dan jalur samping merupakan perkiraan untuk simulasi. Jakarta Kota memakai keberangkatan jalur 11. Rangkaian lain dalam adegan bersifat statis. Penempatan kereta dan isi layar informasi tidak mengikuti jadwal langsung.

- [Penjelasan KAI mengenai Gambir](https://www.kai.id/publikasi/siaran-pers/kai-siapkan-transformasi-gambir-bertahap-perkuat-akses-ka-jarak-jauh-dan-integrasi-transportasi-pusat-jakarta)
- [Integrasi Cawang](https://www.kai.id/publikasi/siaran-pers/kai-siapkan-pengembangan-stasiun-cawang-akses-krl-dan-lrt-jabodebek-semakin-terintegrasi)
- [Akses Pondok Cina](https://kci.id/informasi-publik/berita/kai-commuter-lakukan-penyesuaian-alur-pengguna-di-stasiun-pondok-cina-mulai-21-februari-2026)
- [Layanan KA Bandara di Depok Baru](https://tirto.id/ka-bandara-resmi-sampai-stasiun-bogor-ini-jadwal-dan-tarifnya-ieoM)

## Kabin dan pemeriksaan

Foto [JR 205-148 oleh Muhammad Fauzan Maulana di 168Railway](https://www.168railway.com/galeri/foto/locomotive/2417) menjadi acuan tata letak indikator, dua meter analog, panel gelap dan radio. Simulasi menampilkan 205-46. Nomor unit dan detail peralatan bisa berbeda. Video perjalanan penuh dari kursi masinis dengan unit dan tahun yang sama belum terverifikasi.

Jalankan `node work/critic.mjs final26 survey` setelah server Vite aktif. Lihat `work/final26-station0.png` sampai `work/final26-station19.png` dalam urutan pemberhentian, ditambah `work/final26-gambir.png`. Kamera inspeksi khusus pengujian menghasilkan `work/survey-kotaYard.png`, `work/survey-kotaEnds.png`, `work/survey-kotaPlatforms.png`, `work/survey-gambirYard.png` dan `work/survey-depokYard.png`. Kamera tersebut tidak dapat dipilih di menu permainan.

## Detail lingkungan dan perbandingan

Peron lain memakai material ubin, jalur pemandu bertekstur, garis antre, bangku, papan petunjuk, peta, petugas, penumpang dan perlengkapan kanopi. Penumpang merupakan figur statis. Kios, papan usaha, rumah dan vegetasi merupakan interpretasi visual kawasan. Di Manggarai, Lin Cikarang, Bogor dan Nambo memakai satu bangunan. Susunan jalur dan weselnya disederhanakan.

[Buka perbandingan lokal](http://127.0.0.1:5173/work/peron.html) ketika server pengembangan berjalan. Gambar acuan sebelum perubahan ada di `work/detail-before-*.png`. Untuk membuat ulang pembanding versi sekarang jalankan `node work/critic.mjs detail-final`. Halaman ini terpisah dari antarmuka pemain.

## Perbandingan Lin Cikarang

Nama stasiun menautkan profil prasarana untuk pengecekan jumlah jalur dan peron. Kolom terakhir menautkan contoh dokumentasi 168Railway yang diunggah pada 2025–2026. Tanda — berarti tidak ada foto yang cocok dalam penelusuran itu. Sejumlah foto hanya memperlihatkan sebagian stasiun. Bentuk dan warna bangunan, posisi wesel dan nomor jalur masih berupa interpretasi.

| Stasiun | Representasi di simulator | Foto 168Railway |
|---|---|---|
| [Cikarang](https://id.wikipedia.org/wiki/Stasiun_Cikarang) | 8 jalur, 4 peron pulau, aula melintang dan rangkaian antarkota | [1172](https://www.168railway.com/galeri/foto/station/1172) |
| [Metland Telagamurni](https://id.wikipedia.org/wiki/Stasiun_Metland_Telagamurni) | 2 jalur, 2 peron sisi | — |
| [Cibitung](https://id.wikipedia.org/wiki/Stasiun_Cibitung) | 2 jalur, 1 peron pulau, kanopi lengkung dan jembatan | [7577](https://www.168railway.com/galeri/foto/station/7577) |
| [Tambun](https://id.wikipedia.org/wiki/Stasiun_Tambun) | 4 jalur, 2 peron pulau, akses beratap biru | [7370](https://www.168railway.com/galeri/foto/station/7370) |
| [Bekasi Timur](https://id.wikipedia.org/wiki/Stasiun_Bekasi_Timur) | 2 jalur dengan 1 peron pulau, akses timur dan JPL 85 | — |
| [Bekasi](https://id.wikipedia.org/wiki/Stasiun_Bekasi) | 8 jalur, 4 peron pulau dan aula kaca. Sepur utama KA antarkota 2 dan 3 di sisi utara, KRL 5 dan 6 | [8002](https://www.168railway.com/galeri/foto/station/8002) |
| [Kranji](https://id.wikipedia.org/wiki/Stasiun_Kranji) | 4 jalur, 1 peron pulau untuk KRL | [7831](https://www.168railway.com/galeri/foto/station/7831) |
| [Cakung](https://id.wikipedia.org/wiki/Stasiun_Cakung) | 6 jalur dan 2 peron pulau | [3740](https://www.168railway.com/galeri/foto/station/3740) |
| [Klender Baru](https://id.wikipedia.org/wiki/Stasiun_Klender_Baru) | 4 jalur, 1 peron pulau dan jalur langsung | [6390](https://www.168railway.com/galeri/foto/station/6390) |
| [Buaran](https://id.wikipedia.org/wiki/Stasiun_Buaran) | 4 jalur, 1 peron pulau dengan aula atas | [6272](https://www.168railway.com/galeri/foto/station/6272) |
| [Klender](https://id.wikipedia.org/wiki/Stasiun_Klender) | 4 jalur dan 1 peron pulau. Depo berada di antara Klender dan Jatinegara | [6159](https://www.168railway.com/galeri/foto/station/6159) |
| [Jatinegara](https://id.wikipedia.org/wiki/Stasiun_Jatinegara) | 8 jalur dan 4 peron pulau. Dua kunjungan mengikuti dua lintasan | [6108](https://www.168railway.com/galeri/foto/station/6108) |
| [Matraman](https://id.wikipedia.org/wiki/Stasiun_Matraman) | 2 jalur layang, 1 peron pulau 250 × 5 m, tiang putih dan pot tanaman | [5395](https://www.168railway.com/galeri/foto/station/5395) |
| [Manggarai](https://id.wikipedia.org/wiki/Stasiun_Manggarai) | Delapan jalur bawah dalam model, termasuk sepur nonlayanan. Jalur 3 dan 4 berdampingan, peron di sisi luar pasangan rel. | [3547](https://168railway.com/galeri/foto/station/3547), [5372](https://168railway.com/galeri/foto/station/5372) |
| [Sudirman](https://id.wikipedia.org/wiki/Stasiun_Sudirman) | 2 peron sisi, kanopi terpisah, aula di ujung barat dan JPM di timur | [6635](https://www.168railway.com/galeri/foto/station/6635) |
| [BNI City](https://id.wikipedia.org/wiki/Stasiun_BNI_City) | 2 peron sisi di bawah terminal KA Bandara, selasar ke Karet | [Galeri](https://168railway.com/galeri?station=sudirman-baru-bni-city) |
| [Tanah Abang](https://id.wikipedia.org/wiki/Stasiun_Tanah_Abang) | 6 jalur, 1 peron sisi dan 3 pulau, aula tinggi dengan kisi fasad | [6393](https://www.168railway.com/galeri/foto/station/6393) |
| [Duri](https://id.wikipedia.org/wiki/Stasiun_Duri) | 5 jalur, akses atas dan penunjuk Lin Tangerang | [3467](https://www.168railway.com/galeri/foto/station/3467) |
| [Angke](https://id.wikipedia.org/wiki/Stasiun_Angke) | 3 jalur, 1 peron pulau dan 1 sisi, rangka penopang baja | [384](https://www.168railway.com/galeri/foto/station/384) |
| [Kampung Bandan](https://id.wikipedia.org/wiki/Stasiun_Kampung_Bandan) | 6 jalur bawah dan dek silang. Layanan di tingkat atas belum disimulasikan | [7865](https://www.168railway.com/galeri/foto/station/7865) |
| [Rajawali](https://id.wikipedia.org/wiki/Stasiun_Rajawali) | 4 jalur, 1 peron sisi dan 1 pulau | [3788](https://www.168railway.com/galeri/foto/station/3788) |
| [Kemayoran](https://id.wikipedia.org/wiki/Stasiun_Kemayoran) | 4 jalur dan 4 peron dengan tiang terang | [4448](https://www.168railway.com/galeri/foto/station/4448) |
| [Pasar Senen](https://id.wikipedia.org/wiki/Stasiun_Pasar_Senen) | 6 jalur, 4 peron. Melintas langsung dari Kemayoran menuju Gang Sentiong | [4230](https://www.168railway.com/galeri/foto/station/4230) |
| [Gang Sentiong](https://id.wikipedia.org/wiki/Stasiun_Gang_Sentiong) | 2 jalur dan 2 peron sisi, palang di luar ujung peron | [2369](https://www.168railway.com/galeri/foto/station/2369) |
| [Kramat](https://id.wikipedia.org/wiki/Stasiun_Kramat) | 2 jalur, 2 peron sisi | [2135](https://www.168railway.com/galeri/foto/station/2135) |
| [Pondok Jati](https://id.wikipedia.org/wiki/Stasiun_Pondok_Jati) | 2 jalur, 2 peron sisi di tikungan menuju Jatinegara | [7686](https://www.168railway.com/galeri/foto/station/7686) |

- [Gambar teknis Matraman](https://digilib.ptdisttd.ac.id/2481/1/KKW%20-%20MTP%203.1%20-%20RADYA%20RIZKY%20ANANDA%20%28pRINT%29.pdf#page=32) memberi ukuran peron. [Foto 7035](https://www.168railway.com/galeri/foto/station/7035) membantu pengecekan struktur kanopi. Ukuran teknis berasal dari dokumen pembangunan.
- [Kemenhub, Tanah Abang Baru](https://www.kemenhub.go.id/index.php/post/read/presiden-prabowo-subianto-resmikan-stasiun-tanah-abang-baru) menjelaskan empat peron dan enam jalur sejak penataan 2025.
- [Manggarai](https://kumparan.com/jendela-dunia/jumlah-peron-di-stasiun-manggarai-dan-tujuan-kereta-yang-dilayaninya-253Q4DExsaE) memakai penomoran layanan 2025 dan struktur tiga tingkat. [Studi sirkulasi 2025, gambar 1](https://ejournal.ust.ac.id/index.php/ALUR/article/view/5276/3821#page=4) dan [foto tangga 2026](https://168railway.com/galeri/foto/station/6670) menjadi acuan akses transit. Beda tinggi 14 m, lebar atap, posisi tangga dan percabangan luar peron merupakan perkiraan. Tangga dan lantai transit bersifat visual. Pemain tetap berjalan di peron lintas yang dipilih. Di desktop, KRL yang tampak di tingkat lain merupakan rangkaian statis.
- [Lokasi depo](https://alurail.web.id/prasarana/depo-lokomotif-kereta-cipinang) diproyeksikan ke kedua bagian lintasan. [Riwayat Cipinang](https://stasiun.kereta.id/directory-stasiun/stasiun/stasiun-cipinang/) menyebut posisi di sisi utara. [Liputan perawatan pada November 2026](https://www.majalahlintas.com/depo-kereta-cipinang-bengkel-raksasa-di-balik-perjalanan-kereta-api/) menjelaskan kereta penumpang, makan dan pembangkit dalam satu rangkaian. Enam sepur servis dalam model memuat empat rangkaian parkir dan dua deret lokomotif. Panjang rangkaian, jenis kereta dan posisi parkir adalah contoh visual.
- [Karet](https://news.detik.com/berita/d-8642745/stasiun-karet-pensiun-anker-naik-turun-krl-di-stasiun-bni-mulai-hari-ini) tidak menjadi titik naik turun. Di Bekasi Timur simulator menggambarkan [palang sementara](https://www.liputan6.com/news/read/6326736/perlintasan-kereta-di-stasiun-bekasi-timur-kini-dipasangi-palang-pintu).

Untuk mengulang perbandingan, jalankan `node scripts/manggarai-check.mjs` saat server Vite aktif. Hasil di `work/mri-*.png` mencakup ketiga lintas, bagian bawah jembatan, tangga, ruang transit, dan kedua arah Cipinang.

### Pemeriksaan ulang Lin Bogor

Pada bagian utara, enam stasiun layang antara Jakarta Kota dan Manggarai tetap memakai dua peron sisi. Di selatan, [Bojonggede](https://id.wikipedia.org/wiki/Stasiun_Bojonggede) dan [Cilebut](https://id.wikipedia.org/wiki/Stasiun_Cilebut) mendapat peron tengah selain kedua sisi. Profil [Nambo](https://id.wikipedia.org/wiki/Stasiun_Nambo) memakai delapan jalur dan satu peron untuk penumpang. Di [Cibinong](https://www.168railway.com/galeri/foto/station/1818) model masih menyederhanakan operasi persilangan dengan akses peron pada kedua jalur. Foto [Cilebut](https://www.168railway.com/galeri/foto/station/5428), [Bogor](https://www.168railway.com/galeri/foto/station/7483) dan [Nambo](https://www.168railway.com/galeri/foto/station/2843) dipakai untuk pengecekan visual tambahan.

## Posisi peron dan lintas pelabuhan

- Pada [relasi Loop Line](https://www.openstreetmap.org/relation/15094545), titik berhenti dua arah di petak Cikarang–Jatinegara berjarak hingga sekitar 350 m satu sama lain. Pusat peron dihitung dari rata-rata jarak kedua arah terhadap Cikarang. Urutan sepur [Bekasi](https://en.wikipedia.org/wiki/Bekasi_railway_station) dibandingkan dengan [skema emplasemen dalam laporan KNKT 2026](https://laman.knkt.go.id/Repo/Files/Laporan/Perkeretaapian/2026/KNKT.26.04.03.02-Final-Report.pdf#page=23). Wesel dan posisi penyimpanan rangkaian tetap disederhanakan.
- [Relasi Tanjung Priuk](https://www.openstreetmap.org/relation/17193008) menyumbang lintasan dasar dan empat titik berhenti. Posisi JIS diproyeksikan ke rel. Dua perlintasan dengan atribut palang penuh di sekitar km 3,29 dan 6,37 dimodelkan dengan animasi dan suara. Perlintasan tanpa informasi palang tidak otomatis diberi palang.
- [Kampung Bandan](https://p2k.stekom.ac.id/ensiklopedia/Stasiun_Kampung_Bandan) memakai peron sisi tingkat atas di jalur 7 dan 8. Emplasemen bawah adalah latar visual. [JIS](https://news.detik.com/berita/d-8544476/serba-serbi-stasiun-jis-yang-resmi-beroperasi) memakai satu peron arah Jakarta Kota. Model stadion, bentang atap terminal, lingkungan dan elevasi merupakan pendekatan.
- [GAPEKA](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf#page=1311) dan [168Railway](https://168railway.com/gapeka-2026/krl/tanjungpriuk) memberi waktu terminal, urutan stasiun dan pola berhenti. [Daftar taspat](docs/taspat.md) mencatat batas dan pengecualian untuk simulasi.

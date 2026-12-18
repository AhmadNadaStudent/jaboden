<div align="center">

# 🚆 Jaboden

**Simulator KRL Jabodetabek 3D Berbasis Web (WebGL 2 · Three.js)**
*Lin Bogor · Lin Cikarang Loop Line · Lin Tanjung Priuk · Lin Rangkasbitung · Lin Tangerang · JR East Seri 205-46 · Peron Layang Manggarai · GAPEKA 2026*

[![Three.js](https://img.shields.io/badge/Three.js-0.182-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![WebGL 2](https://img.shields.io/badge/WebGL-2.0-990000?logo=webgl&logoColor=white)](https://registry.khronos.org/webgl/specs/latest/2.0/)
[![Lin Bogor](https://img.shields.io/badge/Lin_Bogor-27_Stasiun-A52432)](#koridor--stasiun)
[![GAPEKA 2026](https://img.shields.io/badge/Jadwal-GAPEKA_2026-D99B38)](#fitur-utama)

<br />

![Jaboden — Peron Layang Stasiun Manggarai saat Senja](docs/media/peron-manggarai.png)

</div>

---

**Jaboden** adalah simulasi 3D berbasis browser untuk menjelajahi peron layang 11–12 **Stasiun Manggarai** dan mengemudikan rangkaian delapan kereta **KRL Commuter Line JR East Seri 205 (205-46)** di **Lin Bogor**, **Lin Cikarang**, **Lin Tanjung Priuk**, **Lin Rangkasbitung** dan **Lin Tangerang** dalam dua arah dengan pencahayaan yang mengikuti waktu perjalanan. Dibangun menggunakan **Three.js**, **TypeScript**, dan **Vite** tanpa perlu instalasi engine tambahan.

> **English Summary:** *Jaboden* is an interactive 3D WebGL 2 KRL Jabodetabek (Jakarta Commuter Line) train simulator and Manggarai elevated station walkthrough built with Three.js, TypeScript, and Vite. Drive an 8-car JR East Series 205 EMU across 89 selectable platform scenes on the Bogor, Cikarang, Tanjung Priuk, Rangkasbitung and Tangerang lines with GAPEKA 2026 timetables, live opposing traffic, three-aspect block signaling, automatic platform-side doors, authentic bilingual PA/conductor announcements, and realistic cab & traction audio.

---

## 🎬 Cuplikan Gameplay

| Berangkat dari Manggarai | Berpapasan dengan KRL |
| --- | --- |
| ![Kamera luar saat KRL meninggalkan peron Manggarai](docs/media/manggarai-berangkat.gif) | ![Dari kabin, KRL tujuan Jakarta Kota melintas di jalur sebelah](docs/media/papasan-krl.gif) |

Sore di Lin Bogor. Dari kamera luar (`2`), lihat rangkaian meninggalkan Manggarai. Pindah ke kabin (`1`) untuk melihat KRL dari arah berlawanan. Saat bermain, dengarkan perubahan nada dan hempasan angin ketika kedua kereta berpapasan. GIF tidak memuat suara.

<details>
<summary>Mangga Besar–Jayakarta · siang dan malam</summary>

| Siang · 11.00 WIB | Malam · 20.00 WIB |
| --- | --- |
| ![KRL meninggalkan Mangga Besar pada siang hari](docs/media/perjalanan-siang.gif) | ![KRL meninggalkan Mangga Besar pada malam hari](docs/media/perjalanan-malam.gif) |

</details>

<details>
<summary>Arsip video versi Jakarta Kota–Depok</summary>

<div align="center">

![Gameplay Demo Jaboden — Kabin JR 205-46 & Kamera Luar](docs/media/gameplay-demo.gif)

</div>

</details>

### Galeri Tampilan

| Kabin Masinis JR 205-46 | Tampilan Eksterior & Rangkaian | Pemilih Rute & Jadwal GAPEKA 2026 |
| :---: | :---: | :---: |
| ![Kabin Masinis](docs/media/kabin-malam.png) | ![Eksterior JR 205-46](docs/media/peron-mangga-besar.png) | ![Pemilih Rute GAPEKA 2026](docs/media/pilihan-rute.png) |

---

## ✨ Fitur Utama

- **Dua cabang Lin Bogor** mengikuti geometri horizontal OpenStreetMap hingga Bogor (54,62 km) dan Nambo (50,77 km). Masing-masing memiliki 24 pemberhentian dari Jakarta Kota. KRL melintasi Gambir tanpa berhenti. [Catatan visual](STATIONS.md) menjelaskan penyederhanaan model.
- Pilih **Pindah stasiun** di kiri atas. Cari nama atau kode stasiun dan gunakan filter lintas. Manggarai menjadi titik awal saat membuka alamat utama. Klik nama rute untuk memilih cabang, arah, dan jadwal. Lintas bisa diganti tanpa memuat ulang halaman.
- **Kabin 3D & Rangkaian JR East Seri 205-46 (8 Kereta)** — Speedometer dan manometer rem analog (`MR / BC`), tuas *master controller* (`P1–P5`, `N`, `B1–B8`, `EB`), lampu indikator, *duty card* dinamis, radio KA, serta **animasi pintu geser otomatis sesuai sisi peron (kiri/kanan)**.
- **Jadwal GAPEKA 2026 & Lalu Lintas KRL Dinamis** — KRL di sepur sebelah mengikuti jam simulasi WIB, sistem sinyal blok 3 aspek (Merah / Kuning / Hijau), [taspat menurut petak, arah dan layanan](docs/taspat.md), dan mode langsir mundur 10 km/jam.
- **Dinamika Gerak Realistis (Goyangan & Kemiringan Belok)** — Simulasi goyangan suspensi bogie (*train sway*), sentakan wesel, anggukan rem/akselerasi, serta kemiringan rel otomatis ke dalam tikungan (*curve banking / cant*) pada kabin dan seluruh rangkaian 8 kereta, yang intensitasnya bisa diatur bebas (`0%–150%`) lewat menu **Pengaturan**.
- **Sistem Audio Kereta, Ambience Hidup & Announcer KRL Jabodetabek Autentik**:
  - **Menu Pengaturan Terpadu & Mixer 5 Kanal:** Kontrol volume `Master`, `SFX Kereta`, `Environment`, `Announcer PA`, dan `Iklan KRL`, pemilihan gaya PA, serta pengaturan gerakan kereta dalam satu menu HUD ringkas (tersimpan otomatis di browser).
  - **Pengumuman KRL** tersedia dalam empat mode. Kombinasi memadukan pengumuman otomatis dwibahasa dengan suara petugas saat pintu bergerak. Kondektur memakai mikrofon untuk seluruh pengumuman. Otomatis memakai suara stasiun dan jingle. Mati menonaktifkan PA. Pilih suara pria, wanita, atau pemilihan otomatis yang tetap selama satu perjalanan.
  - **Audio bebas diganti.** Di editor SFX versi lokal, pilih suara yang ingin diubah lalu gunakan rekaman sendiri. Untuk menimpa file asli, gunakan format yang sama. Editor menyimpan salinan lama di `work/sfx-backups/audio/`. Hak distribusi rekaman bawaan tetap mengikuti izin masing-masing sumber.
  - **Audio Traksi, Ambience & Kabin:** Suara motor mengikuti tabel `MOTOR_P1/P2/B1/B2`, roda lintas kecepatan, gesekan flens tikungan, benturan wesel, **efek Doppler & hempasan angin KRL berpapasan sesuai kecepatan relatif asli**, klakson 2 nada, pintu pneumatik, melodi **Westminster KAI** utuh 16 nada + suasana peron & senja kota *gapless*, **SFX mekanis deadman pedal**, serta tiga rekaman palang pintu. Suara palang memudar hingga senyap pada jarak 66 m. Rekaman utama berasal dari Indonesia, dua variasi dari Jepang.
  - **Akustik Kamera Adaptif:** Suara PA, iklan, mesin, dan kabin otomatis berubah antara sudut pandang dalam kabin (`1`), luar rangkaian (`2`), dan peron stasiun berikutnya (`3`).
- **Jelajah peron dan siklus waktu** memakai pencahayaan HDR dari pagi hingga malam, bayangan kontak, berkas cahaya matahari (*sun shafts*), *bloom*, dan dukungan kontrol desktop maupun layar sentuh.

---

## 🚀 Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** (direkomendasikan Node.js 24) dan browser yang mendukung **WebGL 2**.

```bash
# 1. Clone repositori
git clone https://github.com/AhmadNadaStudent/jaboden.git
cd jaboden

# 2. Pasang dependensi
npm ci

# 3. Jalankan server pengembangan
npm run dev
```

Buka URL lokal yang ditampilkan Vite (default `http://localhost:5173`).

- Tambahkan `?start=manggarai` pada URL untuk langsung memilih rute latihan cepat **Manggarai → Tebet**.
- Jalankan `npm run build` untuk pemeriksaan TypeScript dan build produksi ke folder `dist/`.
- Jalankan `npm run preview` untuk meninjau hasil build produksi secara lokal.

### Bagikan Pratinjau lewat ngrok (Opsional)

1. Simpan authtoken [ngrok](https://dashboard.ngrok.com/get-started/your-authtoken) di file `.env.local` pada root proyek:
   ```env
   NGROK_AUTHTOKEN=token_anda
   ```
2. Jalankan `npm run ngrok` untuk membuat build terbaru dan membuka tunnel HTTPS publik ke pratinjau `dist/`.

---

## 🎮 Kontrol

| Mode | Tombol | Fungsi |
| :--- | :--- | :--- |
| **Peron** | `W` `A` `S` `D` / Panah | Berjalan di peron |
| **Peron** | `Mouse` / `Shift` | Melihat sekeliling / berlari |
| **Masinis** | `W` / `S` / `X` | Tambah power (`P1–P5`) / Netral (`N`) / Tambah rem (`B1–B8`) |
| **Masinis** | `F` / `R` | Arah maju / langsir mundur (maks. 10 km/jam, saat berhenti) |
| **Masinis** | `Q` | Rem darurat (`EB`). Setelah berhenti, tekan `S` untuk lepas rem |
| **Masinis** | `Spasi` | Injak & lepas **Deadman Pedal** (minimal 1× per 60 detik) |
| **Masinis** | Tahan `H` / `Shift + H` | Klakson utama / kedua berbunyi sampai dilepas. Tombol Klakson di layar juga bisa ditahan. |
| **Masinis** | `P` / `Shift + P` | Putar pengumuman PA manual / ganti gaya PA (`Kombinasi` · `Kondektur` · `Otomatis` · `Mati`) |
| **Masinis** | `1` / `2` / `3` | Kabin / orbit kereta / peron berikutnya. Tekan `2` lagi untuk berganti antara kepala dan ekor |
| **Masinis** | Seret mouse / sentuh | Menoleh atau menggeser sudut pandang kamera |
| **Umum** | `M` | Buka atau tutup peta jaringan. Klik peta kecil di kabin atau ikon peta di peron. Waktu simulasi berhenti selama peta terbuka. |
| **Peta** | Seret / panah · roda mouse / cubit / `+` `−` | Geser dan ubah skala. Pilih stasiun untuk melihat jarak lurus. Di peron, pilih lin tujuan bila tersedia dan konfirmasi dengan **Pindah ke sini**. Saat mengemudi, perpindahan stasiun dinonaktifkan. `Home` kembali ke posisi kamu, `0` tampilkan seluruh jaringan, `Esc` batalkan konfirmasi atau tutup peta. |
| **Peta** | **KA aktif** | Tampilkan simulasi KRL (biru muda) dan KA jarak jauh (jingga). Pilih panah untuk melihat nomor KA, tujuan atau nama kereta, serta perkiraan kecepatan. |
| **Umum** | `B` | Masuk kabin dari peron. Untuk keluar, konfirmasi **Kembali ke peron** atau tekan `Esc` untuk membatalkan. |
| **Umum** | `Esc` | Jeda atau lanjutkan permainan. Saat pengaturan terbuka, tutup pengaturan dulu. |
| **Semua kamera** | Roda mouse, `+`, `-` atau cubit dua jari | Perbesar atau perkecil tampilan. Tombol `0` mengembalikan zoom awal |

Di layar sentuh, geser analog kiri untuk berjalan dan geser sisi lain layar untuk menoleh. Ketuk **Masinis** untuk masuk kabin. Ketuk **Luar** dua kali untuk mengorbit ujung belakang kereta.

Rute Bogor dan Nambo dapat dipilih tanpa memuat ulang halaman. Percabangan selatan Citayam mengikuti titik wesel pada data OpenStreetMap. Koridor utama tetap dua jalur dan cabang Nambo menjadi satu jalur setelah wesel. Simulasi mencakup delapan perlintasan berpalang termasuk [JPL 14](https://www.openstreetmap.org/node/4787536914) di relasi [16877210](https://www.openstreetmap.org/relation/16877210) dan [16877211](https://www.openstreetmap.org/relation/16877211). Detail pos, lebar jalan dan waktu gerak palang merupakan perkiraan.

---

### Android dan bermain offline

Buka versi produksi melalui HTTPS di Chrome Android. Di **Pengaturan**, tekan **Layar penuh**. Tunggu hingga tertulis **Siap dimainkan offline** sebelum memutus internet. Unduhan awal mencakup semua lintas dan audio lokal, sekitar 30 MB. Di menu Chrome, pilih **Instal aplikasi** atau **Tambahkan ke layar utama** jika tersedia. Buka lagi saat terhubung untuk mengambil pembaruan. Penghapusan data situs atau ruang penyimpanan yang menipis dapat menghapus cache.

Gunakan `npm run build` dan `npm run preview` untuk menguji secara lokal di localhost. Server pengembangan tidak memasang service worker. Alamat IP LAN melalui HTTP tidak mendukung instalasi offline.

### Grafis

Di **Pengaturan → Tampilan**, pilih Low, Med, High atau Ultra. Radius detail penuh bawaan adalah 175 m, 300 m dan 500 m untuk tiga preset pertama. Ultra memuat seluruh jaringan secara bertahap dan memakai detail **Adaptif** sesuai ukuran objek di layar dan zoom. Pilih **Tanpa LOD** untuk memaksa model lengkap. Geometri di luar jangkauan kamera tetap berada di RAM. Gunakan Ultra di PC dengan memori dan GPU yang memadai.

Di **Grafis lanjut**, ubah radius detail, target resolusi dinamis (mati, 30, 45, 60, 75, 90 atau 120 FPS), MSAA, occlusion culling, SSAO, bayangan matahari, refleksi layar (SSR) dan kabut secara terpisah. Misalnya, pilih Ultra lalu atur **Detail penuh** ke 500 m untuk mempertahankan efek tanpa memuat seluruh jaringan. **Pulihkan preset** mengembalikan setelan grafis bawaan preset terpilih.

Ultra memakai SSAO tinggi, tiga tingkat bayangan (hingga 4096, 4096 dan 2048 piksel per sisi), SSR untuk kaca dan panel baja JR 205, kabut volumetrik dan occlusion culling untuk kelompok objek statis. Resolusi dinamis menyesuaikan ukuran render antara 60% dan 100% per sisi saat adegan terus diperbarui. Ultra menargetkan 75 FPS. Hasilnya bergantung pada perangkat dan kepadatan adegan. Bayangan menengah diperbarui setiap 6 frame dan bayangan jauh setiap 24 frame, atau lebih cepat saat kamera atau matahari berpindah jauh. Tanpa dukungan HDR WebGL, efek layar dan MSAA dinonaktifkan.

Pengaturan menjeda perjalanan selama panel terbuka. **Terapkan dan mulai ulang** menyimpan perubahan grafis dan mengakhiri perjalanan. Menutup dengan tombol silang atau Esc membatalkan perubahan grafis yang belum diterapkan. Volume, gerakan dan tampilan FPS langsung berlaku.

Di wesel, masing-masing dari 16 bogie menghasilkan dua ketukan sesuai posisi kedua as rodanya. Simulator memilih satu dari tiga pasang rekaman untuk setiap rentang kecepatan. Batas peralihan suara pelan, sedang, dan cepat ada di 32,4 dan 64,8 km/jam. Untuk mengganti efek wesel di editor SFX, gunakan rekaman satu benturan. Simulator memakai hingga 180 milidetik sejak bunyi mulai terdengar.

Setiap melewati wesel, tiga atau empat bogie yang dipilih secara acak menambahkan denting besi pada kedua ketukan. Atur volumenya lewat **Wesel · Denting Besi**. Saat kereta berjalan pelan, rekaman stereo kabin berpadu dengan enam variasi ketukan. Kedua as bogie melewati titik yang sama dengan jarak 1,46 meter. Jarak antartitik bervariasi. Suara ini beralih bertahap ke deru biasa antara 18 dan 32 km/jam. Bunyi kampas mengikuti tekanan rem dan melunak menjelang berhenti. Gesekan flens mengikuti tikungan.

Di peron, dengung rel mulai terdengar dalam jarak 87,5 meter dengan setengah volume kamera luar. Arah hempasan angin mengikuti hidung kereta, sedangkan deru badan terdengar dari bagian rangkaian yang paling dekat. Pada kereta antarkota, suara pembangkit mengikuti gerbong terakhir. Klakson utama dan kedua meninggalkan gema stereo singkat saat tombol dilepas.

Saat KRL mulai bergerak, **Motor Traksi 3 · Tarikan Awal** terdengar sejak tuas masuk P1–P5. Besarnya tarikan mengikuti posisi tuas. Nada naik bersama kecepatan lalu lapisan awal memudar pada 12–26 km/jam. Melepas daya atau mengerem juga meredamnya.

Khusus **KA jarak jauh**, petugas peron mengangkat rambu hijau (Semboyan 40) pada 12 detik sebelum keberangkatan. Peluit kondektur (41) terdengar dari sisi kereta penumpang pada 9 detik, diikuti suling lokomotif (35) pada 4,15 detik sebelum berangkat. Angka ini mengatur tempo simulasi. Contohnya KA 2 Anggrek berangkat dari Bekasi pukul 08.24 WIB. Isyarat hanya muncul di stasiun asal dan pemberhentian antara. Kedua rekaman bisa disetel secara terpisah di SFX kategori Klakson/Pintu.

Kabut mengikuti jam simulasi WIB di semua preset. Kabut mulai terbentuk setelah tengah malam, paling tebal pukul 04.45–05.15, lalu hilang pukul 07.00. Ini siklus harian tetap. Pada siang hari, hanya objek dekat batas jarak pandang yang memudar.

Aktifkan **Tampilkan FPS** untuk melihat laju bingkai di kanan atas peron atau di kiri Pengaturan saat mengemudi. Di mode pengembang `/world`, angka FPS muncul di samping nama stasiun dan aktif secara bawaan jika belum ada pilihan tersimpan. Saat gambar statis, gim melewati render yang tidak perlu sehingga angkanya bisa turun.

Keramaian peron dan volume suara penumpang mengikuti jam simulasi WIB dan jadwal perjalanan. Peron cenderung ramai sekitar pukul 06.00–09.00 dan 16.00–19.00. Pola stasiun transit, permukiman, pusat kota, dan perkantoran berbeda. Kepadatan ini merupakan perkiraan hari kerja. Petugas tetap terlihat saat peron sepi.

### Turun dari kereta

Saat kereta telah berhenti di penanda stasiun antara, tekan **Esc** atau **Jeda**, lalu **Berhenti di sini**. Di tujuan akhir pilih **Lanjutkan eksplorasi**. Jam simulasi berjalan terus saat menjelajah. Tekan **B** atau **Masinis** untuk memulai perjalanan dari stasiun itu.

### Peta jaringan

Peta besar menampilkan posisi pada jam simulasi ketika peta dibuka. Kecepatan dan posisi KA di antara dua titik jadwal dihitung dari waktu lintas dan waktu berhenti. Minimap menampilkan jalur yang tersedia dalam model. Arah perjalanan hingga tujuan disorot dan jalur lain berwarna abu-abu. Jarak antarsepur diperbesar pada skala kecil agar tetap terbaca.

Kompresor menyala saat tekanan reservoir turun ke 680 kPa dan berhenti di 780 kPa. Simulasi audio memakai batas tekanan dan laju pengisian silinder dari `SFX/train.dat`. Pemakaian udara oleh rem dan pintu serta laju isi ulang reservoir merupakan perkiraan untuk suara. Daya pengereman tetap sama. Suara suspensi mengikuti arah kemiringan dan guncangan kereta. Gesekan flens mengikuti kelengkungan rel. Variasi bunyi wesel mengikuti kecepatan, jarak antarwesel dan lokasi percabangan Citayam.

Pengumuman otomatis memakai 183 klip ElevenLabs, termasuk panggilan dan nama untuk 84 stasiun. Mode kondektur memadukan cuplikan perjalanan dan suara sintetis. Pengumuman dan iklan berbagi pengeras suara dengan pantulan pendek di dalam kereta. Suara peron terdengar lebih jelas saat pintu terbuka. Dari kamera peron, suara kereta menguat saat mendekat. Membuka peta atau menjeda permainan juga menjeda rekaman.

Gim mengacak 13 iklan sesuai waktu yang tersedia sebelum pengumuman kedatangan. Iklan yang terlalu panjang menunggu petak yang lebih panjang. Riwayat putaran tersimpan di browser agar memuat ulang gim tidak mengulang iklan terakhir. Semua iklan melewati filter pengeras suara plafon KRL.

Untuk merekam ulang kondektur di ElevenLabs, jalankan `python scripts/conductor-scripts.py` dari direktori proyek. Hasil di `work/elevenlabs/kondektur/naskah-elevenlabs.zip` memisahkan teks aktif, teks yang baru tersedia pada PA otomatis, variasi tambahan, serta transkrip rekaman lapangan. Gunakan `daftar-klip.csv` untuk mencocokkan paragraf dengan nama klip pria dan wanita.

Di editor lokal (`/world?edit=1`), buka **SFX** lalu pilih klip. **File kustom** memakai salinan terpisah yang bisa dilepas lewat Reset. **Timpa file asli** mengganti isi berkas WAV atau MP3 di `SFX/` dengan format yang sama setelah konfirmasi. Batas unggahan 15 MB. Untuk membatalkan penimpaan, pilih kembali **Timpa file asli** dan ambil cadangan klip dari `work/sfx-backups/audio/`. Undo hanya mengubah pengaturan editor.

Chime stasiun memakai satu rangkaian dua nada dari `SFX/announcer/arr-B20.mp3` (6,16–8,48 detik). Jalankan `node work/extract-krl-announcer.mjs --chime` untuk memotong ulang chime ini saja.

Untuk memotong ulang suara otomatis, sediakan `BLOK 1 v1.mp3`, `BLOK 2 v2.mp3`, dan `BLOK 3 v2.mp3` di `work/elevenlabs/` lalu jalankan `python scripts/prepare-pa.py --elevenlabs`. Gunakan `python scripts/prepare-pa.py --check` untuk memeriksa bank suara tanpa berkas sumber.

## 🗺️ Koridor & Stasiun

### Berpapasan dengan kereta jarak jauh

![CC 206 dengan kereta eksekutif NGSS pada lintas empat jalur](docs/media/cc206.png)

Model dua kabin memakai nomor [CC 206 13 41, Depo Induk YK](https://168railway.com/galeri/foto/locomotive/11682). Panjang 15,849 m, lebar 2,743 m, dan tinggi 3,695 m dari kepala rel mengikuti [tabel 2 KNKT untuk CC 206 13 48](https://knkt.go.id/Repo/Files/Laporan/Perkeretaapian/2017/KNKT.17.10.05.02.pdf#page=20). Bentuk kaca, ceruk hidung, posisi komponen dan detail bogie ditaksir dari foto. Kamera pengujian di tepi jalur digunakan untuk cuplikan ini.

| [Ekonomi K3 Mild Steel](https://168railway.com/galeri/foto/rolling_stock/2459) | [Eksekutif K1 Stainless Steel New Generation](https://168railway.com/galeri/foto/rolling_stock/2421) |
| --- | --- |
| ![Pintu oranye dan jendela K3](docs/media/ekonomi-k3.png) | ![Panel magenta dan layar tujuan K1](docs/media/eksekutif-k1.png) |

KA jarak jauh bergerak searah dan berlawanan arah. Waktu lintas dan batas kecepatan per KA serta per petak mengikuti 144 perjalanan reguler pada [GAPEKA Jawa 2026](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf). KA Gambir melintasi Manggarai dan Matraman, sedangkan KA Pasar Senen melintasi Kramat dan Pondok Jati. Keduanya melewati Jatinegara, Bekasi, Tambun dan Cikarang. Pada petak empat jalur, KA juga dapat menyusul di pasangan rel terpisah. Penanda jingga di peta menandai KA jarak jauh.

Untuk mencoba, pilih Lin Cikarang dari Buaran menuju Klender pukul 08.32 atau Pondok Jati menuju Kramat pukul 10.07 WIB. Masuk ke mode masinis dan lihat kereta yang mendekat. Waktu di antara stasiun diinterpolasi. Penempatan wesel, model Mild Steel dan NGSS2 serta susunan sembilan atau sebelas kereta di belakang lokomotif merupakan pendekatan untuk simulasi. Perpindahan antarlintas di Manggarai dan Jatinegara dimodelkan per petak.

### Lin Cikarang Loop Line

Buka pemilih perjalanan lalu pilih **Lin Cikarang · Loop Line**. Gunakan **Via Manggarai** atau **Via Pasar Senen** untuk satu putaran Cikarang–Cikarang. Pada ruas timur yang dilalui dua kali, keterangan sisi di pemilih membedakan posisi dalam putaran.

- Satu putaran mengikuti sekitar **92,18 km** geometri [OSM](https://www.openstreetmap.org/relation/15094545). Ada 26 stasiun berbeda yang bisa dipilih. Peron lama Karet menjadi penanda lintasan antara BNI City dan Tanah Abang setelah [pengalihan layanan ke BNI City](https://rri.co.id/regional/2690460/layanan-penumpang-stasiun-karet-dialihkan-ke-stasiun-bni-city). Pasar Senen hanya melayani arah Kemayoran dalam pola ini.
- Lalu lintas KRL memakai 388 perjalanan, termasuk relasi pendek. Pemilih perjalanan mencakup 156 perjalanan pendek serta 79 pasangan perjalanan dari [GAPEKA Jawa 2026](https://djka.kemenhub.go.id/uploads/202611/KP%20DJKA%20116%20TAHUN%202026%20GAPEKA%20JAWA.pdf), termasuk 11 putaran penuh dari Cikarang. Waktu perhentian tanpa angka menit diestimasi berdasarkan jarak. Ini bukan jadwal langsung. Lihat juga [jadwal Cikarang di 168Railway](https://www.168railway.com/gapeka-2026/krl/stasiun/cikarang).
- Palang muncul di 26 titik sepanjang putaran, termasuk kunjungan ulang ke perlintasan ruas timur. Posisi sinyal, wesel, tinggi rel, lingkungan, waktu palang dan tata bangunan merupakan pendekatan. [Catatan per stasiun](STATIONS.md#perbandingan-lin-cikarang) merinci sumber dan perbedaan.
- Peta masinis mengikuti arah jalan kereta. Skala berubah saat mendekati penanda berhenti. Panjang penggaris di kiri bawah sama dengan satu sisi kotak kisi, dari 100 m hingga 1 km. Panah kuning menunjukkan utara, garis kuning melintang menunjukkan perlintasan. Geser tuas power dan rem atau gunakan tombol dan pintasan yang tersedia.
- Lintas ini masih memakai rangkaian delapan kereta yang sama. Pengumuman di stasiun tanpa rekaman nama memakai bunyi tanda serta rekaman pintu.

Pengumuman stasiun berikutnya memakai 30 potongan suara dari [rekaman pertama](https://youtu.be/cKoANqbuhAE) dan [rekaman kedua](https://youtu.be/WzA7Op0HU7c) untuk 24 nama stasiun. Waktu potong tercantum di [skrip persiapan](scripts/prepare-loop-pa.mjs). Rekaman khusus Pasar Senen dan Sudirman belum tersedia. Izin redistribusi rekaman perlu diperiksa sebelum publikasi.

### Lin Tanjung Priuk

Pilih **Lin Tanjung Priuk** atau cari **JIS**, **Priuk** atau **Priok** di pemilih stasiun. Tersedia 32 keberangkatan per arah sejauh sekitar 7,93 km. Kereta dari Jakarta Kota singgah di Kampung Bandan dan Ancol lalu melewati JIS. Dari Tanjung Priuk, kereta juga berhenti di JIS. Lihat [jadwal 168Railway](https://168railway.com/gapeka-2026/krl/tanjungpriuk) dan [catatan pemodelan](STATIONS.md#posisi-peron-dan-lintas-pelabuhan).

### Lin Rangkasbitung dan Lin Tangerang

Buka **Pindah stasiun** dan pilih **Rangkas** atau **Tangerang**. Di menu perjalanan, pilih arah, pasangan stasiun, dan jam keberangkatan. Untuk mencoba satu petak pendek, pilih Cicayur–Jatake atau Grogol–Pesing.

| Koridor | Stasiun | Jarak simulasi | Perjalanan reguler dalam game |
| --- | ---: | ---: | ---: |
| Tanah Abang–Rangkasbitung | 20 | 72,84 km | 193 termasuk relasi pendek |
| Duri–Tangerang | 11 | 19,46 km | 121 |

Jarak diukur dari pusat peron ke pusat peron. Buka [catatan lintas barat](docs/west-stations.md) untuk sumber, cakupan, dan batas rekonstruksi.

### Lin Bogor

Hentikan rangkaian dalam jarak **±8 meter** dari penanda 8 kereta di setiap peron. Pintu di sisi peron akan membuka dan menutup otomatis selama waktu berhenti (*dwell*) 25 detik di stasiun antara, lalu berhenti penuh di stasiun tujuan akhir.

<details>
<summary><strong>Lihat 27 pemberhentian dan lintasan langsung di Gambir</strong></summary>

1. `B01` **Jakarta Kota** *(Jalur 11)*
2. `B02` **Jayakarta**
3. `B03` **Mangga Besar**
4. `B04` **Sawah Besar**
5. `B05` **Juanda**
6. `B06` *Gambir (melintas langsung tanpa berhenti)*
7. `B07` **Gondangdia**
8. `B08` **Cikini**
9. `B09` **Manggarai** *(Transit · Area walkthrough peron layang 11–12)*
10. `B10` **Tebet**
11. `B11` **Cawang**
12. `B12` **Duren Kalibata**
13. `B13` **Pasar Minggu Baru**
14. `B14` **Pasar Minggu**
15. `B15` **Tanjung Barat**
16. `B16` **Lenteng Agung**
17. `B17` **Universitas Pancasila**
18. `B18` **Universitas Indonesia**
19. `B19` **Pondok Cina**
20. `B20` **Depok Baru**
21. `B21` **Depok**
22. `B22` **Citayam**

| Cabang Bogor | Cabang Nambo |
|---|---|
| Bojong Gede | Pondok Rajeg |
| Cilebut | Cibinong |
| Bogor | Nambo |

</details>

---

## Pengujian

- Dengan server Vite aktif, jalankan `node scripts/west-check.mjs` untuk menguji kedua lintas barat. Jalankan `node scripts/station-review.mjs west --west` untuk menghasilkan 39 gambar di `work/stations-west`.

Jalankan `npm run dev` dan buka terminal kedua di direktori proyek. Tes menggunakan Chrome terpasang dan server Vite di `http://127.0.0.1:5173`. Atur `CHROME_PATH` atau `JABODEN_URL` untuk lokasi lain.

- `npm run build` memeriksa TypeScript dan membuat bundel produksi.
- `npm test -- --logic` memeriksa kedua arah, jadwal, penanda berhenti, pintu, posisi matahari, batas dinding, dan Web Audio.
- `node scripts/settings-check.mjs` memeriksa pengaturan desktop dan Android, navigasi, penyimpanan, dan pemulihan preset.
- `node scripts/crowd-check.mjs` menguji profil kepadatan semua stasiun, pergantian hari, jumlah penumpang serta bayangannya di Manggarai dan Citayam.
- `node scripts/effects-check.mjs` memeriksa render setiap preset, radius detail, siklus kabut, bayangan dan resolusi dinamis.
- `node scripts/performance-check.mjs` mengukur render Ultra 1080p di Manggarai dan kabin dengan server Vite aktif. Uji ini mengukur kecepatan render tanpa batas refresh layar. Gunakan HUD untuk memantau FPS selama permainan.
- `node scripts/world-check.mjs` memeriksa koordinat, FPS, keselarasan peta dasar pada lima stasiun, ekspor GLB dan tata letak layar sentuh.
- `node scripts/explore-stop-check.mjs` memeriksa perjalanan ke peron saat jeda dan di stasiun akhir pada desktop dan emulasi Android.
- `node scripts/offline-check.mjs` memeriksa layar penuh dan mode masinis offline lewat Chrome dengan emulasi Android pada server preview port 4173.
- `node scripts/pa-library-check.mjs` memeriksa urutan pengumuman tiap lintas dan mendekode semua klip PA.
- `node scripts/pa-check.mjs` menjalankan audio asli pada jam Web Audio, termasuk jeda, pergantian stasiun dan petak pendek Sudirman–BNI City. Tes gagal jika klip berhenti sebelum waktunya.
- `node scripts/train-sfx-check.mjs` memeriksa tarikan awal, siklus kompresor, pengisian rem, suspensi, gesekan flens dan variasi wesel dengan Web Audio di Chrome.
- `node scripts/departure-check.mjs` memeriksa pemicu keberangkatan semua KA jarak jauh, posisi petugas, gerakan rambu, arah suara dan waktu mulai kedua klip.
- `node scripts/sfx-replace-check.mjs` menguji penggantian WAV dan MP3, cadangan, pembatalan, dan pemutaran ulang PA di salinan proyek sementara.
- `node scripts/service-check.mjs` memeriksa peta, pedal, konfirmasi, lebar speedometer, dan sampel kecepatan KA jarak jauh setiap menit selama sehari.
- `node scripts/audit-track.mjs` memeriksa jarak perlintasan pada salinan relasi OSM lokal di `work/`. Opsi `--write` membuat ulang [posisi wesel](src/switches.json) (© kontributor OpenStreetMap, ODbL 1.0). Data ini mencakup peralatan wesel, suara roda dan guncangan. Lengkung sepur cabang tetap merupakan pendekatan.
- `node scripts/stock-check.mjs` mengukur panjang, lebar, tinggi dan lebar kaca CC 206 pada dua ketinggian. Hasil render depan, samping, dan serong serta K1, K3 dan kereta pembangkit disimpan di `work/stock-*.png`.
- `node scripts/intercity-check.mjs` memeriksa waktu lintas Bekasi, sambungan jalur KA jarak jauh, waktu bebas palang dan dua pertemuan dari menu perjalanan.
- `node scripts/priuk-check.mjs` memeriksa 64 jadwal, dua arah, batas 40 km/jam dan pola berhenti JIS.
- `node scripts/loop-check.mjs` memeriksa geometri, kompas, skala peta pada kedua arah, palang, pintu, kendali, dan pemberhentian kedua arah Cikarang.
- `npm test` juga menguji antarmuka di desktop dan ponsel.
- `node scripts/touch-check.mjs` menguji analog, zoom, kamera ekor, perpindahan rute tanpa muat ulang, dan tampilan simpang lewat emulasi sentuh Chrome.
- `npm test -- --all-stations` menambahkan kunjungan ke setiap peron dan menyimpan screenshot di `work/`.

## 🧱 Arsitektur & Teknologi

| Komponen | Teknologi / Sumber |
| :--- | :--- |
| **Rendering 3D & Post-processing** | [Three.js](https://threejs.org/) (`WebGLRenderer`, ACES Filmic, HDR Sky, Bloom, Contact Shadows) |
| **Bahasa & Bundler** | TypeScript 5.9 + Vite 7 |
| **Audio Engine** | Web Audio API (`src/audio.ts`, `src/announcer.ts`, `src/sfx.ts`) |
| **Geometri & Elevasi Lintasan** | OpenStreetMap (`relation/16877210` dan `relation/16877211`, ODbL 1.0) dan estimasi elevasi |
| **Jadwal Operasional** | GAPEKA Jawa 2026 (`src/timetable.json`), `src/timetable-priuk.json`, `src/traffic-cikarang.json`, `src/timetable-cikarang.json` dan `src/timetable-intercity.json` |

---

## Roadmap pengembangan

- [ ] **Jakarta–Malang.** Perpanjang rute hingga Malang, lengkap dengan stasiun pemberhentian dan jadwal perjalanan antarkota.
- [ ] **Seluruh Jawa.** Hubungkan jalur utara, jalur selatan, dan lintas cabang secara bertahap sampai jaringan mencakup seluruh Pulau Jawa.

Kedua target ini belum tersedia di versi sekarang.

<sub>Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](public/CREDITS.txt) · [OpenFreeMap](https://openfreemap.org/) · © [OpenMapTiles](https://openmaptiles.org/) · [Lisensi MIT](public/TOKYO-PLATFORM-LICENSE.txt)</sub>

---

<div align="center">
<sub>Dibuat untuk para pecinta perkeretaapian Indonesia · <code>jaboden</code> · KRL Commuter Line Jabodetabek 3D Web Simulator</sub>
</div>

"""Export reading copies and a file-by-file inventory for both crew voices."""
import csv
import runpy
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

pa = runpy.run_path('scripts/prepare-pa.py')
crew = Path('work/elevenlabs/kondektur')
out = crew / 'naskah-elevenlabs'
out.mkdir(parents=True, exist_ok=True)
files = {p.stem for p in pa['OUT'].glob('*.mp3')}
stops = {s.lower().replace(' ', '-'): s for s in pa['NAMES']}
transfers = {'manggarai', 'citayam', 'jatinegara', 'tanah-abang', 'duri', 'kampung-bandan'}

# Normalized field takes. The remaining active lines come from the same text
# as the PA build, including its spelling hints for synthesized station names.
field = {
    'pria': {
        'open': 'Hati-hati, pintu dibuka. Hati-hati, pintu dibuka.',
        'open-2': 'Hati-hati, pintu dibuka. Hati-hati, pintu dibuka.',
        'close': 'Pintu ditutup. Pintu ditutup.',
        'close-2': 'Pintu ditutup. Kembali, hati-hati, pintu ditutup.',
        'belongings': 'Kami mengimbau kepada seluruh penumpang untuk selalu menjaga barang bawaan Anda, terutama barang di atas rak bagasi.',
    },
    'wanita': {
        'open': 'Hati-hati, pintu dibuka. Hati-hati, pintu dibuka.',
        'open-2': 'Hati-hati, pintu dibuka. Hati-hati, pintu dibuka.',
        'close': 'Hati-hati, pintu akan ditutup. The train doors will be closed. Hati-hati, pintu akan ditutup.',
        'close-2': 'Hati-hati, pintu akan ditutup. Hati-hati, pintu akan ditutup.',
        'belongings': 'Kami mengimbau kepada para pelanggan Commuter Line agar selalu berhati-hati dengan barang bawaan Anda, terutama yang berada di atas rak bagasi.',
    },
}
advice = {
    'disembark': 'Bagi para penumpang yang berada di dekat pintu, mohon berikan jalan kepada penumpang yang hendak turun terlebih dahulu.',
    'underpass': 'Untuk keselamatan dan kenyamanan, silakan gunakan underpass untuk menyeberang.',
    'crossing': 'Bila hendak menyeberang perlintasan, harap berhati-hati dan perhatikan rambu serta arahan petugas.',
    'gap-en': 'Watch your step, and please mind the platform gap.',
    'next-en': 'Next station.',
    'final-en': 'This is the last station. Please mind your belongings. Thank you for commuting with Kereta Commuter Indonesia.',
}
extra = {
    'left': 'Hati-hati, pintu sebelah kiri akan dibuka. Perhatikan celah antara kereta dan peron.',
    'right': 'Hati-hati, pintu sebelah kanan akan dibuka. Perhatikan celah antara kereta dan peron.',
    'stand-clear': 'Mohon tidak bersandar pada pintu kereta. Beri kesempatan kepada penumpang yang akan turun terlebih dahulu.',
    'luggage': 'Sebelum turun, periksa kembali barang bawaan Anda. Pastikan tidak ada yang tertinggal, tertukar, atau berpindah tangan.',
    'priority-full': 'Mohon berikan tempat duduk prioritas kepada lansia, ibu hamil, penumpang yang membawa balita, dan penyandang disabilitas.',
    'clean-full': 'Mohon jaga kebersihan kereta. Simpan sampah Anda dan buang di tempat sampah yang tersedia di stasiun tujuan.',
}
originals = {
    'pria': [
        field['pria']['belongings'],
        'Karena kehilangan barang merupakan tanggung jawab penumpang.',
        'Serta kami mengimbau kepada seluruh penumpang untuk selalu menjaga kebersihan di dalam rangkaian kereta, dengan tidak makan dan minum serta tidak membuang sampah. Sampah dapat dibuang di stasiun tujuan Anda.',
        'Atas perhatiannya kami ucapkan terima kasih.',
        'Stasiun berikut, stasiun Sawah Besar.',
        'Pintu ditutup. Kembali, hati-hati, pintu ditutup. The train doors will be closed. Pintu ditutup.',
        'Hati-hati, pintu dibuka. Hati-hati, pintu dibuka. The train doors will be opened. Pintu dibuka.',
        'Periksa kembali tiket serta barang bawaan Anda. Pastikan tidak tertinggal.',
        'Hati-hati, mohon perhatikan celah antara peron dengan kereta. Utamakan selalu keselamatan diri Anda. Pintu yang akan dibuka, pintu sebelah kiri dari arah laju kereta.',
    ],
    'wanita': [
        'Kami mengimbau kepada para pelanggan Commuter Line agar selalu memberikan kursi prioritas pada lansia, ibu hamil, ibu dengan balita, dan disabilitas. Atas perhatiannya kami ucapkan terima kasih.',
        'Hati-hati, pintu sebelah kanan akan dibuka. Hati-hati, pintu dibuka. The train doors will be opened.',
        field['wanita']['close'],
        field['wanita']['belongings'] + ' Pastikan tidak tertinggal, tertukar, maupun berpindah tangan. Kehilangan barang bukan merupakan tanggung jawab KAI Commuter. Atas perhatiannya kami ucapkan terima kasih.',
        'Kami mengimbau kepada para pelanggan Commuter Line, selama dalam perjalanan Commuter Line tidak diperkenankan makan dan minum di dalam rangkaian Commuter Line. Dan kami mengimbau agar tidak membuang sampah sembarangan di dalam rangkaian Commuter Line. Buanglah sampah pada tujuan akhir Anda. Atas perhatiannya kami ucapkan terima kasih.',
        'Sebelum Anda turun, periksa dan teliti kembali tiket serta barang bawaan Anda. Pastikan tidak tertinggal. Hati-hati saat melangkah. Perhatikan celah peron dengan kereta demi keselamatan Anda.',
    ],
}

# Keep the field transcripts exportable without the local recording archive.
take_names = {
    'pria': 'barang-bawaan kehilangan kebersihan terima-kasih sawah-besar pintu-tutup pintu-buka periksa-barang pintu-kiri',
    'wanita': 'prioritas pintu-kanan pintu-tutup barang-bawaan kebersihan celah-peron',
}
cuts = [f'{role}/{n:02}-{name}.wav' for role, names in take_names.items()
        for n, name in enumerate(names.split(), 1)]
if (crew / 'potongan.csv').exists():
    with (crew / 'potongan.csv').open(encoding='utf-8-sig') as f:
        assert cuts == [row['klip'] for row in csv.DictReader(f)], 'Field take order changed'
rows = []
outputs = []


def write(name, value):
    path = out / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value.strip() + '\n', encoding='utf-8')
    outputs.append(path)


for role in field:
    text = {key: line for voice, key, line in pa['scripts']() if voice == role}
    text.update(field[role])
    spoken = {key: text['stop-'+key].rstrip('.') for key in pa['RECORDED']}
    groups = {
        '01-ucapan': {key: text[key] for key in pa['MIC']},
        '02-nama-stasiun': {'stop-'+k: v+'.' for k,v in spoken.items()},
        '03-imbauan-dan-inggris': advice,
        '04-stasiun-berikutnya': {'next-'+k: 'Stasiun berikutnya, ' +
            ('Stasiun Transit ' if k in transfers else '') + v + '.' for k,v in spoken.items()},
        '05-tiba-di-stasiun': {'arrival-'+k: 'Sesaat lagi kita akan tiba di Stasiun '+v+'.' for k,v in spoken.items()},
        '06-variasi': extra,
    }
    lines = {key: line for group in groups.values() for key,line in group.items()}
    active = {key for key in lines if role+'-'+key in files}
    automatic = {name[5:] for name in files if name.startswith('auto-')}
    assert not (automatic - lines.keys()), automatic - lines.keys()
    assert {role+'-'+k for k in active} == {n for n in files if n.startswith(role+'-')}
    for group, entries in groups.items():
        write(f'{role}/{group}.txt', '\n\n'.join(entries.values()))
        for n,(key,line) in enumerate(entries.items(),1):
            status = 'Ada' if key in active else 'Hanya PA otomatis' if key in automatic else 'Usulan'
            rows.append([role, group, n, status, role+'-'+key+'.mp3', line])
    source = [path for path in cuts if path.startswith(role+'/')]
    write(f'{role}/07-transkrip-lapangan.txt', '\n\n'.join(originals[role]))
    for n,(path,line) in enumerate(zip(source, originals[role], strict=True),1):
        rows.append([role, '07-transkrip-lapangan', n, 'Referensi asli', path, line])
    print(role, len(active), 'active,', len(automatic - active), 'automatic only,', len(source), 'field takes')

manifest=out/'daftar-klip.csv'
with manifest.open('w', newline='', encoding='utf-8-sig') as f:
    writer=csv.writer(f)
    writer.writerow(['suara','berkas_teks','urutan','status','nama_klip','teks_baca'])
    writer.writerows(rows)
outputs.append(manifest)
write('BACA-DULU.txt', '''Naskah kondektur Jaboden

Pilih folder pria atau wanita sesuai suara yang akan direkam. Salin isi satu berkas TXT ke ElevenLabs. Beri jeda antarparagraf agar tiap ucapan mudah dipotong. Nomor paragraf dan nama berkas audio tercantum dalam daftar-klip.csv.

01 dan 02 memuat 97 klip aktif per suara. Rekam “stasiun berikutnya” dan “sesaat lagi” dengan intonasi menggantung. Gim menyambung potongan itu dengan nama stasiun. Dua versi pintu dapat dibaca dengan intonasi berbeda walaupun kata-katanya sama. Beberapa ejaan nama mengikuti panduan pelafalan di gim.

03 dan 04 memuat 90 klip yang sudah ada untuk PA otomatis saja. 05 dan 06 memuat 90 usulan tambahan. Ini bahan rekaman cadangan. Gim belum memanggil klip kondektur tambahan itu secara terpisah.

07 berisi transkrip dengar dari folder bersih, sesuai urutan potongan.csv. Ejaan dan tata bahasa Inggris dirapikan untuk dibaca ulang. Bagian samar pada ucapan pintu pria dan akhir imbauan celah peron wanita ditulis sebatas kalimat yang dapat dipahami. Bunyi mikrofon, obrolan penumpang, serta penggalan kalimat di batas klip diabaikan.
''')
with ZipFile(crew/'naskah-elevenlabs.zip', 'w', ZIP_DEFLATED) as archive:
    for path in outputs:
        archive.write(path, path.relative_to(out))

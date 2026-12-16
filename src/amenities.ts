import * as T from 'three';
import { Model, paint, canvasTexture, random } from './model';
import { weatherSurface, type Environment } from './surfaces';

type Register = (x:number,z:number,width:number,length:number) => void;
const inox = paint(0xaaa89f,.42,.43), rim = paint(0x60645e,.5,.35);
const navy = paint(0x22343c), black = paint(0x181c1c), enamel = paint(0xe1dccb);
const warm = new T.MeshStandardMaterial({color:0xffeed7,emissive:0xffddb0,emissiveIntensity:3.7});
const colors = [0x2c7655,0xdf9e29,0x366083].map(c=>paint(c,.48,.25));

export function binLabels() {
  return ['BOTOL PLASTIK','KALENG / KACA','KERTAS / LAIN'].map((name,i)=>canvasTexture(320,320,c=>{
    c.fillStyle=['#16634d','#1c5578','#9a651a'][i];
    c.fillRect(0,0,320,320);
    c.fillStyle='#ffffff14';c.fillRect(0,0,320,74);
    c.strokeStyle='#f7f3e8'; c.fillStyle='#f7f3e8';
    c.lineWidth=8;
    c.strokeRect(10,10,300,300);
    c.textAlign='center';
    c.font='bold 24px Arial'; c.fillText('DAUR ULANG',160,48);
    c.font='bold 30px Arial'; c.fillText(name,160,268,276);
    c.font='20px Arial'; c.fillStyle='#f2e5c6';
    c.fillText(['PET BOTTLES','CANS & GLASS','PAPER / OTHER'][i],160,295);
    c.fillStyle='#f7f3e8';
    c.save();c.translate(160,146);
    if(i===0){
      c.strokeRect(-14,-66,28,14);
      c.beginPath();c.moveTo(-12,-48);c.lineTo(-28,-22);c.lineTo(-28,58);
      c.lineTo(28,58);c.lineTo(28,-22);c.lineTo(12,-48);c.closePath();c.stroke();
      c.fillRect(-26,-8,52,32);
    } else if (i===1) {
      c.beginPath();c.roundRect(-28,-52,56,106,10);c.stroke();
      c.fillRect(-22,-60,44,8);c.fillRect(-26,-16,52,28);
    } else {
      c.strokeRect(-36,-54,72,96);
      for(let j=0;j<4;j++)c.fillRect(-22,-32+j*18,44,7);
    }
    c.restore();
  }));
}

export function vendingHeader() {
  return canvasTexture(1024,192,c=>{
    c.fillStyle='#f2f4f2';c.fillRect(0,0,1024,192);
    c.fillStyle='#1c8899';c.fillRect(838,0,186,192);
    c.fillStyle='#177c8c';c.font='bold 104px Arial';c.textAlign='left';
    c.fillText('segar+',28,128);
    c.fillStyle='#243b4a';c.font='bold 39px Arial';
    c.fillText('Segar sejenak di stasiun.',392,102);
    c.fillStyle='#5c727e';c.font='24px Arial';
    c.fillText('MINUMAN DINGIN  •  NON-TUNAI / QRIS',394,142);
    c.fillStyle='#ffffff';c.font='bold 64px Arial';c.textAlign='center';
    c.fillText('24j',931,118);
  });
}

export function vendingLower() {
  return canvasTexture(768,256,c=>{
    const g=c.createLinearGradient(0,0,768,256);
    g.addColorStop(0,'#175878');g.addColorStop(.6,'#1f7a8c');g.addColorStop(1,'#14425c');
    c.fillStyle=g;c.fillRect(0,0,768,256);
    c.fillStyle='#ffffff1c';
    for(let i=0;i<5;i++){c.beginPath();c.arc(120+i*140,210,75+i*14,0,Math.PI*2);c.fill()}
    c.fillStyle='#f4fbfc';c.font='bold 42px Arial';c.fillText('Tap KMT / QRIS / e-Money',36,92);
    c.fillStyle='#bfe8ee';c.font='28px Arial';c.fillText('Pilih nomor minuman  →  Tap kartu  →  Ambil di bawah',36,144);
    c.fillStyle='#ffcf52';c.fillRect(36,174,168,42);
    c.fillStyle='#112b3e';c.font='bold 24px Arial';c.fillText('KAI COMMUTER',48,203);
  });
}

// Crisp 3-shelf illuminated beverage display with distinct bottles/cans,
// price tags in Rupiah, cold/warm strip and glowing push buttons.
export function drinks() {
  return canvasTexture(1024,1024,c=>{
    c.fillStyle='#1f2529'; c.fillRect(0,0,1024,1024);
    const catalog=[
      {name:'JERUK',sub:'PULPY',body:'#e89128',cap:'#d97c18',ink:'#fff7e0',price:'7.000',can:false,hot:false},
      {name:'LEMON',sub:'SODA',body:'#dfd342',cap:'#c9bc28',ink:'#24311b',price:'6.500',can:false,hot:false},
      {name:'KOPI',sub:'HITAM',body:'#7a4f33',cap:'#3b281c',ink:'#f8ebd0',price:'8.000',can:true,hot:true},
      {name:'KOLA',sub:'KLASIK',body:'#2c1e1d',cap:'#c22929',ink:'#ffffff',price:'7.500',can:false,hot:false,label:'#bd272c'},
      {name:'ION+',sub:'SPORT',body:'#c8e7f0',cap:'#2980b9',ink:'#14507a',price:'7.000',can:false,hot:false,label:'#4ea8d4'},
      {name:'TEH',sub:'MELATI',body:'#d97b38',cap:'#b85e24',ink:'#fff6e0',price:'5.500',can:false,hot:false},
      {name:'TIRTA',sub:'MINERAL',body:'#dceef4',cap:'#1e86a8',ink:'#135875',price:'5.000',can:false,hot:false,label:'#eef8fb'},
      {name:'TEH',sub:'HIJAU',body:'#a2b844',cap:'#276c47',ink:'#193a1d',price:'6.000',can:false,hot:false},
      {name:'SODA',sub:'BIRU',body:'#4287c7',cap:'#2b6299',ink:'#f5fbff',price:'7.000',can:false,hot:false},
      {name:'LATTE',sub:'SUSU',body:'#d69b5a',cap:'#6c4424',ink:'#2b1a0e',price:'9.000',can:true,hot:true,label:'#f2e6cf'},
    ];
    for(let row=0;row<3;row++) {
      const base=row*340;
      const bg=c.createLinearGradient(0,base,0,base+268);
      bg.addColorStop(0,'#464e54');bg.addColorStop(.16,'#d8dede');bg.addColorStop(.82,'#eef0ec');bg.addColorStop(1,'#8a9092');
      c.fillStyle=bg;c.fillRect(0,base,1024,268);
      // Shelf floor shadow
      c.fillStyle='#3b4145';c.fillRect(0,base+258,1024,14);
      // Price & button rail
      c.fillStyle='#2b3136';c.fillRect(0,base+272,1024,68);
      for(let j=0;j<10;j++){
        const item=catalog[(j+row*3)%catalog.length];
        const cx=51+j*102;
        c.save();c.translate(cx,base+258);
        // Drop shadow behind bottle
        c.fillStyle='#00000028';c.beginPath();c.ellipse(5,-6,30,8,0,0,Math.PI*2);c.fill();
        if(item.can){
          const g=c.createLinearGradient(-31,0,31,0);
          g.addColorStop(0,'#2b2420');g.addColorStop(.25,item.body);g.addColorStop(.75,item.body);g.addColorStop(1,'#1e1917');
          c.fillStyle=g;c.beginPath();c.roundRect(-31,-172,62,170,8);c.fill();
          c.fillStyle='#c5c9c8';c.fillRect(-26,-178,52,8);
        }else{
          const g=c.createLinearGradient(-32,0,32,0);
          g.addColorStop(0,'#4f5456');g.addColorStop(.22,'#ffffff');g.addColorStop(.45,item.body);g.addColorStop(.85,item.body);g.addColorStop(1,'#3a4144');
          c.fillStyle=g;c.beginPath();c.roundRect(-32,-188,64,186,15);c.fill();
          // Bottle neck & coloured cap
          c.fillStyle='#d8e4e6';c.fillRect(-15,-214,30,28);
          c.fillStyle=item.cap;c.beginPath();c.roundRect(-17,-232,34,20,4);c.fill();
        }
        // Wrap-around label
        c.fillStyle=item.label??item.body;
        c.fillRect(-31,-148,62,104);
        c.fillStyle='#ffffff2b';c.fillRect(-31,-148,62,16);
        c.fillStyle=item.ink;c.textAlign='center';
        c.font='bold 18px Arial';c.fillText(item.name,0,-102,56);
        c.font='bold 13px Arial';c.fillText(item.sub,0,-78,56);
        c.fillRect(-18,-62,36,3);
        // Vertical specular glass highlight
        c.fillStyle='#ffffff55';c.fillRect(-22,-176,8,162);
        c.restore();
        // Cold (blue) / Warm (red) indicator strip
        c.fillStyle=item.hot?'#c73a2b':'#1d89c4';
        c.fillRect(10+j*102,base+274,82,9);
        // Price tag
        c.fillStyle='#f7f5ee';c.fillRect(10+j*102,base+285,82,25);
        c.fillStyle='#192228';c.textAlign='center';c.font='bold 16px Arial';
        c.fillText('Rp'+item.price,cx,base+303,78);
        // Illuminated oval push button
        c.fillStyle=item.hot?'#ff986e':'#7ae8ff';
        c.beginPath();c.roundRect(cx-22,base+315,44,17,8);c.fill();
        c.strokeStyle='#152129';c.lineWidth=2;c.stroke();
      }
    }
    // Crisp glass sheen streaks
    for(let n=0;n<3;n++){
      c.fillStyle='#ffffff18';c.beginPath();c.moveTo(n*190+30,0);c.lineTo(n*190+115,0);
      c.lineTo(n*190+540,1024);c.lineTo(n*190+455,1024);c.fill();
    }
  });
}

export function amenities(m:Model, block:Register, env:Environment) {
  for(const mat of [inox,rim,enamel,navy,...colors]) weatherSurface(mat,env.aggregate);
  const labels=binLabels(), product=drinks(), header=vendingHeader(), lowerArt=vendingLower();
  const ad=canvasTexture(462,820,c=>{
    c.fillStyle='#116765';c.fillRect(0,0,462,820);
    c.fillStyle='#f9ca65'; c.beginPath();c.arc(353,475,247,0,Math.PI*2);c.fill();
    c.fillStyle='#fffadc';c.font='italic 900 106px Georgia';c.fillText('Tirta',38,143);
    c.font='bold 32px Arial';c.fillText('SEGAR DI JALAN',40,214);
    for(let i=0;i<3;i++){
      c.fillStyle=['#e38145','#287371','#153e4a'][i];c.beginPath();c.moveTo(0,820);
      for(let x=0;x<=484;x+=20)c.lineTo(x,474+i*91+Math.sin(x*.013+i)*57);
      c.lineTo(462,820);c.fill();
    }
    c.fillStyle='#ffedce';c.font='32px Arial';c.fillText('Air mineral',39,747);
  });
  const ambient = canvasTexture(128,128,c=>{
    const g=c.createRadialGradient(64,64,4,64,64,64);
    g.addColorStop(0,'#130d09bd');g.addColorStop(.56,'#130d0956');g.addColorStop(1,'#130d0900');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const shade=new T.MeshBasicMaterial({map:ambient,transparent:true,depthWrite:false});
  const plane=new T.PlaneGeometry();
  function contact(x:number,z:number,w:number,l:number) {
    const patch=new T.Mesh(plane,shade);
    patch.rotation.x=-Math.PI/2;patch.position.set(x,.006,z);patch.scale.set(w,l,1);
    m.root.add(patch);
  }
  for(const [x,z] of [[.052,19.24],[-.24,-10.21],[-.16,-36.72]]) {
    block(x,z,1.41,.53);
    contact(x,z,2.66,1.13);
    m.box(black,[x,.067,z],[1.39,.119,.458]);
    for(let i=0;i<3;i++){
      const dx=x+(i-1)*.467;
      m.box(rim,[dx,.49,z],[.456,.77,.437]);
      m.box(inox,[dx,.48,z+.224],[.425,.685,.023],2);
      m.box(colors[i],[dx,.921,z],[.457,.244,.488]);
      m.box(black,[dx,.925,z+.249],[.352,.129,.019],2);
      m.box(inox,[dx,.992,z+.268],[.377,.018,.064],2);
      m.box(inox,[dx,1.044,z],[.465,.04,.5]);
      m.sign(labels[i],[dx,.543,z+.239],[.285,.277]);
      for(let k=0;k<3;k++)m.box(rim,[dx,.226+.023*k,z+.237],[.18,.008,.008],2);
      for(const side of [-1,1])m.box(black,[dx+side*.167,.136,z+.247],[.039,.046,.024],2);
    }
  }
  for(const [x,z] of [[1.026,15.22],[-.35,-16.9],[.61,-56.62]]) {
    block(x,z,1.32,.92);
    contact(x,z,2.56,1.94);
    m.box(black,[x,.081,z],[1.18,.156,.75]);
    m.box(enamel,[x,1.15,z],[1.28,2.04,.84]);
    m.box(navy,[x,1.16,z+.432],[1.22,1.95,.058]);
    // Illuminated top header lightbox ("segar+ 24j")
    m.sign(header,[x,1.97,z+.466],[1.14,.21],0,true);
    m.box(warm,[x,2.085,z+.464],[1.15,.022,.024],0);
    // Recessed 3-shelf refrigerated beverage showcase
    m.box(rim,[x,1.38,z+.462],[1.16,.94,.042]);
    m.sign(product,[x,1.38,z+.486],[1.11,.90],0,true);
    for(let i=0;i<=3;i++){
      m.box(inox,[x,.93+i*.30,z+.498],[1.12,.018,.048],2);
      m.box(warm,[x,.942+i*.30,z+.505],[1.10,.008,.015],0);
    }
    // Lower graphic panel + QRIS/KMT contactless tap terminal + coin/bill slot
    m.sign(lowerArt,[x-.16,.70,z+.466],[.74,.25],0,true);
    m.box(black,[x+.41,.70,z+.476],[.26,.28,.055]);
    m.box(warm,[x+.41,.76,z+.506],[.16,.09,.012],0);
    m.box(inox,[x+.41,.63,z+.506],[.14,.05,.018],2);
    // Stainless steel pickup chute & ventilation louvers
    m.box(black,[x-.05,.36,z+.472],[.96,.24,.065]);
    m.box(rim,[x-.05,.38,z+.498],[.88,.15,.022],2);
    m.box(inox,[x-.05,.435,z+.518],[.86,.024,.032],2);
    for(let i=0;i<6;i++)m.box(black,[x+.642,.265+i*.027,z],[.011,.012,.56],2);
    m.sign(ad,[x+.644,1.24,z],[.781,1.387],Math.PI/2);
    m.sign(ad,[x,1.18,z-.426],[.985,1.75],Math.PI);
  }
  for(let z=32.5;z>=-61;z-=7) for(const side of [-1,1]){
    const px=.9*side;
    contact(px,z,1.28,1.12);
    m.box(rim,[px,.062,z],[.51,.106,.514]);
    m.box(inox,[px,.675,z],[.51,.038,.504]);
    for(const y of [.15,.592])for(const dx of [-.165,.165])m.box(inox,[px+dx,y,z+.244],[.032,.031,.014],2);
    for(const dx of [-.146,.146])m.box(enamel,[px+dx,1.599,z+.195],[.018,1.654,.019],2);
    m.box(navy,[px+side*.28,4.064,z],[.191,.287,.312]);
    for(let j=0;j<6;j++)m.box(black,[px+side*.381,3.97+j*.039,z],[.03,.017,.252],2);
    const lateral=side*2.35;
    m.box(rim,[lateral,5.15,z],[3.14,.075,.066]);
    m.beam(inox,[px,4.53,z],[lateral,5.15,z],.057);
    for(const dy of [0,.16])m.box(inox,[side*3.86,5.64+dy,z],[.077,.064,7]);
    m.box(rim,[side*3.86,5.857,z],[.105,.58,.091]);
  }
  const slip=random(764);
  for(let j=0;j<131;j++){
    const x=slip()*6.45-3.22,z=slip()*95-61;
    if(Math.abs(x)<1.55 && z < -20)continue;
    const w=.009+slip()**6*.056;
    m.box(j%4===0?enamel:rim,[x,.003,z],[w,.002,w*.54],2,[0,slip()*3,0]);
  }
}

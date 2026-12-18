import * as T from 'three';
import {canvasTexture,Model,paint} from './model';
import {platforms} from './layout';
import {marker,platformBounds, type Stop} from './line';

const iron=paint(0x485762,.64,.27), zinc=paint(0xa3a5a0,.6,.32);
const coral=paint(0xa75039),ivory=paint(0xeee4cb),glass=paint(0x314953,.35,.28);
const trim=paint(0x224f52),blue=paint(0x123357),sand=paint(0xaaa496);
const lamp=new T.MeshStandardMaterial({color:0xfff5d6,emissive:0xffe4ac,emissiveIntensity:2.6});
const pi=Math.PI;
function panel(top:string,bottom:string){
  return canvasTexture(720,156,c=>{
    c.fillStyle='#0c2953';c.fillRect(0,0,720,156);
    c.fillStyle='#f07824';c.fillRect(0,0,12,156);
    c.font='bold 65px Arial';c.fillStyle='#fff';c.fillText(top,34,75,653);
    c.fillStyle='#f8cc69';c.font='bold 38px Arial';c.fillText(bottom,36,129,648);
  });
}

// Platform end equipment sits clear of the sight line to the stopping mark.
export function precinct(m:Model,stop:Stop,accent:T.Material,compact:boolean){
  const {name,z}=stop;
  const elevated=['B02','B03','B04','B05','B06','B07','B08'].includes(stop.code);
  const title=panel(name,stop.code+'    /    '+(name==='Gambir'?'Kereta Antarkota':'Commuter Line'));
  const services:Record<string,string>={
    'Jakarta Kota':'Kota Tua',Jayakarta:'Mangga Dua','Mangga Besar':'Jl. Mangga Besar','Sawah Besar':'Pasar Baru',
    Juanda:'Istiqlal',Gondangdia:'Menteng',Cikini:'Taman Ismail Marzuki',Tebet:'TransJakarta',Cawang:'LRT Cikoko',
    'Duren Kalibata':'Kalibata','Pasar Minggu Baru':'Rawajati','Pasar Minggu':'Terminal Pasar Minggu',
    'Tanjung Barat':'Jl. Lenteng Agung Raya','Lenteng Agung':'Jagakarsa','Universitas Pancasila':'Kampus UP',
    'Universitas Indonesia':'Kampus UI','Pondok Cina':'Margonda','Depok Baru':'Terminal Depok',Depok:'Depok Lama',
    Citayam:'Transit Nambo','Bojong Gede':'Skybridge',Cilebut:'Jl. Raya Cilebut',Bogor:'Kebun Raya',
    'Pondok Rajeg':'Cilodong',Cibinong:'Pabuaran',Nambo:'Klapanunggal'
  };
  const district=panel(name,services[name]||'Kereta antarkota');
  for(const {x,side,island} of platforms(stop)){
    if((!island||name==='Depok')&&name!=='Jakarta Kota'&&name!=='Gambir'){
      const u=x-(island?0:side*.65),p=marker(stop,1)-3.45;
      m.mark('Papan kawasan',`station-district/${stop.code}/${x}`);
      m.box(blue,[u,2.48,p],[3.53,.803,.163],2);
      for(const s of [-1,1]){
        m.sign(district,[u,2.48,p+s*.093],[3.49,.762],s>0?0:pi,true);
        m.box(iron,[u+s*1.06,1.045,p],[.079,2.09,.086],2);
        m.box(sand,[u+s*1.06,.146,p],[.17,.292,.187],2);
      }
      m.box(iron,[u,2.934,p],[3.638,.089,.414],2);
      m.box(lamp,[u,2.881,p+.143],[3.41,.034,.068],0);
      m.mark();
    }
    for(const end of [-1,1]){
      const {lo,hi}=platformBounds(stop);
      const p=z+(end<0?lo+4:hi-4);
      // Keep the 2.32 m board inside the fence and clear of wall displays.
      const u=x-(island?0:side*.78);
      // Each platform end has its own sign, light and optional equipment.
      m.mark('Papan stasiun',`station-end/${stop.code}/${x}/${end}`);
      m.box(iron,[u,1.51,p],[.094,3.02,.077],2);
      m.box(sand,[u,.25,p],[.32,.5,.34],2);
      m.box(blue,[u,2.57,p],[2.32,.55,.133],2);
      for(const sign of [-1,1])m.sign(title,[u,2.57,p+sign*.081],[2.29,.5],sign===1?0:pi,true);
      m.box(iron,[u,3.04,p],[1.38,.094,.21],2);
      m.box(lamp,[u,2.976,p],[1.32,.045,.16],0);
      if(!compact){
        const bx=u,bz=p+end*1.15;
        m.box(zinc,[bx,.63,bz],[.46,1.26,.33],2);
        m.box(iron,[bx,.64,bz-end*.172],[.36,1.07,.025],2);
        for(let j=0;j<6;j++)m.box(zinc,[bx,1-j*.054,bz-end*.197],[.31,.02,.042],2);
        m.box(accent,[bx,.429,bz-end*.195],[.195,.128,.02],2);
        m.box(iron,[u,2.122,p-end*.19],[.072,.104,.4],2);
        m.box(ivory,[u,2.049,p-end*.412],[.185,.151,.31],2,[-end*.22,0,0]);
        m.cylinder(glass,[u,2.012,p-end*.574],.093,.053,[pi/2,0,0]);
      }
      m.mark();
    }
    if(island||compact)continue;
    // Drain pipes, clamps, maintenance boxes and cable trays in the back bays.
    const wall=x-side*(elevated?2.26:2.34),height=elevated?5.67:3.91;
    for(let d=-155;d<35;d+=29){
      const p=z+d;
      m.cylinder(zinc,[wall,height/2,p],.103,height);
      for(const y of [.39,1.63,3.48])m.box(iron,[wall,y,p],[.16,.045,.164],2);
      m.box(iron,[wall,height-.09,p],[.103,.122,.74],2);
      for(let j=0;j<3;j++)m.box(zinc,[wall-side*.02,height-.09+j*.052,p+j*2.16],[.072,.034,2.31],2);
    }
  }
  if(name==='Bogor')bogor(m,z);
  if(name==='Nambo')freight(m,z);
  if(name==='Bojong Gede')skybridge(m,z-73,accent);
  if(name==='Cibinong'||name==='Pondok Rajeg'||name==='Citayam'||name==='Cilebut'){
    const levels=name==='Pondok Rajeg'||name==='Citayam'?2:1;
    const siding=name==='Cilebut'?trim:accent;
    const h=levels*3.36;
    const bays=name==='Cibinong'?13:name==='Citayam'?16:9;
    const door=Math.floor(bays/2);
    const way=panel(name==='Citayam'?'Transit   ↗':'Keluar   ↗',name==='Citayam'?'Pondok Rajeg  •  Cibinong  •  Nambo':name);
    for(let j=0;j<bays;j++){
      const p=z+(j-door)*3.35-49;
      m.box(ivory,[-6.65,h/2-1,p],[8,h+2,3.36],2);
      m.box(siding,[-2.52,.43,p],[.28,.86,3.36],2);
      m.box(iron,[-2.37,h/2,p-1.6],[.167,h,.185],2);
      for(let i=0;i<levels;i++){
        const y=1.81+3.36*i;
        m.box(glass,[-2.613,y,p],[.116,1.73,2.78],2);
        for(const dz of [-1.33,-.45,.45,1.33])m.box(ivory,[-2.54,y,p+dz],[.105,1.83,.067],2);
        m.box(siding,[-2.33,y+.958,p],[.73,.127,3.22],2);
      }
      for(const s of [-1,1])m.box(name==='Cilebut'?coral:iron,[-6.65+s*2.46,h+.851,p],[5.26,.18,3.38],2,[0,0,-s*.29]);
      if(j===door){
        m.box(blue,[-2.19,3.33,p],[.24,1.24,5.64],2);
        m.sign(way,[-2.055,3.33,p],[5.55,1.2],pi/2,true);
        m.box(sand,[-1.77,-.32,p],[2.31,.64,3.46],2);
      }
    }
  }
}

function skybridge(m:Model,z:number,accent:T.Material){
  const way=panel('Skybridge   →','Terminal Bojonggede');
  for(let i=-6;i<=7;i++){
    const x=7.65+i*3.6;
    m.box(sand,[x,8.06,z],[3.62,.56,5.4]);
    m.box(zinc,[x,11.56,z],[3.62,.21,6.1]);
    for(const s of [-1,1]){
      const p=z+s*2.58;
      m.box(glass,[x,9.81,p],[3.62,2.91,.087],2);
      m.box(accent,[x,8.58,p+s*.06],[3.62,.55,.1],2);
      m.beam(ivory,[x-1.8,8.35,p+s*.13],[x+1.8,11.49,p+s*.13],.156);
      m.box(ivory,[x-1.8,9.87,p+s*.13],[.166,3.17,.18],2);
    }
  }
  for(const x of [-8.55,23.85])m.box(sand,[x,3.12,z],[1.03,10.19,4.91]);
  for(const s of [-1,1])m.sign(way,[7.65,9.85,z+s*2.84],[9.6,2.08],s>0?0:pi,true);
}

function bogor(m:Model,z:number){
  // Transverse concourse beyond the buffers with a tiled roof and arcades.
  const p=z+75;
  const way=panel('Bogor','Keluar   •   Jl. Nyi Raja Permas');
  for(let j=0;j<14;j++){
    const x=1.32+4.09*j;
    m.box(sand,[x,-.54,p],[4.1,1.08,16]);
    m.box(ivory,[x,3.35,p+3.71],[4.1,6.72,1.3]);
    m.box(trim,[x,2.28,p+3.02],[3.28,4.59,.21],2);
    m.box(glass,[x,2.18,p+2.88],[3.01,4.21,.131],2);
    for(const dx of [-.98,0,.98])m.box(ivory,[x+dx,2.28,p+2.74],[.096,4.57,.139],2);
    m.box(ivory,[x-2.045,3.13,p-4.57],[.438,6.26,.442]);
    m.box(trim,[x-2.045,.528,p-4.57],[.568,1.056,.56]);
    for(let i=0;i<14;i++){
      const v=(k:number):[number,number,number]=>[x+2.02*Math.cos(k*pi/14),3.57+1.8*Math.sin(k*pi/14),p-4.57];
      m.beam(ivory,v(i),v(i+1),.246,.317,2);
    }
    m.box(trim,[x,6.13,p-4.58],[4.11,.38,.56]);
    m.box(lamp,[x,5.43,p-3.43],[2.41,.098,.21],0);
    for(const s of [-1,1])m.box(coral,[x,7.58,p+s*3.12],[4.11,.306,6.982],3,[s*.402,0,0]);
  }
  for(const x of [5.41,21.77,38.13])m.sign(way,[x,4.22,p-4.911],[6.71,1.45],pi,true);
}

function freight(m:Model,z:number){
  // A rake of bulk cement wagons on the outer siding.
  for(let i=0;i<12;i++){
    const p=z+28-i*12.19,x=18.3;
    m.box(iron,[x,.113,p],[2.74,.31,11.96]);
    m.cylinder(sand,[x,1.53,p],2.41,10.61,[pi/2,0,0]);
    for(const d of [-4.56,-2.32,0,2.32,4.56])m.cylinder(zinc,[x,1.53,p+d],2.493,.109,[pi/2,0,0]);
    m.box(iron,[x,2.78,p],[.631,.101,10.82],2);
    for(const d of [-4.24,4.24]){
      m.box(iron,[x,-.142,p+d],[2.26,.518,2.471],2);
      m.cylinder(iron,[x,2.91,p+d],.61,.23);
    }
  }
  for(let i=0;i<5;i++){
    const p=z-37-i*8;
    m.cylinder(ivory,[44,6.2,p],7.24,16.4);
    m.cylinder(zinc,[44,14.39,p],7.45,.259);
    m.cylinder(trim,[44,11.46,p],7.26,1.1);
    m.box(iron,[44,15.18,p],[1.46,.178,8.1]);
  }
  m.box(iron,[44,13.12,z-48],[1.94,2.19,41.66]);
}

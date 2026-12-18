import * as T from 'three';
import {canvasTexture,Model,paint,random} from './model';
import {foliage} from './details';
import {type Stop,trainX} from './line';
import {platforms} from './layout';

const frame=paint(0x354251),aluminium=paint(0xb6bcbc,.6,.23),white=paint(0xe7e4d7);
const gold=paint(0xf1bc48),teak=paint(0x976248),soil=paint(0x4f453b);
const tube=new T.MeshStandardMaterial({color:0xfff6e4,emissive:0xffedbc,emissiveIntensity:1.48});
const pi=Math.PI;

// Art direction by district, shared by the two visits to each station.
// The murals are original illustrations for the simulator.
const palettes={
  kota:['#275358','#e4bd83','#c86c4b','#f8eed3'],
  city:['#143459','#4d9db4','#ef8652','#fff3cd'],
  park:['#204d43','#75a263','#e0ad4e','#f8ecc7'],
  coast:['#0b4966','#449fac','#f28c54','#f9e4c5'],
  town:['#453857','#b16464','#f0b75c','#f8e4d2'],
  air:['#113146','#0c8393','#ef813d','#ffffff']
};
type Style=keyof typeof palettes;
const district:Record<string,Style>={
  B01:'kota',B02:'town',B03:'city',B04:'kota',B05:'kota',B06:'park',B07:'park',B08:'town',
  B09:'city',B10:'park',B11:'city',B12:'city',B13:'town',B14:'town',B15:'city',B16:'park',
  B17:'town',B18:'park',B19:'city',B20:'city',B21:'kota',B22:'town',B23:'park',B24:'park',B25:'kota',B26:'park',
  R01:'city',R02:'city',R03:'kota',R05:'park',R07:'city',R09:'city',R10:'park',R11:'park',R12:'kota',
  R13:'park',R15:'park',R16:'kota',R17:'park',R18:'town',R19:'park',R20:'kota',
  T01:'city',T02:'city',T04:'park',T06:'town',T09:'air',T11:'kota',
  C01:'town',C02:'kota',C03:'town',C04:'kota',C05:'town',C06:'town',C07:'coast',C08:'town',
  C09:'air',C10:'city',C11:'air',C12:'city',C13:'city',C14:'city',C15:'kota',C16:'town',
  C17:'city',C18:'city',C19:'town',C20:'city',C21:'city',C22:'town',C23:'kota',C24:'town',C25:'park',C26:'kota',
  TP01:'kota',TP02:'coast',TP03:'coast',TP04:'city',TP05:'coast'
};

function panorama(stop:Stop,style:Style){
  const [dark,mid,orange,paper]=palettes[style];
  const seed=[...stop.name].reduce((n,s)=>n*13+s.charCodeAt(0)|0,811);
  const roll=random(seed);
  return canvasTexture(1024,320,c=>{
    c.fillStyle=paper;c.fillRect(0,0,1024,320);
    const disk=(x:number,y:number,r:number,color:string)=>{
      c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*pi);c.fill();
    };
    disk(752,130,87,orange);
    c.fillStyle=mid;c.beginPath();c.moveTo(300,320);
    for(let i=0;i<9;i++)c.lineTo(320+i*96,110+roll()*136);
    c.lineTo(1024,320);c.fill();
    if(style==='park'||style==='coast'){
      for(let i=0;i<17;i++){
        const x=521+i*31,y=161+roll()*96;
        if(style==='park'){
          c.fillStyle=dark;c.fillRect(x,y,7,125);disk(x,y,12+roll()*24,dark);
        }else{
          c.fillStyle=i%2?dark:paper;c.fillRect(x,y,44,4);
        }
      }
      if(style==='coast'){
        c.fillStyle=dark;c.beginPath();c.moveTo(784,50);c.lineTo(784,224);c.lineTo(885,224);c.fill();
        c.fillRect(751,236,156,11);
      }
    }else{
      for(let i=0;i<13;i++){
        const x=508+i*43,h=style==='kota'?43+roll()*53:37+roll()*183,y=268-h;
        c.fillStyle=dark;c.fillRect(x,y,41,h+11);
        if(style==='kota'){
          c.beginPath();c.moveTo(x-2,y);c.lineTo(x+21,y-29);c.lineTo(x+43,y);c.fill();
        }
        for(let a=0;a<h-15;a+=16)for(let b=0;b<3;b++){
          c.fillStyle=roll()<.18?orange:mid;c.fillRect(x+6+11*b,y+9+a,6,10);
        }
      }
    }
    c.fillStyle=dark;c.fillRect(0,265,1024,55);c.fillRect(0,0,418,320);
    c.beginPath();c.moveTo(417,0);c.lineTo(592,0);c.lineTo(417,279);c.fill();
    c.fillStyle=orange;c.fillRect(42,46,92,8);
    c.font='bold 29px Arial';c.fillText('JELAJAH  /  '+stop.code,42,103);
    c.font='bold 68px Arial';c.fillStyle=paper;c.fillText(stop.name,38,189,397);
    c.font='26px Arial';c.fillText('Naik Commuter Line',43,238);
    for(let i=0;i<4;i++){
      const x=640+i*96;
      c.fillRect(x,257,93,39);c.fillStyle=orange;c.fillRect(x,281,93,7);c.fillStyle=dark;
      for(let j=0;j<5;j++)c.fillRect(x+5+j*17,263,13,11);
      c.fillStyle=paper;
    }
  });
}

// Fixtures stay on the back margin of side platforms, clear of the tactile
// strip and all four pairs of opening doors. Island fixtures use the centre.
function exhibit(m:Model,x:number,z:number,s:number,poster:T.Texture,accent:T.Material){
  for(const d of [-1.96,1.96]){
    m.box(frame,[x,.92,z+d],[.12,1.84,.12],2);
    m.box(aluminium,[x,.06,z+d],[.28,.12,.34],2);
  }
  m.box(frame,[x,1.72,z],[.19,1.66,4.96],2);
  // Central vertical mullion & crisp aluminium trim like dual-poster station cases.
  m.box(aluminium,[x+s*.05,1.72,z],[.12,1.62,.06],2);
  m.box(accent,[x,2.58,z],[.44,.12,5.08],2);
  m.box(tube,[x+s*.165,2.50,z],[.106,.045,4.73],0);
  m.sign(poster,[x+s*.104,1.72,z],[4.78,1.52],s*pi/2,true);
}

function garden(m:Model,x:number,z:number,accent:T.Material){
  m.box(soil,[x,.217,z],[.56,.43,2.74],2);
  m.box(white,[x,.232,z],[.601,.288,2.803],2);
  m.box(accent,[x,.383,z],[.616,.06,2.827],2);
  for(let i=0;i<6;i++){
    const a=z-1.17+i*.46,h=.72+.12*Math.sin(i*4);
    m.plane(foliage[(i+2)%4],[x,h,a],[.84,.92],[.12,1.44,.09]);
    m.plane(foliage[i%4],[x,h,a],[.61,.88],[.06,.16,.1]);
  }
}
export function platformEnds(m:Model,x:number,z:number,accent:T.Material){
  for(const d of [-2.11,-1.06,0,1.06,2.11]){
    m.box(frame,[x+d,.551,z],[.068,1.102,.069],2);
    m.box(aluminium,[x+d,.056,z],[.162,.111,.16],2);
  }
  for(const y of [.32,.682,1.071])m.box(y>1?gold:aluminium,[x,y,z],[4.33,.067,.074],2);
  m.box(accent,[x,.677,z],[.62,.53,.097],2);
  for(const side of [-1,1])m.box(white,[x,.677,z+side*.056],[.38,.086,.018],2);
}

// A sheltered information case, a planting bed and slatted bench are fitted
// into different bays depending on the station's profile.
export function stationLife(m:Model,stop:Stop,accent:T.Material,lo:number,hi:number,compact:boolean){
  const {code,z}=stop,style=district[code]??'town';
  const seed=stop.name.charCodeAt(1)+stop.name.length;
  const terminal=code==='C11',sudirman=code==='C12';
  const sideBays=terminal?[-150,-87,-56,-12,51]:sudirman?[-149,-99,-41]:[-137,-86,-26,36];
  const locations=platforms(stop);
  const allIslands=locations.every(p=>p.island);
  const hasExhibit=!allIslands||(!compact&&code!=='C14'&&locations.some(p=>Math.abs(p.x-trainX)>9));
  const poster=hasExhibit?panorama(stop,style):null;
  for(const deck of locations){
    const {x,side:s,island}=deck;
    if(code!=='B01'&&code!=='B06'&&code!=='B20'&&code!=='B21'){
      platformEnds(m,x,z+hi-.38,accent);
    }
    platformEnds(m,x,z+lo+.33,accent);
    if(island){
      const x0=x+(x<trainX?-.16:.16);
      // Narrow planting strips in the uncovered end bays between signal posts.
      if(!terminal&&code!=='C14'&&code!=='B01'&&hi>57){
        garden(m,x0,z+56.87,accent);
      }
      if(poster&&!compact&&allIslands&&code!=='C14'&&Math.abs(x-trainX)>9){
        const p=z-131.92;
        m.mark('Papan',`board/${x0}/${p}`);
        for(const d of [-.64,.64])m.box(frame,[x0+d,.886,p],[.076,1.77,.082],2);
        m.box(frame,[x0,1.64,p],[1.99,.736,.162],2);
        m.box(white,[x0,2.056,p],[2.23,.079,.443],2);
        for(const f of [-1,1])m.sign(poster,[x0,1.64,p+f*.087],[1.91,.601],f<0?pi:0,true);
        m.mark();
      }
    }else if(poster){
      const wall=x-s*2.155;
      for(const [i,d] of sideBays.entries()){
        if(compact&&i%2===1)continue;
        if(terminal||sudirman||(i+seed)%2===1||i===3)exhibit(m,wall,z+d,s,poster,accent);
        if(!terminal&&(style==='park'||!compact))garden(m,wall+s*.16,z+d-4.41,accent);
      }
      if(!terminal&&!sudirman){
        const at=z+(hi<55?30:55.73);
        m.mark('Bangku',`seat/${wall}/${at}`);
        // Seating faces the tracks. The thin backs are recessed at the fence.
        for(const d of [-1.16,1.16]){
          m.box(frame,[wall+s*.2,.243,at+d],[.454,.463,.079],2);
          m.box(frame,[wall,.58,at+d],[.061,.754,.075],2);
        }
        for(let i=0;i<4;i++){
          m.box(teak,[wall+s*(.04+.122*i),.478,at],[.107,.063,2.87],2);
          m.box(teak,[wall,.601+i*.106,at],[.052,.089,2.87],2);
        }
        m.mark();
        if(style==='park'||style==='coast'||style==='town')garden(m,wall+s*.18,at-4,accent);
      }
    }
  }
}

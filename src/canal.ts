import {canalBanks,groundBlocked,occupiedByOther,reserved} from './clearance';
import {worldMode} from './graphics';
import * as T from 'three';
import {canvasTexture,Model,paint,random} from './model';
import {dukuhOrigin,loopStops} from './line';
import {foliage} from './details';

const banks=paint(0x857f70),asphalt=paint(0x47484a),lime=paint(0xe2e1d3);
const leaf=paint(0x535b38),bronze=paint(0x634f41),steel=paint(0x444e53),busBlue=paint(0x2477ab);
const lamp=paint(0xfff2d2);
lamp.emissive.setHex(0xffd793);
const water=paint(0x658685,.25,.19);
water.map=canvasTexture(512,256,c=>{
  const r=random(211);
  c.fillStyle='#d0dbd9';c.fillRect(0,0,512,256);
  for(let i=0;i<1600;i++){
    c.fillStyle=i%2?'#ffffff39':'#233c4440';
    c.fillRect(r()*512,r()*256,1+r()*21,1);
  }
});

// Shared, deterministic curtain walls. Only rooms with lights on emit at night.
const facades=['#456d82','#55848c','#82796a','#828d98'].map((t,i)=>{
  const grid=(night:boolean)=>canvasTexture(384,512,c=>{
    const r=random(i*91+317);
    const g=c.createLinearGradient(0,0,0,512);
    g.addColorStop(0,'#adc4cd');g.addColorStop(.55,t);g.addColorStop(1,'#253645');
    c.fillStyle=night?'#000':g;c.fillRect(0,0,384,512);
    for(let y=0;y<512;y+=32){
      const occupied=r()<.64;
      for(let x=0;x<384;x+=24){
        const warm=r(),blinds=r()*14,on=occupied&&r()<.42;
        if(night){
          if(on){
            c.fillStyle=warm<.25?'#b5deec':warm<.5?'#fbd196':'#ffd795';
            c.fillRect(x+1,y+3,21,23-blinds);
          }
        }else{
          c.fillStyle=warm<.34?'#20313b5a':warm<.7?'#d8f5ff22':'#25394323';
          c.fillRect(x+1,y+1,22,26);
          c.fillStyle='#edf4f633';c.fillRect(x,y,23,blinds);
          c.fillStyle='#18242e';c.fillRect(x,y,1.6,32);
          c.fillStyle=i>1?'#dad3bf':'#303e49';c.fillRect(x,y+26,24,i>1?8:5);
        }
      }
    }
  });
  return new T.MeshStandardMaterial({map:grid(false),roughness:.46,emissiveMap:grid(true),emissive:0xffffff});
});
export function lightCanal(elevation:number){
  const dim=1-T.MathUtils.smoothstep(elevation,-.08,.13);
  lamp.emissiveIntensity=dim*2.1;
  for(const m of facades)m.emissiveIntensity=dim*1.6;
}

function tower(m:Model,x:number,z:number,w:number,d:number,h:number,style:number){
  // Shift the entire tower behind the second row if the elevated
  // approach occupies its frontage. Never clip individual floors.
  if(reserved('cikarang',z,x,w/2+3.5,d/2+3.5)){
    if(x>0||x< -110)return;
    x=-170;
    if(reserved('cikarang',z,x,w/2+3.5,d/2+3.5))return;
  }
  const face=facades[style],edge=style===2?banks:lime;
  const layers=Math.ceil(h/56),step=h/layers;
  for(let i=0;i<layers;i++){
    m.box(face,[x,step*(i+.5)-2,z],[w,step+.09,d],2);
    m.box(edge,[x,step*(i+1)-2,z],[w+.6,.69,d+.67],2);
  }
  m.box(steel,[x,h-.63,z],[w*.6,2.99,d*.57],2);
  m.box(edge,[x+w*.12,h+1.47,z],[w*.32,2.15,d*.43],2);
  for(const s of [-1,1]){
    m.box(edge,[x+s*(w*.5-.44),h*.5-1,z],[1.23,h+3,style===2?4:1],2);
    m.box(edge,[x,h*.5-1,z+s*(d*.5-.35)],[style===1?1:w*.139,h+2,1.1],2);
  }
}
function tree(m:Model,x:number,z:number,r:()=>number){
  if(reserved('cikarang',z,x,2.4,4.6,false))return;
  const y=2.7+r()*5;
  m.box(bronze,[x,y/2-1,z],[.32,y+2,.29],2);
  for(let i=0;i<5;i++)m.plane(foliage[i%3],[x+r()-.5,y+r(),z+r()],[6.1+r(),5.4+r()],[i*.275,i*1.74,.05]);
}

function car(m:Model,x:number,y:number,z:number,i:number){
  if(reserved('cikarang',z,x,1,2.2,false))return;
  const body=[lime,steel,busBlue,banks][i%4];
  m.box(body,[x,y+.57,z],[1.84,.78,4.25],2);
  m.box(steel,[x,y+1.14,z],[1.706,.78,2.71],2);
  m.box(body,[x,y+1.54,z],[1.72,.099,2.74],2);
  for(const s of [-1,1]){
    m.box(steel,[x,y+.28,z+s*1.29],[1.95,.56,.66],2);
    m.box(body,[x+s*.848,y+1.2,z],[.064,.65,.158],2);
  }
}

// Flood canal is SOUTH of both stations (+x, left looking toward Tanah Abang).
// The road and the maintenance bank move outboard with the track boundary.
export function canalReach(m:Model,z:number,left:number,right:number,crossing:boolean){
  const u=z-dukuhOrigin,r=random(z*1367),core=u>-350&&u<924;
  const {edge,width,far,street}=canalBanks(z,left,right);
  const terminal=u>218&&u<996;
  const atTanahAbang=Math.abs(z-loopStops[16].z+52.5)<215;
  m.mark('Sungai','river/'+z);
  m.box(water,[edge+width/2,-2.38,z],[width+1,.14,9.06],2);
  m.mark();
  if(!groundBlocked('cikarang',z,(edge+left-2)/2,(edge-left+4)/2,4.55,-1.27,false))
    m.box(banks,[(edge+left-2)/2,-1.97,z],[edge-left+4,1.38,9.04],2);
  if(!groundBlocked('cikarang',z,street,8.0,4.55,-1.3,false)){
    m.box(banks,[street,-1.92,z],[16,1.12,9.04],2);
    m.mark('Jalan','road/a/'+z);
    m.box(asphalt,[street,-1.22,z],[8,.14,9.04],2);
    m.box(lime,[street,-1.135,z],[.116,.015,3.32],2);
    m.mark();
  }
  if(!groundBlocked('cikarang',z,far+6,6.0,4.55,-1.18,false)){
    m.mark('Jalan','road/b/'+z);
    m.box(asphalt,[far+6,-1.47,z],[12,.52,9.04],2);
    m.box(lime,[far+6,-1.185,z],[.13,.04,4.14],2);
    m.mark();
  }
  m.mark('Sungai','river/'+z,1);
  for(const x of [edge,far]){
    for(const d of [-3,0,3]){
      if(occupiedByOther('cikarang',z+d,x,1.5,1.6,-2.3,1.2))continue;
      m.box(banks,[x,-1.647,z+d],[1.19,2.17,3.01],2);
      m.box(lime,[x,-.574,z+d],[1.33,.16,3.01],2);
      m.box(steel,[x,-.034,z+d],[.087,1.05,.086],2);
      for(const y of [.45,-.14])m.box(steel,[x,y,z+d],[.08,.063,3.01],2);
    }
  }
  m.mark();
  if(!worldMode){
    for(let k=0;k<5;k++){
      const gx=far+11+k*20;
      if(!groundBlocked('cikarang',z,gx,10,4.55,-1.4,false))
        m.box(leaf,[gx,-2.72,z],[20,2.4,9.04],2);
    }
    for(let k=0;k<5;k++){
      const gx=street-17-k*20;
      if(!groundBlocked('cikarang',z,gx,10,4.55,-1.4,false))
        m.box(leaf,[gx,-2.72,z],[20,2.4,9.04],2);
    }
  }
  if(z%27===0){
    for(const x of [street-3.88,far+1.2]){
      if(reserved('cikarang',z,x+.77,1.34,.3,false))continue;
      m.box(steel,[x,2.47,z],[.138,7.49,.14],2);
      m.beam(steel,[x,6.13,z],[x+1.58,6.56,z],.115,.113,2);
      m.box(lamp,[x+1.59,6.522,z],[.85,.127,.26],2);
    }
  }
  if(!crossing){
    if(r()<.55)car(m,street+(r()<.5?-2:2),-1.14,z,Math.floor(r()*4));
    if(r()<.34)car(m,far+3,-1.179,z,Math.floor(r()*4));
    if(r()<.8&&Math.abs(u-166)>25)tree(m,far+12,z,r);
    if(!terminal&&!atTanahAbang&&r()<.53&&Math.abs(u-166)>25&&Math.abs(u+151)>8&&Math.abs(u-96)>34)tree(m,street+4.6,z,r);
    if(!core&&!atTanahAbang&&r()<.59)tree(m,edge-2,z,r);
    if(edge-right>7&&!terminal&&!atTanahAbang&&Math.abs(u-166)>28){
      // Drain, sloping turf and canal-side cycle / maintenance path.
      const width=edge-right-4.7;
      if(!groundBlocked('cikarang',z,right+width*.5,width*.5+.2,4.55,-1.1,false)){
        m.box(leaf,[right+width*.5,-1.24,z],[width,.24,9.02],2);
      }
      if(!groundBlocked('cikarang',z,edge-3.21,1.5,4.55,-1.1,false)){
        m.box(asphalt,[edge-3.21,-1.22,z],[2.85,.22,9.02],2);
        m.box(lime,[edge-3.21,-1.10,z],[.124,.019,3.51],2);
      }
      if(r()<.64)tree(m,right+width*.48,z,r);
      if(!occupiedByOther('cikarang',z,right+1.5,1.8,4.8,-1.5,2.5)){
        for(let j=0;j<4;j++)m.plane(foliage[j%3],[right+1.5,-.1+r()*.48,z+j*2.24-3.56],[3.9,2.5],[.1,j*1.87,.04]);
      }
    }
    if(z%18===0&&!atTanahAbang&&Math.abs(u-166)>30&&Math.abs(u-80)>23&&!reserved('cikarang',z,street-13.6,9.7,9.15,false)){
      // Mixed-use street, shop awnings and recessed ribbon windows.
      const floors=core?3+Math.floor(4*r()):1+Math.floor(3*r());
      const x=street-14.8,h=3.33*floors;
      const mat=r()<.51?lime:banks;
      const awning=[busBlue,steel,bronze][Math.floor(3*r())];
      m.box(awning,[x+9.36,1.69,z],[2.69,.32,15.91],2,[0,0,-.137]);
      for(let n=0;n<4;n++){
        const z0=z+n*4-6;
        m.box(lamp,[x+9.78,1.5,z0],[.18,.12,2.55],2);
        m.box(steel,[x+8.3,.078,z0],[.23,2.11,3.65],2);
        m.box(lime,[x+8.57,2.04,z0],[.17,.46,3.17],2);
        if(n%2===0)m.box(awning,[x+8.31,2.2+3.33*(floors-2),z0],[.63,.95,1.33],2);
      }
      m.box(mat,[x,h/2-1.55,z],[16,h+.55,17.23],2);
      m.box(lime,[x,h-1.21,z],[16.52,.29,17.69],2);
      m.box(banks,[x,h,z],[7.26,2.17,6.37],2);
      for(let j=0;j<floors;j++){
        m.box(steel,[x+8.05,.19+j*3.33,z],[.24,2.26,16],2);
        m.box(mat,[x+8.41,1.44+j*3.33,z],[1.28,.234,17.26],2);
      }
      for(let j=-7;j<=7;j+=3.5)m.box(mat,[x+8.22,h*.5-1,z+j],[.25,h,.28],2);
    }
  }
  if(core&&u<218&&u> -349&&Math.abs(u-166)>24&&Math.abs(u+151)>9){
    // River-facing frontage below the LRT towers. Layered planting breaks
    // the long masonry bank without encroaching on the boarding edge.
    if(z%18===0)tree(m,far+21+r()*3,z,r);
    for(let i=0;i<4;i++)m.plane(foliage[i%3],[far+14+r()*2,.55+r(),z-4+2.4*i],[6.43,4.8],[.11,i*1.59,.04]);
    if(z%36===0&&!reserved('cikarang',z,far+33,9.2,14.25)){
      const x=far+33,h=5+r()*12;
      m.box(banks,[x,h/2-1.5,z],[16,h,27.46],2);
      m.box(lime,[x,h-1.45,z],[18,.48,28.25],2);
      for(let y=.69;y<h-2;y+=3.48)m.box(steel,[x-8.09,y,z],[.22,1.76,26.74],2);
    }
  }
  if(z%54===0){
    if(!core||Math.abs(u-83)>57&&Math.abs(u-166)>53){
      tower(m,street-48-r()*15,z,23+r()*14,22+r()*17,core?47+r()*78:15+r()*42,Math.floor(4*r()));
    }
    if(!core||u>228&&u<680||u< -112){
      tower(m,far+35+r()*6,z,24,23+r()*18,core?35+57*r():9+39*r(),Math.floor(4*r()));
    }
  }
  if(z%90===0)tower(m,street-125,z,35,46,38+110*r(),Math.floor(4*r()));
}

// Local footprints relative to the Sudirman stop_position. Detached from the
// repeating street modules so towers stay put as the chunk boundary moves.
export function landmarks(m:Model,airport:boolean){
  const z=dukuhOrigin;
  if(airport){
    tower(m,125,z+763,31,55,114,2);
    tower(m,145,z+842,27,36,184,0);
    tower(m,122,z+889,26,32,198,1);
    // Sail-like stepped crown of Wisma 46.
    tower(m,179,z+415,39,66,201,0);
    for(let j=0;j<15;j++){
      m.box(lime,[179,201+2.65*j,z+401+j],[39-j*2.4,2.76,39-j*2.35],2);
    }
  }else{
    for(const d of [-63,41])tower(m,138,z+d,43,39,114,2);
    // Dukuh Atas transport hub, a stacked podium and a narrower hotel volume.
    const u=z+80;
    m.box(lime,[-47,6.8,u],[66,16.1,25],2);
    for(let i=0;i<4;i++){
      m.box(steel,[-47,1.46+3.67*i,u],[66.35,2.12,25.24],2);
      m.box(lime,[-47,2.96+3.67*i,u],[68.67,.74,26.82],2);
    }
    m.box(facades[2],[-59,29.76,u],[72.2,30.1,22.45],2);
    m.box(lime,[-59,45,u],[74,.66,24],2);
    for(const s of [-1,1]){
      for(let i=0;i<29;i++)m.box(bronze,[-94+i*2.48,28,u+s*11.37],[.42,33,1.08],2);
      for(let j=0;j<4;j++)m.box(lime,[-59,18+7*j,u+s*11.51],[73,.37,1.43],2);
    }
    // LRT platform and approach on the far bank.
    for(let d=-425;d< -117;d+=14){
      m.box(banks,[207,10,z+d],[11,2,14.67],2);
      m.box(banks,[207,4,z+d],[3.15,13,3.15],2);
      if(d>-273){
        m.box(steel,[207,14,z+d],[20,6.19,14.64],2);
        m.box(lime,[207,18,z+d],[23,2.35,14.55],2);
        for(let j=0;j<4;j++)m.box(lime,[196.83,14,z+d+j*3.5-5.25],[.53,6.1,.44],2);
      }
    }
  }
}

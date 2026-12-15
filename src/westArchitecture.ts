import * as T from 'three';
import {canvasTexture,Model,paint} from './model';
import {type Stop} from './line';
import {layout,platforms} from './layout';

// The elevated concourse, interchange and local station are separate layers.
// Distances are relative to the platform centre rather than the driving marker.
type Hall={depth:number;offset:number;link?:number;legend:string;arched?:boolean};
const halls:Record<string,Hall>={
  R01:{depth:64,offset:20,link:-1,legend:'Transit  •  Lin Cikarang',arched:true},
  R02:{depth:34,offset:-28,link:1,legend:'Palmerah  •  Senayan'},
  R03:{depth:13,offset:15,legend:'Kebayoran  •  Pasar'},
  R04:{depth:11,offset:34,legend:'Pondok Ranji'},
  R07:{depth:9,offset:-27,legend:'Rawa Buntu  •  BSD'},
  R09:{depth:32,offset:-14,link:1,legend:'Skywalk  •  Intermoda BSD',arched:true},
  R11:{depth:44,offset:2,legend:'Jatake  •  Pagedangan',arched:true},
  R12:{depth:12,offset:42,legend:'Parung Panjang'},
  R20:{depth:51,offset:-18,legend:'Transit  •  Lin Merak',arched:true},
  T01:{depth:25,offset:-22,link:1,legend:'Transit  •  Cikarang   /   KA Bandara'},
  T09:{depth:16,offset:28,link:-1,legend:'KA Bandara  •  Soekarno-Hatta'},
};
export function westInsideHall(s:Stop,z:number){
  const h=halls[s.code];
  return !!h&&Math.abs(z-(s.z-52.5+h.offset))<h.depth*.5+3;
}
const cream=paint(0xe5e2d3),ivory=paint(0xf0eee0),concrete=paint(0xa7a69f);
const dark=paint(0x243c49),blue=paint(0x18406b),oxide=paint(0x9a4834),brass=paint(0xc58b51);
const navy=paint(0x132741),teal=paint(0x386370,.28,.35),steel=paint(0x58636a,.49,.32);
const pane=paint(0x78989e,.26,.28),shade=paint(0x29383a);
const tube=new T.MeshStandardMaterial({color:0xfff6df,emissive:0xffe8bd,emissiveIntensity:2.35});
const copings=['R08','R12','R14','R16','R18','R19','T06','T11'];
const heritage=['R08','R13','R15','R18','T11'];
const access:Record<string,string>={
  R01:'Pasar Tanah Abang',R05:'Bintaro Jaya Xchange',R06:'Jombang',R08:'Pasar Serpong',
  R09:'Intermoda BSD',R11:'Jatake',R12:'Parung Panjang',R16:'Tigaraksa',R18:'Maja',
  R20:'Commuter Line Merak',T01:'KA Bandara',T02:'Koridor 9  •  Grogol',T09:'KA Bandara',
  T11:'Pasar Lama',
};
function sign(text:string,color='#112748'){
  return canvasTexture(768,108,c=>{
    c.fillStyle=color;c.fillRect(0,0,768,108);
    c.fillStyle='#ffbe3c';c.fillRect(0,99,768,9);
    c.font='bold 56px Arial';c.textAlign='center';c.fillStyle='#fff';
    c.fillText(text,384,72,730);
  });
}
export function westArchitecture(m:Model,props:Model,stop:Stop,accent:T.Material,compact:boolean){
  const {code}=stop,mid=stop.z-52.5,h=halls[code];
  const ends=platforms(stop).map(p=>p.x),{rails}=layout(stop);
  const lo=Math.min(rails[0]-3,ends[0]-2.73),hi=Math.max(rails.at(-1)!+3,ends.at(-1)!+2.73);
  const center=(lo+hi)/2,width=hi-lo;
  const badge=sign(stop.name.toUpperCase()),exit=sign('↗   '+(access[code]??'Keluar   /   Exit'));
  const side=['R02','R03','R05','R09','R13','R16','R18','T02','T05','T07','T09','T11'].includes(code)?1:-1;
  const edge=side===1?hi:lo;
  const old=heritage.includes(code);
  if(h){
    const z=mid+h.offset,w=width+9.6,depth=h.depth;
    const ribs=Math.ceil(depth/6),rise=h.arched?2.25:.52;
    const ceiling=depth>20?11.58:10.04;
    const tint=code==='R11'?brass:code==='T09'?blue:accent;
    // Split into short bays so long halls follow the curvature of the platform.
    for(let i=0;i<ribs;i++){
      const step=depth/ribs,b=z-depth/2+step*(i+.5);
      m.box(concrete,[center,7.08,b],[w,.61,step+.08]);
      m.box(steel,[center,6.96,b-step/2],[w,.34,.31]);
      for(const s of [-1,1]){
        const x=center+s*(w/2-1);
        m.box(cream,[x,3.38,b],[.71,10.7,.74]);
        m.box(tint,[x,1.18,b],[.75,.57,.77]);
        m.box(teal,[x,8.65,b],[.17,3.58,step+.06]);
        m.box(tube,[x-s*2.1,6.26,b],[.17,.07,step*.82]);
        m.box(cream,[x,ceiling-.5,b],[.45,1.21,step+.1]);
        m.box(tint,[x,ceiling-.6,b],[.5,.18,step+.11]);
        for(let k=0;k<4;k++){
          const rad=w/8+.28,u=k/4,v=(k+1)/4;
          const a=ceiling+rise*(1-u*u),e=ceiling+rise*(1-v*v);
          m.box(k===0&&h.arched?pane:ivory,[center+s*(k+.5)*rad,(a+e)/2,b],
            [Math.hypot(rad,a-e)+.044,.23,step+.09],2,[0,0,s*Math.atan2(e-a,rad)]);
          m.beam(steel,[center+s*k*rad,a-.2,b-step/2],[center+s*(k+1)*rad,e-.2,b-step/2],.154);
        }
      }
    }
    const legend=sign(h.legend);
    for(const s of [-1,1]){
      const b=z+s*depth/2;
      m.box(cream,[center,7.14,b],[w,.8,.37]);
      m.box(dark,[center,(ceiling+7.45)/2,b],[w-1,ceiling-7.45,.19]);
      for(let j=0,n=Math.ceil((w-1)/2.36);j<n;j++){
        const pitch=(w-1)/n,x=center+(j+.5-n/2)*pitch;
        m.box(j%3===0?pane:teal,[x,(ceiling+7.52)/2,b+s*.127],[pitch-.09,ceiling-7.82,.084]);
        m.box(code==='R11'||code==='R01'?brass:cream,[x-pitch/2,ceiling-1.66,b+s*.21],[.111,3.19,.38]);
      }
      m.box(tint,[center,ceiling-.03,b],[w,.69,.53]);
      m.box(navy,[center,8.56,b+s*.51],[11.22,1.47,.27]);
      m.sign(legend,[center,8.56,b+s*.66],[10.8,1.4],s>0?0:Math.PI,true);
      for(const x of ends){
        m.box(steel,[x,5.86,b],[.24,1.38,.26]);
        m.box(tube,[x,6.14,b-s*2],[.22,.08,3.3]);
      }
    }
    if(h.link){
      const dir=h.link,len=code==='R09'?70:32,x=center+dir*(w/2+len/2-1);
      m.box(cream,[x,7.18,z],[len,.67,5.65]);
      m.box(pane,[x,8.77,z],[len,2.61,5.3]);
      m.box(steel,[x,10.24,z],[len,.27,6.21]);
      for(let j=1;j<len;j+=4){
        const xx=x+dir*(j-len/2);
        if(j%12===1)m.box(concrete,[xx,2.9,z],[.77,9.14,3.74]);
        for(const d of [-1,1])m.box(cream,[xx,8.79,z+d*2.72],[.18,2.96,.22]);
      }
    }
  }
  // Street-facing ticket building, covered gallery, wayfinding and clerestory.
  const bays=h?9:copings.includes(code)?7:5;
  const z=mid+(h?h.offset:code==='R05'?32:side*23);
  const length=bays*4.8,x=edge+side*5.1,front=edge+side*1.91;
  const color=old?cream:ivory,trim=old?oxide:accent;
  m.box(concrete,[x,-.77,z],[10.51,1.48,length+5],2);
  m.box(color,[x,1.94,z],[6.28,4.04,length]);
  m.box(trim,[x,3.57,z],[6.57,.28,length+.2]);
  m.box(cream,[front,3.19,z],[4.24,.15,length+.56]);
  for(const d of [-1,1]){
    const angle=old ? .39 : code==='R05' ? .25 : .116;
    m.box(old?oxide:steel,[x+d*1.94,4.01+angle*1.98,z],[4.2/Math.cos(angle),.23,length+1.7],2,[0,0,-angle*d]);
    m.box(ivory,[x+3.97*d,3.91,z],[.18,.36,length+1.79]);
  }
  for(let i=0;i<bays;i++){
    const p=z+(i-(bays-1)*.5)*4.8;
    m.box(cream,[edge+side*.43,1.57,p-2.26],[.24,3.24,.29]);
    m.box(trim,[edge+side*.43,.4,p-2.26],[.33,.81,.37]);
    m.box(i%3?teal:shade,[front,1.29,p],[.15,2.6,3.8]);
    for(const dz of [-1.78,0,1.78])props.box(cream,[front-side*.085,1.47,p+dz],[.101,2.79,.093]);
    props.box(cream,[front-side*.092,2.23,p],[.101,.092,3.69]);
    if(i%3){
      props.box(trim,[front-side*.07,.44,p],[.18,.88,3.92]);
      props.box(concrete,[front-side*.15,.92,p],[.37,.09,4.1]);
    }else{
      props.box(tube,[front-side*.69,3.07,p],[.13,.08,2.72]);
      for(const dz of [-1,0,1])props.box(steel,[front-side*.8,.49,p+dz],[1.16,.99,.23]);
    }
  }
  for(const d of [-1,1])m.sign(badge,[x,2.94,z+d*(length*.5+.042)],[5.44,.81],d>0?0:Math.PI,true);
  m.sign(exit,[edge-side*.05,2.62,z],[5.8,.84],-side*Math.PI/2,true);
  if(code==='R05'){
    // Bintaro connection runs under the platform rather than across the tracks.
    m.box(dark,[edge+side*5,-.71,z-25],[9,1.35,5.82]);
    for(let j=0;j<9;j++)m.box(concrete,[edge+side*(.6+.49*j),-.15-j*.147,z-25],[.52,.27,4.74]);
    for(const d of [-1,1])m.box(accent,[edge+side*3,.45,z-25+2.59*d],[6.1,1.3,.23]);
    m.box(cream,[edge+side*3,3.3,z-25],[6.2,.24,6.68]);
    for(const d of [-1,1])m.box(steel,[edge+side*.62,1.6,z-25+2.61*d],[.22,3.3,.22]);
  }
  if(!compact)for(let i=-2;i<=2;i++){
    const y=mid+76+i*6.9,b=edge+side*3;
    props.box(steel,[b,.28,y],[1.92,2.86,1.62]);
    props.box(cream,[b,1.84,y],[2.23,.22,1.97]);
    for(let j=0;j<7;j++)props.box(dark,[b-side*.99,.48+j*.118,y],[.059,.053,1.28]);
  }
  if(code==='T01'){
    const end=stop.z-170;
    m.box(oxide,[rails[0],.02,end],[2.56,.45,.28]);
    for(const d of [-1,1]){
      m.beam(steel,[rails[0]+d*.54,-1,end+2],[rails[0]+d*.54,.13,end],.21);
      m.box(cream,[rails[0]+d*.62,.04,end+.15],[.53,.37,.025]);
    }
  }
  if(code==='T11')for(const rail of rails){
    const end=stop.z+70;
    for(const d of [-1,1])m.beam(steel,[rail+d*.54,-1,end-2],[rail+d*.54,.13,end],.21);
    m.box(oxide,[rail,.04,end],[2.36,.43,.29]);
    for(const d of [-1,1])m.box(cream,[rail+d*.62,.04,end-.15],[.53,.37,.025]);
  }
}

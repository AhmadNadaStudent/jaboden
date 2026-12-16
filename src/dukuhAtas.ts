import * as T from 'three';
import {canvasTexture,Model,paint} from './model';
import {dukuhOrigin as origin} from './line';
import {landmarks} from './canal';

const silver=paint(0xb9bfc0,.62,.2),ivory=paint(0xe0ded1),roof=paint(0x889197);
const sea=paint(0x037c87),red=paint(0xaf343b),blue=paint(0x195987);
const charcoal=paint(0x354048),steel=paint(0x575f62),glass=paint(0x345667,.32,.34);
const amber=paint(0xf3a439),asphalt=paint(0x494b4b);
const glow=new T.MeshStandardMaterial({color:0xfffaee,emissive:0xffefca,emissiveIntensity:1.87});
const center=7.675,pi=Math.PI;
function board(label:string,sub:string,color='#133158'){
  return canvasTexture(1024,192,c=>{
    c.fillStyle=color;c.fillRect(0,0,1024,192);
    c.fillStyle='#ffc348';c.font='bold 125px Arial';c.fillText('↗',25,134);
    c.fillStyle='#fff';c.font='bold 77px Arial';c.fillText(label,168,89,828);
    c.fillStyle='#d6e4f2';c.font='39px Arial';c.fillText(sub,172,151,812);
  });
}
const linkLRT=board('LRT Jabodebek','JPM Dukuh Atas   /   Jl. Kendal');
const linkMRT=board('MRT Dukuh Atas','Transjakarta   •   Jl. Jend. Sudirman');
const linkAirport=board('KA Bandara','Soekarno-Hatta Airport   /   Karet');
const departure=board('KRL Commuter Line','Peron 1 dan 2  /  Platforms 1 and 2');
const sudirman=board('Stasiun Sudirman','C12     Lin Cikarang     •     Dukuh Atas');
const airportName=canvasTexture(1536,192,c=>{
  c.fillStyle='#152b36';c.fillRect(0,0,1536,192);
  c.fillStyle='#ef8138';c.beginPath();c.moveTo(57,154);c.lineTo(122,39);c.lineTo(203,39);c.lineTo(138,154);c.fill();
  c.fillStyle='#fff';c.font='bold 112px Arial';c.fillText('STASIUN',238,135);
  c.fillStyle='#55d5d3';c.fillText('BNI',810,135);
  c.fillStyle='#fff';c.fillText('CITY',1036,135);
  c.fillStyle='#dce8ea';c.font='95px Arial';c.fillText('✈',1362,125);
});

// Subdivide strips in the rail frame: bend() warps short segments at both ends.
function strip(m:Model,mat:T.Material,x:number,y:number,a:number,b:number,w:number,h:number,shadow=2){
  const n=Math.ceil((b-a)/3),step=(b-a)/n;
  for(let i=0;i<n;i++)m.box(mat,[x,y,origin+a+(i+.5)*step],[w,h,step+.01],shadow);
}
export function insideHall(z:number){
  const d=z-origin;
  return d>=-159&&d<=-143||d>=70&&d<=191||d>=224&&d<=741||Math.abs(d+483)<41||Math.abs(d-964)<32;
}

// Stairs are behind the main walking lane. The double flight reaches the
// overhead concourse, with two glazed cheeks and continuous sloped handrails.
function flight(m:Model,x:number,u:number,dir:number,sign:T.Texture){
  const z=origin+u;
  for(let i=0;i<38;i++){
    const h=(i+1)*.224,p=z+dir*i*.384;
    m.box(silver,[x,h-.132,p],[2.416,.26,.41],2);
    m.box(steel,[x,h+.003,p-.16*dir],[2.4,.015,.061],2);
    if(i%5===0)for(const s of [-1,1])m.box(ivory,[x+s*1.14,h+.526,p],[.07,1.08,.07],2);
  }
  for(const s of [-1,1]){
    const a=x+s*1.174;
    m.beam(steel,[a,.05,z],[a,8.36,z+14.26*dir],.18,.35,2);
    m.beam(glass,[a,.66,z],[a,8.97,z+14.26*dir],.072,.83,2);
    m.beam(silver,[a,1.24,z],[a,9.55,z+14.26*dir],.084,.132,2);
    m.box(steel,[a,1.74,z],[.11,3.48,.11],2);
  }
  m.box(charcoal,[x,3.17,z],[2.7,.57,.135],2);
  m.sign(sign,[x,3.17,z-dir*.073],[2.65,.5],dir>0?pi:0,true);
}

function airport(m:Model,props:Model){
  // The long upper hall continues above the tracks well past both platform ends.
  for(let bay=0;bay<51;bay++){
    const u=232+bay*10,z=origin+u,terminal=u>403&&u<648;
    m.box(steel,[center,8.05,z],[25.95,.8,10.15]);
    m.box(glass,[center,11.72,z],[24.63,6.84,10.12],2);
    m.box(silver,[center,15.43,z],[26.88,.64,10.33]);
    m.box(ivory,[center,15.96,z],[20.85,.58,10.17],2);
    m.box(roof,[center,7.5,z-4.81],[24.78,.63,.52],2);
    for(const s of [-1,1]){
      const out=center+s*12.52,aisle=center+s*6.475;
      // Outer glass and aluminium blades, with coloured reveals around the entrance bays.
      m.box(silver,[out,9.06,z],[.68,1.58,10.15],2);
      for(const h of [11.49,13.63,14.94])m.box(silver,[out,h,z],[.56,.144,10.15],2);
      for(let i=0;i<6;i++){
        const a=z-4.89+i*1.667;
        m.box(ivory,[out,12.34,a],[.81,5.48,.14],2,[0,s*.38,0]);
      }
      // The lower facade is recessed behind the concrete piers.
      for(const h of [1,2.7,4.4,6.1]){
        m.box(h===1?steel:glass,[out-s*.86,h,z],[.46,1.47,9.31],2);
        m.box(silver,[out-s*.62,h+.81,z],[.26,.16,9.37],2);
      }
      for(const d of [-3.3,-1.6,0,1.6,3.3])m.box(roof,[out-s*.61,3.85,z+d],[.32,7.1,.158],2);
      m.box(terminal?sea:silver,[out,7.97,z],[1.07,.41,10.17],2);
      m.box(bay%6===0?steel:roof,[out-s*.53,3.29,z-4.79],[1.27,8.99,1.25]);
      m.box(charcoal,[out-s*1.21,3.03,z],[.27,7.99,9.98],2);
      for(const h of [1.84,4.26,6.45])m.box(glass,[out-s*1.42,h,z],[.22,1.78,9.16],2);
      m.box(silver,[out-s*1.58,4.63,z],[.18,.19,10.23],2);
      if(terminal){
        m.box(roof,[aisle,6.07,z],[6.92,.32,10.05],2);
        for(const d of [-2.43,1.37]){
          m.box(steel,[aisle+d*s,5.74,z],[.42,.38,10.09],2);
          m.box(glow,[aisle+d*s,5.53,z],[.25,.063,9.41],0);
        }
        for(const j of [-4,-2,0,2,4])m.box(silver,[aisle,5.83,z+j],[6.68,.152,.124],2);
      }else{
        m.box(silver,[aisle+s*2.11,3.21,z],[.86,9.27,.79],2);
        m.box(glow,[aisle,7.53,z],[.25,.111,7.32],0);
      }
      m.box(steel,[center+s*2.125,7.13,z-4.8],[.084,.96,.072],2);
      m.box(amber,[center+s*2.125,6.82,z-4.8],[.18,.18,.21],2);
    }
  }
  for(const s of [-1,1]){
    const z=origin+(s<0?227:737);
    m.box(silver,[center,10.94,z],[26,6.28,.45],2);
    for(let j=-10;j<=10;j++)m.box(steel,[center+j*1.16,11.08,z+s*.29],[.124,5.71,.29],2);
    m.box(charcoal,[center,11.14,z+s*.57],[19.8,2.77,.4],2);
    m.sign(airportName,[center,11.14,z+s*.796],[19.35,2.42],s<0?pi:0,true);
    m.box(amber,[center,8.63,z+s*.48],[25.93,.23,.14],2);
    for(const d of [302,485,676]){
      m.sign(airportName,[center+s*13.13,11.76,origin+d],[22.4,2.8],s*pi/2,true);
    }
    const x=center+s*6.475;
    strip(m,silver,x+s*3.22,-.14,410,640,2.15,.27);
    for(const a of [444,529,593]){
      flight(props,x+s*2.59,a,1,linkAirport);
      for(let i=0;i<4;i++){
        const z=origin+a+19+i*1.33;
        props.box(steel,[x+s*2.37,1.65,z],[2.78,3.3,1.3],2);
        props.box(glass,[x+s*.963,1.81,z],[.055,1.84,1.21],2);
        props.box(sea,[x+s*.922,.62,z],[.091,.19,1.34],2);
        props.box(silver,[x+s*.874,2.94,z],[.21,.18,1.34],2);
      }
    }
    for(let d=246;d<720;d+=42){
      if(d>603&&d<648)continue;
      const z=origin+d;
      m.box(charcoal,[x,5.14,z],[4,.93,.18],2);
      for(const f of [-1,1])m.sign(d%4===0?departure:linkAirport,[x,5.14,z+f*.096],[3.93,.74],f<0?pi:0,true);
      for(const dx of [-1.43,1.43])m.box(silver,[x+dx,6.12,z],[.06,2,.063],2);
    }
  }
  // Covered access along the south bank towards the old Karet stop.
  strip(m,ivory,17.5,3.71,737,974,6.35,.22,3);
  strip(m,banksMat,17.5,-.22,737,974,6.31,.5);
  for(let i=740;i<974;i+=6)for(const s of [-1,1]){
    m.box(steel,[17.5+s*2.71,1.72,origin+i],[.19,3.97,.24],2);
    m.box(silver,[17.5+s*2.71,.82,origin+i],[.083,.091,6.15],2);
    m.box(glow,[17.5+s*1.74,3.52,origin+i],[.14,.068,4.4],0);
  }
}
const banksMat=paint(0xb2aa96);

function roadway(m:Model,u:number,w:number,slope:number){
  const z=origin+u;
  const len=182,mid=36;
  // One rigid deck per crossing avoids warping the road to the station curve.
  const yaw=-Math.atan(slope);
  const deck=(mat:T.Material,y:number,d:number,width:number,h:number)=>{
    m.box(mat,[mid,y,z+slope*(mid-center)+d],[len*Math.hypot(1,slope),h,width],3,[0,yaw,0]);
  };
  deck(asphalt,8.86,0,w,1.05);
  for(const s of [-1,1]){
    deck(silver,9.82,s*(w/2-.2),.55,1.08);
    deck(steel,10.59,s*(w/2-.21),.114,.116);
    deck(amber,9.42,s*1.86,.22,.062);
    for(let j=2;j<w/2;j+=3.2)deck(steel,7.94,s*j,.74,.89);
    for(let x=-38;x<=111;x+=12){
      const at=z+(x-center)*slope;
      m.box(steel,[x,10.28,at+s*(w/2-.24)],[.124,.84,.11],2);
      if(x%24===-2||x%24===22){
        m.box(steel,[x,13.18,at+s*(w/2-.41)],[.16,7.68,.16],2);
        m.box(glow,[x,16.94,at+s*(w/2-1.59)],[.38,.16,2.59],0);
      }
      if(x>13&&x<24)continue;
      const bus=x===34&&s===1,bz=at+s*(w/2-3.45),size=bus?11.52:4.46;
      m.box(bus?blue:ivory,[x,bus?10.31:9.97,bz],[size,bus?1.59:.9,2.22],2,[0,yaw,0]);
      m.box(glass,[x,bus?11.72:10.62,bz],[bus?11.34:2.64,bus?1.37:.66,2.08],2,[0,yaw,0]);
      m.box(ivory,[x,bus?12.51:11,bz],[bus?11.51:2.67,.19,2.13],2,[0,yaw,0]);
    }
  }
  for(const x of [-34,-5,21,73,105]){
    const at=z+slope*(x-center);
    m.box(banksMat,[x,3.12,at],[2.25,10.91,w*.48]);
    m.box(banksMat,[x,7.33,at],[3.62,.83,w-.87]);
  }
}
function footbridge(m:Model){
  const z=origin-151;
  for(let j=0;j<37;j++){
    const x=1+j*6,d=z+x*.115;
    m.box(steel,[x,8.36,d],[6.26,.77,6.34],3,[0,-.114,0]);
    m.box(silver,[x,12.39,d],[6.26,.32,6.66],3,[0,-.114,0]);
    if(j%6===0)m.box(banksMat,[x,3.28,d],[1.81,10,3.66],2);
    for(const s of [-1,1]){
      m.box(blue,[x,8.69,d+3.06*s],[6.24,1.05,.28],2,[0,-.114,0]);
      m.box(glow,[x,12.06,d+2.36*s],[5.7,.11,.2],0,[0,-.114,0]);
      m.box(ivory,[x,9.96,d+s*3.01],[6.21,.1,.11],2,[0,-.114,0]);
      for(let i=0;i<3;i++)m.box(ivory,[x+i*2-2,10.39,d+s*3.05+(i-1)*.23],[.18,4,.33],2,[0,0,.25*s]);
    }
  }
  m.box(glass,[-2,6,z],[5.11,14,6.62]);
  m.box(ivory,[-2,13.3,z],[5.62,.55,7.12]);
  flight(m,-2,-133,-1,linkLRT);
  strip(m,banksMat,-2,-.21,-152,-83,4.6,.43);
  strip(m,ivory,-2,4.2,-133,-79,4.6,.24,3);
  for(let d=-132;d< -78;d+=6)m.box(blue,[-3.95,2,origin+d],[.2,4.32,.2],2);
}
function sudirmanHall(m:Model,props:Model){
  const z=origin+99;
  m.box(banksMat,[center,8.07,z],[27.11,1.03,51.5]);
  m.box(glass,[center,10.81,z],[26.23,4.81,50.45],2);
  m.box(silver,[center,13.29,z],[27.28,.48,52]);
  m.box(silver,[center,13.81,z],[8.4,.75,50.15]);
  for(const s of [-1,1]){
    const x=center+s*6.475;
    m.box(roof,[center+s*9.27,13.96,z],[11.27,.36,53.73],3,[0,0,-s*.146]);
    m.box(red,[center+s*14.73,13.06,z],[.24,.41,53.88],2);
    for(let i=-24;i<=24;i+=2){
      m.box(ivory,[center+s*13.27,10.69,z+i],[.25,4.82,.18],2);
      if(i%8===0){
        m.box(steel,[center,7.33,z+i],[26.7,.51,.35],2);
        m.box(ivory,[x+s*3.97,3.44,z+i],[.61,9.05,.71],2);
        m.box(glow,[x,7.42,z+i],[3.32,.099,.32],0);
      }
    }
    for(let j=-12;j<=12;j+=1.5)m.box(steel,[center+j,10.9,z+s*25.33],[.18,5.1,.32],2);
    m.box(ivory,[center,8.86,z+s*25.51],[27,.95,.57],2);
    m.box(red,[center,9.38,z+s*25.71],[27,.22,.35],2);
    m.sign(sudirman,[center,11.12,z+s*25.81],[11.35,2.13],s<0?pi:0,true);
    m.sign(sudirman,[center+s*13.51,10.54,z],[14.31,2.69],s*pi/2,true);
    for(const offset of [-1.43,.72]){
      strip(m,steel,x+s*offset,4.16,74,124,.29,.31);
      strip(m,glow,x+s*offset,3.99,74,124,.16,.09,0);
      for(let u=76;u<124;u+=6)m.box(steel,[x+s*offset,5.74,origin+u],[.075,3.54,.075],2);
    }
    strip(m,banksMat,x+s*3.12,-.14,62,124,2.26,.27);
    flight(props,x+s*2.94,64,1,linkMRT);
    for(let i=0;i<5;i++){
      const p=z-13+i*7.32;
      m.box(ivory,[x+s*3.02,1.99,p],[2.36,4.03,7.23],2);
      m.box(glass,[x+s*1.78,1.99,p],[.18,1.64,6.93],2);
      m.box(red,[x+s*1.79,.97,p],[.22,.21,7.24],2);
      for(let j=-2;j<=2;j++)m.box(steel,[x+s*1.64,1.99,p+j*1.36],[.17,1.8,.074],2);
      m.box(steel,[x+s*1.63,2.39,p],[.17,.077,7.22],2);
      m.box(glow,[x+s*1.41,3.18,p],[.24,.071,5.77],0);
      m.box(silver,[x+s*1.61,3.34,p],[.68,.25,7.37],2);
    }
  }
  m.box(banksMat,[center,8.42,origin+135],[14.82,.79,22.31],2);
  for(const s of [-1,1])m.box(steel,[center+s*7.37,9.33,origin+135],[.132,1.19,22.33],2);
  for(const [d,t] of [[-67,linkLRT],[35,linkMRT],[96,linkMRT]] as const){
    for(const x of [1.2,14.15]){
      m.box(charcoal,[x,2.86,origin+d],[3.22,.66,.14],2);
      for(const s of [-1,1]){
        m.sign(t,[x,2.86,origin+d+s*.08],[3.14,.59],s<0?pi:0,true);
        m.box(steel,[x+s*1.31,3.52,origin+d],[.055,1.26,.053],2);
      }
    }
  }
}

const karetName=canvasTexture(768,160,c=>{
  c.fillStyle='#f6f6ef';c.fillRect(0,0,768,160);
  c.fillStyle='#173b67';c.fillRect(0,120,768,40);
  c.font='bold 89px Arial';c.fillText('Karet',32,93);
  c.font='bold 42px Arial';c.fillText('KAT',633,78);
  c.font='25px Arial';c.fillStyle='#fff';c.fillText('Akses ke Stasiun BNI City',33,149);
});
// Former passenger platforms between the west exit and the gated road.
// Keep it out of the stop list. The walkway remains open to BNI City.
function karet(m:Model){
  for(const side of [-1,1]){
    const x=side<0?2.02:13.33,edge=x-side*1.72;
    strip(m,banksMat,x,-.58,776,992,3.65,1.02);
    strip(m,ivory,x,-.04,776,992,3.71,.082);
    strip(m,amber,edge,.008,776,992,.165,.016);
    strip(m,steel,x+side*1.78,.91,776,992,.058,.089);
    strip(m,silver,x+side*1.78,.47,776,992,.046,.054);
    for(let u=778;u<993;u+=3)m.box(steel,[x+side*1.78,.51,origin+u],[.052,1.04,.054],2);
    for(let i=0;i<20;i++){
      const u=793+i*9,z=origin+u;
      m.box(banksMat,[x+side*.92,.36,z],[.395,.72,.39]);
      m.box(steel,[x+side*.92,2.1,z],[.18,3.48,.18]);
      m.beam(steel,[x+side*.92,2.88,z],[x-side*1.25,3.98,z],.122,.121);
      m.beam(steel,[x+side*1.93,3.62,z],[x-side*1.88,4.07,z],.14,.15);
      for(let j=-1;j<=1;j++){
        m.box(roof,[x,3.94,z+j*3],[4.02,.13,3.04],3,[0,0,-side*.115]);
        m.box(blue,[x-side*1.98,4.12,z+j*3],[.095,.27,3.04]);
      }
      m.box(glow,[x,3.71,z+2.22],[.135,.085,2.1],0);
      if(i%4===1){
        m.box(charcoal,[x+side*.21,2.91,z+1.44],[2.97,.67,.095]);
        for(const sign of [-1,1])m.sign(karetName,[x+side*.21,2.91,z+1.44+.06*sign],[2.95,.62],sign>0?0:pi,true);
      }
    }
    for(const u of [789,889,974]){
      const z=origin+u;
      m.box(steel,[x+side*1.47,1.97,z],[.085,2.46,3.45]);
      m.sign(karetName,[x+side*1.41,2.23,z],[3.39,.74],-side*pi/2,true);
    }
  }
  for(let j=0;j<6;j++){
    const z=origin+939+6*j;
    m.box(ivory,[-2.61,1.55,z],[5.48,3.55,5.99]);
    m.box(blue,[-2.61,3.48,z],[5.95,.3,6]);
    m.box(glass,[.17,1.94,z],[.089,1.48,4.91]);
    for(const dz of [-2,0,2])m.box(silver,[.23,1.94,z+dz],[.082,1.57,.063]);
  }
}

export function dukuhStation(m:Model,props:Model,isAirport:boolean){
  landmarks(m,isAirport);
  if(isAirport){
    airport(m,props);
    karet(m);
    roadway(m,964,23,.51);
  }else{
    sudirmanHall(m,props);
    footbridge(m);
    roadway(m,166,39,.018);
    roadway(m,-483,18,.414);
  }
}

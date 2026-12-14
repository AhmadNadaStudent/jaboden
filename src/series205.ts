import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture, Model, paint } from './model';
import { weatherSurface, type Environment } from './surfaces';
import { trainX as x, noseZ } from './driving';
import { trackPoint } from './geometry';
import { stops } from './line';
import { trainGlass } from './glazing';

// KAI Commuter, JR East 205-46. Eight-car consist used in the simulation.
const consist=['205-46','205-5007','204-5007','205-91','205-92','205-5039','204-5039','204-46'];
const steel=paint(0xc6c6bf,.41,.39), edge=paint(0x9c9f98,.35,.39), shade=paint(0x656961,.55,.29);
const red=paint(0xc11f2c,.38,.17), skirt=paint(0x972129,.64,.18), trim=paint(0xf0f0e5,.45,.17);
const black=paint(0x151c1e,.42,.23), seal=paint(0x1f2427), gear=paint(0x343738,.7,.17);
const amber=paint(0xe6a43b), tail=paint(0x9a1625,.31,.19);
const bulb = new T.MeshStandardMaterial({color:0xfff9da,emissive:0xffd599,emissiveIntensity:8});
const pi=Math.PI;
const length=19.55;
function plate(text:string, ink:string, ground:string, ratio=4, italic=false) {
  const w=128*ratio;
  return canvasTexture(w,128,c=>{
    c.fillStyle=ground; c.fillRect(0,0,w,128); c.fillStyle=ink;
    c.textAlign='center'; c.font=(italic?'italic ':'')+'900 92px Arial';
    c.fillText(text,w/2,97,w*.91);
  });
}
const badge=canvasTexture(768,176,c=>{
  c.fillStyle='#c11f2c';c.fillRect(0,0,768,176);
  c.fillStyle='#fff9e9';c.font='italic 1000 145px Arial';
  c.fillText('KAI',17,142,243); c.font='italic 900 86px Arial';
  c.fillText('Commuter',268,132,475);
  c.fillStyle='#ffa949';c.beginPath();c.moveTo(95,82);c.lineTo(225,33);c.lineTo(180,72);c.fill();
});
function drawDestination(c:CanvasRenderingContext2D,name:string) {
  c.fillStyle='#101713';c.fillRect(0,0,672,160);
  c.fillStyle='#ffbb4e';c.font='bold 129px monospace';c.textAlign='center';
  c.fillText(name.toUpperCase(),336,123,622);
  c.fillStyle='#15191196';
  for(let i=0;i<672;i+=6)c.fillRect(i,0,1.7,160);
  for(let i=0;i<160;i+=6)c.fillRect(0,i,672,1.7);
}
const destination=canvasTexture(672,160,c=>drawDestination(c,'Bogor'));
export function setDestination(name:string){
  drawDestination(destination.image.getContext('2d')!,name);
  destination.needsUpdate=true;
}
const warning=canvasTexture(512,110,c=>{
  c.fillStyle='#ffc72c';c.fillRect(0,0,512,110);
  c.fillStyle='#2b2521';c.font='bold 32px Arial'; c.textAlign='center';
  c.fillText('AWAS TERJEPIT',256,41);
  c.fillStyle='#b42030';c.fillRect(0,55,512,55);
  c.fillStyle='#fef5dd';c.font='bold 25px Arial';
  c.fillText('Jangan bersandar di pintu',256,91);
});
const woman=plate('KERETA KHUSUS WANITA','#ffffff','#c84375',8);
const marks=plate('205 - 46','#dddccc','#283030',5);
const cabNumber=plate('46','#eeeeed','#111618',2);
const roster=plate('M4','#fdf6df','#9b2c24',2);
const fleet=plate('KAI Commuter','#c11f2c','#e1ded1',5,true);
const id=plate('MASINIS','#1e2933','#e0dbcf',4);
const vent=canvasTexture(512,128,c=>{
  c.fillStyle='#666b66';c.fillRect(0,0,512,128);
  for(let i=0;i<12;i++){
    c.fillStyle='#282c27';c.fillRect(0,10*i+2,512,6);
    c.fillStyle='#a8aca4';c.fillRect(0,10*i+8,512,2);
  }
  for(let i=0;i<6;i++){c.fillStyle='#999b91';c.fillRect(i*100,0,7,128)}
});

function roof(m:Model,z:number,car:number) {
  m.box(shade,[x,2.86,z],[2.57,.169,length-.1]);
  m.box(edge,[x,3.1,z],[1.92,.367,4.28]);
  m.box(steel,[x,3.3,z],[1.89,.05,4.22]);
  for(const s of [-1,1]){
    const side=x+s*.965;
    m.sign(vent,[side,3.115,z],[3.97,.271],s*pi/2);
    for(const dx of [.997,1.17,1.25])m.box(edge,[x+s*dx,2.966,z],[.044,.04,19.28],2);
    for(const dz of [-7.73,-4.63,4.63,7.73]){
      m.box(edge,[x+s*.539,3.023,z+dz],[.811,.157,.867]);
      m.box(steel,[x+s*.539,3.117,z+dz],[.84,.04,.93]);
    }
  }
  if(car!==1 && car!==5)return;
  const mid=z+5.65;
  m.box(gear,[x,3.229,mid],[1.44,.159,2.57]);
  for(const s of [-1,1]){
    for(const t of [-1,1])m.cylinder(trim,[x+s*.62,3.108,mid+t*.914],.14,.29);
    for(const dx of [-.44,.44]){
      m.beam(gear,[x+dx,3.29,mid],[x+dx,4.54,mid+s*1.65],.07);
      m.beam(gear,[x+dx,4.54,mid+s*1.65],[x+dx,5.99,mid],.048);
    }
    m.box(gear,[x,6.084,mid+s*.174],[1.86,.056,.053]);
    m.beam(gear,[x+s*.93,6.084,mid],[x+s*1.16,5.92,mid],.05);
  }
  m.box(shade,[x,5.989,mid],[1.66,.14,.47]);
}

// Alpha-tested metal reveals with a real aperture. The independent glass
// stays transparent from both sides, including on the sliding leaves.
function surround(width:number,height:number,radius:number,lip:number,body:string){
  const w=Math.round(width*340),h=Math.round(height*340);
  const map=canvasTexture(w,h,c=>{
    function layer(d:number,ink:string){
      c.beginPath();
      c.roundRect(d,d,w-2*d,h-2*d,Math.max(3,radius*340-d));
      c.fillStyle=ink;c.fill();
    }
    c.fillStyle=body;c.fillRect(0,0,w,h);
    layer(2,'#383b38');layer(5,'#bbbdb5');layer(9,'#555955');
    layer(11,'#151e20');
    c.globalCompositeOperation='destination-out';
    layer(lip*340,'#000');
  });
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.48,alphaTest:.48});
}
const frontRim=surround(1.231,.971,.138,.061,'#141c1f');
const pairRim=surround(2.87,.987,.115,.059,'#c5c6c0');
const singleRim=surround(1.24,.987,.109,.059,'#c5c6c0');
const doorRim=surround(.48,.77,.091,.047,'#c5c6c0');
const cabRim=surround(.604,.87,.089,.05,'#c5c6c0');
const windowBays=[-8.84,-4.78,0,4.78,8.84];

function face(m:Model,glass:T.Material,front:number,dir:number){
  const forward=dir===1, at=(d:number)=>front+dir*d;
  const yaw=forward?0:pi;
  const rounded=(mat:T.Material,y:number,w:number,h:number,d:number,pos:number,r:number)=>{
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,r),mat);
    mesh.position.set(x,y,at(pos));mesh.castShadow=mesh.receiveShadow=true;m.root.add(mesh);
  };
  rounded(steel,.815,2.81,1.451,.478,-.135,.143);
  rounded(black,1.321,2.707,.438,.213,.05,.068);
  rounded(black,2.608,2.697,.399,.202,.049,.081);
  for(const s of [-1,1]){
    m.box(black,[x+s*1.265,1.966,at(.035)],[.163,1.004,.232]);
    m.box(steel,[x+s*1.361,1.966,at(-.075)],[.083,1.122,.207]);
  }
  m.box(black,[x,1.968,at(.054)],[.135,1.048,.188]);
  rounded(red,.901,2.742,.444,.168,.055,.079);
  rounded(trim,.657,2.703,.067,.104,.094,.032);
  m.box(shade,[x,.49,at(.094)],[2.65,.24,.11]);
  m.sign(badge,[x,.908,at(.144)],[1.03,.24],yaw);
  m.sign(destination,[x,2.565,at(.154)],[1.025,.214],yaw,true);
  m.sign(marks,[x,.499,at(.151)],[.598,.123],yaw,true);
  m.sign(cabNumber,[x+dir*.985,2.551,at(.155)],[.304,.165],yaw,true);
  m.sign(roster,[x-dir*1.044,2.561,at(.155)],[.266,.146],yaw,true);
  for(const s of [-1,1]) {
    const dx=x+s*.617;
    m.plane(glass,[dx,1.98,at(.187)],[1.205,.948],[0,yaw,0]);
    m.plane(frontRim,[dx,1.98,at(.198)],[1.231,.971],[0,yaw,0]);
    m.cylinder(shade,[dx+s*.31,1.554,at(.215)],.066,.045,[pi/2,0,0]);
    m.beam(black,[dx+s*.31,1.554,at(.217)],[dx-s*.136,1.983,at(.217)],.021);
    m.beam(seal,[dx-s*.306,1.77,at(.218)],[dx+s*.015,2.197,at(.218)],.03,.017);
    m.box(steel,[x+s*1.328,1.808,at(.117)],[.056,1.692,.055]);
    const lens=[x+s*1.078,x+s*.843];
    for(const [index,a] of lens.entries()){
      m.cylinder(shade,[a,1.328,at(.162)],.212,.05,[pi/2,0,0]);
      m.cylinder(black,[a,1.328,at(.189)],.185,.028,[pi/2,0,0]);
      m.cylinder(index===0?(forward?bulb:trim):tail,[a,1.328,at(.206)],index===0 ? 0.152:.114,.02,[pi/2,0,0],0);
    }
    m.box(red,[x+s*.835,.176,at(.143)],[.976,.417,.211]);
    m.box(skirt,[x+s*.805,-.109,at(.126)],[.92,.205,.214],3,[.269*dir,0,0]);
    m.box(gear,[x+s*.863,.236,at(.26)],[.669,.075,.066]);
    for(let j=0;j<4;j++)m.box(black,[x+s*.885,.429+j*.041,at(.155)],[.503,.021,.021],2);
    for(const t of [-1,1])m.box(steel,[x+s*.87+t*.298,.226,at(.298)],[.034,.126,.037],2);
    m.beam(gear,[x+s*.334,.309,at(.27)],[x+s*.267,-.123,at(.41)],.043);
    m.beam(gear,[x+s*.267,-.123,at(.41)],[x+s*.149,.019,at(.48)],.051);
    m.box(amber,[x+s*.265,-.108,at(.411)],[.051,.072,.06]);
  }
  m.box(gear,[x,.116,at(.335)],[.239,.233,.48]);
  m.box(shade,[x,.12,at(.542)],[.381,.202,.181]);
  m.box(black,[x,.13,at(.64)],[.183,.108,.04]);
  m.box(gear,[x,.281,at(.49)],[.345,.043,.135]);
}

const lining=new T.MeshStandardMaterial({color:0xe0d9c4,emissive:0x433f33});
const tube=new T.MeshStandardMaterial({color:0xfffff3,emissive:0xfff8dd,emissiveIntensity:3});
const hand=new T.MeshStandardMaterial({color:0xe7e7d4,emissive:0x504d47});
const upholstery=paint(0x367587),priority=paint(0x9b4863);
const notice=plate('Utamakan penumpang turun','#fdf4d3','#235f69',9);
const stripMap=canvasTexture(1024,92,c=>{
  c.fillStyle='#fff5df';c.fillRect(0,0,1024,92);
  c.fillStyle='#ab2534';c.fillRect(25,44,974,7);
  for(let i=0;i<stops.length;i++){
    c.beginPath();c.arc(35+41*i,47,9,0,pi*2);c.fill();
    c.fillStyle='#202a31';c.font='bold 15px Arial';
    c.fillText(stops[i].code,21+41*i,i%2?21:82);
    c.fillStyle='#ab2534';
  }
});

// Separate rails and stiles around every opening instead of covering a solid body.
function frame(m:Model,mat:T.Material,px:number,y:number,z:number,depth:number,h:number,w:number,
               wy:number,wh:number,ww:number) {
  const upper=wy+wh/2, lower=wy-wh/2;
  for(const [a,b] of [[y-h/2,lower],[upper,y+h/2]]) {
    if(b>a)m.box(mat,[px,(a+b)/2,z],[depth,b-a,w],2);
  }
  for(const s of [-1,1])m.box(mat,[px,wy,z+s*(w+ww)*.25],[depth,wh,(w-ww)*.5],2);
}
const doorCenters=[-7.18,-2.39,2.39,7.18];
const doorHalf=.716;
const solidBays=Array.from({length:doorCenters.length+1},(_,i)=>{
  const start=i?doorCenters[i-1]+doorHalf:-length/2;
  const end=i<doorCenters.length?doorCenters[i]-doorHalf:length/2;
  return {center:(start+end)/2,width:end-start};
});

function interior(m:Model,z:number,car:number) {
  const endCar=car===0||car===7;
  const cloth=endCar?priority:upholstery;
  m.box(gear,[x,.173,z],[2.728,.182,length-.083]);
  m.box(lining,[x,2.601,z],[2.708,.129,length-.11],2);
  for(const s of [-1,1]){
    const cab=(car===0&&s===1)||(car===7&&s===-1);
    const end=z+s*(cab?7.98:9.691);
    m.box(lining,[x,.713,end],[2.652,1.104,.083],2);
    m.box(lining,[x,2.351,end],[2.652,.543,.083],2);
    for(const j of [-1,1])m.box(lining,[x+j*.91,1.665,end],[.834,.89,.081],2);
    m.box(edge,[x,1.192,end],[.98,.133,.124],2);
    for(const j of [-.451,.451])m.box(shade,[x+j,1.733,end],[.042,1.022,.125],2);
    if(cab){
      // Sun blinds, relay cupboard, handset and a lit route card behind the glass.
      for(const j of [-1,1]){
        m.box(gear,[x+j*.624,2.402,z+s*9.53],[1.156,.09,.094],2);
        m.box(shade,[x+j*.624,2.343,z+s*9.52],[1.126,.082,.045],2);
        m.box(edge,[x+j*1.215,1.902,z+s*9.512],[.061,.88,.042],2);
      }
      m.box(shade,[x-s*.852,1.89,z+s*8.079],[.578,.883,.09],2);
      for(let k=0;k<7;k++)m.box(gear,[x-s*.856,1.95+k*.038,z+s*8.13],[.428,.015,.025],2);
      m.box(black,[x+s*1.116,1.83,z+s*9.396],[.087,.42,.095],2);
      m.box(black,[x-s*.22,1.634,z+s*9.181],[.31,.39,.041],2);
      m.box(lining,[x-s*.22,1.631,z+s*9.208],[.265,.338,.021],2);
      for(let j=0;j<6;j++)m.box(shade,[x-s*.22,1.529+j*.038,z+s*9.222],[.244,.009,.014],2);
      m.box(gear,[x,1.119,z+s*9.37],[2.36,.807,.484],2);
      m.box(black,[x+s*.57,1.492,z+s*9.228],[1.037,.358,.263],2);
      m.box(gear,[x+s*.58,1.205,z+s*8.473],[.53,.853,.173],2);
      m.box(shade,[x+s*.58,1.693,z+s*8.438],[.389,.331,.142],2);
    }
    const side=x+s*1.349;
    for(const bay of solidBays)m.box(lining,[side,.79,z+bay.center],[.084,1.03,bay.width],2);
    m.box(lining,[side,2.385,z],[.086,.322,19.33],2);
    m.box(edge,[x+s*.726,2.264,z],[.038,.036,15.78],2);
    for(let j=0;j<9;j++)m.box(tube,[x+s*.505,2.492,z-7.76+1.94*j],[.133,.053,1.804],0);
    for(const off of [-4.78,0,4.78]){
      const p=z+off;
      m.box(cloth,[x+s*.986,.643,p],[.557,.146,3.147],2);
      m.box(cloth,[x+s*1.229,.99,p],[.151,.617,3.147],2,[0,0,-s*.14]);
      m.box(shade,[x+s*.997,.441,p],[.487,.308,3.084],2);
      for(let j=-3;j<=3;j++)m.box(edge,[x+s*1.145,1.04,p+j*.443],[.019,.51,.009],2);
      for(const t of [-1,1]){
        m.cylinder(edge,[x+s*.741,1.386,p+t*1.551],.041,2.221);
        m.box(lining,[x+s*.995,.855,p+t*1.585],[.539,.457,.067],2);
        m.box(edge,[x+s*1.013,2.229,p+t*1.551],[.596,.043,.048],2);
      }
      m.sign(off?notice:stripMap,[x+s*1.298,2.35,p],[1.814,.167],-s*pi/2,true);
      for(let j=-3;j<=3;j++){
        const h=x+s*.726, zz=p+.438*j;
        m.box(shade,[h,2.141,zz],[.024,.246,.03],2);
        for(const d of [-1,1])m.beam(hand,[h,2.036,zz],[h,1.906,zz+d*.084],.018,.02,2);
        m.box(hand,[h,1.906,zz],[.019,.021,.175],2);
      }
    }
  }
}

export function series205(env:Environment,mobile:boolean) {
  const train=new T.Group();
  const doorBatches:{mesh:T.InstancedMesh;closed:Float32Array;hand:number[]}[]=[];
  let lastOpening=0;
  function setDoors(side:number,progress:number){
    const opening=side*progress;
    if(opening===lastOpening)return false;
    lastOpening=opening;
    for(const {mesh,closed,hand} of doorBatches){
      const values=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count;i++){
        const at=i*16+12;
        const outward=Math.sign(closed[at]-x);
        const t=outward===side?progress:0;
        values[at]=closed[at]+outward*.055*Math.min(1,t*8);
        values[at+2]=closed[at+2]+hand[i]*.722*t;
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
    return true;
  }
  const glazing=trainGlass(env,mobile);
  const glass=glazing.material;
  for(const mat of [steel,edge,red,shade,skirt,gear])weatherSurface(mat,env.aggregate,false,true);
  const shell=new RoundedBoxGeometry(2.81,.598,length,4,.19);
  consist.forEach((number,car)=>{
    const m=new Model(), panels=new Model(), z=0;
    const top=new T.Mesh(shell,steel);
    top.castShadow=top.receiveShadow=true;
    top.position.set(x,2.534,z);
    m.root.add(top);
    interior(m,z,car);
    roof(m,z,car);
    m.box(gear,[x,.088,z],[2.46,.297,19.39]);
    if(car<7){
      for(let j=0;j<5;j++) m.box(j%2?gear:seal,[x,1.307,z-length/2-.085*j],[j%2?1.33:1.52,2.402,.087],2);
    }
    const sign=plate(String(car+1),'#20231d','#f8c54b',1);
    const serial=plate(number,'#222b29','#c9c9bf',5);
    for(const s of [-1,1]){
      const yaw=pi*s/2;
      const dx=(offset:number)=>x+s*(1.405+offset);
      const faceX=dx(.008);
      for(const bay of solidBays)m.box(steel,[dx(-.045),.706,z+bay.center],[.09,1.211,bay.width]);
      const apertures:[number,number][]=[];
      for(const off of doorCenters)apertures.push([off,2*doorHalf]);
      for(const off of windowBays){
        const isCab=(off>8&&car===0)||(off< -8&&car===7);
        apertures.push([off,isCab ? .506:Math.abs(off)>8?1.128:2.74]);
      }
      let prev=-length/2;
      for(const [centre,width] of apertures.sort((a,b)=>a[0]-b[0])){
        const start=centre-width/2;
        m.box(steel,[dx(-.045),1.771,(start+prev)/2],[.09,.942,start-prev]);
        prev=centre+width/2;
      }
      m.box(steel,[dx(-.045),1.771,(length/2+prev)/2],[.09,.942,length/2-prev]);
      for(const {center,width} of solidBays){
        for(const [y,h,mat] of [[.98,.258,red],[1.171,.07,red],[.806,.053,trim]] as const)
          m.box(mat,[faceX,y,z+center],[.024,h,width],2);
        for(const y of [.276,.342,.408,.474,.54,.606,.672,.738])
          m.box(edge,[faceX,y,z+center],[.027,.029,width],2);
      }
      m.box(red,[faceX,2.526,z],[.024,.068,19.397],2);
      m.box(edge,[faceX,2.615,z],[.034,.034,19.405],2);
      m.box(shade,[dx(-.014),2.683,z],[.039,.034,19.43],2);
      for(const j of [.945,1.045,1.145])m.box(edge,[x+s*j,2.843,z],[.043,.024,19.11],2);
      for(const end of [-1,1]){
        const pos=z+end*7.045;
        m.box(gear,[x+s*.891,-.187,pos],[.532,.395,2.41]);
        for(const d of [-.73,.73]) {
          m.cylinder(gear,[x+s*.565,-.262,pos+d],.637,.192,[0,0,pi/2]);
          m.cylinder(seal,[x+s*1.103,-.188,pos+d],.276,.131,[0,0,pi/2]);
        }
      }
      m.sign(serial,[dx(.039),.496,z-1.142],[.654,.122],yaw);
      m.sign(fleet,[dx(.039),.522,z+1.158],[.801,.157],yaw);
      for(const offset of doorCenters) {
        const p=z+offset;
        for(const side of [-1,1])m.box(seal,[dx(.022),1.222,p+side*.721],[.041,2.158,.047],2);
        m.box(shade,[dx(.056),2.309,p],[.081,.056,1.63],2);
        m.box(edge,[dx(.064),.14,p],[.135,.053,1.496],2);
        for(const t of [-1,1]) {
          const zz=p+t*.359;
          panels.box(seal,[dx(.03),1.222,p+t*.008],[.056,2.158,.016],2);
          frame(panels,steel,dx(.045),1.214,zz,.028,2.081,.698,1.769,.675,.394);
          panels.box(red,[dx(.066),.98,zz],[.017,.258,.698],2);
          panels.box(red,[dx(.066),1.171,zz],[.017,.07,.698],2);
          frame(panels,seal,dx(.063),1.769,zz,.028,.758,.469,1.769,.675,.394);
          panels.plane(doorRim,[dx(.083),1.769,zz],[.48,.77],[0,yaw,0]);
          panels.plane(glass,[dx(.072),1.769,zz],[.415,.702],[0,yaw,0]);
          panels.box(edge,[dx(.061),.216,zz],[.018,.076,.695],2);
          panels.sign(warning,[dx(.093),1.514,zz],[.376,.083],yaw,true);
          panels.box(amber,[dx(.076),1.736,p+t*.033],[.015,.974,.023],2);
          panels.box(amber,[dx(.076),.515,p+t*.033],[.015,.568,.023],2);
          for(const j of [-.294,.294])panels.box(shade,[dx(.079),.211,zz+j],[.013,.027,.027],2);
        }
        m.sign(sign,[dx(.046),2.344,p+.927],[.19,.19],yaw,true);
        m.box(gear,[dx(.034),2.392,p-.894],[.049,.056,.14],2);
        m.box(tail,[dx(.061),2.392,p-.894],[.031,.037,.095],2);
        if(car===0||car===7)m.sign(woman,[dx(.042),2.422,p],[1.473,.163],yaw,true);
      }
      for(const off of windowBays){
        const p=z+off;
        if((off>8 && car===0)||(off< -8 && car===7)){
          frame(m,seal,dx(.024),1.28,p,.033,2.226,.855,1.814,.773,.506);
          frame(m,steel,dx(.046),1.28,p,.021,2.168,.798,1.814,.773,.506);
          m.box(red,[dx(.063),.98,p],[.018,.258,.795],2);
          frame(m,seal,dx(.061),1.814,p,.019,.843,.574,1.814,.773,.506);
          m.plane(cabRim,[dx(.075),1.814,p],[.604,.87],[0,yaw,0]);
          m.plane(glass,[dx(.065),1.814,p],[.524,.79],[0,yaw,0]);
          m.sign(id,[dx(.067),1.277,p],[.39,.096],yaw);
          for(const d of [-.423,.423]) m.box(edge,[dx(.104),1.291,p+d],[.056,.714,.035],2);
          continue;
        }
        const pair=Math.abs(off)<8,width=pair?2.87:1.24;
        m.plane(glass,[dx(.021),1.77,p],[width-.045,.94],[0,yaw,0]);
        m.plane(pair?pairRim:singleRim,[dx(.046),1.77,p],[width,.987],[0,yaw,0]);
        if(pair){
          m.box(seal,[dx(.013),1.77,p],[.069,.933,.068],2);
          m.box(edge,[dx(.048),1.77,p],[.019,.904,.046],2);
        }
        m.box(shade,[dx(.033),1.882,p],[.027,.037,width-.101],2);
        m.box(steel,[dx(.054),1.897,p],[.022,.021,width-.107],2);
        m.box(edge,[dx(.038),1.291,p],[.063,.027,width-.04],2);
      }
    }
    if(car===0)face(m,glass,length/2,1);
    if(car===7)face(m,glass,-length/2,-1);
    // All leaves on a car stay instanced. Move the seals, labels and
    // glazing with each half, always relative to the closed transform.
    const doors=panels.finish();
    doors.name='passenger-doors';
    for(const mesh of doors.children){
      if(!(mesh instanceof T.InstancedMesh))continue;
      const closed=new Float32Array(mesh.instanceMatrix.array);
      const hand=Array.from({length:mesh.count},(_,i)=>{
        const z=closed[i*16+14];
        const center=doorCenters.reduce((a,b)=>Math.abs(a-z)<Math.abs(b-z)?a:b);
        return Math.sign(z-center);
      });
      doorBatches.push({mesh,closed,hand});
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius+=.8;
    }
    m.root.add(doors);
    const body=m.finish();
    body.matrixAutoUpdate=false;
    train.add(body);
  });
  const offset=new T.Matrix4().makeTranslation(-x,0,0);
  // The two bogie pivots follow the track. Their chord determines the
  // centre and heading of the rigid body, including on vertical curves.
  const leading=new T.Vector3(), trailing=new T.Vector3(), up=new T.Vector3(0,1,0);
  const rollMat=new T.Matrix4();
  function place(front:number, consist=train, lateral=0, dir=1, rollAt?:(z:number,car:number)=>number){
    offset.makeTranslation(lateral-x,0,0);
    consist.children.forEach((body,car)=>{
      const center=front-dir*(length/2+car*(length+.34));
      trackPoint(center+dir*7.045,dir,leading);
      trackPoint(center-dir*7.045,dir,trailing);
      body.matrix.lookAt(leading,trailing,up).setPosition(leading.lerp(trailing,.5));
      if(rollAt){
        const r=rollAt(center,car);
        if(r)body.matrix.multiply(rollMat.makeRotationZ(r));
      }
      body.matrix.multiply(offset);
      body.matrixWorldNeedsUpdate=true;
    });
  }
  place(noseZ);
  return {train,place,setDoors,reflect:glazing.reflect};
}

// Share all train materials except the two electronic destination panels.
const boards=new Map<string,T.MeshBasicMaterial>();
export function serviceBoard(consist:T.Group,name:string){
  if(consist.userData.end===name)return;
  consist.userData.end=name;
  let panel=boards.get(name);
  if(!panel){
    const map=canvasTexture(672,160,c=>drawDestination(c,name));
    panel=new T.MeshBasicMaterial({map,toneMapped:false});
    panel.name='service-board';
    boards.set(name,panel);
  }
  consist.traverse(obj=>{
    if(obj instanceof T.Mesh&&(obj.material.map===destination||obj.material.name==='service-board'))obj.material=panel;
  });
}

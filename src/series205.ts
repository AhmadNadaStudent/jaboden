import {packConsist,poseConsist} from './batches';
import {worldMode} from './graphics';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture, Model, paint } from './model';
import { weatherSurface, type Environment } from './surfaces';
import { trainX as x, noseZ } from './driving';
import { trackPoint } from './geometry';
import { stops, carLength as length, carPitch } from './line';
import { axleHalfSpacing } from './layout';
import {reflectionLayer} from './reflections';
import { trainGlass } from './glazing';

// KAI Commuter, JR East 205-46. Eight-car consist used in the simulation.
const consist=['205-46','205-5007','204-5007','205-91','205-92','205-5039','204-5039','204-46'];
const steel=paint(0xc6c6bf,.41,.39), edge=paint(0x9c9f98,.35,.39), shade=paint(0x656961,.55,.29);
const red=paint(0xd61629,.39,.16), skirt=paint(0x972129,.64,.18), trim=paint(0xf0f0e5,.45,.17);
const black=paint(0x151c1e,.42,.23), seal=paint(0x1f2427), gear=paint(0x343738,.7,.17);
const amber=paint(0xe6a43b), tail=paint(0x9a1625,.31,.19);
const bulb = new T.MeshStandardMaterial({color:0xfff9da,emissive:0xffd599,emissiveIntensity:8});
const pi=Math.PI;
function plate(text:string, ink:string, ground:string, ratio=4, italic=false) {
  const w=128*ratio;
  return canvasTexture(w,128,c=>{
    c.fillStyle=ground; c.fillRect(0,0,w,128); c.fillStyle=ink;
    c.textAlign='center'; c.font=(italic?'italic ':'')+'900 92px Arial';
    c.fillText(text,w/2,97,w*.91);
  });
}
const badge=canvasTexture(768,296,c=>{
  c.fillStyle='#ffffff';c.font='italic 1000 202px Arial';
  c.fillText('KAI',18,181,365);
  c.font='italic 900 102px Arial';c.fillText('Commuter',307,267,444);
  c.globalCompositeOperation='destination-out';
  c.beginPath();c.moveTo(76,157);c.lineTo(402,51);c.lineTo(402,65);c.fill();
});
function drawDestination(c:CanvasRenderingContext2D,name:string) {
  c.fillStyle='#101713';c.fillRect(0,0,672,160);
  c.fillStyle='#ff5943';c.font='bold 129px monospace';c.textAlign='center';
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
const cabNumber=plate('46','#effaec','#038564',2);
const roster=plate('8  SF','#ff5a42','#101713',4);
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

  m.box(gear,[x,2.927,z],[1.858,.152,4.254],2);
  m.box(edge,[x,3.1,z],[1.92,.367,4.28]);
  m.box(steel,[x,3.3,z],[1.89,.05,4.22]);
  for(const s of [-1,1]){
    const side=x+s*.965;
    m.sign(vent,[side,3.115,z],[3.97,.271],s*pi/2);
    for(const dx of [.997,1.17,1.25])m.box(edge,[x+s*dx,3.006-.098*dx*dx,z],[.044,.04,19.28],2);
    for(const dz of [-7.73,-4.63,4.63,7.73]){
      m.box(shade,[x+s*.539,2.929,z+dz],[.79,.115,.832],2);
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
const pairRim=surround(2.87,.987,.115,.059,'#c5c6c0');
const singleRim=surround(1.24,.987,.109,.059,'#c5c6c0');
const doorRim=surround(.48,.77,.091,.047,'#c5c6c0');
const cabRim=surround(.604,.87,.089,.05,'#c5c6c0');
const windowBays=[-8.84,-4.78,0,4.78,8.84];

// The cab is built in front elevation. +X is the driver's side when
// looking at the leading end. Windshield openings follow the arched roof.
function crown(base:number, inset=0,open=false) {
  const w=1.405-inset;
  const shape=new T.Shape();
  shape.moveTo(-w,base);
  shape.lineTo(-w,2.566);
  shape.quadraticCurveTo(-w,2.795-inset,-w+.186,2.843-inset);
  shape.quadraticCurveTo(0,3.141-inset,w-.186,2.843-inset);
  shape.quadraticCurveTo(w,2.795-inset,w,2.566);
  shape.lineTo(w,base);
  if(!open)shape.closePath();
  return shape;
}
const windows=[[-1.269,-.487],[-.402,1.269]] as const;
function windscreen(l:number,r:number,d:number) {
  const path=new T.Shape(),rad=.099-d*.6,base=1.727+d;
  const top=(v:number)=>2.838-.093*v*v-d;
  l+=d;r-=d;
  path.moveTo(l+rad,base);
  path.quadraticCurveTo(l,base,l,base+rad);
  path.lineTo(l,top(l)-rad);
  path.quadraticCurveTo(l,top(l),l+rad,top(l+rad));
  path.quadraticCurveTo((l+r)/2,top((l+r)/2)+.093*((r-l)/2-rad)**2,r-rad,top(r-rad));
  path.quadraticCurveTo(r,top(r),r,top(r)-rad);
  path.lineTo(r,base+rad);path.quadraticCurveTo(r,base,r-rad,base);
  path.closePath();
  return path;
}
const fascia=paint(0x212b34,.31,.29), lip=paint(0x8c9299,.32,.62);
const rearLamp=new T.MeshStandardMaterial({color:0xe31a32,emissive:0xff001c,emissiveIntensity:3});
const frontLogo=new T.MeshStandardMaterial({map:badge,alphaTest:.42,roughness:.4,emissive:0x252525});
function face(m:Model,glass:T.Material,front:number,dir:number){
  const forward=dir===1,at=(d:number)=>front+dir*d,px=(d:number)=>x+dir*d;
  const yaw=forward?0:pi;
  function layer(shape:T.Shape,mat:T.Material,start:number,depth:number,r=.003){
    const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{
      depth,curveSegments:14,bevelSegments:3,bevelSize:r,bevelThickness:r,bevelEnabled:r>0,
    }),mat);
    mesh.position.set(x,0,at(start));mesh.rotation.y=yaw;
    mesh.castShadow=mesh.receiveShadow=true;m.root.add(mesh);
  }
  const shell=crown(.297,.021),mask=crown(1.364,.097);
  for(const [l,r] of windows){
    shell.holes.push(windscreen(l,r,-.03));
    mask.holes.push(windscreen(l,r,0));
    const gasket=windscreen(l,r,-.002);
    gasket.holes.push(windscreen(l,r,.032));
    layer(gasket,seal,.173,.026,.004);
    m.plane(glass,[px((l+r)/2),2.279,at(.164)],[r-l,1.129],[0,yaw,0]);
  }
  layer(shell,steel,-.014,.143,.021);
  layer(mask,fascia,.152,.023,.005);
  // A curved overhead cabinet closes the roof void behind the LED panels.
  // Keep the cab sightline below the cabinet clear through both panes.
  layer(crown(2.327,.102),gear,-.249,.292,.004);
  for(const [cx,w] of [[.074,.857],[-.872,.627]]){
    m.box(black,[px(cx),2.53,at(.081)],[w,.226,.063],2);
  }
  // LED panels and the green fleet card are inside the glass.
  m.sign(destination,[px(.074),2.535,at(.115)],[.827,.188],yaw,true);
  m.sign(roster,[px(-.872),2.519,at(.114)],[.595,.164],yaw,true);
  m.sign(cabNumber,[px(-.879),2.224,at(.124)],[.261,.151],yaw,true);
  m.box(shade,[px(.439),2.252,at(.049)],[1.59,.232,.112],2);
  m.box(trim,[px(.439),2.213,at(.107)],[1.573,.116,.027],2);
  for(const s of [-1,1]){
    const pin=px(.426+s*.416),head=px(.426+s*.176);
    m.cylinder(black,[pin,1.689,at(.227)],.061,.054,[pi/2,0,0],2);
    for(const offset of [-.016,.016])
      m.beam(black,[pin+offset,1.694,at(.246)],[head+offset,2.006,at(.248)],.013,.016,2);
    m.beam(seal,[head,1.782,at(.232)],[head+s*.025,2.193,at(.231)],.017,.016,2);
    m.beam(black,[head,1.912,at(.242)],[head,2.096,at(.241)],.024,.021,2);
  }
  // The red wrap follows the round corners of the stainless steel front.
  for(const [y,height,mat] of [[1.224,.051,trim],[.976,.443,red],[.732,.046,trim]] as const){
    const belt=new T.Mesh(new RoundedBoxGeometry(2.815,height,.239,4,.057),mat);
    belt.position.set(x,y,at(.042));belt.castShadow=belt.receiveShadow=true;m.root.add(belt);
  }
  m.plane(frontLogo,[x,.974,at(.169)],[.881,.343],[0,yaw,0]);
  m.box(edge,[x,.426,at(.155)],[2.215,.046,.047],2);
  for(const s of [-1,1]){
    const dx=px(s*1.005);
    for(const [y,size,isHead] of [[.978,.251,true],[.603,.174,false]] as const){
      const axis:[number,number,number]=[pi/2,0,0];
      for(const d of [-1,1])m.box(lip,[dx+d*size*.5,y,at(.199)],[.029,.057,.041],2);
      m.cylinder(gear,[dx,y,at(.177)],size+.022,.052,axis,2);
      m.cylinder(steel,[dx,y,at(.204)],size,.038,axis,2);
      m.cylinder(shade,[dx,y,at(.226)],size*.84,.018,axis,2);
      const lens=isHead?(forward?bulb:trim):forward?tail:rearLamp;
      m.cylinder(lens,[dx,y,at(.237)],size*.726,.012,axis,0);
    }
    // Air hoses, electrical sockets and protection plates beside the coupler.
    m.box(black,[px(.819*s),.146,at(.052)],[.346,.282,.16]);
    m.cylinder(shade,[px(.838*s),.144,at(.164)],.159,.107,[pi/2,0,0]);
    m.box(edge,[px(.838*s),.14,at(.227)],[.099,.098,.023],2);
    m.beam(gear,[px(.54*s),.321,at(.161)],[px(.539*s),-.115,at(.25)],.081);
    m.beam(gear,[px(.54*s),-.115,at(.25)],[px(.94*s),-.206,at(.167)],.052);
    for(const y of [-.203,-.302])m.cylinder(skirt,[px(.851*s),y,at(.254)],.035,.019,[pi/2,0,0]);
    m.cylinder(steel,[px(s*.803),2.984,at(-.497)],.101,.221);
    m.cylinder(shade,[px(s*.803),3.104,at(-.497)],.166,.038);
  }
  const skirtOutline=new T.Shape();
  const outline=[[1.301,.198],[1.134,.198],[1.134,-.042],[.754,-.042],[.754,-.231],[.414,-.231],[.283,-.142]];
  const apron=[...outline,...outline.slice().reverse().map(([a,b])=>[-a,b]),
    [-1.301,-.129],[-.975,-.452],[0,-.479],[.975,-.452],[1.301,-.129]];
  apron.forEach(([a,b],i)=>i?skirtOutline.lineTo(a,b):skirtOutline.moveTo(a,b));
  skirtOutline.closePath();layer(skirtOutline,red,.039,.197,.012);
  m.box(gear,[x,.141,at(.23)],[.359,.302,.352]);
  m.box(shade,[x,.146,at(.403)],[.416,.244,.053]);
  m.box(black,[x,.158,at(.442)],[.252,.142,.034]);
  m.box(gear,[x,.052,at(.48)],[.352,.062,.132]);
  for(const s of [-1,1])m.cylinder(edge,[px(.159*s),.198,at(.449)],.04,.045,[pi/2,0,0]);
  m.cylinder(steel,[px(1.058),.299,at(.212)],.196,.109,[pi/2,0,0]);
  m.cylinder(shade,[px(1.058),.299,at(.282)],.15,.052,[pi/2,0,0]);
}
const lining=new T.MeshStandardMaterial({color:0xe0d9c4,emissive:0x433f33});
export function carLights(amount:number){
  bulb.emissiveIntensity=1.55+amount*14;
  lining.emissiveIntensity=1+amount*5.9;
  tube.emissiveIntensity=2+amount*3;
  hand.emissiveIntensity=1+amount*1.6;
}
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
  m.box(lining,[x,2.601,z],[2.637,.129,length-.048],2);
  for(const side of [-1,1]){
    m.box(shade,[x+side*1.282,2.504,z],[.104,.177,length-.036],2);
  }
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
      m.box(shade,[x,2.384,z+s*9.469],[2.602,.226,.303],2);
      m.box(seal,[x,2.282,z+s*9.587],[2.606,.032,.087],2);
      for(const j of [-1,1])m.box(edge,[x+j*1.215,1.902,z+s*9.512],[.061,.88,.042],2);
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
      for(let j=-3;j<=3;j++)m.box(edge,[x+s*1.145,1.04,p+j*.443],[.019,.51,.009],0);
      for(const t of [-1,1]){
        m.cylinder(edge,[x+s*.741,1.386,p+t*1.551],.041,2.221,[0,0,0],0);
        m.box(lining,[x+s*.995,.855,p+t*1.585],[.539,.457,.067],0);
        m.box(edge,[x+s*1.013,2.229,p+t*1.551],[.596,.043,.048],0);
      }
      m.sign(off?notice:stripMap,[x+s*1.298,2.35,p],[1.814,.167],-s*pi/2,true);
      for(let j=-3;j<=3;j++){
        const h=x+s*.726, zz=p+.438*j;
        m.box(shade,[h,2.141,zz],[.024,.246,.03],0);
        for(const d of [-1,1])m.beam(hand,[h,2.036,zz],[h,1.906,zz+d*.084],.018,.02,0);
        m.box(hand,[h,1.906,zz],[.019,.021,.175],0);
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
  glass.userData.screenReflection=steel.userData.screenReflection=edge.userData.screenReflection=true;
  for(const mat of [steel,edge,red,shade,skirt,gear])weatherSurface(mat,env.aggregate,false,true);
  // Hollow arch above both cabs. A filled end cap would block half the glass.
  const arch=crown(2.235,0,true);
  arch.lineTo(1.31,2.235);arch.lineTo(1.31,2.572);
  arch.quadraticCurveTo(1.31,2.714,1.18,2.764);
  arch.quadraticCurveTo(0,3.03,-1.18,2.764);
  arch.quadraticCurveTo(-1.31,2.714,-1.31,2.572);
  arch.lineTo(-1.31,2.235);arch.closePath();
  const shell=new T.ExtrudeGeometry(arch,{depth:length,bevelEnabled:false,curveSegments:24});
  consist.forEach((number,car)=>{
    const m=new Model(), panels=new Model(), z=0;
    const top=new T.Mesh(shell,steel);
    top.layers.enable(reflectionLayer);
    top.castShadow=top.receiveShadow=true;
    top.position.set(x,0,z-length/2);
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
        for(const [y,h,mat] of [[.97,.304,red],[1.179,.066,red],[.789,.045,trim],[1.239,.042,trim]] as const)
          m.box(mat,[faceX,y,z+center],[.024,h,width],2);
        for(const y of [.276,.342,.408,.474,.54,.606,.672,.738])
          m.box(edge,[faceX,y,z+center],[.027,.029,width],2);
      }
      m.box(red,[faceX,2.526,z],[.024,.068,19.397],2);
      m.box(edge,[faceX,2.615,z],[.034,.034,19.405],2);
      m.box(shade,[dx(-.014),2.683,z],[.039,.034,19.43],2);

      for(const end of [-1,1]){
        const pos=z+end*7.045;
        m.box(gear,[x+s*.891,-.187,pos],[.532,.395,2.41]);
        for(const d of [-axleHalfSpacing,axleHalfSpacing]) {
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
          panels.box(red,[dx(.066),.97,zz],[.017,.304,.698],2);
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
          m.box(red,[dx(.063),.97,p],[.018,.304,.795],2);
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
  if(!worldMode)packConsist(train);
  const offset=new T.Matrix4().makeTranslation(-x,0,0);
  // The two bogie pivots follow the track. Their chord determines the
  // centre and heading of the rigid body, including on vertical curves.
  const leading=new T.Vector3(), trailing=new T.Vector3(), up=new T.Vector3(0,1,0);
  const rollMat=new T.Matrix4();
  function place(front:number, consist=train, lateral=0, dir=1, rollAt?:(z:number,car:number)=>number){
    offset.makeTranslation(lateral-x,0,0);
    consist.children.forEach((body,car)=>{
      const center=front-dir*(length/2+car*carPitch);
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
    if(!worldMode)poseConsist(consist);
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

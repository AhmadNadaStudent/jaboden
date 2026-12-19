import * as T from 'three';
import { canvasTexture, Model, paint, random } from './model';
import { weatherSurface, type Environment } from './surfaces';

const cement=paint(0x9b9384), trim=paint(0xc7c2af), rail=paint(0x58574e,.55,.26);
const dark=paint(0x313531), tank=paint(0xb95527), jade=paint(0x317260,.53,.34);
const skins=[0x7a7768,0xd4b895,0x9d886d,0xc2c3af,0x629593,0xb67b56].map(c=>paint(c));
const glass=paint(0x38484b,.35,.2),acotta=paint(0x8b4c34);
const pi=Math.PI;

export function roofSign(name:string,line:string,color:string) {
  return canvasTexture(768,216,c=>{
    c.fillStyle=color;c.fillRect(0,0,768,216);
    c.strokeStyle='#fff4d4';c.lineWidth=4;c.strokeRect(9,9,750,198);
    c.fillStyle='#fff6e6';c.textAlign='center';c.font='italic 900 101px Arial';c.fillText(name,384,119,696);
    c.font='bold 37px Arial';c.fillText(line,384,178,676);
  });
}
const boards=[
  roofSign('KOPI PAGI','K O P I   •   R O T I   •   N A S I','#984324'),
  roofSign('KOST PUTRI','M A N G G A R A I','#176868'),
  roofSign('BINTANG','L A U N D R Y   K I L O A N','#236196'),
  roofSign('SARI MINANG','R U M A H   M A K A N','#a32429')
];
const fan=canvasTexture(144,144,c=>{
  c.fillStyle='#ccc7b7';c.fillRect(0,0,144,144);
  c.translate(72,72);c.fillStyle='#404541';c.beginPath();c.arc(0,0,65,0,pi*2);c.fill();
  c.strokeStyle='#a49d8d';
  for(let i=0;i<17;i++){c.beginPath();c.arc(0,0,6+i*3.55,0,2*pi);c.stroke()}
  for(let j=0;j<8;j++){c.fillStyle='#aaa592';c.fillRect(-64,-1,128,2);c.rotate(pi/8)}
});
function windows(seed:number) {
  return canvasTexture(384,512,c=>{
    const roll=random(seed);
    const g=c.createLinearGradient(0,0,0,512);
    g.addColorStop(0,'#657b82');g.addColorStop(.4,'#3b494e');g.addColorStop(1,'#253030');
    c.fillStyle=g;c.fillRect(0,0,384,512);
    for(let x=0;x<384;x+=31){
      const y=roll()*53+278;
      c.fillStyle='#181d2189';c.fillRect(x,y,32,240);
    }
    if(seed%2) {
      const h=roll()*225+113;
      for(let y=0;y<h;y+=11){c.fillStyle='#9b9484'; c.fillRect(0,y,384,7)}
    } else for(let x=0;x<97+roll()*62;x+=12){
      c.fillStyle=roll()>.5?'#938571':'#706959';c.fillRect(x,0,12,503);
    }
    c.fillStyle='#ddede526';c.fillRect(0,0,384,120);
    c.fillStyle='#262a29';c.fillRect(0,118,384,11);
  });
}
export const panes=[2,5,7,19].map(windows);
const tankDeck=paint(0x6e624f);
export function rooftop(m:Model,x:number,top:number,z:number,s:number) {
  m.box(tankDeck,[x,top+.589,z],[1.296,.105,1.256],2);
  for(const dx of [-.51,.51])for(const dz of [-.51,.51])
    m.box(rail,[x+dx,top+.28,z+dz],[.084,.65,.085],2);
  m.cylinder(tank,[x,top+1.326,z],1.111,1.39);
  for(let j=0;j<5;j++)m.cylinder(tank,[x,top+.839+j*.25,z],1.173,.061);
  m.cylinder(dark,[x,top+2.064,z],.587,.096);
  m.box(trim,[x+s*.66,top+.81,z],[.068,1.86,.068]);
  m.box(trim,[x+s*.53,top+1.69,z],[.324,.066,.068]);
}
export function airUnit(m:Model,px:number,y:number,z:number,s:number){
  m.box(trim,[px+s*.226,y,z],[.434,.679,1.075],2);
  m.sign(fan,[px+s*.449,y,z+.161],[.572,.572],s*pi/2);
  m.box(rail,[px+s*.159,y-.376,z],[.554,.066,.935],2);
  m.box(rail,[px+s*.122,y-.79,z-.32],[.067,.927,.065],2);
}

const leafBlade=canvasTexture(256,512,c=>{
  const roll=random(575);
  c.strokeStyle='#a9a060';c.lineWidth=6;c.beginPath();c.moveTo(128,0);c.lineTo(128,512);c.stroke();
  for(let i=0;i<72;i++)for(const side of [-1,1]){
    const y=i*6.8;
    const w=side*(.72+roll()*.32)*110*Math.sin((.09+.91*y/510)*pi);
    c.fillStyle=['#89914c','#5e7638','#425c2f','#65803c'][Math.floor(roll()*4)];
    c.beginPath();c.moveTo(128,y);c.quadraticCurveTo(128+w*.9,y+8,128+w,y+72);
    c.quadraticCurveTo(128+w*.61,y+22,128,y+15);c.fill();
  }
});
const frond=new T.MeshStandardMaterial({map:leafBlade,alphaTest:.43,side:T.DoubleSide,emissive:0x171907});
const leafShapes=[0,1,2].map(k=>{
  const g=new T.PlaneGeometry(1,1,2,9), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=.5-p.getY(i);
    p.setXYZ(i,p.getX(i),t*(2.5+.9*k)-t*t*(3.9+.31*k)-Math.abs(p.getX(i))*.37,t*(3.27-.48*k));
  }
  g.computeVertexNormals();
  return g;
});
function palm(m:Model,x:number,y:number,z:number,rand:()=>number){
  m.beam(tankDeck,[x-.633,-12.5,z],[x,y,z],.272,.265,2);
  for(let i=0;i<16;i++){
    const leaf=new T.Mesh(leafShapes[i%3],frond);
    leaf.rotation.y=i*2.398;
    leaf.position.set(x,y+rand()*.31,z);
    leaf.scale.set(.94+rand()*.45,.84+rand()*.42,.841+rand()*.4);
    m.root.add(leaf);
  }
}

function district(m:Model) {
  // Keep Manggarai East heritage frontage & forecourt open; only flank outside the station plaza.
  for (const [x,z,w,height] of [[52,-158,14,17],[66,-142,16,21],[42,46,11,13],[-88,-148,13,16],[-86,42,14,11]]){
    m.box(cement,[x,(height-12.5)*.5,z],[w,height+12.5,14],2);
    m.box(trim,[x,height+.24,z],[w+.42,.48,14.58],2);
    m.box(cement,[x-2,height+1.06,z],[4.83,2.12,6.25],2);
    for(let j=0;j<height+8;j+=3.16){
      for(const side of [-1,1]) {
        m.box(glass,[x+side*(w*.5+.04),height-j-1.5,z],[.12,1.39,13.65],2);
        m.box(glass,[x,height-j-1.5,z+side*7.06],[w-.39,1.39,.14],2);
        m.box(trim,[x,height-j-2.3,z+side*7.128],[w,.19,.28],2);
      }
    }
    for(let j=-6.74;j<6.9;j+=1.951)m.box(trim,[x-Math.sign(x)*(w*.5+.14),(height-11)*.5,z+j],[.22,height+11,.128],2,[0,0,0]);
    for(let j=-w*.5+.21;j<w*.5;j+=2.131)m.box(trim,[x+j,(height-11)*.5,z+7.12],[.187,height+11,.36],2);
  }
  // A small neighbourhood prayer hall and a slender tower south of the Manggarai East forecourt.
  const x=34,z=44;
  m.box(trim,[x,-4.5,z],[9.1,16.4,8.26],2);
  m.cylinder(jade,[x,3.797,z],7.21,.526);
  const dome=new T.Mesh(new T.SphereGeometry(2.67,28,14,0,pi*2,0,pi/2),jade);
  dome.position.set(x,3.94,z); m.root.add(dome);
  for(const [dx,y,r,h,mat] of [[0,6.98,.12,1.24,rail],[4.34,1.32,1.41,16.96,trim],[4.34,8.8,1.68,.261,jade],
    [4.34,9.84,1.79,.34,trim],[4.34,10.64,.965,1.54,jade],[4.34,11.186,1.58,.23,trim],[4.34,12.02,.08,1.48,rail]] as const)
    m.cylinder(mat,[x+dx,y,z+2.66*(dx?1:0)],r,h);
  const cap=new T.Mesh(new T.ConeGeometry(.87,1.21,16),jade);cap.position.set(x+4.34,11.938,z+2.66);m.root.add(cap);
}

export function neighborhood(m:Model,env:Environment) {
  const roll=random(9041);
  for(const mat of [cement,trim,rail,tank,...skins]) weatherSurface(mat,env.aggregate);
  district(m);
  for(let i=0;i<36;i++){
    const z=-117+i*6.25;
    // Leave Manggarai East heritage station & forecourt plaza (z = -112..26) clear of obstructing shophouses.
    if(z>-112&&z<26)continue;
    const level=-.35+roll()*4.91;
    const w=5.44+roll()*2;
    const px=15.94+roll()*3.28;
    const x=px+w/2;
    const h=level+12.5;
    m.box(skins[i%skins.length],[x,level-h/2,z],[w,h,6.1],3);
    m.box(trim,[x,level,z],[w+.35,.226,6.33],2);
    const canopy=i%3===1?jade:acotta;
    if(i%2===0) {
      for(const s of [-1,1])m.box(canopy,[x,level+.689,z+s*1.588],[w+.346,.224,3.63],2,[s*.379,0,0]);
      m.box(canopy,[x,level+1.387,z],[w+.377,.146,.216]);
    } else {
      rooftop(m,x+.392,level+.1,z-1,-1);
      for(const offset of [-2.22,2.22]){
        m.box(rail,[px,level+.64,z+offset],[.071,1.24,.071]);
      }
      for(const y of [.51,.826,1.146])m.box(rail,[px,level+y,z],[.056,.044,5.6]);
    }
    for(const dz of [-2.813,2.813]){
      m.box(trim,[px-.089,level-4.4,z+dz],[.263,9.0,.184],2);
      m.box(rail,[px-.249,level-4.4,z+dz],[.081,9.1,.086],2);
    }
    for(let j=0;j<4;j++){
      const y=level-1.535-j*3.067;
      if(y<-10.2)continue;
      for(const dz of [-1.8,0,1.8]){
        m.box(rail,[px-.053,y,z+dz],[.125,1.613,1.427],2);
        if(j<2)m.sign(panes[(i+j+(dz<0?1:2))%4],[px-.157,y,z+dz],[1.274,1.466],-pi/2);
        m.box(trim,[px-.19,y,z+dz],[.069,1.491,.057],2);
        m.box(trim,[px-.118,y-.85,z+dz],[.34,.112,1.491],2);
      }
      m.box(trim,[px-.325,y+.907,z],[.879,.115,5.97],2,[0,0,.154]);
      for(const dx of [-1.31,1.31]){
        m.box(glass,[x+dx,y,z+3.07],[1.369,1.51,.09],2);
        m.box(trim,[x+dx,y,z+3.15],[.047,1.598,.071],2);
        m.box(trim,[x+dx,y+.905,z+3.147],[1.685,.152,.489],2);
      }
      if(j===0)airUnit(m,px,y-.763,z+(i%2===1?-1.51:1.51),-1);
    }
    if(i%3===1){
      m.box(rail,[px-.88,level+.535,z],[.169,1.241,4.283]);
      m.sign(boards[Math.floor(i/3)%4],[px-.976,level+.535,z],[4.177,1.142],-pi/2);
      for(const dz of [-1.73,1.73])m.beam(rail,[px-.81,level+.083,z+dz],[px+.4,level+.19,z+dz],.073);
    }
    if(i%4===1)m.box(canopy,[px-.67,level-2.772,z],[1.52,.196,5.41],2,[0,0,.24]);
    if(i%4===3){
      m.box(rail,[x-1,level+2,z],[.056,4.19,.063]);
      for(let j=0;j<8;j++)m.box(rail,[x-1,level+3.391+j*.074,z],[1.9-j*.146,.032,.033],2);
    }
  }
  // Secondary poles are lower and closer to the houses than the rail gantries.
  for(let z=-104;z<=96;z+=16) {
    m.cylinder(rail,[13.35,-4.2,z],.206,16.8);
    m.box(dark,[13.35,3.881,z],[1.456,.1,.17]);
    for(const [dx,y] of [[-.484,4.086],[.49,4.086],[.24,1.716],[.39,1.534],[-.21,1.29]]){
      m.cylinder(trim,[13.35+dx,y-.11,z],.095,.231);
      for(let j=0;j<4;j++)m.beam(dark,[13.35+dx,y-.75*Math.sin(j*pi/4),z+4*j],[13.35+dx,y-.75*Math.sin((j+1)*pi/4),z+4*j+4],.029,.029,0);
    }
    m.box(cement,[13.073,2.242,z],[.431,.829,.561]);
    m.box(trim,[13.071,2.685,z],[.51,.077,.612]);
    m.beam(dark,[13.35,2.923,z],[17,2.31,z+3.683],.023,.023,0);
  }
  for(const [x,y,z] of [[14,3.58,6],[14.63,1.256,22.7],[13,3.21,-19],[14.16,3.87,46],[14,2.754,-67],[-45,3.72,-33],[-45,2,9]])
    palm(m,x,y,z,roll);
}

import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Model, canvasTexture, paint } from './model';
import type { Driving } from './driving';
import {stops,isPriuk,isLoop,passes} from './line';

const black=paint(0x121719,.55,.07), graphite=paint(0x242e2f,.62,.13);
const metal=paint(0x9ba5a0,.37,.57), ivory=paint(0xd6d4c0), trim=paint(0x708880,.66,.2);
const dash=paint(0x465d58,.7,.14), shell=paint(0x93a49a), red=paint(0x962d24,.46,.08);
const pi=Math.PI;
const glowing=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false});
const ink=glowing(0x161c1b), amberStripe=paint(0xe6b94d), orange=glowing(0xe87544), on=glowing(0xb1efaa);
const darkGlass=new T.MeshBasicMaterial({color:0x678985,transparent:true,opacity:.041,depthWrite:false});
const range=pi*1.48;

function dial(max:number,units:string,step:number,caption:string){
  return canvasTexture(512,512,c=>{
    c.translate(256,256);
    const light=true;
    const bg=c.createLinearGradient(0,-250,0,240);
    bg.addColorStop(0,light?'#bbb79e':'#121718');bg.addColorStop(1,light?'#eee9ce':'#252e2c');
    c.fillStyle=bg;c.fillRect(-256,-256,512,512);
    c.textAlign='center';
    for(let i=0;i<=max/step*5;i++) {
      const val=i*step/5, a=(val/max-.5)*range;
      const major=i%5===0;
      c.save();c.rotate(a);
      c.fillStyle=units==='km/h'&&val===80?'#ed683e':light?'#212923':'#f6f2dc';
      c.fillRect(major?-3:-1.5,-222,major?6:3,major?27:15);
      if(major){
        c.translate(0,-166);c.rotate(-a);
        c.font='bold 35px Arial';c.fillText(String(val),0,11);
      }
      c.restore();
    }
    c.fillStyle=light?'#252b26':'#e6e9dc';c.font='bold 29px Arial';c.fillText(units,0,99);
    c.font='22px Arial';c.fillStyle=light?'#2c352b':'#b3c6bb';c.fillText(caption,0,158,175);
    c.fillStyle='#646e69';c.fillRect(-34,177,68,3);
    const reflection=c.createLinearGradient(-94,-176,124,226);
    reflection.addColorStop(0,'#d1ede616');reflection.addColorStop(.33,'#e4fff409');
    reflection.addColorStop(.34,'#ffffff00');reflection.addColorStop(1,'#0b1b1c28');
    c.fillStyle=reflection;c.fillRect(-256,-256,512,512);
  });
}

function stencil(words:string,light=false){
  return canvasTexture(512,90,c=>{
    c.fillStyle=light?'#e1dfcb':'#18201f';c.fillRect(0,0,512,90);
    c.textAlign='center';c.fillStyle=light?'#242a28':'#edeacf';
    c.font='bold 55px Arial';c.fillText(words,256,65,478);
  });
}

// The origin is beneath the driver's head. +X is screen left when facing Depok.
export function createCab(){
  const m=new Model();
  function housing(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=.012){
    const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,3,r),mat);
    mesh.position.set(x,y,z);mesh.receiveShadow=true;m.root.add(mesh);
  }
  function knob(mat:T.Material,x:number,y:number,z:number,d:number,len:number){
    m.cylinder(mat,[x,y,z],d,len,[pi/2,0,0],0);
  }
  function screw(x:number,y:number,z:number){
    knob(metal,x,y,z,.012,.006);
    m.box(black,[x,y,z-.0035],[.008,.0016,.001],0,[0,0,.6]);
  }
  // Close the passenger-side console and the entire shell. The eye is at
  // z=-.11, so the side returns continue behind it even at wide aspect ratios.
  const vinyl=paint(0x313c3a,.93), panel=paint(0x657a70,.74,.14);
  const cord=paint(0x26332e), joint=paint(0x3a4c45);
  m.box(vinyl,[0,.215,.086],[2.81,.123,2.398],2);
  m.box(shell,[0,1.376,-1.053],[2.8,2.45,.115],2);
  m.box(trim,[0,.694,1.201],[2.74,.914,.173],2);
  m.box(panel,[0,.689,.992],[2.63,.901,.41],2);
  m.box(black,[0,.324,.772],[2.665,.106,.098],2);
  for(const side of [-1,1]){
    m.box(shell,[side*1.338,.887,.055],[.121,1.28,2.203],2);
    m.box(trim,[side*1.318,2.46,.061],[.178,.207,2.36],2);
    m.box(panel,[side*1.219,2.508,.047],[.178,.115,2.232],2,[0,0,-side*.38]);
    m.box(joint,[side*1.255,2.397,.047],[.094,.024,2.205],2);
    m.box(metal,[side*1.244,2.369,.033],[.038,.018,2.227],2);
    m.box(shell,[side*1.339,1.954,.984],[.127,.933,.229],2);
    m.box(trim,[side*1.315,1.944,-.905],[.15,1.08,.345],2);
    m.box(vinyl,[side*1.254,.338,.032],[.068,.119,2.188],2);
    m.plane(darkGlass,[side*1.331,1.937,.049],[1.64,.832],[0,-side*pi/2,0]);
    for(const y of [1.563,2.321])m.box(metal,[side*1.285,y,.048],[.037,.021,1.638],2);
    for(const z of [-.687,-.285,.105,.496,.835]){
      m.cylinder(metal,[side*1.215,2.461,z],.013,.013,[0,0,pi/2]);
    }
    for(const z of [.19,.284])m.box(black,[side*1.27,1.624,z],[.067,.033,.038],2);
    m.box(metal,[side*1.237,1.625,.235],[.023,.031,.168],2);
    m.box(black,[side*1.276,1.12,.11],[.017,.039,.165],2);
    m.box(metal,[side*1.249,1.122,.145],[.042,.025,.119],2);
    for(const z of [-.69,.1,.78])m.box(joint,[side*1.274,.916,z],[.01,1.099,.011],2);
    // Equipment cupboards with inset panels below the desk.
    const cx=side*.91;
    housing(panel,cx,.709,.724,.759,.809,.421,.018);
    m.box(joint,[cx,.715,.503],[.696,.701,.024],2);
    m.box(trim,[cx,.715,.489],[.68,.688,.018],2);
    for(let j=0;j<9;j++){
      m.box(black,[cx,.61+j*.025,.477],[.493,.013,.013],2);
      m.box(panel,[cx,.616+j*.025,.47],[.507,.01,.019],2,[.3,0,0]);
    }
    knob(metal,cx-.246,.958,.472,.043,.028);
    m.box(graphite,[cx-.246,.958,.451],[.015,.031,.021],2);
    for(const dx of [-.305,.305])for(const y of [.405,1.02])screw(cx+dx,y,.475);
    m.box(black,[cx,.316,.501],[.724,.079,.065],2);
  }
  // Moulded foot well, tread plate and service access.
  m.box(vinyl,[.233,.349,.559],[.56,.123,.431],2,[.18,0,0]);
  for(let j=0;j<22;j++)m.box(cord,[-.026+j*.024,.415,.518],[.011,.018,.336],2,[.18,0,0]);
  m.box(joint,[0,2.523,.83],[2.4,.011,.013],2);
  for(const x of [-.735,.735]){
    housing(trim,x,2.514,.33,.643,.064,.247);
    for(let i=0;i<12;i++)m.box(graphite,[x,2.478,.237+i*.017],[.531,.013,.008],2);
  }
  housing(panel,0,2.516,.305,.264,.071,1.336);
  m.box(ivory,[0,2.471,.305],[.138,.019,1.216],2);
  for(const z of [.077,.562,.945])m.box(joint,[0,2.457,z],[.184,.012,.015],2);
  m.box(shell,[0,2.469,1.11],[2.688,.175,.166],2);
  m.box(joint,[0,2.427,1.013],[2.637,.012,.027],2);
  for(let k=-5;k<=5;k++)screw(k*.219,2.464,1.022);
  // Body panels, gasket, sliding side windows, and twin windscreens.
  // The lining overlaps both bulkheads and the top of each window return.
  m.box(shell,[0,2.59,.105],[2.79,.12,2.44],2);
  m.box(trim,[0,2.513,-.975],[2.66,.073,.14],2);
  m.box(dash,[0,1,1.236],[2.71,1.12,.14],2);
  m.box(shell,[0,2.479,1.207],[2.73,.225,.164],2);
  m.box(graphite,[0,2.351,1.172],[2.56,.05,.106],2);
  m.box(black,[0,1.558,1.168],[2.62,.047,.1],2);
  m.box(black,[-.432,1.959,1.235],[.094,.826,.073],2);
  m.box(trim,[-.432,1.959,1.184],[.064,.817,.069],2);
  for(const y of [1.623,2.28])screw(-.432,y,1.147);
  for(const s of [-1,1]){
    m.box(shell,[s*1.293,1.951,1.14],[.175,1.11,.26],2);
    m.box(black,[s*1.186,1.95,1.163],[.048,.816,.116],2);
    m.box(trim,[s*1.23,1.957,1.006],[.108,.846,.048],2);
    m.box(black,[s*1.333,1.94,.832],[.08,.905,.173],2);
    m.box(shell,[s*1.333,1.01,.155],[.114,1.018,1.91],2);
    m.box(black,[s*1.302,1.513,.138],[.126,.066,1.94],2);
    m.box(black,[s*1.302,2.361,.138],[.126,.066,1.94],2);
    m.box(metal,[s*1.293,1.943,.24],[.055,.871,.054],2);
    const center=s>0 ? .389:-.821,width=s>0?1.547:.692;
    m.plane(darkGlass,[center,1.958,1.26],[width,.794],[0,pi,0]);
    m.box(graphite,[center,2.346,1.087],[width,.039,.075],2);
    m.cylinder(black,[center,2.304,1.079],.036,width,[0,0,pi/2],0);
    for(const d of [-1,1])m.box(metal,[center+(width/2-.021)*d,2.32,1.083],[.021,.086,.062],2);
    // Both parallel-arm wipers park inside the larger driver's pane.
    const pin=.426+s*.416,head=.426+s*.184;
    knob(graphite,pin,1.552,1.271,.064,.077);
    for(const offset of [-.014,.014])
      m.beam(black,[pin+offset,1.55,1.286],[head+offset,1.777,1.285],.012,.016,0);
    m.beam(black,[head,1.624,1.284],[head+s*.021,1.916,1.284],.017,.018,0);
    m.beam(metal,[head-.005,1.726,1.273],[head+s*.012,1.84,1.273],.004,.008,0);
  }
  // Steel desk with a raised, sloping instrument binnacle.
  housing(graphite,0,1.215,.816,2.695,.232,.743,.032);
  housing(black,0,1.346,.83,2.681,.049,.764);
  housing(black,.522,1.508,.971,1.362,.39,.351,.031);
  housing(black,.522,1.698,.968,1.392,.047,.404,.017);
  housing(black,.525,1.632,.806,1.35,.027,.082,.009);
  housing(graphite,.524,1.516,.797,1.307,.324,.026);
  for(const x of [-.11,.136,.926,1.154])for(const y of [1.377,1.606])screw(x,y,.781);
  const instruments=new Model();
  instruments.root.position.set(0,1.502,.789);
  instruments.root.rotation.x=.154;
  function meter(x:number,y:number,r:number,scale:number,unit:string,step:number,caption:string,dual=false){
    const panel=new T.Group();
    panel.position.set(x,y,-.044);
    instruments.root.add(panel);
    const bezel=new T.Mesh(new T.TorusGeometry(r*1.03,r*.093,10,56),black);
    panel.add(bezel);
    const face=new T.Mesh(new T.CircleGeometry(r,56),new T.MeshBasicMaterial({map:dial(scale,unit,step,caption),toneMapped:false}));
    face.rotation.y=pi;face.position.z=-.003;panel.add(face);
    const rim=new T.Mesh(new T.TorusGeometry(r*1.115,.0017,6,56),metal);
    panel.add(rim);
    function pointer(mat:T.Material,depth:number){
      const arm=new T.Group();
      const hand=new T.Mesh(new T.BoxGeometry(r*.028,r*1.017,.0012),mat);
      hand.position.set(0,r*.351,depth);
      arm.add(hand);panel.add(arm);return arm;
    }
    const primary=pointer(ink,-.008);
    const secondary=dual?pointer(orange,-.006):null;
    const hub=new T.Mesh(new T.CylinderGeometry(r*.085,r*.098,.012,24),metal);
    hub.rotation.x=pi/2;hub.position.z=-.011;panel.add(hub);
    return (v:number,u=0)=>{
      primary.rotation.z=(v/scale-.5)*range;
      if(secondary)secondary.rotation.z=(u/scale-.5)*range;
    };
  }
  // KAI Commuter 205-148, March 2026. The left rack is a carriage
  // indicator, with two large cream instruments and a single lamp rail.
  const speed=meter(.435,-.019,.091,120,'km/h',10,'速度計');
  const pressure=meter(.164,-.019,.091,1000,'kPa',200,'MR  /  BC',true);
  m.root.add(instruments.finish());
  for(const x of [.435,.164]){
    housing(black,x,1.484,.781,.237,.228,.032,.011);
    for(const dx of [-.103,.103])for(const y of [1.388,1.58])screw(x+dx,y,.763);
  }
  const labels=['戸閉','電源','運転','制動','非常','故障','ATS','空転','予備','保安','回生','電暖','抑速','連結','開放','直通','充電','電動','信号','確認'];
  housing(black,.522,1.64,.763,1.172,.087,.055,.008);
  const lights=labels.map((name,i)=>{
    const x=1.059-i*.0564, y=1.64;
    const lens=canvasTexture(72,120,c=>{
      c.fillStyle='#ddd9c3';c.fillRect(0,0,72,120);c.fillStyle='#2c3028';
      c.textAlign='center';c.font='bold 38px sans-serif';
      c.fillText(name[0],36,47);c.fillText(name.slice(1),36,94,68);
    });
    const mat=new T.MeshBasicMaterial({map:lens,color:i%5===2?0x79443b:0x65635a,toneMapped:false});
    m.plane(mat,[x,y,.733],[.037,.063],[0,pi,0]);
    return mat;
  });
  m.box(amberStripe,[.219,1.689,.739],[.342,.014,.019],0);
  const diagram=canvasTexture(384,326,c=>{
    c.fillStyle='#101b20';c.fillRect(0,0,384,326);
    c.fillStyle='#c7aa68';c.fillRect(142,12,104,21);
    c.strokeStyle='#8e875c';c.lineWidth=3;
    for(let i=0;i<8;i++){
      for(const x of [95,246])c.strokeRect(x,47+i*32,50,23);
      c.fillStyle='#b6b48f';c.font='18px Arial';c.fillText(String(i+1),186,65+i*32);
    }
    c.fillStyle='#cbe897';c.fillRect(98,49,45,19);
    c.fillStyle='#e3cca3';c.font='18px Arial';c.fillText('205 – 46',12,26);
  });
  housing(black,.926,1.482,.769,.32,.232,.067);
  m.sign(diagram,[.926,1.48,.733],[.28,.217],pi,true);
  m.sign(stencil('クハ 205 - 46'),[.923,1.354,.735],[.178,.024],pi,true);
  knob(black,.669,1.528,.749,.072,.063);
  knob(glowing(0xffac36),.669,1.529,.716,.048,.037);
  knob(black,.665,1.419,.743,.084,.076);
  knob(graphite,.665,1.419,.701,.051,.015);
  m.sign(stencil('戸閉',true),[.67,1.49,.714],[.072,.014],pi,true);
  for(const x of [.15,.432,.613,.907]){
    m.box(black,[x,1.361,.711],[.103,.018,.026],2);
    m.box(metal,[x,1.361,.696],[.069,.007,.002],0);
  }
  // Train radio on the sill and handset beside the driver.
  housing(black,.885,1.735,1.001,.312,.116,.157);
  for(let i=0;i<9;i++)m.box(graphite,[.954,1.689+i*.011,.919],[.14,.004,.005],0);
  for(const x of [.801,.755])knob(graphite,x,1.735,.912,.026,.03);
  m.box(black,[1.227,1.838,.568],[.094,.32,.138],2);
  housing(graphite,1.165,1.846,.571,.075,.335,.067,.019);
  for(const h of [1.711,1.98])housing(black,1.168,h,.571,.121,.091,.1,.031);
  for(let i=0;i<41;i++){
    const t=i/40;
    m.cylinder(black,[1.174-t*.187,1.711-.124*Math.sin(pi*t),.56+.342*t],.028,.008,[pi/2,0,0],0);
  }
  for(const [x,mat] of [[.68,red],[.564,ivory],[.45,on]] as const){
    m.cylinder(black,[x,1.379,.528],.075,.02);
    m.cylinder(mat,[x,1.399,.528],.05,.03);
  }
  for(const x of [.297,.39,.487,.585,.676]){
    m.box(black,[x,1.369,.64],[.051,.014,.09],0);
    m.box(metal,[x,1.4,.642],[.018,.067,.016],2,[.28,0,0]);
  }
  housing(metal,.931,1.366,.62,.352,.153,.352,.023);
  housing(black,.971,1.436,.62,.112,.025,.286);
  for(let i=0;i<6;i++)m.box(ivory,[.89,1.447,.724-i*.04],[.026,.007,.005],0);
  const master=new T.Group();
  master.position.set(.973,1.356,.621);
  // The stem swings in the YZ plane. The T grip runs along the hinge
  // axis so it stays horizontal through every controller notch.
  const gripY=.198;
  const stem=new T.Mesh(new RoundedBoxGeometry(.032,gripY,.029,3,.005),metal);
  stem.position.y=gripY/2;
  master.add(stem);
  function crossbar(material:T.Material,dx:number,width:number,radius:number){
    const part=new T.Mesh(new T.CylinderGeometry(radius,radius,width,28),material);
    part.rotation.z=pi/2;
    part.position.set(dx,gripY,0);
    part.receiveShadow=true;
    master.add(part);
  }
  crossbar(metal,0,.168,.021);
  crossbar(trim,0,.036,.024);
  for(const s of [-1,1]){
    crossbar(black,.079*s,.004,.022);
    crossbar(metal,.087*s,.012,.023);
  }
  m.root.add(master);
  housing(black,.152,1.351,.598,.326,.105,.321);
  for(const [y,d,h,material] of [[1.414,.243,.058,black],[1.449,.223,.016,metal],
    [1.463,.186,.023,graphite],[1.479,.098,.032,black]] as const)m.cylinder(material,[.138,y,.582],d,h);
  for(let j=0;j<9;j++){
    const a=j*.223;
    m.box(ivory,[.138+.093*Math.cos(a),1.46,.582-.093*Math.sin(a)],[.01,.004,.005],0,[0,a,0]);
  }
  const brake=new T.Group();
  brake.position.set(.138,1.503,.582);
  const pivot=new T.Mesh(new T.CylinderGeometry(.042,.045,.05,28),metal);
  const arm=new T.Mesh(new T.BoxGeometry(.131,.026,.038),metal);
  arm.position.set(-.081,0,0);
  const handle=new T.Mesh(new T.CylinderGeometry(.027,.032,.116,24),black);
  handle.rotation.z=pi/2;handle.position.x=-.177;
  brake.add(pivot,arm,handle);m.root.add(brake);
  // Duty card with the chosen trip, a clip and a radio handset with a coiled lead.
  housing(black,-.319,1.555,.904,.288,.381,.047);
  const card=canvasTexture(420,620,()=>{});
  m.sign(card,[-.319,1.557,.878],[.249,.349],pi,true);
  housing(metal,-.318,1.724,.873,.101,.035,.019,.005);
  m.box(black,[-.318,1.715,.861],[.095,.007,.007],0);
  housing(dash,-.766,1.434,.94,.542,.216,.312);
  housing(graphite,-.807,1.432,.781,.333,.168,.045);
  for(let i=0;i<8;i++)m.box(black,[-.858,1.492-i*.017,.754],[.175,.007,.016],0);
  for(const x of [-.675,-.731])knob(black,x,1.41,.742,.039,.048);
  m.sign(stencil('RADIO  KA'),[-.708,1.489,.755],[.088,.02],pi,true);
  housing(black,-.538,1.477,.728,.049,.249,.062,.022);
  for(const d of [-1,1])housing(graphite,-.537,1.475+d*.113,.706,.09,.072,.094,.023);
  for(let i=0;i<44;i++){
    const t=i/43;
    m.cylinder(black,[-.548-t*.286,1.389-.028*Math.sin(pi*t),.68-.15*Math.sin(pi*t)],.033,.004,[0,0,pi/2],0);
  }
  const root=m.finish();
  root.visible=false;
  let lastTrip='';
  function update(run:Driving){
    const key=[run.origin,run.next,run.end,stops.at(-1)!.name].join('-');
    if(lastTrip!==key){
      lastTrip=key;
      const c=card.image.getContext('2d')!;
      c.fillStyle='#e4ded0';c.fillRect(0,0,420,620);
      c.fillStyle='#932536';c.font='bold 27px Arial';c.fillText(isPriuk?'LIN TANJUNG PRIUK   /   205-46':isLoop?'LIN CIKARANG  /  205-46':'LIN BOGOR   /   205-46',24,72);
      c.fillStyle='#20282b';c.font='bold 23px Arial';c.fillText('STASIUN',93,115);c.fillText('KM',341,115);
      const first=Math.max(0,Math.min(stops.length-11,run.next-(run.direction>0?4:6)));
      const rows=stops.slice(first,first+11);
      if(run.direction<0)rows.reverse();
      rows.forEach((s,i)=>{
        const y=157+i*40;
        if(s===run.target){c.fillStyle='#ffc76c';c.fillRect(12,y-30,396,38)}
        c.fillStyle='#6a655c';c.fillRect(12,y-32,396,2);
        c.fillStyle=stops.indexOf(s)<Math.min(run.origin,run.end) || stops.indexOf(s)>Math.max(run.origin,run.end)?'#868579':'#192625';c.font='bold 22px Arial';c.fillText(s.code,22,y);c.fillText(s.name+(passes(s,run.direction)?' (Ls)':''),93,y,215);
        c.fillText(((s.z-stops[0].z)/1000).toFixed(2),326,y);
      });
      card.needsUpdate=true;
    }
    speed(run.speed*3.6);
    const effort=Math.max(0,run.notch)/5, braking=Math.max(0,-run.notch)/8;
    pressure(790-65*braking,365*braking);
    lights[0].color.setHex(run.arrived?0x52605a:0xb9f0a4);
    lights[1].color.setHex(0xffdf85);
    lights[2].color.setHex(effort?0x9fe786:0x63716d);
    lights[3].color.setHex(braking?0xf1ad68:0x63716d);
    master.rotation.x=.15-.62*effort;
    brake.rotation.y=.1-1.29*braking;
  }
  return {root,update};
}

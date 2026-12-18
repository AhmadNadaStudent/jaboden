import * as T from 'three';
import {Model,canvasTexture,paint,unbaked} from './model';
import {chrome,coupler,glazing,finishVehicle,iron,lamp,logo,orange,plate,red,rubber,shell,skin,steel,tyre,wheelset} from './stockParts';

const cc=paint(0xe6e4da),roof=paint(0x9c9e99),deck=paint(0x22252b),deepRed=paint(0x7c211d);

// Panel joins, grime under the sill and fastener stains on the white nose.
const frontPanel=skin(canvasTexture(1024,464,c=>{
  const g=c.createLinearGradient(0,0,0,464);
  for(const [h,colour] of [[0,'#a5a59f'],[.056,'#d1cfc6'],[.29,'#e5e3d8'],[.76,'#e2e1d5'],[.98,'#d4d1c7'],[1,'#adaaa3']] as const)g.addColorStop(h,colour);
  c.fillStyle=g;c.fillRect(0,0,1024,464);
  c.clearRect(0,0,146,113);c.clearRect(878,0,146,113);
  logo(c,313,100,398,199);
  for(let i=0;i<1024;i++){
    c.fillStyle='rgba(102,94,82,'+(.025*(1+Math.sin(41*i)*Math.cos(.05*i)))+')';
    c.fillRect(i,0,1,464);
  }
  for(const s of [-1,1]){
    c.save();c.translate(512,0);c.scale(s,1);
    c.strokeStyle='#706e68';c.lineWidth=2.1;
    c.strokeRect(259,349,224,89);
    for(const x of [272,469]){
      c.fillStyle='#65645e';c.fillRect(x,343,11,13);
      c.fillStyle='#c9c5bc';c.fillRect(x+2,344,7,7);
    }
    c.fillStyle='#898780';
    c.fillRect(255,53,10,29);c.fillRect(255,294,10,29);
    c.fillStyle='#363937';
    for(const y of [34,217,330,444]){
      c.beginPath();c.arc(266,y,3,0,2*Math.PI);c.fill();
    }
    c.beginPath();c.moveTo(259,25);c.lineTo(259,454);c.stroke();
    for(const [x,y] of [[228,150],[228,300],[263,310],[263,360],[481,360],[481,435]]){
      const drip=c.createLinearGradient(x,y,x,y+80);
      drip.addColorStop(0,'#574b3c48');drip.addColorStop(1,'#574b3c00');
      c.fillStyle=drip;c.fillRect(x-4,y,8,80);
    }
    c.restore();
  }
}));
const side=skin(canvasTexture(768,440,c=>{
  c.fillStyle='#e6e4da';c.fillRect(0,0,768,440);
  logo(c,50,28,668,316);
  c.fillStyle='#20252e';c.textAlign='center';c.font='bold 55px Bahnschrift, Arial';
  c.fillText('DEPO INDUK YK',384,402);
}));
const number=plate('CC 206 13 41'),end1=plate('1','#e87929','#171e29'),end2=plate('2','#e87929','#171e29');
const vent=skin(canvasTexture(512,512,c=>{
  c.fillStyle='#24272b';c.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=11){
    c.fillStyle='#626566';c.fillRect(0,y,512,3);c.fillStyle='#14181b';c.fillRect(0,y+4,512,4);
  }
  for(let x=0;x<512;x+=17){c.fillStyle='#0d1015a6';c.fillRect(x,0,3,512)}
  for(let x=0;x<512;x+=128){c.fillStyle='#71706e';c.fillRect(x,0,7,512)}
}));
const louvers=skin(canvasTexture(224,768,c=>{
  for(let y=0;y<768;y+=19){
    const g=c.createLinearGradient(0,y,0,y+19);
    g.addColorStop(0,y<384?'#fffdf1':'#ff9949');
    g.addColorStop(.48,y<384?'#c9c8bf':'#de591c');
    g.addColorStop(.86,'#333438');g.addColorStop(1,'#242525');
    c.fillStyle=g;c.fillRect(0,y,224,19);
  }
  c.fillStyle='#21272c66';c.fillRect(0,0,6,768);c.fillRect(218,0,6,768);
}));
// Draw both apertures together to keep the sloped outer edges mirrored.
const windscreen=skin(canvasTexture(1536,480,c=>{
  c.scale(1536/274.3,480/86);
  c.fillStyle='#e6e4da';c.fillRect(0,0,274.3,86);
  for(const s of [-1,1]){
    c.save();c.translate(137.15,0);c.scale(s,1);
    const frame=new Path2D('M 12 15 Q 12 8 20 8 H 101 Q 110 8 112 17 L 122 64 Q 124 74 114 74 H 20 Q 12 74 12 66 Z');
    c.lineJoin='round';
    for(const [width,colour] of [[10,'#b3b3ab'],[8,'#222932'],[4,'#0b1219']] as const){
      c.lineWidth=width;c.strokeStyle=colour;c.stroke(frame);
    }
    c.globalCompositeOperation='destination-out';c.fill(frame);
    c.restore();
  }
}));
const slider=skin(canvasTexture(768,416,c=>{
  c.fillStyle='#95938b';c.fillRect(0,0,768,416);
  c.fillStyle='#d3d3c8';c.fillRect(7,7,754,402);
  for(let i=0;i<2;i++){
    const x=32+i*358;
    c.fillStyle='#595959';c.fillRect(x-5,28,350,357);
    c.fillStyle='#b7b7ab';c.fillRect(x,34,340,347);
    c.fillStyle='#22242b';c.fillRect(x+4,47,331,322);
    c.clearRect(x+12,56,315,305);
  }
  for(const y of [15,401])for(let x=20;x<768;x+=68){
    c.fillStyle='#535759';c.fillRect(x,y,7,6);
  }
}));
const windowGlass=glazing(0x254359,.65);
const green=paint(0x15624a),grey=paint(0x62666a),white=paint(0xf3efe7);
type Point=[number,number,number];
const face:Point=[Math.PI/2,0,0];
// Follow the outer windscreen seal from the sill up to the eaves.
// Leave the nose below the sill and the window apertures at full size.
const sill=2.03,halfCab=1.3715,taper=.2;
const halfWidth=(y:number)=>halfCab-taper*(y-sill);

function cabFront(m:Model,material:T.Material,inset=0){
  const panel=new T.PlaneGeometry(1,1);
  const {position,uv}=panel.attributes;
  for(let i=0;i<position.count;i++){
    const v=uv.getY(i),y=2.043+.81*v;
    const x=(uv.getX(i)*2-1)*(halfWidth(y)-inset);
    position.setXYZ(i,x,y,7.16-.292*v-inset*.5);
    // Crop the original texture at the new corners, without squeezing
    // the rubber seals or shifting the centre mullion.
    uv.setX(i,.5+x/(2*halfCab));
  }
  panel.computeVertexNormals();
  if(m.frame)panel.applyMatrix4(m.frame);
  m.root.add(new T.Mesh(panel,material));
}

// Keep both cab faces complete on parked locomotives. The engine-room
// fittings and running gear use a cheaper mesh in the depot.
function cab(m:Model,lit:boolean){
  const end=7.16,base=4.87;
  // The nose steps in at the two marker recesses. Cab roof and
  // windscreens slope back 29 cm, the access panels below stay vertical.
  m.box(cc,[0,1.457,5.949],[2.737,1.158,2.158]);
  m.box(cc,[0,1.294,7.092],[2.743,.832,.136]);
  m.box(cc,[0,1.774,7.092],[1.957,.544,.136]);
  m.box(cc,[0,2.009,end-.014],[2.743,.087,.082]);
  m.box(steel,[0,.862,7.084],[2.741,.033,.166]);
  m.box(tyre,[0,2.048,6.163],[2.56,.049,1.824]);
  const eave=halfWidth(2.855);
  shell(m,iron,[base-.0315,base+.0315].map(z=>[
    [-1.329,1.934,z],[1.329,1.934,z],[eave-.028,2.896,z],[.028-eave,2.896,z]]));
  m.box(tyre,[0,2.818,5.736],[2*eave-.038,.035,1.606]);
  m.box(tyre,[0,2.645,base+.05],[.772,.474,.07]);
  m.box(steel,[0,2.861,5.875],[2*eave+.012,.055,2.076]);
  shell(m,roof,[4.84,6.886].map(z=>[
    [-eave,2.855,z],[eave,2.855,z],[eave-.239,3.058,z],[.239-eave,3.058,z]]));
  m.box(iron,[0,2.997,6.897],[.579,.306,.384]);
  m.box(grey,[0,3.13,6.89],[.625,.042,.436]);
  m.box(tyre,[0,2.983,7.09],[.551,.239,.02]);
  cabFront(m,windscreen);
  cabFront(m,windowGlass,.024);
  m.plane(frontPanel,[0,1.427,end+.003],[2.738,1.095],[0,0,0]);
  m.box(deck,[0,.704,7.084],[2.531,.309,.245]);
  m.box(tyre,[0,.748,7.214],[1.326,.195,.045]);
  // Sloping pilot, with clipped shoulders and separate side plates.
  shell(m,red,[6.926,7.201].map(z=>[
    [-1.055,-.208,z],[1.055,-.208,z],[1.205,-.064,z],[1.242,.541,z],[-1.242,.541,z],[-1.205,-.064,z]]));
  shell(m,deepRed,[0,.074].map(d=>[
    [-.705,-.42,7.351+d],[.705,-.42,7.351+d],[.841,-.235,7.258+d],
    [.82,.014,7.141+d],[-.82,.014,7.141+d],[-.841,-.235,7.258+d]]));
  m.box(red,[0,-.292,7.369],[1.437,.257,.026],2,[-.456,0,0]);
  m.box(iron,[0,-.412,7.423],[1.421,.029,.057]);
  m.box(deepRed,[0,.211,7.227],[.728,.493,.113]);
  m.box(rubber,[0,.211,7.296],[.534,.411,.069]);
  coupler(m,7.9155);
  for(const s of [-1,1]){
    const yaw=s*Math.PI/2;
    // Tilt the complete side assembly about the sill. Compensate for
    // the rotation so the side windows still meet the roof and nose.
    const frame=m.frame;
    m.frame=(frame?.clone()??new T.Matrix4())
      .multiply(new T.Matrix4().makeTranslation(s*halfCab,sill,0))
      .multiply(new T.Matrix4().makeRotationZ(s*Math.atan(taper)))
      .scale(new T.Vector3(1,Math.hypot(1,taper),1))
      .multiply(new T.Matrix4().makeTranslation(-s*halfCab,-sill,0));
    m.box(cc,[s*1.337,2.443,5.025],[.067,.806,.31]);
    m.box(cc,[s*1.337,2.074,5.851],[.067,.088,1.416]);
    m.box(cc,[s*1.337,2.799,5.851],[.067,.094,1.416]);
    shell(m,cc,[[6.53,2.858],[6.866,2.858],[7.157,2.041]].map(([z,top])=>[
      [s*1.332-.039,2.033,z],[s*1.332+.039,2.033,z],[s*1.332+.039,top,z],[s*1.332-.039,top,z]]));
    m.plane(slider,[s*1.3715,2.435,5.844],[1.39,.715],[0,yaw,0]);
    m.plane(windowGlass,[s*1.351,2.435,5.844],[1.362,.704],[0,yaw,0]);
    m.box(steel,[s*1.318,2.836,5.838],[.107,.045,1.509]);
    m.frame=frame;
    m.box(tyre,[s*.817,2.252,5.384],[.512,.522,.134]);
    m.box(rubber,[s*.817,2.521,5.384],[.343,.153,.154]);
    m.box(tyre,[s*.617,2.769,6.849],[1.043,.051,.063]);
    m.box(iron,[s*.751,2.154,6.583],[.799,.173,.488]);
    m.box(tyre,[s*.747,2.274,6.572],[.544,.155,.19],2,[-.29,0,0]);
    m.box(grey,[s*.751,2.254,6.552],[.817,.048,.441]);
    m.plane(number,[s*1.3715,1.938,5.832],[1.091,.194],[0,yaw,0]);
    m.plane(side,[s*1.3715,1.393,5.85],[1.78,.913],[0,yaw,0]);
    m.cylinder(iron,[s*.129,2.985,7.121],.229,.068,face);
    m.cylinder(chrome,[s*.129,2.985,7.16],.205,.028,face);
    m.cylinder(lit?lamp:steel,[s*.129,2.985,7.18],.167,.021,face);
    m.cylinder(grey,[s*.631,2.985,6.999],.29,.382,face);
    m.cylinder(chrome,[s*.631,2.985,7.193],.276,.021,face);
    m.cylinder(steel,[s*.631,2.985,7.209],.236,.019,face);
    m.cylinder(roof,[s*.631,2.985,7.22],.204,.013,face);
    m.box(steel,[s*.458,2.963,6.996],[.391,.052,.218]);
    m.cylinder(iron,[s*.978,.692,7.234],.305,.12,face);
    m.cylinder(chrome,[s*.978,.692,7.296],.263,.029,face);
    m.cylinder(tyre,[s*.978,.692,7.316],.212,.022,face);
    m.cylinder(steel,[s*.978,.692,7.33],.201,.016,face);
    m.cylinder(lit?lamp:chrome,[s*.978,.692,7.34],.146,.017,face);
    m.beam(cc,[s*1.162,1.763,7.019],[s*1.31,1.699,7.166],.111);
    m.cylinder(steel,[s*1.264,1.743,7.145],.139,.066,[1.25,s*.66,0]);
    m.cylinder(chrome,[s*1.277,1.748,7.179],.098,.026,[1.25,s*.66,0]);
    m.box(cc,[s*1.259,1.807,7.137],[.193,.043,.158],2,[-.19,0,s*.096]);
    for(let j=0;j<4;j++){
      const x=s*(.091+j*.162);
      m.cylinder(steel,[x,.749,7.25],.145,.05,face);
      m.cylinder(tyre,[x,.749,7.28],.121,.021,face);
      m.cylinder([iron,red,green,lit?lamp:chrome][j],[x,.749,7.293],.099,.014,face);
    }
    // The upper pair of signal housings have dark bezels, silvered
    // reflectors and recessed glass, distinct from the lit main pair.
    m.cylinder(tyre,[s*.631,2.985,7.236],.218,.016,face);
    m.cylinder(grey,[s*.631,2.985,7.246],.188,.012,face);
    m.cylinder(chrome,[s*.631,2.985,7.254],.137,.011,face);
    m.cylinder(steel,[s*.631,2.985,7.263],.076,.011,face);
    m.box(iron,[s*.623,2.87,6.997],[.149,.085,.278]);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      m.cylinder(chrome,[s*(.978+.137*Math.cos(a)),.692+.137*Math.sin(a),7.31],.019,.031,face);
      m.cylinder(steel,[s*(.631+.12*Math.cos(a)),2.985+.12*Math.sin(a),7.212],.018,.029,face);
    }
    m.cylinder(iron,[s*.776,3.073,5.322],.083,.427,face);
    m.cylinder(tyre,[s*.776,3.073,5.553],.148,.055,face);
    m.cylinder(grey,[s*.776,3.073,5.585],.127,.017,face);
    m.cylinder(rubber,[s*.776,3.073,5.596],.107,.01,face);
    m.box(roof,[s*.698,1.587,7.17],[.008,.878,.01]);
    m.box(roof,[s*.656,1.932,7.164],[1.282,.008,.008]);
    for(const h of [.918,1.194,1.824])m.cylinder(steel,[s*.485,h,7.172],.031,.028,face);
    m.box(roof,[s*.81,1.929,7.171],[.14,.034,.028]);
    m.box(steel,[s*.361,.456,7.26],[.14,.027,.101]);
    m.box(tyre,[s*.714,.575,7.213],[.185,.056,.011]);
    m.box(deepRed,[s*.215,.478,7.383],[.036,.05,.356]);
    m.beam(red,[s*.215,.478,7.549],[0,.422,7.598],.033);
    m.beam(iron,[s*.176,.458,7.31],[s*.83,.458,7.315],.028);
    m.beam(iron,[s*.825,.458,7.315],[s*.98,.389,7.335],.028);
    m.box(deepRed,[s*1.159,.252,7.226],[.093,.54,.058]);
    for(const x of [.49,.721,1.133]){
      m.cylinder(iron,[s*x,.474,7.263],.039,.039,face);
      m.cylinder(steel,[s*x,.474,7.287],.025,.021,face);
    }
    m.beam(iron,[s*.822,.155,7.201],[s*.871,.218,7.357],.047);
    m.box(tyre,[s*.77,.489,7.215],[.222,.057,.019]);
    for(let i=0;i<5;i++)m.box(steel,[s*(.708+.027*i),.491,7.226],[.014,.018,.005]);
    m.beam(deepRed,[s*.964,.568,6.642],[s*.964,-.173,7.064],.071,.103);
    m.beam(tyre,[s*1.069,.514,6.356],[s*1.069,-.125,7.088],.041,.033);
    m.box(tyre,[s*1.242,.595,6.462],[.072,.126,.581]);
    m.box(steel,[s*.182,.191,7.696],[.042,.263,.063]);
    m.cylinder(iron,[s*.154,.302,7.738],.088,.097);
    m.beam(iron,[s*.32,.406,7.234],[s*.128,.316,7.645],.038);
    m.box(deepRed,[s*.266,.329,7.401],[.146,.039,.052]);
    // Paired wiper arms, vertical blades and lifting handles.
    for(const x of [.719,.772])m.beam(tyre,[s*x,2.88,6.941],[s*(x-.369),2.542,7.049],.017);
    m.beam(rubber,[s*.361,2.705,6.997],[s*.376,2.223,7.173],.021);
    m.beam(iron,[s*.369,2.632,7.039],[s*.381,2.343,7.146],.014);
    m.box(iron,[s*.367,2.541,7.067],[.048,.061,.027],2,[-.346,0,0]);
    m.cylinder(iron,[s*.719,2.851,6.939],.074,.062,face);
    for(const x of [.519,.816])m.beam(chrome,[s*x,2.036,7.163],[s*(x+.014),2.115,7.197],.019);
    m.box(chrome,[s*.681,2.115,7.197],[.313,.022,.022]);
    for(const k of [.698,1.298])m.box(roof,[s*k,1.023,7.167],[.009,.235,.011]);
    m.box(steel,[s*1.008,1.148,7.167],[.601,.013,.014]);
    for(const y of [1.263,1.662]){
      m.cylinder(roof,[s*.605,y,7.2],.045,.089,face);
      m.box(cc,[s*.605,y,7.272],[.025,.018,.076]);
    }
    m.cylinder(white,[s*.605,1.462,7.312],.03,.421);
    m.box(roof,[s*.213,1.022,7.166],[.006,.264,.009]);
    m.beam(roof,[s*.213,1.153,7.17],[s*.118,1.224,7.17],.007);
    for(const x of [.72,1.283])for(const y of [.928,1.118])m.cylinder(steel,[s*x,y,7.182],.031,.027,face);
    m.box(red,[s*.828,.415,7.244],[.714,.037,.041]);
    m.box(red,[s*1.173,.247,7.244],[.036,.345,.042]);
    m.box(deepRed,[s*.485,.326,7.229],[.302,.179,.083]);
    for(let j=0;j<3;j++){
      const x=s*(j===2?.926:.36+j*.142);
      m.cylinder(steel,[x,.316,7.285],.091,.135,face);
      m.cylinder(red,[x,.316,7.358],.073,.043,face);
      const a=new T.Vector3(x,.273,7.396);
      const d=j===2?new T.Vector3(s*.556,.09,7.532):new T.Vector3(s*(.095+j*.08),.139,7.491);
      const hose=new T.CubicBezierCurve3(a,
        new T.Vector3(x*1.075,-.202-j*.048,7.51),
        new T.Vector3(x*.88,-.324-j*.045,7.622),d);
      if(j<2)m.beam(iron,d.toArray(),[s*.076,.178,7.494],.064);
      if(j===2){
        m.beam(iron,d.toArray(),[s*.372,.269,7.32],.04);
        const chain=hose.getSpacedPoints(17);
        for(let k=1;k<chain.length;k++){
          const p=chain[k];
          m.cylinder(k%2?tyre:iron,p.toArray(),.064,.034,[0,0,k%2?1.57:0]);
        }
      }
      const path=hose.getPoints(10);
      for(let k=1;k<path.length;k++){
        m.beam(j===2&&k%2?iron:tyre,path[k-1].toArray(),path[k].toArray(),j===2?.041:.049,.048);
      }
      m.box(iron,[d.x,d.y,d.z],[.056,.077,.082]);
      m.cylinder(steel,[x,.257,7.395],.066,.045);
      m.cylinder(tyre,[x,.225,7.395],.071,.036);
      m.beam(red,[x,.33,7.389],[x+s*.076,.381,7.389],.018);
      for(const f of [.14,.81])m.cylinder(grey,hose.getPoint(f).toArray(),.056,.027);
    }
    for(const x of [.405,.601]){
      m.cylinder(iron,[s*x,-.359,7.424],.038,.043,face);
      m.cylinder(steel,[s*x,-.359,7.449],.019,.013,face);
    }
  }
}
function build(running:boolean,detail:boolean){
  const m=new Model();
  m.box(deck,[0,.707,0],[2.518,.311,14.03]);
  m.box(iron,[0,.824,0],[2.729,.094,10.35]);
  m.box(cc,[0,1.896,0],[2.034,2.068,9.78]);
  m.box(roof,[0,2.919,0],[2.088,.115,9.9]);
  m.box(tyre,[0,.078,0],[2.06,.916,4.296]);
  m.box(deck,[0,.476,0],[1.848,.233,13.16]);
  m.box(iron,[0,2.992,.818],[1.196,.155,1.099]);
  for(const s of [-1,1]){
    const yaw=s*Math.PI/2;
    m.frame=new T.Matrix4().makeRotationY(s>0?0:Math.PI);
    cab(m,running&&s>0);
    m.frame=undefined;
    m.box(orange,[s*1.032,1.367,0],[.042,1.034,9.716]);
    m.box(deck,[s*1.077,1.021,-3.21],[.079,.583,2.423]);
    m.box(iron,[s*1.128,.674,.103],[.381,.106,9.63]);
    m.box(steel,[s*1.073,-.106,0],[.071,.388,2.27]);
    for(const z of [-1.626,-1.338,1.338,1.626]){
      m.box(grey,[s*1.056,.036,z],[.062,.834,.056]);
      m.cylinder(steel,[s*1.099,.26,z],.108,.08,[0,0,Math.PI/2]);
    }
    m.cylinder(iron,[s*1.076,.35,0],.202,2.403,face);
    m.box(iron,[s*1.116,-.103,0],[.04,.294,2.12]);
    for(const d of [-1,1]){
      m.box(iron,[s*1.083,1.831,d*4.514],[.089,2.09,.051]);
      m.plane(d>0?end1:end2,[s*1.079,2.267,d*4.669],[.163,.12],[0,yaw,0]);
      m.box(tyre,[s*1.177,.27,d*4.143],[.202,1.188,.074]);
      for(const k of [-1,1])m.box(deck,[s*1.312,.312,d*4.481+k*.279],[.098,1.11,.056]);
      for(let j=0;j<4;j++)m.box(iron,[s*1.259,j*.265-.176,d*4.466],[.22,.053,.585]);
      for(const k of [-1,1])m.box(chrome,[s*1.286,1.33,d*4.481+k*.304],[.038,1.321,.04]);
      m.box(chrome,[s*1.286,1.969,d*4.481],[.042,.041,.639]);
    }
    m.box(steel,[s*1.032,2.39,-3.188],[.102,.989,2.332]);
    m.plane(vent,[s*1.09,2.365,-3.188],[2.26,.916],[0,yaw,0]);
    m.plane(vent,[s*1.074,2.236,3.703],[1.093,.741],[0,yaw,0]);
    for(let j=0;j<4;j++){
      const z=j*.625-1.657;
      m.box(cc,[s*1.04,2.313,z],[.072,.88,.568]);
      m.box(orange,[s*1.04,1.431,z],[.072,.887,.568]);
      m.plane(louvers,[s*1.084,1.868,z],[.502,1.708],[0,yaw,0]);
    }
    for(let j=0;j<13;j++){
      const z=j*.672-4.05;
      m.box(iron,[s*1.055,1.861,z],[.019,1.981,.012]);
      if(detail){
        for(const h of [1.18,1.91,2.56])m.box(steel,[s*1.07,h,z],[.03,.105,.034]);
        m.box(iron,[s*1.068,1.836,z+.08],[.047,.138,.021]);
        for(const h of [1.263,2.345]){
          m.cylinder(grey,[s*1.087,h,z+.088],.052,.034,[0,0,Math.PI/2]);
          m.box(steel,[s*1.111,h-.036,z+.088],[.021,.079,.019]);
        }
        m.box(roof,[s*1.07,2.723,z+.214],[.029,.055,.257]);
      }
    }
    for(const z of [-4.29,-3.32,-2.319,-1.18]){
      m.box(chrome,[s*1.311,1.408,z],[.032,1.139,.033]);
    }
    m.box(chrome,[s*1.311,1.963,-2.735],[.035,.034,3.111]);
    m.box(chrome,[s*1.311,1.479,-2.735],[.035,.026,3.111]);
    const pivot=s*4.335;
    m.box(tyre,[0,.323,pivot],[1.68,.376,4.513]);
    for(const d of [-1,1]){
      const axis:Point=[0,0,Math.PI/2];
      m.box(iron,[d*.886,.166,pivot],[.441,.295,4.668]);
      m.box(deck,[d*1.051,.283,pivot],[.211,.114,4.27]);
      for(let j=-1;j<=1;j++){
        const hub=pivot+j*1.7526;
        m.box(deck,[d*1.043,-.019,hub],[.216,.361,.46]);
        m.cylinder(grey,[d*1.157,-.046,hub],.294,.068,axis);
        m.cylinder(tyre,[d*1.19,-.046,hub],.24,.061,axis);
        m.cylinder(iron,[d*1.222,-.046,hub],.164,.033,axis);
        if(!detail)continue;
        for(let k=0;k<5;k++){
          const a=k*Math.PI*.4;
          m.cylinder(steel,[d*1.245,-.046+.078*Math.sin(a),hub+.078*Math.cos(a)],.029,.021,axis);
        }
        for(const k of [-1,1]){
          const z=hub+k*.348;
          m.box(tyre,[d*1.071,.034,z],[.137,.421,.218]);
          m.box(grey,[d*1.137,-.143,z],[.118,.051,.231]);
          for(let h=0;h<5;h++)m.cylinder(iron,[d*1.121,-.078+.054*h,z],.187,.031);
          m.beam(iron,[d*1.125,.252,z],[d*1.175,-.13,z+k*.132],.051);
        }
      }
      for(const k of [-1,1]){
        const z=pivot+k*.876;
        m.cylinder(deck,[d*1.09,.14,z],.314,.349);
        m.cylinder(iron,[d*1.09,.268,z],.365,.062);
        m.box(iron,[d*1.112,.411,z],[.289,.183,.566]);
        m.beam(grey,[d*1.253,.442,z-.194],[d*1.247,.083,z+.12],.056);
      }
    }
    for(let i=-1;i<=1;i++)wheelset(m,pivot+i*1.7526,true);
  }
  for(const z of [-3.58,-1.87,2.715]){
    m.cylinder(iron,[0,3.009,z],1.49,.067);
    m.cylinder(deck,[0,3.055,z],1.345,.039);
    if(detail)for(let j=-6;j<=6;j++)m.box(steel,[j*.1,3.08,z],[.022,.018,2*Math.sqrt(.447-j*j*.01)],0);
  }
  const root=finishVehicle(m);
  root.name='CC 206 13 41';
  return root;
}

const cache=new Map<string,T.Group>();
export function cc206(running:boolean,detail=true){
  const key=String(running)+detail;
  if(!cache.has(key))cache.set(key,unbaked(()=>build(running,detail)));
  return cache.get(key)!.clone();
}

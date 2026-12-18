import {adaptive,focalPixels,noLod} from './graphics';
import * as T from 'three';
import { Model,random } from './model';
import {passengerDemand} from './demand';

// One reusable, vertex-coloured mesh per silhouette. Build each garment from
// elliptical cross sections and transform whole people, not individual limbs.
type P=[number,number,number];
type Ring=[number,number,number,number?,number?]; // height, half width, half depth, centre x, centre z
const navy=0x222b3b, shoe=0x222326, trim=0xe5dfcc;
const outfits=[
  [0x647b8a,navy,0x2e3642,0xc28764],
  [0xc8ac90,0x56434a,0x753f4d,0xc89470],
  [0xf0e8d7,0x2f3c47,0x222b35,0xa97252],
  [0x616f5d,0x333036,0xc3b8a2,0xaf7958],
  [0x924841,0x354052,0x292933,0x9a6141],
  [0x344159,0x555960,0x625145,0xc78b62],
  [0xe36e27,navy,navy,0xa66c4d],
  [0x317f80,0x363747,0x242934,0x996342]
];
const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
const models:T.BufferGeometry[]=[];
const uniform=0xf3f1e9;
function person(style:number,far=false,dispatcher=false){
  const index=dispatcher?2*outfits.length:style+(far?outfits.length:0);
  if(models[index])return models[index];
  const [jacket,pants,wrap,skin]=outfits[style],shirt=dispatcher?uniform:jacket;
  const staff=style===6, scarf=style===1||style===3||style===7;
  const phone=style===0||style===3||style===5;
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  const rgb=new T.Color();
  function point(x:number,y:number,z:number){
    positions.push(x,y,z);
    colors.push(rgb.r,rgb.g,rgb.b);
  }
  function loft(col:number,rings:Ring[],size=10){
    if(far)size=5;
    rgb.setHex(col);
    const first=positions.length/3;
    for(const [y,w,d,x=0,z=0] of rings){
      for(let i=0;i<size;i++){
        const angle=2*Math.PI*i/size;
        point(x+w*Math.sin(angle),y,z+d*Math.cos(angle));
      }
    }
    const top=first+(rings.length-1)*size;
    for(let i=0;i<size;i++){
      const j=(i+1)%size;
      for(let k=first;k<top;k+=size)indices.push(k+i,k+j,k+size+i,k+j,k+size+j,k+size+i);
      if(i>0&&i<size-1)indices.push(first,first+j,first+i,top,top+i,top+j);
    }
  }
  function link(col:number,a:P,b:P,r:number,r2=r){
    if(far&&r<.03)return;
    const axis=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
    const u=new T.Vector3(Math.abs(axis.y)>.85?0:1,Math.abs(axis.y)>.85?1:0,1).cross(axis).normalize();
    const v=axis.clone().cross(u);
    rgb.setHex(col);
    const base=positions.length/3;
    for(const [p,depth] of [[a,r],[b,r2]] as const)for(let i=0;i<7;i++){
      const at=new T.Vector3(...p).addScaledVector(u,Math.cos(i*2*Math.PI/7)*depth)
        .addScaledVector(v,Math.sin(i*2*Math.PI/7)*depth);
      point(at.x,at.y,at.z);
    }
    for(let i=0;i<7;i++){
      const x=base+i,y=base+(i+1)%7;
      indices.push(x,y,x+7,y,y+7,x+7);
      if(i&&i<6)indices.push(base,y,x,base+7,x+7,y+7);
    }
  }
  for(const s of [-1,1]){
    const x=s*(staff ? 0.142:.109),z=s*(style%3===2 ? 0.077:.031);
    loft(shoe,[[.012,.052,.131,x,z+.039],[.061,.057,.129,x,z+.039],[.11,.046,.071,x,z]],8);
    if(style%2===0&&!staff)loft(trim,[[.013,.055,.135,x,z+.04],[.03,.055,.135,x,z+.04]],8);
    loft(pants,[[.082,.065,.07,x,z],[.127,.071,.077,x,z],[.175,.064,.068,x,z+.005],
      [.48,.071,.085,s*.097,z+.02],[.78,.089,.108,s*.085,0],[.923,.086,.095,s*.082,-.006]],8);
  }
  if(scarf)loft(pants,[[.144,.21,.168],[.531,.184,.137],[.89,.163,.116]]);
  loft(shirt,[[scarf ? 0.716:.825,.186,.128],[.898,.183,.115],[1.059,.166,.112,0,.004],
    [1.24,.195,.128,0,.013],[1.368,.215,.111,0,.007],[1.421,.157,.079],[1.445,.084,.068]]);
  loft(skin,[[1.371,.058,.063],[1.536,.063,.062,0,.016]]);
  const f=phone ? 0.046:.018;
  loft(skin,[[1.46,.04,.052,0,f+.024],[1.508,.076,.086,0,f+.015],[1.61,.093,.105,0,f],
    [1.686,.077,.088,0,f],[1.727,.018,.024,0,f]],12);
  loft(dispatcher?0xbd2821:staff?navy:scarf?wrap:0x231d1b,[[1.608,.097,.103,0,f-.014],[1.69,.098,.112,0,f-.006],
    [1.739,.069,.08,0,f],[1.755,.018,.019,0,f]]);
  if(scarf){
    loft(wrap,[[1.256,.17,.119,0,.017],[1.39,.186,.103],[1.492,.119,.103,0,-.01],
      [1.659,.105,.106,0,f-.031],[1.73,.073,.072,0,f-.015]]);
  }else{
    loft(0x231d1b,[[1.498,.071,.061,0,f-.05],[1.615,.091,.072,0,f-.044],[1.673,.085,.082,0,f-.026]]);
    if(staff)loft(navy,[[1.652,.102,.141,0,.061],[1.672,.103,.141,0,.061]]);
  }
  for(const s of [-1,1]){
    const x=s*.035;
    link(0x39281f,[x-.011,1.581,f+.096],[x+.008,1.581,f+.096],.004);
    if(dispatcher&&s===-1)continue; // Animated right arm holds the departure board.
    const elbow:P=[s*.231,1.075,.053];
    const bent=phone&&(s===1||style===3);
    const wrist:P=bent?[s*.041,1.182,.298]:[s*.213,.832,.106];
    link(shirt,[s*.183,1.346,0],elbow,.071,.054);
    link(style===4?skin:shirt,elbow,wrist,.056,.038);
    link(skin,wrist,[wrist[0],wrist[1]+(bent ? 0.073:-.084),wrist[2]+.019],.037,.028);
    if(!scarf&&!staff){
      link(navy,[s*.119,1.419,-.032],[s*.129,1.294,.126],.024);
      link(navy,[s*.129,1.294,.126],[s*.163,1.035,.043],.022);
    }
  }
  if(phone){
    loft(0x19232b,[[1.192,.048,.011,0,.299],[1.336,.048,.011,0,.336]],6);
  }
  if(dispatcher){
    loft(navy,[[.852,.193,.135],[.89,.193,.135]]);
    link(navy,[0,1.422,.095],[0,1.26,.143],.021,.027);
    link(navy,[0,1.26,.143],[0,.974,.155],.027,.038);
    link(navy,[-.143,1.235,.113],[-.064,1.235,.14],.018);
    for(const side of [-1,1])link(navy,[side*.095,1.429,.01],[side*.198,1.391,.01],.021);
    link(0xffc25a,[0,1.691,.111],[0,1.691,.13],.021);
  }else if(staff){
    for(const y of [1.015,1.212])loft(0xf0e775,[[y,.199,.137,0,.012],[y+.043,.199,.137,0,.012]]);
    link(navy,[0,1.414,.092],[0,.833,.136],.009);
  }else if(!scarf){
    loft(wrap,[[.893,.138,.082,0,-.161],[.969,.166,.103,0,-.167],
      [1.295,.151,.096,0,-.159],[1.351,.093,.071,0,-.139]]);
    loft(shoe,[[.969,.123,.03,0,-.25],[1.134,.128,.038,0,-.247]]);
    link(trim,[-.072,1.117,-.283],[.072,1.117,-.283],.006);
  }else{
    link(0x382721,[-.131,1.402,.087],[.171,.926,.106],.014);
    loft(0x623e31,[[.723,.084,.096,.166,.031],[.873,.086,.115,.166,.031],[.939,.066,.094,.166,.031]]);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.setIndex(indices);mesh.computeVertexNormals();
  models[index]=mesh;
  return mesh;
}

export function departureOfficer(){
  const root=new T.Mesh(person(6,false,true),cloth),arm=new T.Group();
  root.name='PPKA · Semboyan 40';
  arm.position.set(-.183,1.346,.03);
  root.add(arm);
  function part(shape:T.BufferGeometry,color:number,y:number,z=0){
    const mesh=new T.Mesh(shape,new T.MeshStandardMaterial({color}));
    mesh.position.set(0,y,z);
    arm.add(mesh);
    return mesh;
  }
  part(new T.CylinderGeometry(.071,.038,.54,10),uniform,-.25);
  part(new T.CapsuleGeometry(.039,.055,3,8),outfits[6][3],-.55);
  part(new T.CylinderGeometry(.015,.015,.285,8),navy,-.65);
  // Both faces of the green disc have a white rim.
  part(new T.CylinderGeometry(.18,.18,.02,32),0xffffff,-.96).rotation.x=Math.PI/2;
  part(new T.CylinderGeometry(.15,.15,.025,32),0x00a049,-.96).rotation.x=Math.PI/2;
  return {root,arm};
}

// Three runs LOD.update before collecting the draw list. Keep the batches
// directly under the station so track bending still updates their matrices.
// A whole group switches only when the *nearest* person is small on screen.
class CrowdLOD extends T.LOD {
  readonly people:{mesh:T.InstancedMesh;full:T.BufferGeometry;coarse:T.BufferGeometry;ranks:number[]}[]=[];
  contacts?:T.InstancedMesh;
  private eye=new T.Vector3();
  private sphere=new T.Sphere();
  private last=-1;
  constructor(private station:string,private capacity:number,private staff:number){
    super();
    this.name='Keramaian · '+station;
  }
  override update(camera:T.Camera){
    if(!(camera instanceof T.PerspectiveCamera)||!this.parent)return;
    const count=Math.round(this.capacity*passengerDemand(this.station,camera.userData.serviceTime??61200));
    if(count!==this.last){
      // Each batch is a subsequence of the same shuffled queue. Changing
      // only the drawn prefix retains everyone's pose, including on bends.
      for(const {mesh,ranks} of this.people){
        if(!ranks.length)continue; // uniformed station staff
        let n=mesh.count;
        while(n&&ranks[n-1]>=count)n--;
        while(n<ranks.length&&ranks[n]<count)n++;
        mesh.count=n;
      }
      if(this.contacts)this.contacts.count=count+this.staff;
      this.last=count;
    }
    if(noLod)return;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const scale=adaptive?focalPixels(camera)/500:camera.projectionMatrix.elements[5];
    for(const {mesh,full,coarse} of this.people){
      const distance=this.sphere.copy(mesh.boundingSphere!).applyMatrix4(this.parent.matrixWorld).distanceToPoint(this.eye);
      mesh.geometry=distance>(mesh.geometry===full?68:58)*scale?coarse:full;
    }
  }
}

const footprint=new T.PlaneGeometry();
export function passengers(m:Model,station:string,contact?:T.Material){
  const waiting:{style:number;matrix:T.Matrix4}[]=[];
  const staff:T.Matrix4[]=[];
  const dummy=new T.Object3D();
  const occupied=new Map<number,T.Vector3[]>();
  function add(style:number,x:number,z:number,yaw:number,size:number){
    // Neighbouring platform bays and door queues may nominate the same spot.
    for(let k=Math.floor(z)-1;k<=Math.floor(z)+1;k++){
      if(occupied.get(k)?.some(p=>(p.x-x)**2+(p.z-z)**2<.73**2))return;
    }
    dummy.position.set(x,.007,z);
    const cell=Math.floor(z);
    if(!occupied.has(cell))occupied.set(cell,[]);
    occupied.get(cell)!.push(dummy.position.clone());
    dummy.rotation.set(0,yaw,0);
    dummy.scale.setScalar(size);dummy.updateMatrix();
    if(style===6)staff.push(dummy.matrix.clone());
    else waiting.push({style,matrix:dummy.matrix.clone()});
  }
  function finish(){
    if(!waiting.length&&!staff.length)return;
    const roll=random(371+waiting.length*31+station.charCodeAt(0));
    for(let i=waiting.length-1;i>0;i--){
      const j=Math.floor(roll()*(i+1));
      [waiting[i],waiting[j]]=[waiting[j],waiting[i]];
    }
    const detail=new CrowdLOD(station,waiting.length,staff.length);
    m.root.add(detail);
    for(let style=0;style<outfits.length;style++){
      const ranks:number[]=[],instances:T.Matrix4[]=style===6?staff:[];
      waiting.forEach((p,i)=>{if(p.style===style){instances.push(p.matrix);ranks.push(i)}});
      if(!instances.length)continue;
      const mesh=new T.InstancedMesh(person(style),cloth,instances.length);
      instances.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      mesh.computeBoundingSphere();
      mesh.name=(style===6?'Petugas · ':'Penumpang · ')+station;
      mesh.castShadow=true;mesh.receiveShadow=true;
      detail.people.push({mesh,full:mesh.geometry,coarse:noLod?mesh.geometry:person(style,true),ranks});
      m.root.add(mesh);
    }
    if(contact){
      const shadows=detail.contacts=new T.InstancedMesh(footprint,contact,staff.length+waiting.length);
      const mat=new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3(.867,.789,1));
      [...staff,...waiting.map(p=>p.matrix)].forEach(({elements:e},i)=>{
        shadows.setMatrixAt(i,mat.setPosition(e[12],.006,e[14]));
      });
      shadows.computeBoundingSphere();
      m.root.add(shadows);
    }
  }
  return {add,finish};
}

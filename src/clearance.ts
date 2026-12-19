import {azimuth,mapToScene,alignmentRevision,linePoint,physicalLoopEnd} from './geometry';
import {yardPaths,depotAngle,depotSite,freightAngle,freightSite} from './yardRoutes';
import {Vector2,Vector3} from 'three';
import {airportSpacing,branchStart,doubleTrack,ease} from './layout';
import {depotSites,dukuhOrigin,loopStops,trainX,withAlignment,type LineChoice} from './line';
import {networkLines} from './network';
import {approach} from './railPosition';
import {limitsAt} from './track';

export function canalSection(z:number){
  // Banjir Kanal Barat runs alongside Cikarang from north of Manggarai past
  // Sudirman, Karet, and the entire west side of Stasiun Tanah Abang toward Cideng.
  return z>loopStops[13].z+292&&z<loopStops[16].z+820;
}
export function canalBanks(z:number,left:number,right:number){
  const u=z-dukuhOrigin;
  const taD=z-loopStops[16].z;
  // Widen gently around Tanah Abang's concourse stairs and Rangkasbitung embankment.
  const taPad=10*ease(taD,-320,-150)*(1-ease(taD,110,320));
  const rksPad=3.5*ease(taD,-1500,-1200)*(1-ease(taD,-150,40));
  const edge=Math.max(23+rksPad+taPad,right+3.5+taPad*.45)+Math.min(10,Math.max(0,-u-95)*.086);
  const width=37+3*Math.sin(u/126);
  const street=Math.min(u>218&&u<996?-11.7:-8,left-5.55);
  return {edge,width,far:edge+width,street};
}

// Horizontal land use, independent of the streamed scenery and of which
// service the player selected. A block must not acquire new buildings when
// the adjacent track drops to a coarser LOD or leaves the visibility set.
type Owner=LineChoice|'lead'|'yard'|'parcel';
type Strip={x:number;y:number;z:number;nx:number;nz:number;w:number;d:number;bank:boolean;line:Owner;chainage:number};
const cells=new Map<number,Strip[]>(),cell=(v:number)=>Math.floor(v/64);
const index=(i:number,j:number)=>i*65536+j;
const pos=new Vector3(),next=new Vector3(),prev=new Vector3();
function frame(line:LineChoice,z:number){
  linePoint(line,z,pos);
  next.subVectors(linePoint(line,z+1,next),linePoint(line,z-1,prev));
  next.y=0;next.normalize();
}

function mark(x:number,y:number,z:number,nx:number,nz:number,w:number,d:number,line:Owner,chainage:number,bank=false){
  const a=Math.abs(nx)*w+Math.abs(nz)*d,b=Math.abs(nz)*w+Math.abs(nx)*d;
  const strip={x,y,z,nx,nz,w,d,bank,line,chainage};
  for(let i=cell(x-a);i<=cell(x+a);i++)for(let j=cell(z-b);j<=cell(z+b);j++){
    const k=index(i,j),list=cells.get(k);
    if(list)list.push(strip);else cells.set(k,[strip]);
  }
}
// Reserve before any route tile is baked, including low-detail tiles and
// the cab view. Parcels exclude automatic scenery but allow their owner
// to place freight equipment and buildings in the gaps between tracks.
function reserveYards(){
  const {north,south}=yardPaths();
  for(const path of [north.dipo,...north.storage,north.receiving,...north.freightTracks,south.approach,south.road]){
    const a=path.at(0),b=new Vector3();
    for(let s=0;s<path.length;s+=5){
      path.at(s+5,b);
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len>.001)mark((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,dz/len,-dx/len,3.45,len/2+.3,'yard',s);
      a.copy(b);
    }
  }
  function parcel([e,s]:[number,number],angle:number,w:number,d:number){
    const p=mapToScene(new Vector2(e,s));
    mark(p.x,0,p.y,Math.cos(angle+azimuth),Math.sin(angle+azimuth),w,d,'parcel',0,true);
  }
  parcel(freightSite(-43,14),freightAngle,179,86);
  parcel(depotSite(-263,5),depotAngle,268,39);
  parcel([780,-139],-.22,349,147);
  parcel([1320,-166],-.18,320,270);
  parcel([372,138],-.26,266,244);
  parcel([568,184],1.30,184,72);
  parcel([174,-258],-.28,339,137);
  parcel([266,-678],.42,424,123);
}
let revision=-1;
function ensureReservations(){
  if(revision===alignmentRevision)return;
  revision=alignmentRevision;
  cells.clear();
  reserveYards();
  for(const {id,stops} of networkLines)withAlignment(id,()=>{
    const from=id===true?branchStart:id===false||id==='cikarang'?stops[0].z-180:stops[0].z+64;
    const to=id==='cikarang'?physicalLoopEnd:stops.at(-1)!.z+68;
    for(let z=from;z<=to+6;z+=6){
      frame(id,z);
      let [l,r]=limitsAt(z);
      if(id==='cikarang'){
        if(canalSection(z)){
          const {street,far}=canalBanks(z,l,r);
          const offset=(street-4+far+12)/2-trainX;
          mark(pos.x+next.z*offset,pos.y,pos.z-next.x*offset,next.z,-next.x,(far+16-street)/2,5,id,z,true);
        }
        for(const site of depotSites)if(Math.abs(z-site.z)<386){
          if(site.side<0)l=Math.min(l,trainX-66);else r=Math.max(r,trainX+71);
        }
      }
      // Include the concourse across the rigid part of both decks.
      if(id===false&&z>=-244&&z<=116){l=Math.min(l,-33);r=Math.max(r,30)}
      const offset=(l+r)/2-trainX;
      mark(pos.x+next.z*offset,pos.y,pos.z-next.x*offset,next.z,-next.x,(r-l)/2+.48,3.85,id,z);
    }
  });
  // The airport and express approaches curve independently of either line.
  for(const airport of [false,true])for(const dir of [-1,1]){
    for(let z=airport?55:-1170;z<(airport?1170:-180);z+=6){
      const a=approach(z,dir,airport,prev),b=approach(z+6,dir,airport,pos);
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len)mark((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,dz/len,-dx/len,3.85,len/2+.24,'lead',z);
    }
  }
}

// Separating axes of both oriented rectangles. Half extents include the
// roof and balconies, so a diagonal corner cannot intrude into the curve.
export function occupied(x:number,z:number,w:number,d:number,nx=1,nz=0,includeBanks=true,ownParcel=false){
  ensureReservations();
  const a=Math.abs(nx)*w+Math.abs(nz)*d,b=Math.abs(nz)*w+Math.abs(nx)*d;
  for(let i=cell(x-a);i<=cell(x+a);i++)for(let j=cell(z-b);j<=cell(z+b);j++){
    const list=cells.get(index(i,j));
    if(!list)continue;
    for(const s of list){
      if(s.bank&&!includeBanks||ownParcel&&s.line==='parcel')continue;
      const dx=x-s.x,dz=z-s.z;
      const c=Math.abs(nx*s.nx+nz*s.nz),t=Math.abs(nx*s.nz-nz*s.nx);
      if(Math.abs(dx*s.nx+dz*s.nz)<s.w+c*w+t*d &&
         Math.abs(dz*s.nx-dx*s.nz)<s.d+c*d+t*w &&
         Math.abs(dx*nx+dz*nz)<w+c*s.w+t*s.d &&
         Math.abs(dz*nx-dx*nz)<d+c*s.d+t*s.w)return true;
    }
  }
  return false;
}
export function reserved(line:LineChoice,z:number,x:number,w:number,d=w,includeBanks=true){
  ensureReservations();
  frame(line,z);
  return occupied(pos.x+next.z*(x-trainX),pos.z-next.x*(x-trainX),w,d,next.z,-next.x,includeBanks);
}

// Check whether a structural element (fence, catenary mast, portal pier)
// encroaches on *another* corridor or an opposing leg of the same loop,
// respecting vertical grade separation.
export function reservedWorld(
  x:number,y:number,z:number,w:number,d:number,
  yMin=-1.5,yMax=4.5,nx=1,nz=0,ignoreLine?:Owner,ignoreZ=0,airportEdge=false
){
  ensureReservations();
  const a=Math.abs(nx)*w+Math.abs(nz)*d,b=Math.abs(nz)*w+Math.abs(nx)*d;
  for(let i=cell(x-a);i<=cell(x+a);i++)for(let j=cell(z-b);j<=cell(z+b);j++){
    const list=cells.get(index(i,j));
    if(!list)continue;
    for(const s of list){
      if(s.bank||airportEdge&&s.line==='lead'&&s.chainage>0)continue;
      if(ignoreLine!==undefined&&s.line===ignoreLine&&Math.abs(s.chainage-ignoreZ)<280)continue;
      if(s.y+3.85<y+yMin||s.y-1.35>y+yMax)continue;
      const dx=x-s.x,dz=z-s.z;
      const c=Math.abs(nx*s.nx+nz*s.nz),t=Math.abs(nx*s.nz-nz*s.nx);
      if(Math.abs(dx*s.nx+dz*s.nz)<s.w+c*w+t*d &&
         Math.abs(dz*s.nx-dx*s.nz)<s.d+c*d+t*w &&
         Math.abs(dx*nx+dz*nz)<w+c*s.w+t*s.d &&
         Math.abs(dz*nx-dx*nz)<d+c*s.d+t*s.w)return true;
    }
  }
  return false;
}
export function occupiedByOther(line:LineChoice,z:number,x:number,w:number,d=w,yMin=-1.5,yMax=4.5){
  ensureReservations();
  frame(line,z);
  // On the combined deck, a mast or parapet outside the outermost
  // rail belongs to both lines. The 3.85 m approach reservation is for
  // other structures. Keep checking the lower Cikarang tracks as usual.
  const airportEdge=line===false&&z>=540&&z<=1180&&w<=1.45&&d<=2.2&&yMin>=-1.6&&
    (x<=trainX-airportSpacing(z)-2.25||x>=doubleTrack+2.25);
  return reservedWorld(pos.x+next.z*(x-trainX),pos.y,pos.z-next.x*(x-trainX),w,d,yMin,yMax,next.z,-next.x,line,z,airportEdge);
}

// Check whether a ground or apron strip would bury another corridor's track
// bed or slice across the flood canal.
export function groundBlocked(line:LineChoice,z:number,x:number,w:number,d:number,yTop=-1.8,includeBanks=true){
  ensureReservations();
  frame(line,z);
  const wx=pos.x+next.z*(x-trainX),wy=pos.y+yTop,wz=pos.z-next.x*(x-trainX);
  const nx=next.z,nz=-next.x;
  const a=Math.abs(nx)*w+Math.abs(nz)*d,b=Math.abs(nz)*w+Math.abs(nx)*d;
  for(let i=cell(wx-a);i<=cell(wx+a);i++)for(let j=cell(wz-b);j<=cell(wz+b);j++){
    const list=cells.get(index(i,j));
    if(!list)continue;
    for(const s of list){
      if(s.line==='parcel'||s.bank&&!includeBanks)continue;
      if(s.line===line&&Math.abs(s.chainage-z)<280)continue;
      // Block if this ground/road strip sits at or above a neighbour's track
      // bed or canal water — ground slabs must never float over another corridor.
      const floor=s.bank?s.y-2.55:s.y-.82;
      if(wy<floor)continue;
      const dx=wx-s.x,dz=wz-s.z;
      const c=Math.abs(nx*s.nx+nz*s.nz),t=Math.abs(nx*s.nz-nz*s.nx);
      if(Math.abs(dx*s.nx+dz*s.nz)<s.w+c*w+t*d &&
         Math.abs(dz*s.nx-dx*s.nz)<s.d+c*d+t*w &&
         Math.abs(dx*nx+dz*nz)<w+c*s.w+t*s.d &&
         Math.abs(dz*nx-dx*nz)<d+c*s.d+t*s.w)return true;
    }
  }
  return false;
}

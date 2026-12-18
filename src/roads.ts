import * as T from 'three';
import {Model, paint, random} from './model';
import {currentLine,loopStart,stops,trainX,type LineChoice} from './line';
import {pose} from './geometry';
import {reserved,occupiedByOther} from './clearance';
import {limitsAt} from './track';
import {foliage} from './details';

// Crossings of the OSM rail polylines with OpenFreeMap transportation
// (20261214, z14, brunnel=bridge). Parallel decks form a single cross-section.
// [distance from route origin, deck width, skew from track normal, motorway]
// Width, clearance, piers and traffic are visual estimates in metres.
type Deck=[number,number,number,boolean?];
const west:Deck[]=[
  [420,22,.02],[2678,58,-.02,true],[5202,9,.2],[5582,24,.22],[7167,12,-.22],
  [9851,32,.21,true],[10121,12,-.55],[15390,12,-.21],[15941,9,-.06],
  [18510,8,1.11,true],[18645,37,-.3,true],[18825,8,-1.13,true],[20438,25,-.23],
  [21830,22,-.01],[26269,14,.63],[48116,9,.29],[55484,11,.12],[56768,11,.31],
  [59011,7,-.23],[65150,17,-.5],[69699,6,-.5],[70976,7,.33],
];
const east:Deck[]=[
  [5429,31,.30,true],[17671,17,-.23],[19970,20,-1.11],[22520,29,-.18,true],
  [23022,23,.73],[24098,18,.96],[25760,16,-.05],[28327,22,.2],[29752,10,.8],
  [31287,60,.02,true],
];
const tebet:Deck[]=[[11600,18,0]];
const none:Deck[]=[];
const spans=(id:LineChoice)=>id==='rangkas'?west:id==='cikarang'?east:typeof id==='boolean'?tebet:none;
const origin=(id:LineChoice)=>typeof id==='boolean'?stops[0].z:loopStart;

// Tested separately on each bank so an oblique bridge leaves the opposite
// side of the street intact. Keep bridge ends clear of procedural buildings.
export function roadSpace(id:LineChoice,z:number,x:number,margin=6){
  return spans(id).some(([at,width,angle])=>
    Math.abs((z-origin(id)-at)*Math.cos(angle)-(x-trainX)*Math.sin(angle))<width*.5+margin);
}

const stone=paint(0xada69b),asphalt=paint(0x555758),under=paint(0x746f66),guard=paint(0x69777b);
const edge=paint(0xefbd54),white=paint(0xe7e5d9),glass=paint(0x314a59),steel=paint(0x355358);
const cars=[white,paint(0xc03932),steel,paint(0xa3a89a),paint(0x355d86)];
const lamp=new T.MeshStandardMaterial({color:0xfff6cb,emissive:0xffedba,emissiveIntensity:1.3});

export function overpasses(group:T.Group,start:number,end:number){
  const id=currentLine();
  for(const [at,width,angle,toll] of spans(id)){
    const z=origin(id)+at;
    if(z<start||z>=end)continue;
    const m=new Model(),rand=random(at),half=width/2,deck=toll?94:71;
    const tall=stops.some(s=>Math.abs(s.z-z-52.5)<190);
    const y=tall?14.8:toll?10.65:9.57;
    m.box(stone,[0,y-.52,0],[deck*2,.98,width]);
    m.box(asphalt,[0,y,0],[deck*2,.095,width-.48]);
    const lanes=Math.max(1,Math.floor((half-.4)/3.23)),w=(half-.57)/lanes;
    if(width>14)m.box(stone,[0,y+.41,0],[2*deck,.79,.43]);
    else m.box(edge,[0,y+.055,0],[deck*2,.018,.11]);
    for(let i=-half+1.2;i<half;i+=2.43)m.box(under,[0,y-1.26,i],[deck*2,.61,.54]);
    for(const side of [-1,1]){
      m.box(stone,[0,y+.39,side*(half-.18)],[2*deck,.81,.36]);
      m.box(toll?edge:white,[0,y+.067,side*(half-.61)],[2*deck,.025,.145]);
      for(const h of [.94,1.26])m.box(guard,[0,y+h,side*(half-.13)],[deck*2,.08,.09]);
      for(let x=-deck;x<deck;x+=3.5)m.box(guard,[x,y+1,side*(half-.13)],[.086,.65,.085]);
      for(let lane=0;lane<lanes;lane++){
        const l=side*(lane+.5)*w;
        if(lane)for(let x=-deck+2;x<deck;x+=7)m.box(white,[x,y+.056,side*lane*w],[3,.015,.12]);
        for(let x=-deck+6+rand()*8;x<deck-4;x+=13+rand()*25){
          const truck=toll&&rand()<.26;
          m.mark('Kendaraan',`car/${z}/${x}/${side}/${lane}`);
          const body=cars[Math.floor(rand()*cars.length)];
          m.box(body,[x,y+.58,l],[truck?7.9:4.36,.83,truck?2.35:1.83]);
          m.box(glass,[x+(truck?3*side:0),y+1.25,l],[truck?1.76:2.58,.59,1.77]);
          if(truck)m.box(body,[x-side,y+1.96,l],[5.78,2.27,2.31]);
          else m.box(body,[x,y+1.56,l],[2.38,.09,1.73]);
          m.mark();
        }
      }
      for(const x of [-52,-16,20,56]){
        m.mark('Lampu jalan',`lampDeck/${z}/${x}/${side}`);
        const lip=side*(half-.2);
        m.box(guard,[x,y+3.88,lip],[.135,7.76,.135]);
        m.beam(guard,[x,y+7.68,lip],[x,y+8.3,lip-side*1.93],.112);
        m.box(lamp,[x,y+8.24,lip-side*2.1],[.38,.106,.81]);
        m.mark();
      }
      const [lo,hi]=limitsAt(z);
      const offset=Math.max(14,Math.abs((side<0?lo:hi)-trainX)+5);
      for(let dx=offset;dx<deck*Math.cos(angle)-2;dx+=28){
        const x=side*dx/Math.cos(angle);
        if(reserved(id,z+Math.sin(angle)*x,trainX+side*dx,2.35+Math.abs(Math.sin(angle))*half,half+2))continue;
        m.box(stone,[x,y-1.99,0],[2.6,.94,width-.7]);
        for(const h of width<13?[0]:[-.29,.29])m.box(stone,[x,(y-6)/2,h*width],[1.97,y+1.5,3]);
      }
    }
    const deckGroup=m.finish();
    deckGroup.name=(toll?'Tol':'Flyover')+' · '+at;
    deckGroup.matrixAutoUpdate=false;
    pose(z,deckGroup.matrix,true).multiply(new T.Matrix4().makeRotationY(-angle));
    group.add(deckGroup);
  }
}

// Bands intersecting mapped woodland within 80 m of the alignment.
const woods:Record<string,number[][]>={
  cikarang:[[2143,2394,1],[5103,5251,1],[10150,10204,1]],
  rangkas:[[3429,3482,1],[11020,11135,1],[14896,15053,-1],[15251,15797,-1],
    [18336,18484,1],[18833,19061,1],[19145,19252,1],[23665,23897,-1],
    [23989,24081,-1],[39500,39577,1]],
};
export function wooded(z:number,side:number){
  const d=z-loopStart;
  return woods[String(currentLine())]?.some(([a,b,s])=>s===side&&a<=d&&d<=b);
}
const trunk=paint(0x584632),shade=paint(0x536238);
export function trees(m:Model,z:number,side:number,edge:number,base=-2){
  const id=currentLine(),r=random(Math.round(z*10+side*37));
  for(let row=0;row<6;row++){
    const x=edge+side*(5.4+row*6.7+r()*2.8),at=z+r()*4-2;
    if(roadSpace(id,at,x,5)||reserved(id,at,x,4.1,4.2)||occupiedByOther(id,at,x,4,4))continue;
    m.box(shade,[x,base,at],[7.8,.36,11.7],2);
    const h=4.6+r()*6+row*.72;
    m.box(trunk,[x,base+h*.48,at],[.43,h,.39],3);
    for(let n=0;n<7;n++){
      const theta=n*2.4,sz=5.6+r()*2.8;
      m.plane(foliage[Math.floor(r()*foliage.length)],[x+Math.cos(theta)*1.34,base+(n===6?1.86:h+r()*2),at+Math.sin(theta)*1.66],
        [sz,sz*.96],[r()*.6,theta,0]);
    }
  }
}

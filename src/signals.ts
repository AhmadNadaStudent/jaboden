import * as T from 'three';
import {Model,paint,canvasTexture} from './model';
import {marker,stops,onLineChange,trainX,isLoop} from './line';
import {jatiCenters,mirrorZ,jatiFork} from './layout';
import {trainPose} from './geometry';
import {speedLimit} from './operations';
import type {Driving} from './driving';

type Block={z:number;dir:number;exit?:number;mount?:{z:number;x:number}};
function westMount(b:Block){
  if(!isLoop)return;
  const mirrored=b.z>jatiFork,z=mirrored?mirrorZ(b.z):b.z;
  if(z<stops[11].z+73||z>jatiFork)return;
  const xs=[-1,0,1].flatMap(k=>jatiCenters(z+k));
  // Separate the two simultaneous departures, not their logical block boundaries.
  return {z,x:(mirrored?Math.min(...xs)-2.4:Math.max(...xs)+2.4)-trainX};
}
import type {Movement} from './crossings';
export const blocks:Block[]=[];
let ordered:Block[][];
function buildBlocks(){
  blocks.length=0;
  for(const dir of [1,-1]){
    for(const [i,stop] of stops.entries()){
      const end=marker(stop,dir);
      const next=stops[i+dir];
      if(!next)continue; // Terminal buffer stops have no departure signal.
      const exit=end+dir*69;
      blocks.push({dir,z:exit,exit:i});
      const approach=marker(next,dir)-dir*361;
      const count=Math.max(1,Math.ceil(Math.abs(approach-exit)/820));
      for(let k=1;k<=count;k++)blocks.push({dir,z:exit+(approach-exit)*k/count});
    }
  }
  for(const b of blocks)b.mount=westMount(b);
  ordered=[1,-1].map(dir=>blocks.filter(b=>b.dir===dir).sort((a,b)=>dir*(a.z-b.z)));
}
buildBlocks();
onLineChange(buildBlocks);
// Occupancy follows the entire consist, so a block clears only when
// the trailing cab has left it. The other track operates independently.
export function aspects(run:Driving|null,others:Movement[]){
  const trains:Movement[]=others.filter(t=>!t.independent);
  if(run)trains.push({front:run.position,dir:run.direction});
  const state=new Map<Block,number>();
  for(const line of ordered){
    for(let i=line.length-1;i>=0;i--){
      const b=line[i],dir=b.dir;
      const span=line[i+1]?dir*(line[i+1].z-b.z):750;
      const occupied=trains.some(t=>t.dir===dir&&(t.front-b.z)*dir>0&&(t.front-b.z)*dir<span+(t.length??159));
      const held=dir===run?.direction&&b.exit===run.end;
      const warn=state.get(line[i+1])===0||!line[i+1];
      state.set(b,occupied||held?0:warn?1:2);
    }
  }
  return state;
}
const black=paint(0x171d21),steel=paint(0x717677),yellow=paint(0xf5bd3b),base=paint(0x928f83);
const disc=(limit:number)=>canvasTexture(256,256,c=>{
  c.fillStyle='#17191b';c.fillRect(0,0,256,256);
  c.fillStyle='#faf6db';c.fillRect(9,9,238,238);
  c.fillStyle='#16191c';c.textAlign='center';c.font='bold 154px Arial';c.fillText(String(limit),128,184);
});
function mast(limit:number){
  const m=new Model();
  m.box(base,[0,-.513,0],[.464,.941,.479],2);
  m.cylinder(black,[0,1.26,0],.126,2.98);
  for(let j=0;j<4;j++)m.cylinder(yellow,[0,.158+j*.656,0],.13,.318);
  m.box(black,[0,3.219,0],[.53,1.477,.24],2);
  for(let i=0;i<3;i++){
    const y=2.806+i*.411;
    m.cylinder(steel,[0,y,-.14],.341,.106,[Math.PI/2,0,0]);
    m.cylinder(black,[0,y,-.196],.304,.025,[Math.PI/2,0,0]);
    m.box(black,[0,y+.165,-.268],[.378,.052,.327],2,[-.09,0,0]);
  }
  for(const s of [-1,1])m.box(steel,[s*.159,1.841,.246],[.027,3.64,.034],2);
  for(let j=0;j<11;j++)m.box(steel,[0,.181+j*.318,.246],[.321,.026,.036],2);
  if(limit){
    m.box(black,[0,1.793,-.14],[.491,.491,.046],2);
    m.sign(disc(limit),[0,1.793,-.173],[.472,.472],Math.PI,true);
  }
  return m.finish();
}
export function signalSystem(){
  const root=new T.Group(),templates=new Map<number,T.Group>();
  const lenses=[0xff2416,0xffb313,0x37ff8e].map(color=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(3),toneMapped:false}));
  const lens=new T.SphereGeometry(.129,14,9);
  const pool:{node:T.Group;lamp:T.Mesh;board:number}[]=[];
  root.name='Sinyal lintasan';
  function update(run:Driving|null,traffic:Movement[],focus:number,green=false){
    const state=aspects(run,traffic);
    root.clear();
    let nearest=Infinity,aspect=2;
    const used=new Set<typeof pool[number]>();
    for(const b of blocks){
      const distance=(b.z-(run?.position??focus))*b.dir;
      const value=green?2:state.get(b)!;
      if(b.dir===run?.direction&&distance>=0&&distance<nearest){nearest=distance;aspect=value}
      if(Math.abs(b.z-focus)>(run?448:1100))continue;
      const board=b.exit!==undefined?speedLimit(b.z+120*b.dir,b.dir,b.dir===run?.direction?run.service:''):0;
      let rig=pool.find(p=>!used.has(p)&&p.board===board);
      if(!rig){
        if(!templates.has(board))templates.set(board,mast(board));
        const node=templates.get(board)!.clone(),lamp=new T.Mesh(lens,lenses[value]);
        node.add(lamp);node.matrixAutoUpdate=false;
        rig={node,lamp,board};pool.push(rig);
      }
      used.add(rig);
      if(b.mount){
        trainPose(b.mount.z,1,rig.node.matrix);
        rig.node.matrix.multiply(new T.Matrix4().makeTranslation(b.mount.x,0,0));
        if((b.mount.z===b.z?1:-1)*b.dir<0)rig.node.matrix.multiply(new T.Matrix4().makeRotationY(Math.PI));
      }else{
        trainPose(b.z,b.dir,rig.node.matrix);
        rig.node.matrix.multiply(new T.Matrix4().makeTranslation(-1.975,0,0));
      }
      rig.node.matrixWorldNeedsUpdate=true;
      rig.lamp.material=lenses[value];
      rig.lamp.position.set(0,2.806+.411*value,-.217);
      root.add(rig.node);
    }
    return {nearest,aspect:Number.isFinite(nearest)?aspect:0};
  }
  return {root,update};
}

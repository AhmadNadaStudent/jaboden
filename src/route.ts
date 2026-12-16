import {lightCanal} from './canal';
import * as T from 'three';
import { Model, paint, random, releaseInstances } from './model';
import { catenary, foliage } from './details';
import { rooftop, airUnit, panes } from './urban';
import {loopScenery} from './loopScene';
import { west,isRegional,isPriuk,isLoop,stops, onLineChange, isNambo, terminus, type Stop, gambir, northJoin, noseZ, trainX } from './line';
import { joint, trackSpan, secondX, track, viaduct, limitsAt } from './track';

import {byCrossing} from './crossings';
import {switchSites,parallelX, yards, pairedRanges, branchStart, inFork} from './layout';
import {manggaraiSidings} from './manggarai';
import {stationEnd,finishPlatforms} from './platforms';
import type {Environment} from './surfaces';
import {yardTracks} from './junction';
import { waysideLamp } from './night';
import { bend } from './geometry';

const bridge = paint(0x8d887e);
const beam = paint(0x596164, .69, .27);
const steel = paint(0x969894, .38, .62);
export const bogorGround = paint(0x82776a);
const cream = paint(0xdfded1);
const yellow = paint(0xebba40);
const windows = paint(0x455660, .32, .24);
const occupied=windows.clone();
occupied.emissive.setHex(0xffc784);
const office=windows.clone();
office.emissive.setHex(0x9bd2ff);
export function lightWindows(solarHeight:number){
  lightCanal(solarHeight);
  office.emissiveIntensity=.68*(1-T.MathUtils.smoothstep(solarHeight,-.09,.12));
  occupied.emissiveIntensity=1.27*(1-T.MathUtils.smoothstep(solarHeight,-.09,.12));
}
const dark = paint(0x252f35);
const roof = paint(0x726a60);
const facade = [0xb8a991, 0x9a8f80, 0xb59371, 0xaaa499, 0x7c8280].map(c => paint(c));
const tiles = [0x996047,0x7c5446,0x834933,0x8a8174].map(c => paint(c));
const tall = [0x84928f, 0x879597, 0xb3ac9e].map(c => paint(c));
const trunk = paint(0x594e3c);
const lawn=paint(0x545e38), paving=paint(0x76736a);

function alongLine(m: Model, z: number, rand: () => number, station:boolean, ground:boolean, margin=0,world=z,otherLead=false) {
  const bounds=[world-5,world,world+5].map(d=>limitsAt(d,otherLead?!isNambo:isNambo));
  for(const side of [-1,1]) {
    if(otherLead){
      if(side!==(isNambo?-1:1))continue;
    }else if(!isRegional&&world>branchStart-40&&world<branchStart+578&&side===(isNambo?-1:1))continue;
    if (side<0 && z>-366 && z<220) continue;
    const nominal = (side < 0 ? -9.25-rand()*7 : 21+rand()*6) + side*margin + (station ? side*4.3 : 0);
    const width = 6+rand()*5;
    const boundary=Math.max(...bounds.map(pair=>side*pair[side>0?1:0]));
    const x=side*Math.max(side*nominal,boundary+width*.5+(west&&station?margin+3:2.2));
    const height = 4+rand()*10;
    const wall = facade[Math.floor(rand()*facade.length)];
    const top = height-(ground?4:10);
    m.box(wall,[x,top-height/2,z],[width,height,8.38],2);
    m.box(tiles[Math.floor(rand()*tiles.length)], [x,top+.24,z], [width+.51,.47,8.65],2);
    const frontX = x - side * (width*.5+.02);
    const index=Math.abs(Math.floor(z/9));
    if(index%3===0) rooftop(m,x,top+.46,z+.5,-side);
    else if(index%3===1) {
      for(const s of [-1,1])m.box(tiles[index%4],[x,top+1.05,z+s*2.166],[width+.54,.188,4.631],2,[s*.334,0,0]);
    }
    if(index%2===1)airUnit(m,frontX,top-2.116,z+1.57,-side);
    for(let floor=top-1.6;floor>(ground ? 0 : -8);floor-=3.1) {
      for(const off of [-1.69,1.69]){
        m.box((index+Math.floor(floor)+Math.sign(off))%3?windows:occupied,[x+off,floor,z-4.23],[1.744,1.58,.094],2);
        m.box(cream,[x+off,floor,z-4.29],[.054,1.628,.056],2);
        m.box(cream,[x+off,floor+.89,z-4.41],[2.18,.098,.686],2);
      }
      m.box(cream,[frontX,floor-1,z],[.21,.12,8.4],2);
      for (const offset of [-2.65,0,2.65]){
        m.box((index+Math.floor(floor)+Math.sign(offset))%4?windows:occupied,[frontX,floor,z+offset],[.1,1.4,1.99],0);
        if(station||margin>0){
          m.sign(panes[(index+(offset<0?2:1))%4],[frontX-side*.061,floor,z+offset],[1.834,1.309],-side*Math.PI/2);
          m.box(cream,[frontX-side*.111,floor-.767,z+offset],[.317,.122,2.003],2);
          m.box(beam,[frontX-side*.091,floor,z+offset],[.098,1.418,.071],2);
        }
      }
    }
    if (rand()<.5) {
      const treeX=side*Math.max(boundary+2.8,(side<0?5.25:16.2)+margin+(station?4.8:0));
      const y = rand()*2.5;
      m.box(trunk,[treeX,y-4.8,z],[.48,9.5,.46],0);
      for (let j = 0; j < 7; j++) {
        const leaves=foliage[Math.floor(rand()*foliage.length)];
        const at:[number,number,number]=[treeX+rand()*3-1.5, y-1.2+rand()*2, z+rand()*4-2];
        const yaw=rand()*Math.PI;
        m.plane(leaves,at,[3.7+rand()*2,3.2+rand()*1.8],[Math.sin(z+j)*.458,yaw,0]);
      }
    }
    for (const offset of [-2.48, 2.48]) {
      m.box(beam,[frontX-side*.23,top-2.17,z+offset],[.55,.17,2.34],2);
      m.box(cream,[frontX-side*.21,top-.48,z+offset],[.54,.18,2.61],2);
      m.box(beam,[frontX-side*.24,top-1.16,z+offset],[.073,1.35,.058],2);
    }
    if (rand()<(ground ? .09 : .36)) {
      const skX = x + side*(33+rand()*49);
      const towerHeight = 14+rand()*38;
      const body = tall[Math.floor(rand()*tall.length)];
      m.box(body, [skX,towerHeight/2-10,z], [18,towerHeight,16],0);
      m.box(body, [skX,towerHeight-8.7,z], [13,2.7,11],0);
      for(let y=1;y<towerHeight-10;y+=3.3)for(let bay=-2;bay<=2;bay++){
        const phase=Math.sin(y*151+bay*7.4+skX*35);
        const mat=phase<-.26?occupied:phase>.74?office:windows;
        for(const end of [-1,1])m.box(mat,[skX+bay*3.2,y,z+end*8.01],[2.91,1.04,.09],0);
        m.box(mat,[skX-side*9.01,y,z+bay*3.02],[.06,1.04,2.8],0);
      }
      for(let dx=-8;dx<9;dx+=3.4) m.box(body,[skX+dx,towerHeight/2-10,z-8.1],[.64,towerHeight,.2],0);
    }
  }
}


// Only the nearby spans around the camera are active. Reuse section objects
// between stations, without recreating mesh buffers as the train travels.
function forkPortal(m:Model,z:number){
  const span=(d:number)=>secondX+3.2+Math.max(0,d-branchStart-50)*.13;
  catenary(m,z,trainX-2.34,span(z),trainX-2.34,span(z+18));
}

export function createRun(env?:Environment,compact=false) {
  if(env)finishPlatforms(env);
  const root=new T.Group();
  const span=trackSpan;
  let all:Stop[]=[...stops.filter(s=>s.z!==noseZ),gambir];
  const stops3D=new Map<Stop,{base:T.Group;detail:T.Group}>();
  const cache=new Map<string,T.Group>();
  const active=new Set<T.Group>();
  function section(at:number) {
    const local=(at>=joint && at<joint+span*3)||(at<northJoin && at>=northJoin-span*3);
    const station=all.find(stop=>stop.z+64>=at && stop.z-183<=at+span);
    const yard=yards.find(s=>at<=s.z+(s===stops[0]?518:302) && at+span>=s.z-429);
    const hall=all.find(s=>s.z+43>=at && s.z-164<=at+span && s.z<0);
    const end=stops[terminus].z+66;
    const junction=at+span>=branchStart-46&&at<branchStart+602;
    const wideIsland=!isNambo&&[stops[21],stops[22]].some(s=>Math.abs(s.z-at)<510);
    const special=switchSites().some(z=>z>=at&&z<at+span)||wideIsland||junction||byCrossing(at+span/2,span/2+20)||at+span>end||isNambo&&Math.abs(at-stops[22].z)<445||yard||hall||station||local||all.some(s=>s.z-200<=at+span&&s.z+97>=at)||at<stops[0].z+652;
    const isPark=yard===gambir;
    const kota=yard===stops[0];
    const ground=at>=stops[8].z-540||byCrossing(at+span/2,span/2+20)||at<=stops[0].z+345;
    const green=(at>stops[14].z && at<stops[17].z+240)||(at>stops[19].z+315&&!station&&!yard&&(isNambo||Math.sin(at/360)>.05));
    const inner=at<northJoin;
    const slot=Math.abs(Math.round((at-(inner?northJoin:joint))/span))%14; // 14 × 108 m is a whole number of .63 m sleeper intervals.
    const kind=local?'junction':green?'grove':ground?'suburb':inner?'centre':'elevated';
    const key=[isNambo&&at+span>stops[20].z-500,inner,kind,slot,pairedRanges.some(([a,b])=>at>=a&&at<b),Boolean(station),special?at:0].join('-');
    let group=cache.get(key);
    const z0=local||special?at:(inner?northJoin-span*(slot+14):joint+span*(slot+14));
    if(!group) {
      const rand=random(392+slot*491+(ground?123:0));
      const m=new Model();
      const middle=z0+span*.5;
      m.box(bogorGround,[6,ground?-2.5:local?-15.78:-10.7,middle],[220,1,span+24],0);
      viaduct(m,z0,z0+span,false,ground,at);
      const first=kota?Math.max(z0,stops[0].z-179):z0;
      const last=Math.min(z0+span,end-at+z0);
      track(m,trainX,first,last);
      for(const [low,high] of pairedRanges){
        const a=Math.max(first,low-at+z0),b=Math.min(last,high-at+z0);
        if(b>a)track(m,secondX,a,b,yard||isNambo&&special||wideIsland?parallelX:undefined);
      }
      if(local)manggaraiSidings(m,z0,z0+span);
      for(let z=z0;z<z0+span;z+=18) {
        if(kota&&z<stops[0].z-176||at+z-z0>end)continue;
        const world=at+z-z0;
        if(byCrossing(world,5))continue;
        if(!inFork(world+9)&&!byCrossing(world+9,5))waysideLamp(m,z+9,world+9);
        if(inFork(world)){
          // Portals span both main tracks and the branch until they separate.
          if(!isNambo)forkPortal(m,z);
          continue;
        }
        if(!hall||z<hall.z-167||z>hall.z+44){
          if(kota){
            const ext=z-stops[0].z;
            const width=ext<205?78:ext<490?98:12.14;
            catenary(m,z,trainX-2.34,width);
            if(width>30&&ext<64)for(const x of [16.38,42.38,55.39]){
              m.box(steel,[x,3.08,z],[.162,8.56,.182]);
            }
          }else if(yard){
            const last=yard.name==='Bogor'?56:yard.name==='Nambo'?38:yard===stops[20]?18:yard===stops[19]?30:yard===stops[18]?28:21;
            catenary(m,z,yard===gambir?-5.5:yard===stops[12]?-11.6:yard===stops[18]||yard===stops[20]||yard===stops[23]?-2.33:1.2,last);
          }else if(local||wideIsland)catenary(m,z,limitsAt(world)[0],limitsAt(world)[1]);
          else if(station&&z>station.z-167&&z<station.z+63)catenary(m,z,-2.13,17.48);
          else catenary(m,z,trainX-2.34,Math.max(trainX+2.34,parallelX(world)+2.34));
        }
      }
      for(let z=z0;z<z0+span;z+=9) {
        const world=at+z-z0;
        if(byCrossing(world,13))continue;
        if(!kota&&!isPark&&(!green||rand()<.27))alongLine(m,z,rand,Boolean(station||yard),ground,local?23:yard?13:0,at+z-z0);
        if(kota||isPark||yard===stops[19]||yard===stops[12]||yard===stops[18]){
          // Low cover behind retaining walls and the western edge of the park.
          const broad=isPark||kota;
          const edge=isPark?-9:kota?-3.4:yard===stops[12]?-11.94:yard===stops[18]?-4.44:1.04;
          const base=isPark?-10:-1.68;
          m.box(lawn,[edge-36,base,z],[74,.62,9.51],0);
          if(isPark)m.box(paving,[edge-8,base+.36,z],[7,.26,9.31],0);
          for(const x of [edge-1.3,broad?edge-18:edge-6,broad?edge-31:edge-12]){
            const crown=isPark?(x<edge-14?2.45:1.4):3.1;
            const h=crown+rand()*2.26;
            m.box(trunk,[x,(base+h)/2,z],[.33,h-base,.35],2);
            for(let j=0;j<9;j++){
              const mat=foliage[Math.floor(rand()*foliage.length)];
              const canopy=j>2;
              m.plane(mat,[x+rand()*3-1.5,canopy?h+rand()*1.31:base+1.54,z+rand()*8-4],
                [canopy?6.2:4.61,canopy?5.74:3.51],[rand()*.51,rand()*Math.PI,0]);
            }
          }
          if(isPark){
            m.box(lawn,[57,base,z],[72,.526,9.59],0);
            m.box(paving,[26.416,base+.32,z],[8.42,.326,9.234],0);
            const h=6+rand()*9;
            m.box(facade[Math.floor(rand()*facade.length)],[43,base+h/2,z],[11.54,h,8.637],2);
            m.box(tiles[0],[43,base+h,z],[12.949,.68,8.798],2);
            for(let j=2.34;j<h;j+=3.06)m.box(windows,[37.129,base+j,z],[.114,1.401,6.78],2);
          }
          if(!isPark){
            for(const dy of [.122,.587,1.05])m.box(steel,[edge+.51,dy,z],[.066,.06,9.04],2);
            for(const off of [-3,0,3])m.box(beam,[edge+.51,-.05,z+off],[.085,2.25,.085],2);
          }
        }
        if(kota||isPark){
          for(const side of [-1,1]){
            if(kota&&side>0){
              const x=z-stops[0].z>240?102:84;
              m.box(bridge,[x,2.77,z],[9.381,9.33,9.04],2);
              m.box(roof,[x,7.52,z],[10.57,.51,9.091],2);
              for(const h of [2,5])m.box(windows,[x-4.72,h,z],[.17,1.928,7.6],2);
              continue;
            }
            const x=side<0?(kota?-7:-14):33;
            const h=kota?4.3:rand()*2.15;
            m.box(trunk,[x,h-8,z],[.476,16.04,.486],2);
            for(let i=0;i<11;i++)m.plane(foliage[i%foliage.length],[x+rand()*3-1.5,h+rand()*2,z+rand()*3-1.5],[4.71,4.52],[rand()*.39,rand()*3.14,0]);
            if(kota){
              m.box(facade[Math.floor(rand()*5)],[-15,1.85,z],[8.34,7.3,8.871],2);
              m.box(tiles[0],[-15,5.734,z],[8.737,.663,8.937],2);
            }
          }
        }
        if(ground&&!yard) for(const s of [-1,1]) {
          if(inFork(world)&&s===(isNambo?-1:1))continue;
          const px=wideIsland?limitsAt(world)[s>0?1:0]+s*.34:7.675+s*(station?10.6:6.3);
          if(!station) {
            m.box(steel,[px,.221,z],[.065,2.72,.065],2);
            for(const y of [.61,.97,1.29]) m.box(beam,[px,y,z+4.5],[.05,.057,9.03],2);
          }
          if(rand()<(green ? .95 : .44)){
            const h=3.9+rand()*4.15;
            m.box(trunk,[px+s*1.3,h*.5-1.03,z],[.46,h,.46],2);
            for(let j=0;j<10;j++) {
              const material=foliage[Math.floor(rand()*foliage.length)];
              m.plane(material,[px+s*(rand()*3+.62),h-1+rand()*3.2,z+rand()*3-1.5],
                [3.1+rand()*4,3.3+rand()*3],[rand()-.5,rand()*Math.PI,0]);
            }
          }
        }
      }
      if((slot===2||slot===5)&&!station&&!green&&!local&&!special){
        m.box(bridge,[7.69,9.02,middle],[93,1.52,12]);
        for(const x of [-5,15])m.box(bridge,[x,0,middle],[2.53,17.2,3]);
        for(const s of [-1,1])m.box(steel,[7.69,10.27,middle+s*5.68],[93,1.03,.26]);
      }
      group=m.finish();
      cache.set(key,group);
    }
    bend(group,at-z0);
    return group;
  }
  const mri=new Model();
  yardTracks(mri,stops[7]);
  const mriPoints=mri.finish();
  bend(mriPoints,0);
  // Keep the other alignment visible through the fork. It uses its own
  // world frame, even when the player approaches from the opposite end.
  const leads=new Map<boolean,T.Group>();
  function otherLead(){
    const branch=!isNambo;
    let group=leads.get(branch);
    if(group)return group;
    const m=new Model(),end=branchStart+820;
    const from=joint+Math.ceil((branchStart-15-joint)/3)*3;
    viaduct(m,from,end,false,true,from,branch);
    track(m,trainX,branchStart,end,undefined,true);
    if(!branch)track(m,secondX,branchStart,end,undefined,true);
    const rand=random(116119);
    const side=branch?1:-1;
    for(let z=branchStart-18;z<branchStart+564;z+=9){
      if(rand()>.45)alongLine(m,z,rand,false,true,0,z,true);
      const x=limitsAt(z,branch)[branch?1:0]+side*(2.5+rand()*2.3);
      const y=rand()*3+2;
      m.box(trunk,[x,y-4,z],[.42,9.4,.43],0);
      for(let j=0;j<7;j++)m.plane(foliage[Math.floor(rand()*foliage.length)],
        [x+rand()*2,y+rand()*2,z+rand()*3],[4.2,4.77],[rand()*.46,rand()*Math.PI,0]);
    }
    // Continuous ballast shoulder between the converging track beds.
    for(let z=branchStart;z<branchStart+335;z+=3){
      // In the common frame the grass remains below the rail beds.
      m.box(lawn,[trainX,-1.62,z],[30,.86,3.18],0);
      if(z>branchStart+207&&z<branchStart+312){
        const x=branch?trainX-4:secondX+4;
        m.plane(foliage[Math.floor(rand()*foliage.length)],[x,-.23,z],[3,1.88],[.1,rand()*3,0]);
      }
    }
    for(let z=branchStart;z<end;z+=18){
      if(inFork(z)){
        if(!branch)forkPortal(m,z);
      }else catenary(m,z,trainX-2.34,(branch?trainX:secondX)+2.34);
    }
    group=m.finish();
    bend(group,0,false,branch);
    leads.set(branch,group);
    return group;
  }
  const loop=loopScenery(alongLine),port=loopScenery(alongLine);
  const western={rangkas:loopScenery(alongLine),tangerang:loopScenery(alongLine)};
  // The only station meshes retained at full detail are a small working
  // set. Keep the originals for fast return visits, release GPU instance
  // attributes for inactive stations and far-away unique track pieces.
  const resident=new Set<T.Group>();
  let current=NaN;
  onLineChange(()=>{
    all=isRegional?stops:[...stops.filter(s=>s.z!==noseZ),gambir];
    current=NaN;
  });
  function update(z:number) {
    const bin=Math.floor(z/36);
    if(bin===current)return;
    current=bin;
    const focus=bin*36;
    root.clear();
    active.clear();
    function show(group:T.Group){
      if(active.has(group))throw new Error('Bagian rel tumpang tindih');
      active.add(group);
      root.add(group);
    }
    if(west)western[west](root,focus);
    else if(isPriuk)port(root,focus);
    else if(isLoop)loop(root,focus);
    else {
      for(let at=joint;at<=focus+486;at+=span){
        if(at+span>=focus-486)show(section(at));
      }
      for(let at=northJoin-span;at>=focus-486-span;at-=span){
        if(at<=focus+486)show(section(at));
      }
      if(focus>branchStart-520&&focus<branchStart+814)show(otherLead());
      if(focus>=-760&&focus<=720)show(mriPoints);
    }
    for(const stop of all) {
      if(stop.code==='C13')continue; // Rendered with B09 as one station.
      if(stop.z<focus-748||stop.z>focus+824)continue;
      let station=stops3D.get(stop);
      if(!station) {
        const m=new Model(),props=new Model();
        stationEnd(m,stop,props,compact,env);
        station={base:m.finish(),detail:props.finish()};
        bend(station.base,0,false);
        bend(station.detail,0,false);
        stops3D.set(stop,station);
      }
      show(station.base);
      const dist=focus-stop.z;
      // Detail includes platform furniture and passengers. At 360 m the
      // exponential fog transmits <0.06% of their colour.
      if(dist>=-414&&dist<=344)show(station.detail);
    }
    for(const group of root.children)if(group instanceof T.Group){
      resident.delete(group);resident.add(group);
    }
    for(const group of resident){
      if(resident.size<=(compact?18:28))break;
      if(group.parent)continue;
      releaseInstances(group);resident.delete(group);
    }
    for(const [key,group] of cache){
      if(cache.size<=(compact?26:48))break;
      if(group.parent||resident.has(group))continue;
      cache.delete(key);
    }
  }
  update(noseZ);
  return {root,update};
}

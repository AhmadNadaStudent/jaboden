import {packPaint} from './batches';
import {applyOverridesToContainer,unregisterContainer} from './overrides';
import {bukitDuri,bukitStart,bukitEnd} from './bukitDuri';
import {jakartaNorth,jakartaNorthCenter} from './jakartaNorth';
import {overpasses,roadSpace,wooded} from './roads';
import {adaptive,fullNetwork,worldMode} from './graphics';
import {lightCanal} from './canal';
import * as T from 'three';
import { Model, paint, random, releaseInstances, bakeBlock } from './model';
import { catenary, foliage } from './details';
import { rooftop, airUnit, panes, roofSign } from './urban';
import {landscape} from './landscape';
import {allBlocks,bukitGrade,radii,visibleBlocks,type Block} from './spatial';
import {interchangeLeads} from './interchangeLeads';
import {groundBlocked,reserved,occupiedByOther} from './clearance';
import {currentLine} from './line';
import {depotScenery} from './depot';
import {loopScenery} from './loopScene';
import { west,isRegional,isPriuk,isLoop,stops, withAlignment, isNambo, terminus, type Stop, gambir, northJoin, noseZ, trainX } from './line';
import { joint, trackSpan, secondX, track, viaduct, limitsAt } from './track';

import {byCrossing,jpl14} from './crossings';
import {airportSpacing,switchSites,parallelX, yards, pairedRanges, branchStart, inFork} from './layout';
import {insideInterchange,manggaraiSidings} from './manggarai';
import {stationEnd,finishPlatforms} from './platforms';
import type {Environment} from './surfaces';
import {yardTracks} from './junction';
import {branches,branchPath} from './railBranches';
import { waysideLamp } from './night';
import { alignmentRevision,trackRevisions,bend, locationAt } from './geometry';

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
const facade = [0xb8a991, 0x9a8f80, 0xb59371, 0xaaa499, 0x7c8280, 0xd1bd9c, 0xc3b49b, 0x8d958c].map(c => paint(c));
const tiles = [0x996047,0x7c5446,0x834933,0x8a8174,0x336d5b].map(c => paint(c));
const awnings = [0x2f6d5c,0x994833,0x274d73,0xc78932].map(c => paint(c));
const shopBoards = [
  roofSign('WARUNG KOPI','K O P I   •   G O R E N G A N','#8f3c24'),
  roofSign('LAUNDRY KILOAN','C U C I   •   S E T R I K A','#225a8c'),
  roofSign('APOTEK SEHAT','B U K A   2 4   J A M','#1f6a54'),
  roofSign('BAKMI & SOTO','M A S A K A N   J A K A R T A','#9e2a2f'),
  roofSign('KOST PUTRI','T E R I M A   K O S T','#235c66'),
  roofSign('TOKO KELONTONG','S E M B A K O   •   P U L S A','#7c5326'),
];
const tall = [0x84928f, 0x879597, 0xb3ac9e].map(c => paint(c));
const trunk = paint(0x594e3c);
const lawn=paint(0x545e38), paving=paint(0x76736a);

function alongLine(m: Model, z: number, rand: () => number, station:boolean, ground:boolean, margin=0,world=z,otherLead=false,groundY?:number) {
  const bounds=[world-5,world,world+5].map(d=>limitsAt(d,otherLead?!isNambo:isNambo));
  // Anchor foundations all the way down to the actual ground elevation
  // (especially around Manggarai/Matraman where the elevated viaduct sits 14-18 m above grade).
  const mriZone=!isRegional&&world>-1260&&world<960;
  const deepDrop=groundY!==undefined?groundY<-13:(!ground&&!isRegional&&Math.abs(world)<1260)||mriZone;
  const floorY=mriZone?-18.3:groundY!==undefined?groundY-.8:ground?-3.8:deepDrop?-18.3:-11.5;
  // Determine urban density from real geography (inner Jakarta / station hubs vs outer suburbs).
  const urbanShop=station||!ground||(!west&&(isLoop?world>29500&&world<64500:world<11500));
  for(const side of [-1,1]) {
    if(otherLead){
      if(side!==(isNambo?-1:1))continue;
    }else if(!isRegional&&world>branchStart-40&&world<branchStart+578&&side===(isNambo?-1:1))continue;
    if (!isRegional && side<0 && world>-210 && world<105) continue;
    const nominal = (side < 0 ? -9.25-rand()*7 : 21+rand()*6) + side*margin + (station ? side*4.3 : 0);
    const width = 5.8+rand()*5.4;
    const boundary=Math.max(...bounds.map(pair=>side*pair[side>0?1:0]));
    // The shared Bukit Duri block owns the west frontage on both alignments.
    if(!isRegional&&side<0&&world>=bukitStart&&world<bukitEnd)continue;
    if(isLoop&&side>0&&world>=35785&&world<36050)continue;
    // Matraman curves across this frontage below the viaduct. Its
    // ground-level buildings already occupy the eastern plots.
    if(!isRegional&&side>0&&world>=536&&world<652)continue;
    const east=!isRegional&&side===1&&world>-1470&&world<-250;
    const access=!isRegional&&side<0&&world>=bukitEnd&&world<jpl14;
    const outer=!isRegional&&side<0&&world>300&&world<1170?airportSpacing(world)+width*.5+(access?11:3):0;
    const x=side*Math.max(outer,east?36+rand()*6:side*nominal,boundary+width*.5+(west&&station?margin+3:2.4));
    if(wooded(world,side)||roadSpace(currentLine(),world,x,width*.5+4.6)||reserved(currentLine(),world,x,width*.5+1.1,4.85))continue;
    const topBase = ground && !mriZone ? (3.6+rand()*9.4) : (deepDrop ? (-1.5+rand()*9.5) : (4+rand()*10 - 10));
    const base=mriZone&&world>=700?bukitGrade(world)-locationAt(world).y:floorY;
    const top = Math.max(base + 4.5, topBase)+(east?3+rand()*6:0);
    const height = top - floorY;
    const wall = facade[Math.floor(rand()*facade.length)];
    const index=Math.abs(Math.floor(z/9)) + (side>0?7:0);
    const style=index%5;
    m.buildingZ=z;
    m.box(wall,[x,(top+floorY)/2,z],[width,height,8.38],2);
    m.box(tiles[Math.floor(rand()*tiles.length)], [x,top+.24,z], [width+.51,.47,8.65],2);
    const frontX = x - side * (width*.5+.02);
    // Varied Indonesian rooflines like Manggarai East: rooftop water tanks, terrace rails, pitched roofs, TV aerials.
    if(style===0) {
      rooftop(m,x,top+.46,z+.5,-side);
      if(urbanShop){
        for(const off of [-3.4,3.4])m.box(beam,[frontX,top+.95,z+off],[.07,1.15,.07],2);
        for(const ry of [.68,1.02,1.35])m.box(beam,[frontX,top+ry,z],[.055,.045,7.2],2);
      }
    } else if(style===1||style===4) {
      const pitchMat=tiles[index%tiles.length];
      for(const s of [-1,1])m.box(pitchMat,[x,top+1.05,z+s*2.166],[width+.54,.188,4.631],2,[s*.334,0,0]);
      m.box(pitchMat,[x,top+1.72,z],[width+.56,.14,.22],2);
    } else if(style===2) {
      // Sloped gable facing the tracks with terracotta ridge.
      for(const s of [-1,1])m.box(tiles[index%4],[x+s*width*.25,top+.95,z],[width*.55,.19,8.7],2,[0,0,-s*.31]);
    } else {
      // Flat concrete dak with rooftop aerial mast & laundry parapet.
      m.box(cream,[x,top+.72,z],[width+.3,.55,8.45],2);
      m.box(beam,[x-side*1.2,top+2.3,z],[.055,3.4,.055],2);
      for(let j=0;j<5;j++)m.box(beam,[x-side*1.2,top+3.3+j*.12,z],[1.6-j*.18,.032,.032],2);
    }
    if(index%2===1)airUnit(m,frontX,top-2.116,z+1.57,-side);
    // Street-facing commercial signage & colourful ruko awnings in dense urban & station districts.
    if(urbanShop&&index%3===1&&!reserved(currentLine(),world,frontX-side*1.1,1.1,3.2)){
      const awningMat=awnings[index%awnings.length];
      m.box(awningMat,[frontX-side*.72,top-2.65,z],[1.45,.18,6.4],2,[0,0,side*.24]);
      const boardY=top+.72;
      m.box(beam,[frontX-side*.42,boardY,z],[.16,1.18,4.45],2);
      m.sign(shopBoards[index%shopBoards.length],[frontX-side*.56,boardY,z],[4.32,1.08],-side*Math.PI/2);
      for(const dz of [-1.75,1.75])m.beam(beam,[frontX-side*.38,boardY-.42,z+dz],[frontX+side*.4,boardY-.25,z+dz],.065);
    } else if(urbanShop&&index%4===2&&!reserved(currentLine(),world,frontX-side*.85,.85,3.2)){
      // Recessed balcony awning on lower floor.
      m.box(awnings[(index+2)%awnings.length],[frontX-side*.65,top-2.75,z],[1.32,.16,5.8],2,[0,0,side*.22]);
    }
    // Vertical facade corner pilasters matching Manggarai East shophouses.
    for(const dz of [-3.95,3.95])m.box(cream,[frontX-side*.06,(top+floorY)/2,z+dz],[.22,height,.18],2);
    for(let floor=top-1.6;floor>floorY+1.4;floor-=3.1) {
      for(const off of [-1.69,1.69]){
        m.box((index+Math.floor(floor)+Math.sign(off))%3?windows:occupied,[x+off,floor,z-4.23],[1.744,1.58,.094],2);
        m.box(cream,[x+off,floor,z-4.29],[.054,1.628,.056],2);
        m.box(cream,[x+off,floor+.89,z-4.41],[2.18,.098,.686],2);
      }
      m.box(cream,[frontX,floor-1,z],[.21,.12,8.4],2);
      for (const offset of [-2.65,0,2.65]){
        m.box((index+Math.floor(floor)+Math.sign(offset))%4?windows:occupied,[frontX,floor,z+offset],[.1,1.4,1.99],0);
        if(station||urbanShop||margin>0){
          m.sign(panes[(index+(offset<0?2:1))%4],[frontX-side*.096,floor,z+offset],[1.834,1.309],-side*Math.PI/2);
          m.box(cream,[frontX-side*.111,floor-.767,z+offset],[.317,.122,2.003],2);
          m.box(beam,[frontX-side*.091,floor,z+offset],[.098,1.418,.071],2);
        }
      }
    }
    m.buildingZ=undefined;
    if (rand()<.5&&!access) {
      const treeX=side*Math.max(boundary+2.8,(side<0?5.25:16.2)+margin+(station?4.8:0));
      const y = deepDrop ? -6.5 + rand()*4.5 : rand()*2.5;
      if(!reserved(currentLine(),world,treeX,2.25,4.4)){
      const th=Math.max(5,y-floorY);
      m.box(trunk,[treeX,(y+floorY)/2,z],[.48,th,.46],0);
      for (let j = 0; j < 7; j++) {
        const leaves=foliage[Math.floor(rand()*foliage.length)];
        const at:[number,number,number]=[treeX+rand()*3-1.5, y-1.2+rand()*2, z+rand()*4-2];
        const yaw=rand()*Math.PI;
        m.plane(leaves,at,[3.7+rand()*2,3.2+rand()*1.8],[Math.sin(z+j)*.458,yaw,0]);
      }
      }
    }
    m.buildingZ=z;
    for (const offset of [-2.48, 2.48]) {
      m.box(beam,[frontX-side*.23,top-2.17,z+offset],[.55,.17,2.34],2);
      m.box(cream,[frontX-side*.21,top-.48,z+offset],[.54,.18,2.61],2);
      m.box(beam,[frontX-side*.24,top-1.16,z+offset],[.073,1.35,.058],2);
    }
    if (urbanShop && !ground && rand() < .68) {
      // Mid-ground urban infill behind the first row so elevated viaduct views feel dense.
      const row2X = x + side * (16 + rand() * 16);
      if (!roadSpace(currentLine(), world, row2X, 7) && !reserved(currentLine(), world, row2X, 6.2, 5.2)) {
        const w2 = 7 + rand() * 5, top2 = Math.max(floorY + 5, -2.5 + rand() * 11);
        const h2 = top2 - floorY;
        m.box(facade[(index + 3) % facade.length], [row2X, (top2 + floorY) / 2, z], [w2, h2, 8.4], 0);
        m.box(tiles[(index + 2) % tiles.length], [row2X, top2 + .24, z], [w2 + .45, .45, 8.6], 0);
      }
    }
    m.buildingZ=undefined;
    if (rand()<(ground ? .09 : .36)) {
      const skX = x + side*(33+rand()*49);
      if(roadSpace(currentLine(),world,skX,14)||reserved(currentLine(),world,skX,9.45,8.45))continue;
      const towerHeight = 14+rand()*38;
      const towerTop = towerHeight - 10;
      const fullH = towerTop - floorY;
      const body = tall[Math.floor(rand()*tall.length)];
      m.buildingZ=z;
      m.box(body, [skX,(towerTop+floorY)/2,z], [18,fullH,16],0);
      m.box(body, [skX,towerTop+1.3,z], [13,2.7,11],0);
      for(let y=towerTop-2;y>floorY+2;y-=3.3)for(let bay=-2;bay<=2;bay++){
        const phase=Math.sin(y*151+bay*7.4+skX*35);
        const mat=phase<-.26?occupied:phase>.74?office:windows;
        for(const end of [-1,1])m.box(mat,[skX+bay*3.2,y,z+end*8.01],[2.91,1.04,.09],0);
        m.box(mat,[skX-side*9.01,y,z+bay*3.02],[.06,1.04,2.8],0);
      }
      for(let dx=-8;dx<9;dx+=3.4) m.box(body,[skX+dx,(towerTop+floorY)/2,z-8.1],[.64,fullH,.2],0);
      m.buildingZ=undefined;
    }
  }
}


// Only the nearby spans around the camera are active. Reuse section objects
// between stations, without recreating mesh buffers as the train travels.
function forkPortal(m:Model,z:number){
  const span=(d:number)=>secondX+3.2+Math.max(0,d-branchStart-50)*.13;
  catenary(m,z,trainX-2.34,span(z),trainX-2.34,span(z+18),limitsAt(z));
}

export function createRun(env?:Environment,compact=false) {
  if(env)finishPlatforms(env);
  const root=new T.Group();
  function section(at:number,limit:number) {
    const span=limit-at;
    const all=[...stops.filter(s=>s.z!==noseZ),gambir];
    const local=(at>=joint && at<joint+trackSpan*3)||(at<northJoin && at>=northJoin-trackSpan*3);
    const station=all.find(stop=>stop.z+64>=at && stop.z-183<=at+span);
    const yard=yards.find(s=>at<=s.z+(s===stops[0]?518:302) && at+span>=s.z-429);
    const hall=all.find(s=>s.z+43>=at && s.z-164<=at+span && s.z<0);
    const end=stops[terminus].z+66;
    const junction=at+span>=branchStart-46&&at<branchStart+602;
    const wideIsland=!isNambo&&[stops[21],stops[22]].some(s=>Math.abs(s.z-at)<510);
    const special=switchSites().some(z=>z>=at&&z<at+span)||wideIsland||junction||byCrossing(at+span/2,span/2+20)||at+span>end||isNambo&&Math.abs(at-stops[22].z)<445||yard||hall||station||local||all.some(s=>s.z-200<=at+span&&s.z+97>=at)||at<stops[0].z+652;
    const isPark=yard===gambir;
    const kota=yard===stops[0];
    const ground=at>=joint+5*trackSpan||at<=stops[0].z+345;
    const green=(at>stops[14].z && at<stops[17].z+240)||(at>stops[19].z+315&&!station&&!yard&&(isNambo||Math.sin(at/360)>.05));
    const inner=at<northJoin;
    const slot=Math.abs(Math.round((at-(inner?northJoin:joint))/trackSpan))%14; // 14 × 108 m is a whole number of .63 m sleeper intervals.
    const z0=at;
    const rand=random(392+slot*491+(ground?123:0));
    const m=new Model();
    const middle=z0+span*.5;
    // Match /world at the JPL 14 approach. Ground boxes are relative to
    // rail height and their surface sits half a metre above the centre.
    const bankY=(z:number)=>z<548?-17.5:bukitGrade(z)-locationAt(z).y-.5;
    const gy=middle>0&&middle<1000?bankY(middle):ground?-2.5:middle>-1200?-17.5:-10.7;
    if(!worldMode){
      if(ground&&middle>=1000||at<=stops[0].z+345){
        for(let s=-2;s<=2;s++){
          const gx=6+s*44;
          if(!groundBlocked(currentLine(),middle,gx,22,span*.5,gy+.5))
            m.box(bogorGround,[gx,gy,middle],[44,1,span+.04],0);
        }
      }else if(at>0){
        for(let z=at;z<limit;z+=6){
          const dz=Math.min(6,limit-z);
          const y=bankY(z+dz/2);
          for(let i=-5;i<=5;i++){
            const x=6+i*20;
            const crosses=groundBlocked(false,z+dz/2,x,10.2,dz/2+.4,y+.5);
            if(!crosses)m.box(bogorGround,[x,y,z+dz/2],[20,1,dz+.02],0);
          }
        }
      }else m.box(bogorGround,[6,gy,middle],[220,1,span+.04],0);
    }
    // The last span still sits high over the Matraman approach. Carry
    // the narrow concrete deck right up to the JPL 14 embankment.
    const onRamp=at>=joint+5*trackSpan&&at<joint+6*trackSpan;
    viaduct(m,z0,z0+span,false,ground&&!onRamp,at);
    if(at>=joint+4*trackSpan&&at<joint+6*trackSpan){
      for(let z=z0+12;z<limit;z+=27){
        const center=(trainX+secondX)*.5;
        if(occupiedByOther(false,z,center,1.36,1.24,-15,-3.45))continue;
        m.box(bridge,[center,-9.17,z],[1.86,10.94,2.08],2);
        m.box(bridge,[center,-3.96,z],[8.28,1.26,2.42],2);
      }
    }
    if(at>=joint+6*trackSpan&&at<joint+7*trackSpan){
      for(let z=z0;z<limit;z+=3){
        const [lo,hi]=limitsAt(z+1.5);
        m.box(bridge,[(lo+hi)*.5,-8.13,z+1.5],[hi-lo-.29,12.21,3.05],2);
      }
    }
    const first=kota?Math.max(z0,stops[0].z-179):z0;
    const last=Math.min(z0+span,end);
    track(m,trainX,first,last);
    for(const [low,high] of pairedRanges){
      const a=Math.max(first,low-at+z0),b=Math.min(last,high-at+z0);
      if(b>a)track(m,secondX,a,b,branchPath(String(isNambo)+'/'+at,'Jalur balik',a,b,parallelX,true));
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
          const width=ext<248?81:Math.max(trainX+2.34,limitsAt(world)[1]);
          catenary(m,z,trainX-2.34,width,trainX-2.34,width,limitsAt(world));
          if(width>30&&ext<64)for(const x of [16.38,42.38,55.39]){
            m.box(steel,[x,3.08,z],[.162,8.56,.182]);
          }
        }else if(yard){
          const last=yard.name==='Bogor'?56:yard.name==='Nambo'?38:yard===stops[20]?18:yard===stops[19]?30:yard===stops[18]?28:21;
          const portal=(v:number)=>{
            const [l,r]=limitsAt(v);
            return [Math.max(l,yard===gambir?-5.5:yard===stops[12]?-11.6:yard===stops[18]||yard===stops[20]||yard===stops[23]?-2.33:1.2),Math.min(r,last)] as const;
          };
          catenary(m,z,...portal(world),...portal(world+18),limitsAt(world));
        }else if(world>540&&world<=1170){
          const left=(d:number)=>trainX-airportSpacing(d)-2.34;
          catenary(m,z,left(world),secondX+2.34,left(world+18),undefined,limitsAt(world));
        }else {
          const deck=limitsAt(world);
          const [l,r]=local||wideIsland?deck:station&&z>station.z-167&&z<station.z+63?[-2.13,17.48]:[trainX-2.34,Math.max(trainX+2.34,parallelX(world)+2.34)];
          catenary(m,z,l,r,undefined,undefined,deck);
        }
      }
    }
    for(let z=z0;z<z0+span;z+=9) {
      const world=at+z-z0;
      if(byCrossing(world,13))continue;
      const d=world-stops[0].z;
      // Map-anchored Mangga Dua commercial blocks live in jakartaNorth.ts; avoid generic fill over that corridor.
      const manggaDuaCorridor=d>420&&d<1140;
      if(!kota&&!isPark&&!manggaDuaCorridor&&(!green||rand()<.27))alongLine(m,z,rand,Boolean(station||yard),ground,local?23:yard?13:0,at+z-z0,false,gy);
      if(kota||isPark||yard===stops[19]||yard===stops[12]||yard===stops[18]){
        // Low cover behind retaining walls and the western edge of the park.
        const broad=isPark||kota;
        const edge=isPark?-9:kota?-3.4:yard===stops[12]?-11.94:yard===stops[18]?-4.44:1.04;
        const base=isPark?-10:-1.68;
        m.box(lawn,[edge-36,base,z],[74,.62,9.51],0);
        if(isPark)m.box(paving,[edge-8,base+.36,z],[7,.26,9.31],0);
        for(const x of [edge-1.3,broad?edge-18:edge-6,broad?edge-31:edge-12]){
          if(reserved(currentLine(),world,x,2.4,5))continue;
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
          if(reserved(currentLine(),world,43,6.6,4.5))continue;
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
            if(z-stops[0].z>240)continue;
            const x=Math.max(85,limitsAt(world)[1]+6.5);
            if(reserved(false,world,x,7.5,5.5))continue;
            m.box(bridge,[x,2.77,z],[9.381,9.33,9.04],2);
            m.box(roof,[x,7.52,z],[10.57,.51,9.091],2);
            for(const h of [2,5])m.box(windows,[x-4.72,h,z],[.17,1.928,7.6],2);
            continue;
          }
          const x=side<0?(kota?-7:-14):33;
          if(reserved(false,world,x,2.55,4.6))continue;
          const h=kota?4.3:rand()*2.15;
          m.box(trunk,[x,h-8,z],[.476,16.04,.486],2);
          for(let i=0;i<11;i++)m.plane(foliage[i%foliage.length],[x+rand()*3-1.5,h+rand()*2,z+rand()*3-1.5],[4.71,4.52],[rand()*.39,rand()*3.14,0]);
          if(kota&&!reserved(false,world,-15,4.5,4.6)){
            m.box(facade[Math.floor(rand()*5)],[-15,1.85,z],[8.34,7.3,8.871],2);
            m.box(tiles[0],[-15,5.734,z],[8.737,.663,8.937],2);
          }
        }
      }
      if(ground&&!onRamp&&!yard) for(const s of [-1,1]) {
        if(inFork(world)&&s===(isNambo?-1:1))continue;
        const px=wideIsland||world>=656&&world<=1170?limitsAt(world)[s>0?1:0]+s*.34:7.675+s*(station?10.6:6.3);
        if(reserved(currentLine(),world,px+s*1.3,.6,4.6))continue;
        if(!station) {
          m.box(steel,[px,.221,z],[.065,2.72,.065],2);
          for(const y of [.61,.97,1.29]) m.box(beam,[px,y,z+4.5],[.05,.057,9.03],2);
        }
        if((world<joint||world>jpl14)&&rand()<(green ? .95 : .44)&&!reserved(currentLine(),world,px+s*3.6,2.5,4.7)){
          const h=3.9+rand()*4.15;
          m.box(trunk,[px+s*3.6,h*.5-1.03,z],[.46,h,.46],2);
          for(let j=0;j<10;j++) {
            const material=foliage[Math.floor(rand()*foliage.length)];
            m.plane(material,[px+s*(rand()*3+2.12),h-1+rand()*3.2,z+rand()*3-1.5],
              [3.1+rand()*4,3.3+rand()*3],[rand()-.5,rand()*Math.PI,0]);
          }
        }
      }
    }
    if(at>=stops[8].z&&(slot===2||slot===5)&&!station&&!green&&!local&&!special){
      m.box(bridge,[7.69,9.02,middle],[93,1.52,12]);
      for(const base of [-5,15]){
        const x=reserved(currentLine(),middle,base,2,2.2)?(base<0?-25:32):base;
        if(!reserved(currentLine(),middle,x,2,2.2))m.box(bridge,[x,0,middle],[2.53,17.2,3]);
      }
      for(const s of [-1,1])m.box(steel,[7.69,10.27,middle+s*5.68],[93,1.03,.26]);
    }
    const group=m.finish();
    bend(group,0,false);
    overpasses(group,z0,limit);
    return group;
  }
  const buildPoints=()=>withAlignment(false,()=>{
    const mri=new Model();yardTracks(mri,stops[7]);
    const group=mri.finish();bend(group,0);return group;
  });
  let mriPoints=buildPoints();
  const regional=loopScenery(alongLine);
  let depot=depotScenery();
  const cached=new Map<string,T.Group>();
  const active=new Map<string,T.Group>();
  const previous=new T.Vector3(Infinity,Infinity,Infinity);

  function build(item:Block,tier:number){
    if(!item.stop&&item.id===false&&tier<2){
      const track=tier?landscape(item,tier):section(item.start,item.end);
      const lead=interchangeLeads(item.start===116?55:item.start,item.end===-244?-180:item.end,tier);
      if(lead)track.add(lead);
      return track;
    }
    if(tier)return landscape(item,tier);
    if(item.stop){
      const base=new Model(),details=new Model();
      stationEnd(base,item.stop,details,compact,env);
      const group=base.finish(),life=details.finish();
      bend(group,0,false);bend(life,0,false);
      group.add(life);
      return group;
    }
    return isRegional?regional(item.start,item.end):section(item.start,item.end);
  }
  // The resident set is keyed by physical location. A service or camera
  // change at the same interchange never rebuilds the platforms or tracks.
  // Ultra keeps the full-resolution network resident. Build off-screen
  // sections between frames, without uploading invisible geometry to the GPU.
  if(fullNetwork){
    const pending=allBlocks();
    const bar=document.querySelector<HTMLProgressElement>('#world-load');
    if(bar){bar.max=pending.length;bar.value=0;bar.hidden=false}
    function preload(){
      const until=performance.now()+(adaptive?1.5:5);
      do{
        const item=pending.pop()!,key=item.key+':0';
        if(active.get(item.key)?.userData.tier!==0&&!cached.has(key)){
          cached.set(key,withAlignment(item.id,()=>bakeBlock(()=>build(item,0))));
        }
      }while(pending.length&&performance.now()<until);
      if(bar){bar.value=bar.max-pending.length;bar.hidden=!pending.length}
      if(pending.length)requestAnimationFrame(preload);
    }
    requestAnimationFrame(preload);
  }
  const sharedFocus=new T.Vector3(8,-7,-66);
  let lastRange=0,lastDetail=0;
  let revision=alignmentRevision;
  function update(z:number,camera=locationAt(z),range=1100,pixels=900){
    if(revision!==alignmentRevision){
      const dirty=new Set<string>();
      for(const [key,changed] of trackRevisions){
        if(changed<=revision)continue;
        dirty.add(branches.get(key)?.owner??key);
        if(!key.startsWith('lane:')){
          const [id,value]=key.split('/'),at=Number(value);
          for(const block of allBlocks())if(String(block.id)===id&&block.start<=at+110&&block.end>=at-2)dirty.add(block.key);
          for(const {owner,curve} of branches.values())if(String(curve.bind!.line)===id&&curve.bind!.start<=at+110&&curve.bind!.end>=at-2)dirty.add(owner);
        }
      }
      // The service curves inherit their turnout positions from the main lines.
      const affectsYard=(line:string,from:number,to:number)=>[...dirty].some(key=>{
        const [id,z]=key.split('/');
        return id===line&&Number(z)+110>=from&&Number(z)<=to;
      });
      const editedYard=[...dirty].some(key=>key.startsWith('lane:workshop:'));
      if(bukit&&(editedYard||affectsYard('cikarang',35790,36780))){
        unregisterContainer(bukit);bukit.removeFromParent();releaseInstances(bukit);bukit=undefined;
      }
      if(north&&(editedYard||affectsYard('cikarang',49900,51900)||affectsYard('priuk',2000,3700)||affectsYard('false',-9600,-8600))){
        unregisterContainer(north);north.removeFromParent();releaseInstances(north);north=undefined;
      }
      if(dirty.has('depot')){
        unregisterContainer(yard);releaseInstances(yard);yard.clear();depot=depotScenery();
      }
      if(dirty.has('false/B09')){
        unregisterContainer(mriPoints);mriPoints.removeFromParent();releaseInstances(mriPoints);mriPoints=buildPoints();
      }
      for(const key of dirty){
        const node=active.get(key);
        if(node)detach(key,node);
        const stale=cached.get(key+':0');
        if(stale){releaseInstances(stale);cached.delete(key+':0')}
      }
      revision=alignmentRevision;
      lastRange=-Infinity;
    }
    // Keep a 55 cm detail until it projects to less than one pixel.
    const detail=adaptive&&!worldMode?T.MathUtils.clamp(pixels*.55,370,range+130):0;
    const atHub=insideInterchange(camera);
    // A deck change shifts the eye ~180 m between opposite train ends.
    // Keep one residency centre for both platforms on compact devices.
    const origin=compact&&!worldMode&&camera.distanceToSquared(sharedFocus)<125**2?sharedFocus:camera;
    if(Math.abs(lastDetail-detail)<16&&previous.distanceToSquared(origin)<12**2&&Math.abs(range-lastRange)<48&&atHub===insideInterchange(previous))return;
    lastRange=range;lastDetail=detail;
    previous.copy(origin);
    const keep=new Set<string>();
    const tiers=[0,0,0,0];
    const lines=new Set<string>();
    let depotAt:number|undefined;
    visibleBlocks(origin,(item,level,d)=>{
      if(worldMode){
        if(d>range+180)return;
        level=0;
      }else if(fullNetwork&&d>range+130)return;
      if(item.stop?.code==='B09'&&atHub)return; // rigid interchange
      const prev=active.get(item.key);
      const old=prev?.userData.tier;
      if(detail){
        const pad=old===0?32:0;
        if(d>detail+pad)level=d>Math.max(820,detail*1.6)+(old===1?36:0)?2:1;
      }else if(!worldMode&&old!==undefined&&old<level&&d<radii[old as number]+26)level=old;
      if(!worldMode&&!item.stop&&level===3&&(item.center.length()>15600||Math.floor(item.start/108)%3!==0))return;
      if(item.id==='cikarang'&&d<570&&Math.abs(item.start-32464)<500)depotAt=item.start;
      keep.add(item.key);tiers[level]++;
      if(level===0)lines.add(String(item.id));
      // Keep the data resident across camera changes. Stop traversing a
      // distant block beyond the horizon and the streaming margin.
      const visible=d<range+180;
      if(prev&&old===level){prev.visible=visible;return}
      if(prev)detach(item.key,prev);
      const key=item.key+':'+level;
      const node=cached.get(key)??withAlignment(item.id,()=>level?build(item,level):bakeBlock(()=>build(item,0)));
      cached.delete(key);
      if(!level)packPaint(node);
      node.name=(item.stop?.name??'Track')+' · '+item.key;
      node.userData.tier=level;
      node.userData.line=item.id;
      node.userData.physical=item.key;
      node.visible=visible;
      node.updateMatrixWorld(true);
      if(!level)applyOverridesToContainer(node,item.key);
      node.matrixWorldAutoUpdate=false;
      active.set(item.key,node);
      root.add(node);
    });
    for(const [key,node] of active)if(!keep.has(key))detach(key,node);
    if(depotAt!==undefined){
      if(!yard.children.length){
        withAlignment('cikarang',()=>depot(yard,depotAt!));
        applyOverridesToContainer(yard,'depot');
      }
      if(!yard.parent)root.add(yard);
    }else if(yard.parent)root.remove(yard);
    const bukitDistSq=worldMode
      ?(camera.x-bukitCenter.x)**2+(camera.z-bukitCenter.z)**2
      :camera.distanceToSquared(bukitCenter);
    if(bukitDistSq<(worldMode?1450:compact?580:910)**2){
      if(!bukit){
        bukit=bukitDuri(occupied,shopBoards);
        applyOverridesToContainer(bukit,'bukitDuri');
      }
      if(!bukit.parent)root.add(bukit);
    }else if(bukit?.parent)root.remove(bukit);
    const northDistSq=(camera.x-jakartaNorthCenter.x)**2+(camera.z-jakartaNorthCenter.y)**2;
    if(northDistSq<(worldMode?2200:compact?1150:1650)**2){
      if(!north){
        north=jakartaNorth();
        applyOverridesToContainer(north,'jakartaNorth');
      }
      if(!north.parent)root.add(north);
    }else if(north?.parent)root.remove(north);
    if(camera.distanceToSquared(mriPoints.position)<(worldMode?1200:530)**2){
      if(!mriPoints.parent){
        applyOverridesToContainer(mriPoints,'mriPoints');
        root.add(mriPoints);
      }
    }else if(mriPoints.parent)root.remove(mriPoints);
    root.userData={staticScenery:true,tiers,lines:[...lines],resident:active.size,cached:cached.size};
  }
  const bukitCenter=withAlignment(false,()=>locationAt((bukitStart+bukitEnd)/2));
  let bukit:T.Group|undefined;
  let north:T.Group|undefined;
  const yard=new T.Group();
  function detach(key:string,node:T.Group){
    unregisterContainer(node);
    root.remove(node);active.delete(key);
    if(node.userData.tier>0){releaseInstances(node);return}
    cached.set(key+':0',node);
    while(!fullNetwork&&cached.size>(worldMode?72:compact?8:16)){
      const [key,old]=cached.entries().next().value!;
      releaseInstances(old);cached.delete(key);
    }
  }
  return {root,update};
}

import {itinerary,trainX,trainLength,gambir,withAlignment,type LineChoice,type Stop} from './line';
import {branchStart,ease,layout,loopSection,parallelX,returnJoin,mirrorZ,platforms,jatiRoutes} from './layout';
import {running} from './railBranches';
import {serviceYards,serviceX} from './serviceYards';

export type Road={line:LineChoice;key:string;name:string;dir:number;z:number;a:number;b:number;label:string;offset:(z:number)=>number};
export const roads:Road[]=[];
type Mode='auto'|'main'|'branch';
const settings=new Map<string,Mode>();
export let revision=0;
export const mode=(r:Road)=>settings.get(r.key)??'auto';
export function setRoad(r:Road,value:Mode){settings.set(r.key,value);revision++}
export const trunk=(line:LineChoice,z:number)=>line===true&&z<branchStart?false:line;
export type Occupant={line:LineChoice;front:number;dir:number;length?:number};
export function physical(line:LineChoice,z:number,dir:number){
  return line==='cikarang'&&z>=returnJoin?{z:mirrorZ(z),dir:-dir}:{z,dir};
}
// Clip each end separately: a consist can straddle the loop handoff.
export function spansRoad(r:Road,t:Occupant,margin=0){
  const nose=t.front+t.dir*margin,tail=t.front-t.dir*(t.length??trainLength);
  const lo=Math.min(nose,tail),hi=Math.max(nose,tail);
  if(r===citayam)return typeof t.line==='boolean'&&t.dir>0&&lo<=branchStart&&hi>=branchStart;
  if(trunk(t.line,r.z)!==r.line)return false;
  if(r.line!=='cikarang')return r.dir===t.dir&&lo<=r.b&&hi>=r.a;
  if(r.dir===t.dir)return lo<=r.b&&Math.min(hi,returnJoin)>=r.a;
  return hi>=returnJoin&&mirrorZ(hi)<=r.b&&mirrorZ(Math.max(lo,returnJoin))>=r.a;
}
export function isRoadLocked(r:Road,trains:readonly Occupant[],player?:Occupant){
  return !!player&&spansRoad(r,player,30)||trains.some(t=>spansRoad(r,t,30));
}
function add(line:LineChoice,s:Stop,dir:number,a:number,b:number,label:string,offset:(z:number)=>number){
  roads.push({line,key:line+'/'+s.code+'/'+dir,name:s.name,dir,z:s.z,a:s.z+a,b:s.z+b,label,offset});
}
const bogor=itinerary(false);
// Terminal road 9 ends at a buffer, not a second through junction.
const kota=bogor[0],bay=layout(kota).rails[2];
add(false,kota,-1,-179,190,'Jakarta Kota · cabang '+bay,z=>{
  const t=z-kota.z,x=bay+3*ease(t,82,240);
  return x+(withAlignment(false,()=>parallelX(z))-x)*ease(t,59,190);
});
export const citayam:Road={line:false,key:'fork:citayam',name:'Citayam',dir:1,z:branchStart,a:branchStart,b:branchStart+360,label:'Nambo',offset:()=>trainX};
export const terminalRoad=(r:Road)=>r.name==='Jakarta Kota';
export const works:Road={line:'cikarang',key:'service:Balai Yasa',name:'Balai Yasa Manggarai',dir:-1,a:35790,b:36780,z:36285,label:'Balai Yasa',offset:()=>trainX};
export const dipoJakk:Road={line:'priuk',key:'service:Dipo Kereta Jakarta Kota',name:'Dipo Kereta Jakarta Kota',dir:1,a:2380,b:3270,z:2825,label:'Dipo JAKK',offset:()=>trainX};
export const gudang:Road={line:'cikarang',key:'service:Jakarta Gudang',name:'Jakarta Gudang',dir:-1,a:50280,b:51110,z:50695,label:'Jakarta Gudang',offset:()=>trainX};
export const yardRoads=[works,dipoJakk,gudang];
for(const site of serviceYards){
  const {a,b,name}=site;
  roads.push({line:'cikarang',key:'service:'+name,name,z:(a+b)/2,dir:1,a,b,label:name+' 0',offset:z=>serviceX(site,z)});
}
for(const dir of [1,-1]){
  const base=trainX+(dir<0?4.25:0);
  add(false,bogor[7],dir,-368-bogor[7].z,240-bogor[7].z,'Manggarai · '+(dir>0?'12':'9'),z=>base-dir*11.1*ease(z,-368,-171)*(1-ease(z,69,240)));
  for(const s of [gambir,bogor[12],bogor[18],bogor[19]]){
    const pair=s===gambir||s===bogor[12];
    if(!pair&&dir<0){
      if(s===bogor[19])add(false,s,dir,-337,228,'Depok · cabang ',z=>{
        const x=withAlignment(false,()=>parallelX(z));return x+(trainX+12.95-x)*ease(z-s.z,-337,-170)*(1-ease(z-s.z,74,228));
      });
      continue;
    }
    const a=pair?-281:s===bogor[18]?-305:-308,b=pair?185:s===bogor[18]?209:212;
    add(false,s,dir,a,b,s.name+' · cabang ',z=>{
      const d=z-s.z,t=d< -170?d-a:d>74?b-d:Infinity,n=d< -170?-170-a:b-74;
      const f=Math.min(1,(t-21)/(n-21)),u=t/21;
      return base+(pair?-dir:1)*(t<=21?1.07*(.35*u+.65*u*u):1.07+7.63*f*(2-f));
    });
  }
}
for(const line of ['cikarang','rangkas','tangerang','priuk'] as const){
  const list=itinerary(line);
  list.forEach((s,i)=>{
    if(!i||i===list.length-1||line==='cikarang'&&s.z>=returnJoin)return;
    const {rails}=layout(s);
    for(const dir of [1,-1]){
      const side=dir>0?'runningRight':'runningLeft';
      const offset=(z:number)=>{const p=loopSection(z,line);return p[side][0]??(dir>0?trainX:p.other)};
      const main=(z:number)=>dir>0?trainX:loopSection(z,line).other;
      const x=offset(s.z);
      if(rails.length<=2||Math.abs(x-main(s.z))<4||[s.z-379,s.z+269].some(z=>Math.abs(offset(z)-main(z))>.01))continue;
      const j=rails.findIndex(v=>Math.abs(v-x)<.01);
      if(j<0||!platforms(s).some(p=>Math.abs(p.x-x)<4.5))continue;
      add(line,s,dir,-379,269,side+' 0',offset);
    }
  });
}
export function inboundX(d:number){
  const x=jatiRoutes(d).inbound;
  return x+(18.5-x)*(1-ease(d,5,153));
}
export function roadX(r:Road,z:number,reverse=false){
  if(reverse&&r.name==='Jatinegara'&&z>r.z+5)return inboundX(z-r.z);
  const fallback=r.offset(z);
  for(const p of running.get(r.line)?.values()??[])if(z>=p.a&&z<=p.b&&p.name.startsWith(r.label)){
    if(r.label.endsWith('cabang ')&&Math.abs(p.at(z)-fallback)>3.1)continue;
    return p.at(z);
  }
  return fallback;
}
export function manual(line:LineChoice,z:number,dir:number){
  if(!settings.size)return;
  ({z,dir}=physical(line,z,dir));
  const yard=yardRoads.find(r=>line===r.line&&dir===r.dir&&z>=r.a&&z<=r.b&&mode(r)==='branch');
  if(yard)return yard;
  return roads.find(r=>r.line===trunk(line,z)&&r.dir===dir&&z>=r.a&&z<=r.b&&mode(r)==='branch');
}
roads.push(...yardRoads);

import {itinerary,trainX,gambir,withAlignment,type LineChoice,type Stop} from './line';
import {branchStart,ease,layout,loopSection,parallelX,returnJoin} from './layout';
import {running} from './railBranches';

export type Road={line:LineChoice;key:string;name:string;dir:number;z:number;a:number;b:number;label:string;offset:(z:number)=>number};
export const roads:Road[]=[];
type Mode='auto'|'main'|'branch';
const settings=new Map<string,Mode>();
export let revision=0;
export const mode=(r:Road)=>settings.get(r.key)??'auto';
export function setRoad(r:Road,value:Mode){settings.set(r.key,value);revision++}
export const trunk=(line:LineChoice,z:number)=>line===true&&z<branchStart?false:line;
function add(line:LineChoice,s:Stop,dir:number,a:number,b:number,label:string,offset:(z:number)=>number){
  roads.push({line,key:line+'/'+s.code+'/'+dir,name:s.name,dir,z:s.z,a:s.z+a,b:s.z+b,label,offset});
}
const bogor=itinerary(false);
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
    if(!i||i===list.length-1||line==='cikarang'&&(s.z>=returnJoin||i===11||i===5))return;
    const {rails}=layout(s);
    for(const dir of [1,-1]){
      const side=dir>0?'runningRight':'runningLeft';
      const offset=(z:number)=>{const p=loopSection(z,line);return p[side][0]??(dir>0?trainX:p.other)};
      const main=(z:number)=>dir>0?trainX:loopSection(z,line).other;
      const x=offset(s.z);
      if(rails.length<=2||Math.abs(x-main(s.z))<4||[s.z-379,s.z+269].some(z=>Math.abs(offset(z)-main(z))>.01))continue;
      const j=rails.findIndex(v=>Math.abs(v-x)<.01);
      if(j<0||![rails[j-1],rails[j+1]].some(v=>Math.abs(v-x)>7))continue;
      add(line,s,dir,-379,269,side+' 0',offset);
    }
  });
}
export function roadX(r:Road,z:number){
  const fallback=r.offset(z);
  for(const p of running.get(r.line)?.values()??[])if(z>=p.a&&z<=p.b&&p.name.startsWith(r.label)){
    if(r.label.endsWith('cabang ')&&Math.abs(p.at(z)-fallback)>3.1)continue;
    return p.at(z);
  }
  return fallback;
}
export function manual(line:LineChoice,z:number,dir:number){
  if(!settings.size)return;
  return roads.find(r=>r.line===trunk(line,z)&&r.dir===dir&&z>=r.a&&z<=r.b&&mode(r)==='branch');
}

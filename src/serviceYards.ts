import {trainX} from './line';
import {ease} from './layout';

// Through leads use absolute chainage so an unloaded yard still has a route.
export const serviceYards=[
  {name:'Depo Cipinang',a:32089,b:32839,side:-1},
  {name:'Jakarta Gudang',a:50230,b:50840,side:-1},
  {name:'Dipo Kereta Jakarta Kota',a:50858,b:51320,side:-1},
];
export function serviceX(site:typeof serviceYards[number],z:number,i=0){
  if(site.name==='Depo Cipinang')return trainX-10*ease(z,site.a,site.a+146)*(1-ease(z,site.b-146,site.b));
  const d=148+i*24;
  return trainX+site.side*(13+i*5.5)*ease(z,site.a+i*18,site.a+d)*(1-ease(z,site.b-d,site.b-i*18));
}
export function cipinangX(z:number,center:number,side:number,i:number){
  const d=(z-center)*side;
  let x=8.5*ease(d,-375,-234);
  for(let j=0;j<=i;j++)x+=(j===0?6:5.25)*ease(d,-375+j*18,-234+j*25);
  return trainX+(side>0?4.25:0)+side*x;
}

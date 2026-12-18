import {occupiedByOther} from './clearance';
import * as T from 'three';
import { Model, paint } from './model';
import { trainPose, pose } from './geometry';
import { limitsAt } from './track';
import { currentLine, stops, gambir, trainX, southJoin } from './line';
import { platformSide, parallelX } from './layout';
import { carLights } from './series205';
import type { Driving } from './driving';

const housing=paint(0x475664,.48,.37);
const diffuser=new T.MeshStandardMaterial({color:0xfff6df,emissive:0xffba69});
const first=southJoin+9;
function anchor(world:number) {
  const i=Math.round((world-first)/18);
  const side=i%2?1:-1;
  const x=limitsAt(world)[side>0?1:0];
  return {side,x};
}

import {lampOverride} from './overrides';
const lampId=(z:number)=>'lamp/'+currentLine()+'/'+Math.round((z-first)/18);
export function waysideLamp(m:Model,z:number,world:number){
  if([gambir,...stops].some(s=>world>s.z-172&&world<s.z+68))return;
  const {x,side}=anchor(world),tip=x-side*.63;
  if(occupiedByOther(currentLine(),world,x,.7,.5,-1,4.8))return;
  m.mark('Lampu',lampId(world));
  m.cylinder(housing,[x,1.74,z],.094,5.5,undefined,0);
  m.beam(housing,[x,4.45,z],[tip,4.72,z],.067,.076,0);
  m.box(housing,[tip,4.714,z],[.83,.109,.33],0);
  m.box(diffuser,[tip,4.649,z],[.721,.091,.297],0);
  m.mark();
}

// One pool serves every station and every stretch of open line. Fade out
// before recycling a light at the opposite end of the visible section.
export function nightLighting(scene:T.Scene,compact:boolean){
  const group=new T.Group();
  const head=new T.SpotLight(0xffedd1,0,117,.235,.72,1.61);
  const desk=new T.PointLight(0xffe5b6,0,1.83,1.65);
  const count=compact?3:5;
  const pool=Array.from({length:count},()=>new T.PointLight(0xffc57e,0,18,1.64));
  group.add(head,head.target,desk,...pool);
  scene.add(group);
  return (solar:number,run:Driving|undefined,focus:number,parked:number)=>{
    const amount=1-T.MathUtils.smoothstep(solar,-.08,.12);
    carLights(amount);
    diffuser.emissiveIntensity=amount*11;
    group.visible=amount>.001;
    if(!group.visible)return;
    const dir=run?.direction??1;
    const frame=trainPose(run?.position??parked,dir);
    head.position.set(0,.986,.54).applyMatrix4(frame);
    head.target.position.set(0,-1.22,44).applyMatrix4(frame);
    head.intensity=amount*2430;
    desk.position.set(.32,2.32,-.76).applyMatrix4(frame);
    desk.intensity=run&&!run.outside?amount*.57:0;
    const center=Math.round((focus-first)/18);
    const stations=[gambir,...stops];
    pool.forEach((light,i)=>{
      const z=first+(center+i-Math.floor(count/2))*18;
      const stop=stations.find(s=>z>s.z-172&&z<s.z+68);
      const {side,x}=anchor(z);
      const dx=stop?(dir>0?trainX:parallelX(z))+platformSide(stop,dir)*dir*3.14:x-side*.63;
      light.position.set(dx-trainX,stop?3.37:4.48,0).applyMatrix4(pose(z));
      const moved=!stop&&lampOverride(lampId(z));
      if(moved)light.position.fromArray(moved.pos);
      light.color.setHex(stop?0xe2f0ff:0xffc179);
      light.intensity=moved&&moved.hidden?0:(stop?59:48)*amount*(1-T.MathUtils.smoothstep(Math.abs(z-focus),9*count-18,9*count));
    });
  };
}

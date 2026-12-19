import {wooded,roadSpace} from './roads';
import * as T from 'three';
import {occupiedByOther,reserved} from './clearance';
import {type Block} from './spatial';
import {linePoint} from './geometry';
import {trainX,isRegional,openCountry,stops} from './line';
import {platforms,parallelX,loopSection} from './layout';
import {random} from './model';
import {railHead,trackFinish} from './track';

const box=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
const basis=new T.Matrix4(),matrix=new T.Matrix4();
const pos=new T.Vector3(),delta=new T.Vector3(),end=new T.Vector3();

// One instanced draw per section, shared geometry and per-instance tint.
// Each level uses the same points as the sleepers of the detailed line.
export function landscape(block:Block,tier:number){
  const {id,stop,start}=block;
  const data:number[]=[],colors:number[]=[];
  function at(z:number){
    linePoint(id,z,pos);
    linePoint(id,z+1,delta).sub(linePoint(id,z-1,end)).normalize();
    basis.makeRotationY(Math.atan2(delta.x,delta.z)).setPosition(pos);
  }
  function part(tint:number,x:number,y:number,w:number,h:number,length:number,z=0){
    matrix.makeScale(w,h,length).setPosition(x-trainX,y,z).premultiply(basis);
    matrix.toArray(data,data.length);colors.push(tint);
  }
  // Retain the running surface even when only a distant silhouette is drawn.
  function distantTrack(x:number,length:number){
    part(0x504849,x,-.966,3.91,.192,length);
    if(tier===1)for(const side of [-1,1]){
      part(trackFinish.steel.color.getHex(),x+side*railHead.offset,railHead.y,railHead.width,railHead.height,length);
    }
  }
  const middle=(block.start+block.end)/2;
  const rand=random(Math.round(start*41));
  const urban=block.center.length()<15600;
  if(stop){
    const mri=stop.code==='B09';
    const bays=mri?[0,15.35]:platforms(stop).map(p=>p.x);
    if(mri&&tier<3){
      // Keep both levels and the 360 m gap between the viaduct joints
      // visible when the full shared precinct drops out at altitude.
      at(-64);
      part(0x8d8c86,7.675,-1.78,32,1.33,360);
      for(const x of [-5.55,5.55,9.8,20.9])distantTrack(x,360);
      part(0xadaba1,3,-6.27,56,1.25,169);
      for(const x of [-13.9,-.5,12.85])part(0x948e7f,x,-14.65,5.36,1.3,224);
      for(const x of [-13.9,-.5,12.85])for(let z=-96;z<=97;z+=24)part(0xb9b6a9,x,-7.42,1.11,13.16,1.07,z);
    }
    at(middle);
    for(const x of bays){
      if(tier<3)part(0x98928b,x,-.67,5.35,1.3,223);
      part(stop.color,x,5.91,7.45,.45,204);
      if(tier===1)for(let z=-96;z<101;z+=12){
        at(middle+z);
        part(0x867e74,x,2.8,.42,5.8,.42,0);
        part(0xdab652,x+2.17,.03,.38,.05,12,0);
      }
      at(middle);
    }
    if(mri||bays.length>2||stop.code==='C11'){
      part(0x888788,10,8,Math.max(32,bays.length*10),5,mri?142:52);
      part(0xc1c3bc,10,11,Math.max(34,bays.length*10+2),1,mri?146:54);
    }
    // Recognisable distant landmarks survive after individual shops cull.
    if(stop.code==='B06'){
      part(0xc5bbb0,-415,0,88,24,88);
      part(0xdbd3c6,-415,61,15,108,15);
      part(0xedb045,-415,120,9,13,9);
    }
    if(stop.code==='TP04'&&!reserved(id,middle,201,118,105))part(0xcecbbe,201,28,235,54,209);
    if(stop.code==='C11')for(const x of [-135,-202,151,220]){
      if(reserved(id,middle,x,23,27.5))continue;
      const height=120+rand()*115;
      part(0x547085,x,height/2,45,height,54);
      part(0xb6b4af,x,height,46,4,55);
    }
  }else if(tier<3){
    const step=tier===1?12:32;
    for(let a=start;a<block.end;a+=step){
      const b=Math.min(block.end,a+step),z=(a+b)*.5;
      at(z);
      const other=parallelX(z);
      const section=isRegional?loopSection(z):null;
      const xs=section?[...section.rightTracks,trainX,other,...section.leftTracks]:[trainX,other];
      const left=Math.min(...xs),right=Math.max(...xs);
      part(0x7d786e,(left+right)/2,-2.15,right-left+5.4,2,b-a+.6);
      for(const x of xs)distantTrack(x,b-a+.1);
      if(tier===1&&(a-start)%36===0){
        const okL=!occupiedByOther(id,z,left-2.41,1.45,1.45,-1.2,7.8);
        const okR=!occupiedByOther(id,z,right+2.41,1.45,1.45,-1.2,7.8);
        if(okL&&okR&&!occupiedByOther(id,z,(left+right)/2,(right-left)/2+2.4,.7,7.5,8.4)){
          part(0x635f59,left-2.41,3.5,.21,9.23,.21);
          part(0x635f59,right+2.41,3.5,.21,9.23,.21);
          part(0x5c5c55,(left+right)/2,8.03,right-left+5,.22,.26);
        }
      }
    }
  }
  if(!stop){
    const rural=openCountry(middle)||!urban&&Math.cos(middle/450)>.48;
    if(tier<3){
      for(let z=start+6;z<block.end;z+=tier===1?13:27){
        at(z);
        for(const side of [-1,1]){
          const gate=stops.some(s=>Math.abs(z-s.z+50)<244);
          const x=trainX+side*((gate?62:26)+rand()*17);
          if(id===false&&side>0&&z>=327&&z<800||roadSpace(id,z,x,9)||reserved(id,z,x,7))continue;
          if(wooded(z,side)||rural||rand()<.31){
            part(0x676349,x,1,.55,6,.55);
            part(0x5e773f,x,4.2,5+rand()*3,5.7,6.8);
          }else{
            const h=4+rand()*(urban?21:8);
            part(rand()<.5?0xb8a999:0xa29a8c,x,h/2-2,11,h,11.8);
            part(0x974d32,x,h-1.87,12,.53,12.7);
            if(tier===1)for(let y=1;y<h-3;y+=3.6)part(0x3e5059,x-side*5.55,y,.12,1.12,9.7);
          }
        }
      }
    }
    if(urban&&rand()>.32){
      at(middle);
      const h=32+rand()*77;
      const x=rand()>.5?-114:147;
      if(!reserved(id,middle,x,23))part(0x81939c,x,h/2-3,25+rand()*11,h,34);
    }
  }
  const obj=new T.InstancedMesh(box,paint,colors.length);
  obj.instanceMatrix.array.set(data);
  const color=new T.Color();
  colors.forEach((c,i)=>obj.setColorAt(i,color.setHex(c)));
  obj.computeBoundingSphere();
  const root=new T.Group();
  if(colors.length)root.add(obj);
  return root;
}

import * as T from 'three';
import {canvasTexture,disposeTextureSafe} from './model';
import {skin} from './stockParts';
import type {Service} from './intercity';

// The two outward-facing planes of every passenger coach in one rake
// share a texture. Move its UV window with the simulation clock, without
// repainting or uploading the LED strip on every animation frame.
const windowWidth=768, height=80;
function led(title:string,route:string){
  const text=route?title+'   '+route+'   •   ':title;
  const pitch=40;
  const width=route?text.length*pitch:windowWidth;
  const map=canvasTexture(width,height,c=>{
    c.fillStyle='#100e12';c.fillRect(0,0,width,height);
    c.fillStyle='#ff6837';
    c.font='bold 64px Consolas, monospace';
    c.textAlign='center';c.textBaseline='middle';
    c.shadowColor='#ff481b';c.shadowBlur=6;
    for(let i=0;i<text.length;i++){
      c.fillText(text[i],(width-text.length*pitch)/2+pitch*(i+.5),height/2+3,pitch-1);
    }
    c.shadowBlur=0;c.fillStyle='rgba(18,8,12,.56)';
    for(let x=0;x<width;x+=4)c.fillRect(x,0,1,height);
    for(let y=0;y<height;y+=4)c.fillRect(0,y,width,1);
  });
  map.wrapS=T.RepeatWrapping;
  map.repeat.x=windowWidth/width;
  return new T.MeshBasicMaterial({map,toneMapped:false});
}

function board(title:string,route:string){
  return skin(canvasTexture(1024,192,c=>{
    c.fillStyle='#eef0e9';c.fillRect(0,0,1024,192);
    c.strokeStyle='#212e49';c.lineWidth=6;
    c.strokeRect(6,6,1012,180);
    c.textAlign='center';c.fillStyle='#142342';
    c.font='bold 78px Bahnschrift, Arial';
    c.fillText(title,512,route?84:122,944);
    if(route){
      c.fillStyle='#ed6c24';c.fillRect(42,98,940,5);
      c.fillStyle='#1b2534';c.font='bold 62px Bahnschrift, Arial';
      c.fillText(route,512,163,944);
    }
    for(const x of [23,1001])for(const y of [23,169]){
      c.beginPath();c.arc(x,y,6,0,2*Math.PI);c.fillStyle='#848589';c.fill();
    }
  }));
}

export const idleLed=led('TIDAK BERDINAS','');
export const idleBoard=board('TIDAK BERDINAS','');
idleLed.name=idleBoard.name='TIDAK BERDINAS';
const assigned=new WeakMap<T.Group,typeof idleLed|typeof idleBoard>();

export function updateBoards(model:T.Group,t:Service,clock:number){
  let material=assigned.get(model);
  if(model.userData.service!==t.id){
    const title=t.end.toUpperCase()+' ('+t.id+')';
    const route=t.relation?.toUpperCase()??'';
    const ng=t.stock==='NGSS2';
    const previous=material??(ng?idleLed:idleBoard);
    const next=ng?led(title,route):board(title,route);
    next.name=title+' '+route;
    model.traverse(o=>{
      if(o instanceof T.Mesh&&o.material===previous)o.material=next;
    });
    if(material){disposeTextureSafe(material.map);material.dispose()}
    assigned.set(model,next);
    model.userData.service=t.id;
    material=next;
  }
  if(material instanceof T.MeshBasicMaterial&&material.map&&material.map.repeat.x<1){
    const map=material.map;
    // Five characters per simulated second, right to left on both sides.
    map.offset.x=(clock*200*map.repeat.x/windowWidth)%1;
  }
}

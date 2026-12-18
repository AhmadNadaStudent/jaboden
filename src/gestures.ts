import * as T from 'three';

// The stick owns one pointer. Other fingers remain available for looking
// round the platform and zooming, even while the player keeps walking.
export function analogStick(base:HTMLElement){
  const knob=base.querySelector<HTMLElement>('span')!;
  const axis=new T.Vector2();
  let id:number|undefined;
  function move(e:PointerEvent){
    if(id!==e.pointerId)return;
    const r=base.getBoundingClientRect(),radius=r.width*.33;
    axis.set(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2).divideScalar(radius).clampLength(0,1);
    knob.style.transform='translate('+axis.x*radius+'px,'+axis.y*radius+'px)';
    const value=axis.length();
    if(value<.09)axis.set(0,0);
    else axis.setLength((value-.09)/.91);
  }
  function reset(){
    id=undefined;
    axis.set(0,0);
    knob.style.transform='';
  }
  base.onpointerdown=e=>{
    if(id!==undefined)return;
    e.preventDefault();
    id=e.pointerId;
    base.setPointerCapture(id);
    move(e);
  };
  base.onpointermove=move;
  base.onlostpointercapture=base.onpointerup=base.onpointercancel=e=>{
    if(e.pointerId===id)reset();
  };
  return {axis,reset};
}

export function cameraGestures(view:HTMLElement,active:()=>boolean,drag:(event:PointerEvent)=>boolean,
  look:(dx:number,dy:number)=>void,zoom:(factor:number)=>void) {
  const fingers=new Map<number,T.Vector2>();
  const separation=()=>{
    const [a,b]=fingers.values();
    return a&&b?a.distanceTo(b):0;
  };
  view.onpointerdown=e=>{
    if(!active()||!drag(e)||e.button!==0||fingers.size>=2)return;
    fingers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY));
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove=e=>{
    const point=fingers.get(e.pointerId);
    if(!point||!active())return;
    const length=separation();
    if(fingers.size===1){
      const scale=e.pointerType==='touch'?2.35:1;
      look((e.clientX-point.x)*scale,(e.clientY-point.y)*scale);
    }
    point.set(e.clientX,e.clientY);
    if(length>8&&separation()>8)zoom(separation()/length);
  };
  view.onlostpointercapture=view.onpointerup=view.onpointercancel=e=>{fingers.delete(e.pointerId)};
  view.addEventListener('wheel',e=>{
    if(!active())return;
    e.preventDefault();
    zoom(Math.exp(-T.MathUtils.clamp(e.deltaY*(e.deltaMode?16:1),-250,250)*.0018));
  },{passive:false});
  return ()=>fingers.clear();
}

const orbitTarget=new T.Vector3();
export function orbit(camera:T.PerspectiveCamera,axes:T.Matrix4,rear:boolean,yaw:number,pitch:number){
  const end=rear?-1:1;
  const angle=yaw-.36;
  const radius=camera.aspect<.85?8.9:7.1;
  const dist=radius*Math.cos(pitch);
  const x=Math.sin(angle)*dist*end,z=(Math.cos(angle)*dist-1.15)*end;
  // Lift over the roof as the eye passes the centreline behind the cab.
  const lift=z*end<0?1-T.MathUtils.smoothstep(Math.abs(x),1.5,3.6):0;
  const height=Math.max(.38+3.71*lift,1.37-radius*Math.sin(pitch));
  camera.position.set(x,height,z).applyMatrix4(axes);
  camera.lookAt(orbitTarget.set(0,1.3,-1.15*end).applyMatrix4(axes));
}

import * as T from 'three';
import './world.css';
import {cameraGestures} from './gestures';
import {createAtlas,loadTerrain} from './atlas';
import {aerialMap} from './aerialMap';
import {azimuth,linePoint,locationAt} from './geometry';
import {branchStart} from './layout';
import {corridor,networkLines} from './network';
import {currentLine,selectLine,stops,lineName,type LineChoice} from './line';
import {approaching,clockLabel} from './operations';
import {intercityFleet} from './intercityModel';
import {serviceBoard} from './series205';
import {crossingScene} from './crossingScene';
import {nightLighting} from './night';
import {stationFilm,sunDir,updateDaylight} from './optics';
import {lightWindows,bogorGround,type createRun} from './route';
import {loopGround} from './loopScene';
import {westGround} from './westScenery';
import type {createStation} from './station';

type Setup=Pick<ReturnType<typeof createStation>,'scene'|'sun'|'hemi'|'train'|'place'|'showManggarai'>&{
  renderer:T.WebGLRenderer;camera:T.PerspectiveCamera;line:ReturnType<typeof createRun>;
  initial:LineChoice;index:number;time:number;mobile:boolean;
};
const zero=new T.Vector2();
const worldAxes=(v:T.Vector2)=>v.rotateAround(zero,azimuth);
function closest(p:T.Vector2,preferred:LineChoice,last:number){
  let best=Infinity,id=preferred,z=last;
  for(const route of networkLines){
    const v=route.vertices;
    for(let i=1;i<v.length;i++){
      const a=v[i-1],b=v[i],dx=b.x-a.x,dy=b.y-a.y;
      const t=T.MathUtils.clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
      // Hysteresis prevents alternating between coincident tracks at hubs.
      const d=(p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2+
        (route.id===preferred?(Math.abs(a.z-last)<1600?0:36):144);
      if(d<best){best=d;id=route.id;z=a.z+t*(b.z-a.z)}
    }
  }
  return {id,z};
}

// A shared low-detail railway remains in view when the camera crosses
// corridors. The detailed scene replaces the nearby part of this mesh.
function distantRails(){
  const root=new T.Group();
  const spans:{id:LineChoice;z:number;mesh:T.BufferGeometry;p:T.Vector2;start:number;count:number}[]=[];
  const colors=[0x555253,0xb7b5a5,0x3b3739].map(x=>new T.Color(x));
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  for(const route of networkLines){
    const start=route.id===true?branchStart:route.vertices[0].z;
    const end=route.id==='cikarang'?route.stops[26].z:route.vertices.at(-1)!.z;
    const widths=route.id===true?[-1.9,-.61,-.46,.46,.61,1.9]:[-2,-.65,-.46,.46,.65,1.9,3.15,3.34,4.26,4.45,5.8];
    const xyz:number[]=[],rgb:number[]=[],indices:number[]=[];
    let row=0;
    for(let z=start;z<end+22;z+=22){
      const at=Math.min(z,end),p=worldAxes(route.at(at)),q=worldAxes(route.at(at+4)).sub(p).normalize();
      const y=linePoint(route.id,at).y-1.08;
      for(const [j,x] of widths.entries()){
        xyz.push(p.x+q.y*x,y,p.y-q.x*x);
        const band=j%5;
        rgb.push(...colors[band===0?0:band===2||band===3?2:1].toArray());
        if(row&&j){
          const k=row*widths.length+j;
          indices.push(k-widths.length-1,k-widths.length,k,k-widths.length-1,k,k-1);
        }
      }
      row++;
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    mesh.setIndex(indices);mesh.computeVertexNormals();
    // One shared, indexed mesh per line. Group adjacent 110 m spans in
    // range of the camera into a single draw call.
    root.add(new T.Mesh(mesh,[mat]));
    const count=30*(widths.length-1);
    for(let i=0;i<indices.length;i+=count){
      const z=start+i/count*110+55;
      spans.push({id:route.id,z,mesh,p:route.at(Math.min(z,end)),start:i,count:Math.min(count,indices.length-i)});
    }
  }
  const loop=corridor('cikarang'),total=loop.vertices[0].z+loop.vertices.at(-1)!.z;
  const last=new T.Vector2(Infinity,Infinity);
  let previous:LineChoice|undefined,lastZ=0;
  const update=(id:LineChoice,z:number,p:T.Vector2)=>{
    if(previous===id&&Math.abs(z-lastZ)<16&&last.distanceToSquared(p)<32**2)return;
    previous=id;lastZ=z;last.copy(p);
    const km=id==='cikarang'&&z>=loop.stops[26].z?total-z:z;
    for(const line of root.children)(line as T.Mesh).geometry.clearGroups();
    for(const part of spans){
      if(part.p.distanceToSquared(p)>1990**2)continue;
      const shared=id===true&&part.id===false&&part.z<branchStart;
      const lead=typeof id==='boolean'&&typeof part.id==='boolean'&&part.id!==id&&
        Math.abs(z-branchStart)<450&&Math.abs(part.z-branchStart)<243;
      if(lead||((shared||part.id===id)&&Math.abs(part.z-km)<=390))continue;
      const group=part.mesh.groups.at(-1);
      if(group&&group.start+group.count===part.start)group.count+=part.count;
      else part.mesh.addGroup(part.start,part.count,0);
    }
  };
  return {root,update};
}

function terrainTile(scene:T.Scene,mobile:boolean,refresh:()=>void){
  const tile=document.createElement('canvas'),size=tile.width=tile.height=mobile?1024:2048;
  const texture=new T.CanvasTexture(tile);
  texture.colorSpace=T.SRGBColorSpace;
  const ctx=tile.getContext('2d')!;
  const plane=new T.Mesh(new T.PlaneGeometry(3000,3000),new T.MeshStandardMaterial({map:texture,color:0xabb6bc,roughness:.86}));
  plane.rotation.order='YXZ';plane.rotation.set(-Math.PI/2,-azimuth,0);
  scene.add(plane);

  // Project the same map onto the solid ground strips underneath the
  // near scenery. Fade in with altitude to keep street-level colours.
  const mapFrame=new T.Matrix4();
  for(const ground of [bogorGround,loopGround,westGround]){
    ground.onBeforeCompile=shader=>{
      shader.uniforms.mapFrame={value:mapFrame};
      shader.uniforms.aerialTile={value:texture};
      shader.uniforms.tileTint={value:plane.material.color};
      shader.vertexShader='uniform mat4 mapFrame; varying vec3 aerial;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 groundPoint=modelMatrix * instanceMatrix * vec4(transformed,1.);
          aerial.xy=(mapFrame*groundPoint).xy/3000.+.5;
          aerial.z=smoothstep(42.,156.,cameraPosition.y-groundPoint.y);`);
      shader.fragmentShader='uniform sampler2D aerialTile; uniform vec3 tileTint; varying vec3 aerial;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(aerialTile,aerial.xy).rgb*tileTint,aerial.z);`);
    };
    ground.needsUpdate=true;
  }
  let terrain:Awaited<ReturnType<typeof loadTerrain>>|undefined;
  const origin=new T.Vector2(Infinity,Infinity);
  const detail=aerialMap(ctx,()=>{origin.x=Infinity;refresh()});
  void loadTerrain().then(data=>{terrain=data;origin.x=Infinity;refresh()}).catch(()=>{});
  return (p:T.Vector2,shift:T.Vector2,y:number)=>{
    if(origin.distanceToSquared(p)>250**2){
      origin.copy(p);
      ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#898c73';ctx.fillRect(0,0,size,size);
      ctx.translate(size/2,size/2);ctx.scale(size/3000,size/3000);ctx.translate(-p.x,-p.y);
      // A muted aerial texture keeps the mapped streets, tree canopy
      // and surface water readable beyond the full-detail districts.
      if(terrain){
        ctx.fillStyle='#57744d';ctx.fill(terrain.green);
        ctx.fillStyle=ctx.strokeStyle='#4a747b';ctx.lineWidth=19;
        ctx.fill(terrain.water);ctx.stroke(terrain.river);
        for(const [path,w] of [[terrain.road,10],[terrain.major,18]] as const){
          ctx.strokeStyle='#c5b599';ctx.lineWidth=w+5;ctx.stroke(path);
          ctx.strokeStyle='#625f5c';ctx.lineWidth=w;ctx.stroke(path);
        }
      }
      detail(p.x,p.y);
      // Ground-level ballast doubles as a footprint when neighbouring
      // elevation samples would otherwise sink through the local tile.
      ctx.strokeStyle='#494748';ctx.lineWidth=7;
      for(const route of networkLines){
        ctx.beginPath();
        for(const v of route.vertices)ctx.lineTo(v.x,v.y);
        ctx.stroke();
      }
      texture.needsUpdate=true;
    }
    const local=worldAxes(origin.clone()).add(shift);
    plane.position.set(local.x,y-14,local.y);
    plane.updateMatrix();
    mapFrame.copy(plane.matrix).invert();
  };
}

export function explore({renderer,camera,scene,sun,hemi,line,train,place,showManggarai,initial,index,time,mobile}:Setup){
  const app=document.querySelector<HTMLElement>('#experience')!;
  app.dataset.mode='world';
  const panel=document.createElement('div');panel.id='world-panel';
  panel.innerHTML='<div><b>Freecam</b> <strong></strong><small></small></div><button>Peta · M</button><a href="/">Kembali</a>';
  const help=document.createElement('div');help.id='world-help';
  const pad=document.createElement('div');pad.id='world-pad';
  for(const [code,label] of [['KeyA','←'],['KeyW','↑'],['KeyS','↓'],['KeyD','→'],['KeyQ','−'],['KeyE','+']]){
    const btn=document.createElement('button');btn.textContent=label;
    btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);keys.add(code)};
    btn.onlostpointercapture=()=>{keys.delete(code)};
    pad.append(btn);
  }
  app.append(panel,help,pad,document.querySelector('.atlas-credit')!.cloneNode(true));
  const label=panel.querySelector('strong')!,status=panel.querySelector('small')!;
  const keys=new Set<string>(),canvas=renderer.domElement;
  canvas.setAttribute('aria-label','Jelajah bebas jaringan Jaboden');
  const film=stationFilm(renderer,camera,scene,sun,mobile),express=intercityFleet(scene);
  const lights=nightLighting(scene,mobile),gates=crossingScene(scene);
  const roads=distantRails(),p=new T.Vector2(),shift=new T.Vector2();
  scene.add(line.root,roads.root);
  const fleet:T.Group[]=[train];
  const ground=terrainTile(scene,mobile,()=>{dirty=true});
  const fog=scene.fog as T.FogExp2;
  let dirty=true,trackFocus=true,z=0,altitude=0,yaw=0,pitch=-.37,clock=time,lastFrame=-1,lastTraffic=false;
  function resize(){
    film.resize(innerWidth,innerHeight);
    camera.near=.16;camera.far=1290;camera.fov=64;camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();dirty=true;
  }
  function jump(id:LineChoice,i:number){
    keys.clear();selectLine(id);trackFocus=true;
    z=stops[i].z;
    const l=corridor(id);
    const forward=worldAxes(l.at(z+12).sub(l.at(z-12))).normalize();
    p.copy(l.at(z)).addScaledVector(new T.Vector2(forward.y,-forward.x).rotateAround(zero,-azimuth),25)
      .addScaledVector(forward.clone().rotateAround(zero,-azimuth),-62);
    altitude=locationAt(z).y+32;
    yaw=Math.atan2(-forward.x,-forward.y)-.39;pitch=-.41;camera.zoom=1;
    const params=new URLSearchParams({line:typeof id==='string'?id:id?'nambo':'bogor',station:String(i),time:String(Math.floor(clock))});
    history.replaceState(null,'',location.pathname+'?'+params);
    panel.querySelector('a')!.href='/?'+params;
    resize();
  }
  function nearestStop(){
    return stops.reduce((best,s,i)=>Math.abs(s.z-z)<Math.abs(stops[best].z-z)?i:best,0);
  }
  let looking=true,restoreLock=false;
  const locked=()=>document.pointerLockElement===canvas;
  function hint(){
    const action=locked()?'Esc  Lepas mouse':'Klik  Kunci mouse';
    help.textContent='WASD  Pindah   ·   Q / E  Turun / naik   ·   Shift  Cepat   ·   '+action+'   ·   Scroll  Zoom   ·   Home  Reset';
  }
  function lockMouse(){
    looking=true;
    canvas.focus({preventScroll:true});
    // A browser can decline pointer lock, e.g. immediately after Esc.
    // Unlocked mouse movement still works without pressing a button.
    try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
  }
  function resume(){
    dirty=true;
    if(restoreLock)lockMouse();
    restoreLock=false;
  }
  const atlas=createAtlas(resume,(id,index)=>{jump(id,index);resume()});
  document.querySelector<HTMLElement>('#atlas-confirm .transfer-tag')!.textContent='Freecam';
  function map(){
    if(atlas.dialog.open)return atlas.close();
    keys.clear();clearGestures();
    restoreLock=locked();
    if(restoreLock)document.exitPointerLock();
    atlas.open({canVisit:true,world:p,z,offset:0,yaw:yaw+azimuth,
      clock:clockLabel(clock),seconds:clock,here:stops[nearestStop()]});
  }
  panel.querySelector('button')!.onclick=map;
  function look(dx:number,dy:number){
    const scale=.00225/camera.zoom;
    yaw-=dx*scale;
    pitch=T.MathUtils.clamp(pitch-dy*scale,-1.56,1.56);
    dirty=true;
  }
  const clearGestures=cameraGestures(canvas,()=>!atlas.dialog.open,e=>e.pointerType!=='mouse',look,factor=>{
    camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.65,5);
    camera.updateProjectionMatrix();dirty=true;
  });
  // Touch retains swipe and pinch. Mouse look starts on hover, then one
  // click captures relative motion for continuous turns beyond the screen.
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button===0&&!locked()&&!atlas.dialog.open)lockMouse();
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&looking&&!locked()&&!atlas.dialog.open)look(e.movementX,e.movementY);
  });
  document.addEventListener('mousemove',e=>{
    if(locked()&&!atlas.dialog.open)look(e.movementX,e.movementY);
  });
  document.addEventListener('pointerlockchange',()=>{
    if(locked()&&atlas.dialog.open)document.exitPointerLock();
    if(!atlas.dialog.open)looking=locked();
    hint();
  });
  hint();
  window.addEventListener('resize',resize);
  window.addEventListener('blur',()=>{keys.clear();clearGestures()});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='KeyM'||atlas.dialog.open&&e.code==='Escape'){
      e.preventDefault();if(!e.repeat)map();return;
    }
    if(atlas.dialog.open)return;
    if(e.code==='Escape'){
      looking=false;
      if(locked())document.exitPointerLock();
      return;
    }
    if(e.code==='Home')jump(currentLine(),nearestStop());
    keys.add(e.code);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  function draw(){
    const nearby=trackFocus?{id:currentLine(),z}:closest(p,currentLine(),z);z=nearby.z;
    selectLine(nearby.id);
    const rail=locationAt(z);
    const anchor=worldAxes(corridor(nearby.id).at(z));
    shift.set(rail.x-anchor.x,rail.z-anchor.y);
    const local=worldAxes(p.clone()).add(shift);
    altitude=T.MathUtils.clamp(altitude,rail.y-5,rail.y+660);
    camera.position.set(local.x,altitude,local.y);
    camera.rotation.set(pitch,yaw,0,'YXZ');
    roads.root.position.set(shift.x,0,shift.y);
    roads.update(nearby.id,z,p);
    ground(p,shift,rail.y);
    fog.density=T.MathUtils.lerp(.0044,.00083,T.MathUtils.smoothstep(altitude-rail.y,14,235));
    updateDaylight(clock,scene,sun,hemi);lightWindows(sunDir.y);
    sun.target.position.copy(rail);
    sun.position.copy(sunDir).setY(Math.abs(sunDir.y)).multiplyScalar(130).add(rail);
    renderer.shadowMap.needsUpdate=true;
    showManggarai(z);line.update(z);
    const traffic=approaching(clock,0,z,NaN);
    lastTraffic=traffic.length>0;
    express(traffic);
    for(const t of fleet)t.visible=false;
    let n=0;
    for(const t of traffic)if(!t.stock){
      if(!fleet[n]){fleet[n]=train.clone();scene.add(fleet[n])}
      const car=fleet[n++];car.visible=true;serviceBoard(car,t.end);place(t.front,car,0,t.dir);
    }
    gates(z,clock,Infinity,1,traffic);
    lights(sunDir.y,undefined,z,z-600);
    label.textContent=stops[nearestStop()].name;
    status.textContent=lineName()+'   ·   '+Math.round(altitude-rail.y)+' m   ·   '+clockLabel(clock)+' WIB';
    film.draw(0,false,z,0);
    dirty=false;
  }
  let previous=performance.now();
  function step(now:number){
    const dt=Math.min(.12,(now-previous)/1000);previous=now;
    if(!atlas.dialog.open&&!document.hidden){
      clock+=dt;
      const d=(a:string,b:string)=>Number(keys.has('Key'+a))-Number(keys.has('Key'+b));
      const speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?230:22;
      const move=new T.Vector2(d('D','A'),d('S','W')).clampLength(0,1).rotateAround(zero,-yaw-azimuth);
      if(move.lengthSq()||d('E','Q')){
        if(move.lengthSq())trackFocus=false;
        p.addScaledVector(move,dt*speed);
        altitude+=d('E','Q')*dt*speed;
        dirty=true;
      }
      if(dirty||lastTraffic||now-lastFrame>750){draw();lastFrame=now}
    }
    requestAnimationFrame(step);
  }
  jump(initial,index);draw();requestAnimationFrame(step);
}

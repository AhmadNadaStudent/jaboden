import * as T from 'three';
import './world.css';
import {cameraGestures} from './gestures';
import {createAtlas,loadTerrain} from './atlas';
import {aerialMap} from './aerialMap';
import {azimuth,mapToScene,sceneToMap,linePoint} from './geometry';
import {corridor,networkLines,scheduledTrains} from './network';
import {terrainHeight} from './spatial';
import {withAlignment,selectLine,itinerary,lineName,type LineChoice} from './line';
import {clockLabel} from './operations';
import {trafficScene} from './fleet';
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
const compass=['U','TL','T','TG','S','BD','B','BL'];
const lineColors=(id:LineChoice)=>id==='rangkas'?'#52ecab':id==='tangerang'?'#ffc584':id==='priuk'?'#ff86bc':id==='cikarang'?'#65d6ff':'#ff7882';

function headingInfo(yaw:number,pitch:number){
  const deg=((-(yaw+azimuth)*180/Math.PI)%360+360)%360;
  const dir=compass[Math.round(deg/45)%8];
  const pDeg=Math.round(pitch*180/Math.PI);
  return {deg:Math.round(deg)%360,dir,pDeg};
}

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

function worldMinimap(canvas:HTMLCanvasElement){
  canvas.width=420;canvas.height=316;
  const c=canvas.getContext('2d')!;
  let stamp=-1,snapshot:ReturnType<typeof scheduledTrains>=[];
  return (p:T.Vector2,yaw:number,height:number,focusLine:LineChoice,here:{code:string;name:string},clock:number)=>{
    const sec=Math.floor(clock);
    if(sec!==stamp){snapshot=scheduledTrains(clock);stamp=sec}
    const ox=105,oy=94;
    const metres=T.MathUtils.clamp(3.2+Math.max(0,height)*0.11,3.2,26);
    const unit=metres<4.2?100:metres<9.5?250:metres<18?500:1000;
    const step=unit/metres;
    const angle=yaw+azimuth;
    const ca=Math.cos(angle),sa=Math.sin(angle);
    const screen=(x:number,y:number)=>{
      const dx=(x-p.x)/metres,dy=(y-p.y)/metres;
      return [ox+dx*ca-dy*sa,oy+dx*sa+dy*ca] as const;
    };
    const ink='#061834',gold='#ffc261',accent=lineColors(focusLine);
    c.setTransform(2,0,0,2,0,0);
    c.clearRect(0,0,210,158);
    c.lineCap='round';c.lineJoin='round';
    // Heading-up metric grid anchored to map coordinates.
    c.save();c.translate(ox,oy);c.rotate(angle);
    c.strokeStyle='#d4f1ff28';c.lineWidth=.7;
    c.beginPath();
    for(let n=-Math.ceil(160/step)-1;n<=Math.ceil(160/step)+1;n++){
      const gx=n*step-(p.x%unit)/metres,gy=n*step-(p.y%unit)/metres;
      c.moveTo(gx,-170);c.lineTo(gx,170);c.moveTo(-170,gy);c.lineTo(170,gy);
    }
    c.stroke();c.restore();

    c.save();
    c.beginPath();c.rect(0,22,210,136);c.clip();
    const span=metres*155;
    const drawLine=(road:typeof networkLines[number],stroke:string,width:number)=>{
      c.beginPath();
      const v=road.vertices;
      let pen=false;
      for(let i=1;i<v.length;i++){
        const a=v[i-1],b=v[i];
        if(Math.min(a.x,b.x)>p.x+span||Math.max(a.x,b.x)<p.x-span||
          Math.min(a.y,b.y)>p.y+span||Math.max(a.y,b.y)<p.y-span){pen=false;continue}
        if(!pen)c.moveTo(...screen(a.x,a.y));
        c.lineTo(...screen(b.x,b.y));pen=true;
      }
      c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
    };
    for(const road of networkLines)if(road.id!==focusLine)drawLine(road,'#9da9b9',2.2);
    const active=corridor(focusLine);
    drawLine(active,ink,5);
    drawLine(active,accent,3);

    const dot=(x:number,y:number,r:number,fill:string,border:string)=>{
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();c.strokeStyle=border;c.lineWidth=1.5;c.stroke();
    };
    const seen=new Set<string>();
    for(const road of networkLines){
      const isFocus=road.id===focusLine;
      for(let i=0;i<road.stops.length;i++){
        const s=road.stops[i];
        if(seen.has(s.name))continue;
        const pt=road.anchor(i);
        if(Math.abs(pt.x-p.x)>span||Math.abs(pt.y-p.y)>span)continue;
        seen.add(s.name);
        const [sx,sy]=screen(pt.x,pt.y);
        if(sx<4||sx>206||sy<26||sy>152)continue;
        dot(sx,sy,isFocus?4.1:3,isFocus?'#ffffff':'#b8c7d9',ink);
        if(Math.hypot(sx-ox,sy-oy)>18&&sy>31&&sy<136){
          c.font=(isFocus?'bold ':'')+'10.5px Bahnschrift, sans-serif';
          c.textAlign=sx<ox?'left':'right';
          const tx=sx+(sx<ox?8:-8);
          c.lineWidth=3;c.strokeStyle=ink;c.strokeText(s.name,tx,sy+3.5,82);
          c.fillStyle=isFocus?'#fff':'#cbd9ea';c.fillText(s.name,tx,sy+3.5,82);
        }
      }
    }
    for(const t of snapshot){
      if(Math.abs(t.p.x-p.x)>span||Math.abs(t.p.y-p.y)>span)continue;
      const [sx,sy]=screen(t.p.x,t.p.y);
      if(sx<2||sx>208||sy<24||sy>154)continue;
      dot(sx,sy,3.1,t.airport?'#f3df68':t.stock?'#ff975d':'#63f4ff',ink);
    }
    // Camera view frustum wedge + heading chevron.
    c.beginPath();c.moveTo(ox,oy);c.arc(ox,oy,24,-Math.PI/2-.56,-Math.PI/2+.56);c.closePath();
    c.fillStyle='#58c9ff36';c.fill();
    dot(ox,oy,10,'#2e94ff66','#9cdbff55');
    c.beginPath();c.moveTo(ox,oy-9);c.lineTo(ox+6,oy+6);c.lineTo(ox,oy+3.5);c.lineTo(ox-6,oy+6);c.closePath();
    c.fillStyle='#fff';c.fill();c.lineWidth=1.5;c.strokeStyle=ink;c.stroke();
    c.restore();

    // Header + scale bar + rotating north arrow.
    c.fillStyle='#061b38bb';c.fillRect(0,0,210,22);
    c.font='bold 11.5px Bahnschrift, sans-serif';c.textAlign='left';
    c.fillStyle=accent;c.fillText(here.code,8,15);
    c.fillStyle='#fff';c.fillText(here.name,42,15,158);
    c.save();c.lineCap='butt';c.beginPath();
    c.moveTo(10,146);c.lineTo(10+step,146);
    for(const f of [0,.5,1]){const x=10+step*f;c.moveTo(x,f===.5?143:141);c.lineTo(x,148)}
    c.strokeStyle=ink;c.lineWidth=4;c.stroke();
    c.strokeStyle='#fff';c.lineWidth=1.7;c.stroke();
    const sLabel=unit===1000?'1 km':unit+' m';
    c.textAlign='center';c.font='bold 11px Bahnschrift, sans-serif';
    c.lineWidth=3;c.strokeStyle=ink;c.strokeText(sLabel,10+step/2,137);
    c.fillStyle='#fff';c.fillText(sLabel,10+step/2,137);
    c.restore();
    c.textAlign='center';c.font='bold 11px Bahnschrift, sans-serif';
    c.lineWidth=3;c.strokeStyle=ink;c.strokeText('U',192,149);c.fillStyle='#fff';c.fillText('U',192,149);
    c.save();c.translate(192,127);c.rotate(angle);
    c.beginPath();c.moveTo(0,-8.5);c.lineTo(4,5.5);c.lineTo(0,2.5);c.lineTo(-4,5.5);c.closePath();
    c.fillStyle=gold;c.fill();c.restore();
  };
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
          aerial.z=smoothstep(12.,51.,cameraPosition.y-groundPoint.y);`);
      shader.fragmentShader='uniform sampler2D aerialTile; uniform vec3 tileTint; varying vec3 aerial;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(aerialTile,aerial.xy).rgb*tileTint,aerial.z);`);
    };
    ground.needsUpdate=true;
  }
  const horizon=new T.Mesh(new T.PlaneGeometry(12000,12000),new T.MeshLambertMaterial({color:0x838970}));
  horizon.rotation.x=-Math.PI/2;scene.add(horizon);
  let terrain:Awaited<ReturnType<typeof loadTerrain>>|undefined;
  const origin=new T.Vector2(Infinity,Infinity);
  const detail=aerialMap(ctx,()=>{origin.x=Infinity;refresh()});
  void loadTerrain().then(data=>{terrain=data;origin.x=Infinity;refresh()}).catch(()=>{});
  let level:number|undefined;
  return (p:T.Vector2,shift:T.Vector2,position:T.Vector3,y:number,snap:boolean)=>{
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
    const height=terrainHeight(position.x,position.z);
    if(level===undefined||snap)level=height??y-17;
    if(height!==undefined)level+=T.MathUtils.clamp(height-level,-.35,.35);
    plane.position.set(local.x,level,local.y);
    horizon.position.copy(plane.position);horizon.position.y-=.1;
    plane.updateMatrix();
    mapFrame.copy(plane.matrix).invert();
    return level;
  };
}

export function explore({renderer,camera,scene,sun,hemi,line,train,place,showManggarai,initial,index,time,mobile}:Setup){
  const app=document.querySelector<HTMLElement>('#experience')!;
  app.dataset.mode='world';
  const panel=document.createElement('div');panel.id='world-panel';
  panel.innerHTML='<div><b>Freecam</b> <strong></strong><small class="world-status"></small><code class="world-coords"></code></div><button id="world-copy" title="Salin tautan & koordinat kamera">Salin Posisi</button><button id="world-map">Peta · M</button><button id="world-export" title="Ekspor area sekitar kamera untuk Blender">Ekspor GLB</button><a href="/">Kembali</a>';
  const miniWrap=document.createElement('button');miniWrap.id='world-minimap-wrap';
  miniWrap.type='button';miniWrap.title='Buka peta jaringan (M)';
  const miniCanvas=document.createElement('canvas');miniCanvas.id='world-minimap';
  miniWrap.append(miniCanvas);
  const help=document.createElement('div');help.id='world-help';
  const pad=document.createElement('div');pad.id='world-pad';
  for(const [code,label] of [['KeyA','←'],['KeyW','↑'],['KeyS','↓'],['KeyD','→'],['KeyQ','−'],['KeyE','+']]){
    const btn=document.createElement('button');btn.textContent=label;
    btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);keys.add(code)};
    btn.onlostpointercapture=()=>{keys.delete(code)};
    pad.append(btn);
  }
  app.append(panel,miniWrap,help,pad,document.querySelector('.atlas-credit')!.cloneNode(true));
  const label=panel.querySelector('strong')!,status=panel.querySelector('.world-status')!;
  const coordsEl=panel.querySelector<HTMLElement>('.world-coords')!;
  const copyBtn=panel.querySelector<HTMLButtonElement>('#world-copy')!;
  const drawMini=worldMinimap(miniCanvas);
  const keys=new Set<string>(),canvas=renderer.domElement;
  canvas.setAttribute('aria-label','Jelajah bebas jaringan Jaboden');
  const film=stationFilm(renderer,camera,scene,sun,mobile);
  const fleet=trafficScene(scene,train,place);
  train.visible=false;
  const lights=nightLighting(scene,mobile),gates=crossingScene(scene);
  const p=new T.Vector2(),shift=new T.Vector2();
  scene.add(line.root);
  let focusLine=initial,stops=itinerary(initial);
  const ground=terrainTile(scene,mobile,()=>{dirty=true});
  const fog=scene.fog as T.FogExp2;
  let dirty=true,trackFocus=true,z=0,altitude=0,yaw=0,pitch=-.37,clock=time,lastFrame=-1,lastTraffic=false;
  function resize(){
    film.resize(innerWidth,innerHeight);
    camera.near=.16;camera.far=5350;camera.fov=64;camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();dirty=true;
  }
  function shareUrl(){
    const params=new URLSearchParams({
      line:typeof focusLine==='string'?focusLine:focusLine?'nambo':'bogor',
      x:camera.position.x.toFixed(1),
      y:camera.position.y.toFixed(1),
      z:camera.position.z.toFixed(1),
      zoom:camera.zoom.toFixed(4),
      yaw:yaw.toFixed(5),
      pitch:pitch.toFixed(5),
      time:String(Math.floor(clock)),
    });
    return location.origin+location.pathname+'?'+params;
  }
  function jump(id:LineChoice,i:number){
    keys.clear();selectLine(id);focusLine=id;stops=itinerary(id);trackFocus=true;
    z=stops[i].z;
    const l=corridor(id);
    const forward=worldAxes(l.at(z+12).sub(l.at(z-12))).normalize();
    p.copy(l.at(z)).addScaledVector(new T.Vector2(forward.y,-forward.x).rotateAround(zero,-azimuth),25)
      .addScaledVector(forward.clone().rotateAround(zero,-azimuth),-62);
    altitude=linePoint(focusLine,z).y+32;
    yaw=Math.atan2(-forward.x,-forward.y)-.39;pitch=-.41;camera.zoom=1;
    if(stops[i].code==='B09'||stops[i].code==='C13'){
      // Frame both decks from the same point regardless of the arrival line.
      p.copy(sceneToMap(new T.Vector2(-72,132)));
      altitude=25;yaw=Math.atan2(-79,206);pitch=-.113;
    }
    const params=new URLSearchParams({line:typeof id==='string'?id:id?'nambo':'bogor',station:String(i),time:String(Math.floor(clock))});
    history.replaceState(null,'',location.pathname+'?'+params);
    panel.querySelector('a')!.href='/?'+params;
    resize();
  }
  const initialSearch=location.search;
  function applyUrlCoords(search:string){
    const q=new URLSearchParams(search);
    const qx=Number(q.get('x')),qy=Number(q.get('y')),qz=Number(q.get('z'));
    if(!q.has('y')||!Number.isFinite(qx)||!Number.isFinite(qy)||!Number.isFinite(qz)||!q.has('x')||!q.has('z'))return false;
    keys.clear();trackFocus=false;
    p.copy(sceneToMap(new T.Vector2(qx,qz)));
    altitude=qy;
    const zoom=Number(q.get('zoom'));
    if(zoom>0)camera.zoom=T.MathUtils.clamp(zoom,.65,5);
    const qYaw=Number(q.get('yaw')),qPitch=Number(q.get('pitch'));
    if(q.has('yaw')&&Number.isFinite(qYaw))yaw=qYaw;
    if(q.has('pitch')&&Number.isFinite(qPitch))pitch=T.MathUtils.clamp(qPitch,-1.56,1.56);
    history.replaceState(null,'',location.pathname+search);
    resize();
    return true;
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
  panel.querySelector<HTMLButtonElement>('#world-map')!.onclick=map;
  miniWrap.onclick=map;
  let copyTimer=0;
  const exportBtn=panel.querySelector<HTMLButtonElement>('#world-export')!;
  exportBtn.onclick=async()=>{
    exportBtn.disabled=true;
    exportBtn.textContent='Mengekspor…';
    keys.clear();
    if(locked())document.exitPointerLock();
    try{
      const {downloadArea}=await import('./exportArea');
      const near=stops[nearestStop()];
      const center=trackFocus?linePoint(focusLine,near.z-52.5):camera.position.clone();
      await downloadArea(scene,center,near.code,mobile?105:220);
      exportBtn.textContent='GLB siap';
    }catch(e){
      console.error(e);
      exportBtn.textContent=e instanceof RangeError?'Area kosong':'Ekspor gagal';
    }finally{
      window.setTimeout(()=>{exportBtn.disabled=false;exportBtn.textContent='Ekspor GLB'},1800);
    }
  };
  copyBtn.onclick=async()=>{
    const url=shareUrl();
    const {deg,dir,pDeg}=headingInfo(yaw,pitch);
    const near=stops[nearestStop()];
    const text=`${near.name} (${lineName(focusLine)}) | XYZ (${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(1)}) | CH ${Math.round(z)} m | Hadap ${dir} ${deg}° (pitch ${pDeg}°) | ${url}`;
    history.replaceState(null,'',new URL(url).pathname+new URL(url).search);
    try{
      await navigator.clipboard.writeText(text);
      copyBtn.textContent='Tersalin!';
    }catch{
      // The address bar still contains a usable position on HTTP / denied permission.
      copyBtn.textContent='Salin URL di alamat';
    }
    clearTimeout(copyTimer);
    copyTimer=window.setTimeout(()=>{copyBtn.textContent='Salin Posisi'},1600);
  };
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
    if(e.code==='Home')jump(focusLine,nearestStop());
    keys.add(e.code);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  function draw(){
    const nearby=trackFocus?{id:focusLine,z}:closest(p,focusLine,z);z=nearby.z;
    focusLine=nearby.id;stops=itinerary(focusLine);
    const rail=linePoint(focusLine,z);
    shift.copy(mapToScene(new T.Vector2()));
    const local=worldAxes(p.clone()).add(shift);
    altitude=T.MathUtils.clamp(altitude,-34,900);
    camera.position.set(local.x,altitude,local.y);
    camera.rotation.set(pitch,yaw,0,'YXZ');
    const floor=ground(p,shift,camera.position,rail.y,trackFocus);
    altitude=camera.position.y=Math.max(floor+.5,altitude);
    fog.density=T.MathUtils.lerp(.00225,.00031,T.MathUtils.smoothstep(altitude-rail.y,14,235));
    updateDaylight(clock,scene,sun,hemi);lightWindows(sunDir.y);
    sun.target.position.copy(rail);
    sun.position.copy(sunDir).setY(Math.abs(sunDir.y)).multiplyScalar(130).add(rail);
    renderer.shadowMap.needsUpdate=true;
    showManggarai(camera.position);line.update(z,camera.position,Math.min(5350,2.55/fog.density));
    const traffic=fleet.sample(clock);
    lastTraffic=fleet.update(camera.position,traffic,undefined,2.55/fog.density);
    gates(camera.position,clock,traffic);
    withAlignment(focusLine,()=>lights(sunDir.y,undefined,z,z-600));
    const near=stops[nearestStop()];
    const {deg,dir,pDeg}=headingInfo(yaw,pitch);
    label.textContent=near.name;
    status.textContent=lineName(focusLine)+'   ·   '+Math.round(altitude-rail.y)+' m di atas rel   ·   '+clockLabel(clock)+' WIB';
    coordsEl.textContent=`X ${camera.position.x.toFixed(1)}  Y ${camera.position.y.toFixed(1)}  Z ${camera.position.z.toFixed(1)}  ·  CH ${Math.round(z)} m  ·  Hadap ${dir} ${deg}°  (Pitch ${pDeg >= 0 ? '+' : ''}${pDeg}°)`;
    drawMini(p,yaw,altitude-rail.y,focusLine,near,clock);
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
  jump(initial,index);applyUrlCoords(initialSearch);draw();requestAnimationFrame(step);
}

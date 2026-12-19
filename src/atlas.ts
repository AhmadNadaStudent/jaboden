import {Vector2} from 'three';
import {mode,setRoad,isRoadLocked,type Road} from './dispatch';
import {trackDiagram} from './trackDiagram';
import {sceneToMap,trackPoint} from './geometry';
import {currentLine,dukuhOrigin,gambir,lineName,type LineChoice,type Stop} from './line';
import {networkLines,scheduledTrains} from './network';

type Destination={id:LineChoice;index:number;code:string};
type Position={world?:Vector2;canVisit:boolean;dir?:number;z:number;offset:number;yaw:number;clock:string;seconds:number;service?:string;here:Stop;next?:Stop;remaining?:number};
type Station={name:string;choices:Destination[];p:Vector2;hub:boolean;active:boolean};
type Hit={x:number;y:number;w:number;h:number;station:Station};
type Layer='water'|'green'|'river'|'road'|'major';
type Terrain=Record<Layer,Path2D>;
const colors=new Map<LineChoice,string>([
  [false,'#ff4966'],[true,'#ff4966'],['cikarang','#4eb5ff'],['priuk','#ed81ef'],
  ['rangkas','#25d995'],['tangerang','#ffad50']
]);
const distance=(m:number)=>m<1000?Math.round(m)+' m':String(Math.round(m/100)/10).replace('.',',')+' km';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));

// Each survey has its own origin. Register the lines at their interchange
// stations in a common east/south frame, independent of the camera rotation.
function network(active:LineChoice){
  const stations=new Map<string,Station>();
  function route({id,stops,vertices,at}:typeof networkLines[number]){
    const path=new Path2D();
    for(const {x,y} of vertices)path.lineTo(x,y);
    for(const [i,stop] of stops.entries()){
      const existing=stations.get(stop.name);
      const choice={id,index:i,code:stop.code};
      if(existing){
        // Keep distinct platforms at interchanges. Don't duplicate the
        // Cikarang return leg or the shared Bogor/Nambo trunk.
        const same=existing.choices.find(d=>d.code===stop.code);
        if(!same)existing.choices.push(choice);
        else if(id===true&&active===true)same.id=true;
        existing.active ||= id===active;
        existing.hub ||= existing.choices.length>1;
      }else stations.set(stop.name,{name:stop.name,choices:[choice],p:at(stop.z),
        hub:i===0||i===stops.length-1||stop.code==='B22',active:id===active});
    }
    return {id,at,path,anchor:(i:number)=>at(stops[i].z)};
  }
  const lines=networkLines.map(route);
  // A landmark is visible at local scales but has no selectable service.
  for(const [id,name,z] of [['cikarang','Karet',dukuhOrigin+948],[false,'Gambir',gambir.z]] as const){
    stations.set(name,{name,choices:[],p:lines.find(l=>l.id===id)!.at(z),active:false,hub:false});
  }
  const selected=lines.find(l=>l.id===active)!;
  return {stations:[...stations.values()],lines:[...lines.filter(l=>l!==selected),selected],at:selected.at};
}

export async function loadTerrain(){
  const response=await fetch(import.meta.env.BASE_URL+'jabodetabek-map.json');
  if(!response.ok)throw Error(String(response.status));
  const data:Record<Layer,number[][]>=await response.json();
  const paths={} as Terrain;
  for(const layer of Object.keys(data) as Layer[]){
    const path=paths[layer]=new Path2D();
    for(const points of data[layer]){
      path.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)path.lineTo(points[i],points[i+1]);
      if(layer==='green'||layer==='water')path.closePath();
    }
  }
  return paths;
}

export function createAtlas(resume:()=>void,visit:(line:LineChoice,index:number)=>void){
  const dialog=document.querySelector<HTMLDialogElement>('#atlas')!;
  const canvas=dialog.querySelector('canvas')!,c=canvas.getContext('2d')!;
  const el=(id:string)=>dialog.querySelector<HTMLElement>('#atlas-'+id)!;
  const center=new Vector2(),player=new Vector2();
  let width=0,height=0,scale=1,angle=0;
  let pos:Position,rail:ReturnType<typeof network>,selected:Station|undefined;
  let terrain:Terrain|undefined,loading=false,overview=false;
  const hits:Hit[]=[];
  const fingers=new Map<number,Vector2>();
  let tap:Vector2|undefined;
  const project=(p:Vector2)=>p.clone().sub(center).multiplyScalar(scale).add(new Vector2(width/2,height/2));
  const toggle=el('trains');
  const switches=document.createElement('button');switches.type='button';switches.id='atlas-switches';
  switches.textContent='Wesel';switches.setAttribute('aria-pressed','false');toggle.before(switches);
  const diagram=trackDiagram(c);
  const floors=document.createElement('div');floors.id='atlas-floors';canvas.after(floors);
  let level=0,hub='',pending:Vector2|undefined;
  const floor=(id:LineChoice)=>hub==='Manggarai'?(typeof id==='boolean'?1:2):(id==='priuk'?2:1);
  const allow=(id:LineChoice)=>!hub||!level||floor(id)===level;
  for(const [i,text] of ['Semua','Atas','Bawah'].entries()){
    const b=document.createElement('button');b.type='button';b.textContent=text;
    b.onclick=()=>{level=i;target=undefined;const p=pending;pending=undefined;render();info();if(p&&i)choose(p)};
    floors.append(b);
  }
  let target:Road|undefined;
  const reset=document.createElement('button');reset.type='button';reset.id='atlas-reset';reset.hidden=true;
  reset.textContent='Ikuti jadwal';el('detail').after(reset);
  const driver=()=>pos.canVisit||pos.world?undefined:{line:currentLine(),front:pos.z,dir:pos.dir??1};
  const blocked=(r:Road)=>isRoadLocked(r,scheduledTrains(pos.seconds,pos.service),driver());
  reset.onclick=()=>{if(target&&!blocked(target)){setRoad(target,'auto');traffic=undefined;target=undefined;info();render()}};
  const detailed=()=>switching()&&scale>=.65;
  const switching=()=>switches.getAttribute('aria-pressed')==='true';
  switches.onclick=()=>{
    switches.setAttribute('aria-pressed',String(!switching()));
    if(switching()){overview=false;scale=Math.max(scale,3.6);if(selected)center.copy(selected.p)}
    else scale=Math.min(scale,.14);
    target=undefined;
    render();info();
  };
  type Train=ReturnType<typeof scheduledTrains>[number];
  let traffic:Train[]|undefined,chosen:Train|undefined;
  const pins:{x:number;y:number;train:Train}[]=[];
  const enabled=()=>toggle.getAttribute('aria-pressed')==='true';
  toggle.onclick=()=>{
    toggle.setAttribute('aria-pressed',String(!enabled()));
    chosen=undefined;selected=undefined;
    render();info();
  };
  function info(){
    reset.hidden=!switching()||!target||mode(target)==='auto';
    if(switching()){
      el('tag').textContent='WESEL  /  '+(target?.name??pos.here.name);
      el('name').textContent=!detailed()?'Klik lokasi untuk memperbesar':target?'Rute dipilih':'Klik rel tujuan atau ⇄';
      el('detail').textContent='Biru berpanah: aktif · Ⅱ: terkunci';return;
    }
    if(chosen){
      el('tag').textContent=chosen.id+'  ·  '+(chosen.airport?'KA Bandara':chosen.stock??'KRL');
      el('name').textContent=chosen.end;
      el('detail').textContent='Simulasi  ·  '+(chosen.airport?'Lin Soekarno-Hatta':lineName(chosen.line))+'  ·  '+Math.round(chosen.speed*3.6)+' km/jam';
      return;
    }
    if(enabled()&&!selected){
      el('tag').textContent='Simulasi berdasarkan jadwal';
      el('name').textContent=(traffic?.length??0)+' KA aktif';
      el('detail').textContent='Biru muda  KRL   ·   Jingga  KA jarak jauh';
      return;
    }
    el('tag').textContent=selected?'Stasiun  /  '+selected.choices.map(d=>d.code).join(' · '):'Posisi Anda';
    el('name').textContent=selected?.name??(pos.next?pos.here.name+' → '+pos.next.name:pos.here.name);
    el('detail').textContent=selected?'Jarak lurus  ·  '+distance(selected.p.distanceTo(player)):
      pos.next?distance(Math.abs(pos.remaining!))+' ke titik berhenti':pos.here.code+'  ·  '+lineName();
  }
  function render(){
    if(!dialog.open||!width||!height)return;
    const dpr=canvas.width/width;
    c.setTransform(dpr,0,0,dpr,0,0);
    c.fillStyle='#10243a';
    c.fillRect(0,0,width,height);
    c.lineJoin=c.lineCap='round';
    c.save();
    c.translate(width/2,height/2);
    c.scale(scale,scale);
    c.translate(-center.x,-center.y);
    function stroke(path:Path2D,color:string,weight:number){
      c.strokeStyle=color;
      c.lineWidth=weight/scale;
      c.stroke(path);
    }
    if(terrain){
      c.fillStyle='#163b3e';c.fill(terrain.green);
      c.fillStyle='#0b435f';c.fill(terrain.water);
      stroke(terrain.river,'#155071',clamp(scale*26,1.2,7));
      stroke(terrain.road,'#1e364e',clamp(scale*16,.75,4));
      stroke(terrain.major,'#2b455d',clamp(scale*22,1.35,6));
      // Feather the boundaries of the offline region on tall phone screens.
      const fade=(horizontal:boolean,lo:number,hi:number,edge:number)=>{
        const gradient=horizontal?c.createLinearGradient(lo,0,hi,0):c.createLinearGradient(0,lo,0,hi);
        gradient.addColorStop(0,'#10243a');gradient.addColorStop(edge,'#10243a00');
        gradient.addColorStop(1-edge,'#10243a00');gradient.addColorStop(1,'#10243a');
        c.fillStyle=gradient;
        c.fillRect(center.x-width/scale,center.y-height/scale,2*width/scale,2*height/scale);
      };
      fade(true,-73000,50500,.085);
      fade(false,-16000,59000,.14);
    }
    const step=[10,20,50,100,200,500,1000,2000,5000,10000,20000,50000].find(u=>u*scale>=52)??100000;
    const ruler=el('scale');
    ruler.style.width=step*scale+'px';ruler.textContent=distance(step);
    const grid=new Path2D(),dx=width/scale/2,dy=height/scale/2;
    for(let x=Math.floor((center.x-dx)/step)*step;x<=center.x+dx;x+=step){
      grid.moveTo(x,center.y-dy);grid.lineTo(x,center.y+dy);
    }
    for(let y=Math.floor((center.y-dy)/step)*step;y<=center.y+dy;y+=step){
      grid.moveTo(center.x-dx,y);grid.lineTo(center.x+dx,y);
    }
    stroke(grid,'#cde7ff0c',1);
    const active=currentLine();
    if(!detailed())for(const {id,path} of rail.lines){
      const weight=(id===active?5:3.3)*(scale<.02 ? .72 : 1);
      stroke(path,'#031326',weight+3);
      stroke(path,colors.get(id)!,weight);
    }
    c.restore();

    const here=detailed()?rail.stations.find(s=>(s.name==='Manggarai'||s.name==='Kampung Bandan')&&s.p.distanceTo(center)<540)?.name??'':'';
    if(here!==hub){hub=here;pending=undefined;level=hub&&pos.here.name===hub?floor(active):0}
    floors.hidden=!hub;
    Array.from(floors.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===level)));
    if(detailed())diagram.draw(project,width,height,scale,traffic??=scheduledTrains(pos.seconds,pos.service),
      driver(),allow);
    const marker=project(player);
    const focus=(s:Station)=>s===selected||s.name===pos.next?.name||s.name===pos.here.name;
    const score=(s:Station)=>s===selected?20:focus(s)?10:(s.hub?5:0)+(s.active?1:0);
    const visible=rail.stations.map(s=>({s,...project(s.p)}))
      .filter(({s,x,y})=>(s.choices.length||scale>.07)&&x>=-10&&y>=-10&&x<=width+10&&y<=height+10)
      .sort((a,b)=>score(b.s)-score(a.s));
    hits.length=0;
    const blocks=[{x:marker.x-20,y:marker.y-20,w:40,h:40},
      {x:width-80,y:height/2-136,w:80,h:272},
      {x:width-158,y:width<=555?0:height-65,w:158,h:65},
      {x:0,y:height-125,w:Math.min(340,width-72),h:125}];
    for(const {s,x,y} of visible){
      const r=s===selected?8:focus(s)||s.hub?5.5:scale<.02?2.7:4;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=s===selected?'#ffd477':s.choices.length?'#f4fbff':'#8d9bab';c.fill();
      c.lineWidth=2;c.strokeStyle='#071526';c.stroke();
      if(s.choices.length)hits.push({x:x-10,y:y-10,w:20,h:20,station:s});
      blocks.push({x:x-r,y:y-r,w:2*r,h:2*r});
    }
    pins.length=0;
    if(enabled()||detailed()){
      traffic??=scheduledTrains(pos.seconds,pos.service);
      for(const train of traffic){
        if(!allow(train.line))continue;
        let {x,y}=project(train.p);
        if(x< -12||y< -12||x>width+12||y>height+12)continue;
        pins.push({x,y,train});
        c.save();c.translate(x,y);c.rotate(train.angle);
        const r=train===chosen?10:scale<.02?4.7:7;
        c.beginPath();c.moveTo(0,-r);c.lineTo(.78*r,r*.74);c.lineTo(0,r*.43);c.lineTo(-.78*r,r*.74);c.closePath();
        c.lineJoin='round';c.strokeStyle=train===chosen?'#ffffff':'#041627';c.lineWidth=3;c.stroke();
        c.fillStyle=train.airport?'#f3df68':train.stock?'#ff975d':'#63f4ff';c.fill();c.restore();
        blocks.push({x:x-r,y:y-r,w:r*2,h:r*2});
      }
    }
    c.textBaseline='middle';
    for(const {s,x,y} of visible){
      const bold=focus(s)||s.hub,size=bold?15:13;
      c.font=(bold?'700 ':'500 ')+size+'px "Segoe UI",sans-serif';
      const w=c.measureText(s.name).width+10,h=size+6;
      const gap=detailed()?85:Math.hypot(x-marker.x,y-marker.y)<22?22:8;
      for(const [left,top] of [[x+gap,y-h/2],[x-gap-w,y-h/2],[x-w/2,y-gap-h],[x-w/2,y+gap],
        [x+gap,y-h-7],[x-gap-w,y+7],[x-gap-w,y-h-7],[x+gap,y+7]]){
        if(left<2||top<2||left+w>width-2||top+h>height-3)continue;
        if(blocks.some(b=>left<b.x+b.w&&left+w>b.x&&top<b.y+b.h&&top+h>b.y))continue;
        c.lineWidth=4;c.strokeStyle='#0a1b2f';c.strokeText(s.name,left+5,top+h/2);
        c.fillStyle=focus(s)?'#ffdb86':bold?'#ffffff':'#d8e6f4';
        c.fillText(s.name,left+5,top+h/2);
        blocks.push({x:left,y:top,w,h});
        if(s.choices.length)hits.push({x:left,y:top,w,h,station:s});
        break;
      }
    }
    c.save();
    c.translate(marker.x,marker.y);c.rotate(angle);
    if(detailed())c.scale(.5,.5);
    c.beginPath();c.arc(0,0,21,0,Math.PI*2);
    c.fillStyle='#ffb64a40';c.fill();
    c.lineWidth=1.5;c.strokeStyle='#ffcc73';c.stroke();
    c.beginPath();c.moveTo(0,-15);c.lineTo(11,12);c.lineTo(0,7);c.lineTo(-11,12);c.closePath();
    c.strokeStyle='#09162c';c.lineWidth=5;c.stroke();
    c.fillStyle='#ffb548';c.fill();c.lineWidth=2;c.strokeStyle='#fff';c.stroke();
    c.restore();
  }

  function fit(){
    overview=true;
    const xs=rail.stations.map(s=>s.p.x),ys=rail.stations.map(s=>s.p.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    scale=Math.min(Math.max(width-98,100)/(right-left),Math.max(height-122,75)/(bottom-top));
    center.set((left+right)/2+15/scale,(top+bottom)/2+20/scale);
    render();
  }
  function locate(){
    chosen=undefined;
    overview=false;
    selected=undefined;
    center.copy(player);scale=switching()?3.6:Math.max(100,Math.min(width,height))/14200;
    info();render();
  }
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    if(overview)fit();else render();
  }
  function move(factor:number,x=width/2,y=height/2,dx=0,dy=0){
    overview=false;
    const newScale=clamp(scale*factor,Math.min(width/140000,height/93000),8);
    center.x=clamp(center.x+(x-width/2)/scale-(x+dx-width/2)/newScale,-72000,50500);
    center.y=clamp(center.y+(y-height/2)/scale-(y+dy-height/2)/newScale,-16000,59000);
    const was=detailed();scale=newScale;if(was!==detailed())info();
    render();
  }
  const point=(e:PointerEvent|WheelEvent)=>{
    const box=canvas.getBoundingClientRect();
    return new Vector2(e.clientX-box.left,e.clientY-box.top);
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    const {x,y}=point(e);
    move(Math.exp(clamp(-e.deltaY*(e.deltaMode ? .06 : .002),-.65,.65)),x,y);
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0||fingers.size===2)return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,point(e));
    tap=fingers.size===1?point(e):undefined;
    canvas.style.cursor='grabbing';
  };
  function hit(p:Vector2){
    const candidates=hits.filter(h=>p.x>=h.x&&p.x<=h.x+h.w&&p.y>=h.y&&p.y<=h.y+h.h);
    const offset=(h:Hit)=>Math.hypot(p.x-h.x-h.w/2,p.y-h.y-h.h/2);
    return candidates.sort((a,b)=>offset(a)-offset(b))[0]?.station;
  }
  canvas.onpointermove=e=>{
    const cur=point(e),prev=fingers.get(e.pointerId);
    if(!prev){if(!fingers.size)canvas.style.cursor=detailed()?(diagram.pick(cur)?'pointer':'grab'):hit(cur)||pins.some(t=>Math.hypot(t.x-cur.x,t.y-cur.y)<10)?'pointer':'grab';return}
    if(tap&&tap.distanceTo(cur)>5)tap=undefined;
    const other=[...fingers.values()].find(v=>v!==prev);
    if(other){
      const start=other.clone().lerp(prev,.5);
      move(cur.distanceTo(other)/Math.max(1,prev.distanceTo(other)),start.x,start.y,(cur.x-prev.x)/2,(cur.y-prev.y)/2);
    }else if(!tap)move(1,prev.x,prev.y,cur.x-prev.x,cur.y-prev.y);
    fingers.set(e.pointerId,cur);
  };
  const confirmation=document.querySelector<HTMLDialogElement>('#atlas-confirm')!;
  const lines=confirmation.querySelector<HTMLElement>('#transfer-lines')!;
  function askToVisit(s:Station){
    confirmation.querySelector('h2')!.textContent='Pindah ke '+s.name+'?';
    const active=Math.max(0,s.choices.findIndex(d=>d.id===currentLine()));
    lines.replaceChildren(...s.choices.map(({id,code},i)=>{
      const option=document.createElement('label');
      const radio=document.createElement('input');
      radio.type='radio';radio.name='platform';radio.value=String(i);radio.checked=i===active;
      radio.hidden=s.choices.length===1;
      const badge=document.createElement('b');
      badge.textContent=code;
      badge.style.backgroundColor=colors.get(id)!;
      option.append(badge,lineName(id),radio);
      return option;
    }));
    confirmation.showModal();
  }
  confirmation.querySelector<HTMLButtonElement>('#transfer-cancel')!.onclick=()=>confirmation.close();
  confirmation.querySelector<HTMLButtonElement>('#transfer-go')!.onclick=()=>{
    const option=lines.querySelector<HTMLInputElement>('input:checked');
    if(!pos.canVisit||!selected||!option||!confirmation.open)return;
    const {id,index}=selected.choices[Number(option.value)];
    confirmation.close();
    dismiss();
    visit(id,index);
  };
  function choose(p:Vector2){
    pending=undefined;
    if(hub&&!level&&diagram.pick(p,id=>floor(id)===1)&&diagram.pick(p,id=>floor(id)===2)){
      pending=p;target=undefined;info();el('name').textContent='Pilih lantai: Atas atau Bawah';return;
    }
    const choice=diagram.pick(p,allow);
    if(!choice){target=undefined;info();return}
    const {r,divert,locked}=choice;
    if(locked||blocked(r)){target=undefined;info();el('name').textContent=r.name+' · Terkunci';el('detail').textContent='Tunggu rangkaian keluar dari area wesel.';return}
    target=r;setRoad(r,divert?'branch':'main');traffic=undefined;render();info();
    if(r.name==='Citayam')el('name').textContent=divert?'Ke Nambo':'Ke Bogor';
  }
  canvas.onpointerup=e=>{
    if(!fingers.delete(e.pointerId))return;
    if(tap&&tap.distanceTo(point(e))<6){
      const p=point(e);
      if(switching()){
        tap=undefined;canvas.style.cursor='grab';
        if(!detailed()){
          const station=hit(p);if(station)center.copy(station.p);else center.add(p.sub(new Vector2(width/2,height/2)).divideScalar(scale));
          overview=false;scale=3.6;target=undefined;info();render();return;
        }
        choose(p);return;
      }
      const pin=pins.filter(t=>Math.hypot(t.x-p.x,t.y-p.y)<=10)
        .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
      chosen=pin?.train;
      selected=chosen?undefined:hit(p);
      info();render();
      if(selected&&pos.canVisit)askToVisit(selected);
    }
    tap=undefined;canvas.style.cursor='grab';
  };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{fingers.delete(e.pointerId);tap=undefined;canvas.style.cursor='grab'};
  el('plus').onclick=()=>move(1.6);
  el('minus').onclick=()=>move(1/1.6);
  el('locate').onclick=locate;
  el('fit').onclick=()=>{fit();info()};
  el('close').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    switch(e.key){
      case 'ArrowUp':move(1,0,0,0,64);break;
      case 'ArrowDown':move(1,0,0,0,-64);break;
      case 'ArrowLeft':move(1,0,0,64,0);break;
      case 'ArrowRight':move(1,0,0,-64,0);break;
      case 'Home':locate();break;
      case '0':fit();break;
      case '+':case '=':move(1.4);break;
      case '-':move(1/1.4);break;
      default:return;
    }
    e.preventDefault();
  };
  function dismiss(){
    fingers.clear();tap=undefined;dialog.close();
  }
  function close(){
    if(confirmation.open){confirmation.close();return}
    if(!dialog.open)return;
    dismiss();
    resume();
  }
  window.addEventListener('resize',()=>{if(dialog.open)resize()});
  function open(position:Position){
    pos=position;
    hub='';pending=undefined;
    target=undefined;
    traffic=enabled()?scheduledTrains(pos.seconds,pos.service):undefined;
    chosen=undefined;
    const id=currentLine();
    rail=network(id);
    const tangent=rail.at(pos.z+8).sub(rail.at(pos.z-8)).normalize();
    player.copy(rail.at(pos.z)).addScaledVector(new Vector2(tangent.y,-tangent.x),pos.offset);
    if(pos.world)player.copy(pos.world);
    else if(!pos.canVisit){const v=trackPoint(pos.z,pos.dir??1);player.copy(sceneToMap(new Vector2(v.x,v.z)))}
    angle=pos.world?-pos.yaw:Math.atan2(-tangent.x,tangent.y)-pos.yaw;
    el('clock').textContent=pos.clock+' WIB';
    el('line').textContent=lineName();
    dialog.style.setProperty('--line-color',colors.get(id)!);
    dialog.showModal();
    overview=false;resize();locate();info();
    if(!terrain&&!loading){
      loading=true;
      loadTerrain().then(data=>{terrain=data;render()})
        .catch(()=>console.warn('Latar peta tidak tersedia.'))
        .finally(()=>{loading=false});
    }
  }
  return {open,close,dialog};
}

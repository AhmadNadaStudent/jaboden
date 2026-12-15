import {Vector2} from 'three';
import {currentLine,itinerary,lineName,manggarai,type LineChoice,type Stop} from './line';
import {surveyFor} from './geometry';

type Destination={id:LineChoice;index:number;code:string};
type Position={canVisit:boolean;z:number;offset:number;yaw:number;clock:string;here:Stop;next?:Stop;remaining?:number};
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
  function route(id:LineChoice,anchor=new Vector2(),index=0){
    const {points,measured}=surveyFor(id),stops=itinerary(id);
    const origin=anchor.clone().sub(measured(stops[index].z));
    const at=(z:number)=>measured(z).add(origin);
    const path=new Path2D();
    for(const [,x,y] of points)path.lineTo(origin.x+x,origin.y+y);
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
  const bogor=route(false),nambo=route(true);
  const loop=route('cikarang',bogor.anchor(manggarai),13);
  const lines=[bogor,nambo,loop,route('priuk'),route('rangkas',loop.anchor(16)),route('tangerang',loop.anchor(17))];
  const selected=lines.find(l=>l.id===active)!;
  return {stations:[...stations.values()],lines:[...lines.filter(l=>l!==selected),selected],at:selected.at};
}

async function loadTerrain(){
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
  function info(){
    el('tag').textContent=selected?'Stasiun  /  '+selected.choices.map(d=>d.code).join(' · '):'Posisi kamu';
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
    for(const {id,path} of rail.lines){
      const weight=(id===active?5:3.3)*(scale<.02 ? .72 : 1);
      stroke(path,'#031326',weight+3);
      stroke(path,colors.get(id)!,weight);
    }
    c.restore();

    const marker=project(player);
    const focus=(s:Station)=>s===selected||s.name===pos.next?.name||s.name===pos.here.name;
    const score=(s:Station)=>s===selected?20:focus(s)?10:(s.hub?5:0)+(s.active?1:0);
    const visible=rail.stations.map(s=>({s,...project(s.p)}))
      .filter(({x,y})=>x>=-10&&y>=-10&&x<=width+10&&y<=height+10)
      .sort((a,b)=>score(b.s)-score(a.s));
    hits.length=0;
    const blocks=[{x:marker.x-20,y:marker.y-20,w:40,h:40},
      {x:width-80,y:height/2-136,w:80,h:272},
      {x:width-158,y:width<=555?0:height-65,w:158,h:65},
      {x:0,y:height-125,w:Math.min(340,width-72),h:125}];
    for(const {s,x,y} of visible){
      const r=s===selected?8:focus(s)||s.hub?5.5:scale<.02?2.7:4;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=s===selected?'#ffd477':'#f4fbff';c.fill();
      c.lineWidth=2;c.strokeStyle='#071526';c.stroke();
      hits.push({x:x-10,y:y-10,w:20,h:20,station:s});
      blocks.push({x:x-r,y:y-r,w:2*r,h:2*r});
    }
    c.textBaseline='middle';
    for(const {s,x,y} of visible){
      const bold=focus(s)||s.hub,size=bold?15:13;
      c.font=(bold?'700 ':'500 ')+size+'px "Segoe UI",sans-serif';
      const w=c.measureText(s.name).width+10,h=size+6;
      const gap=Math.hypot(x-marker.x,y-marker.y)<22?22:8;
      for(const [left,top] of [[x+gap,y-h/2],[x-gap-w,y-h/2],[x-w/2,y-gap-h],[x-w/2,y+gap],
        [x+gap,y-h-7],[x-gap-w,y+7],[x-gap-w,y-h-7],[x+gap,y+7]]){
        if(left<2||top<2||left+w>width-2||top+h>height-3)continue;
        if(blocks.some(b=>left<b.x+b.w&&left+w>b.x&&top<b.y+b.h&&top+h>b.y))continue;
        c.lineWidth=4;c.strokeStyle='#0a1b2f';c.strokeText(s.name,left+5,top+h/2);
        c.fillStyle=focus(s)?'#ffdb86':bold?'#ffffff':'#d8e6f4';
        c.fillText(s.name,left+5,top+h/2);
        blocks.push({x:left,y:top,w,h});
        hits.push({x:left,y:top,w,h,station:s});
        break;
      }
    }
    c.save();
    c.translate(marker.x,marker.y);c.rotate(angle);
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
    overview=false;
    selected=undefined;
    center.copy(player);scale=Math.max(100,Math.min(width,height))/14200;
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
    const newScale=clamp(scale*factor,Math.min(width/140000,height/93000),2);
    center.x=clamp(center.x+(x-width/2)/scale-(x+dx-width/2)/newScale,-72000,50500);
    center.y=clamp(center.y+(y-height/2)/scale-(y+dy-height/2)/newScale,-16000,59000);
    scale=newScale;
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
    if(!prev){if(!fingers.size)canvas.style.cursor=hit(cur)?'pointer':'grab';return}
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
  canvas.onpointerup=e=>{
    if(!fingers.delete(e.pointerId))return;
    if(tap&&tap.distanceTo(point(e))<6){
      selected=hit(point(e));info();render();
      if(selected&&pos.canVisit)askToVisit(selected);
    }
    tap=undefined;canvas.style.cursor='grab';
  };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{fingers.delete(e.pointerId);tap=undefined;canvas.style.cursor='grab'};
  el('plus').onclick=()=>move(1.6);
  el('minus').onclick=()=>move(1/1.6);
  el('locate').onclick=locate;
  el('fit').onclick=fit;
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
    const id=currentLine();
    rail=network(id);
    const tangent=rail.at(pos.z+8).sub(rail.at(pos.z-8)).normalize();
    player.copy(rail.at(pos.z)).addScaledVector(new Vector2(tangent.y,-tangent.x),pos.offset);
    angle=Math.atan2(-tangent.x,tangent.y)-pos.yaw;
    el('clock').textContent=pos.clock+' WIB';
    el('line').textContent=lineName();
    dialog.style.setProperty('--line-color',colors.get(id)!);
    dialog.showModal();
    overview=false;resize();locate();
    if(!terrain&&!loading){
      loading=true;
      loadTerrain().then(data=>{terrain=data;render()})
        .catch(()=>console.warn('Latar peta tidak tersedia.'))
        .finally(()=>{loading=false});
    }
  }
  return {open,close,dialog};
}

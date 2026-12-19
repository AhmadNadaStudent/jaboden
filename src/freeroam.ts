import {Driving} from './driving';
import {itinerary,currentLine,noseZ,stops,type LineChoice} from './line';
import {citayam,mode,roads,setRoad,trunk,manual,isRoadLocked,physical} from './dispatch';
import {trackPoint} from './geometry';
import {setTraffic,scheduledTrains} from './network';

class TestDrive extends Driving {
  unlimited=false;
  get arrived(){return false}
  get overrun(){return false}
  get finished(){return false}
  get guidance(){return 'Freeroam · '+(this.unlimited?'Unlimited':this.limit+' km/jam')}
  get pedalCountdown(){return this.unlimited?0:super.pedalCountdown}
  tick(dt:number){
    if(this.unlimited){
      this.elapsed+=dt;
      const a=this.emergency?-2:this.notch*(this.notch>0?1.5:.5);
      const before=this.position;
      this.speed=Math.max(0,this.speed+a*dt);this.distance+=this.speed*this.direction*this.gear*dt;
      this.stopAtBuffer(before);
    }else super.tick(dt);
    const z=Math.max(stops[0].z-(this.direction<0?155:0),Math.min(stops.at(-1)!.z,this.position));
    if(Math.abs(z-this.position)>.001){this.distance=z-noseZ;this.speed=this.notch=0}
    while(this.remaining<=0&&this.next!==this.end)this.next+=this.direction;
  }
}
export function devMenu(initial:Driving,install:(id:LineChoice,make:()=>Driving)=>void,map:()=>void){
  const menu=document.createElement('details');menu.id='roam';menu.open=true;
  menu.innerHTML=`<summary>Dev Menu · Freeroam</summary><output></output>
  <label>Lintas<select id="fr-line"></select></label><select id="fr-stop" aria-label="Stasiun"></select>
  <label>Chainage (m)<input id="fr-z" type="number" step="any"></label>
  <select id="fr-track" aria-label="Jalur"><option value="1">Rel pergi</option><option value="-1">Rel balik</option><option value="2">Belok pergi</option><option value="-2">Belok balik</option></select>
  <button id="fr-go">Teleport</button><button id="fr-reverse">Balik kabin</button>
  <label>Unlimited Speed<input type="checkbox" id="fr-unlimited"></label>
  <label>km/jam<input type="number" min="0" value="160" id="fr-speed"></label><button id="fr-set">Set kecepatan</button>
  <label>Jam<input type="time" id="fr-time"></label><label>Skala waktu<select id="fr-scale">${[0,.25,1,2,5,10].map(x=>`<option ${x===1?'selected':''}>${x}</option>`).join('')}</select></label>
  <label>Paksa hijau<input type="checkbox" id="fr-green"></label><label>NPC<input type="checkbox" id="fr-npc" checked></label>
  <button id="fr-reset">Reset NPC</button><button id="fr-orbit">Orbit jauh</button>
  <button id="fr-next">Alihkan wesel</button><button id="fr-map">Peta wesel</button><small></small>`;
  const style=document.createElement('style');style.textContent=`#roam{position:fixed;right:12px;top:76px;width:246px;max-height:72vh;overflow:auto;z-index:1000;background:#071929ed;color:#deefff;border:1px solid #41617b;border-radius:12px;padding:12px;font:13px/1.6 system-ui;pointer-events:auto}#roam summary{cursor:pointer;color:#77e5ff;font-weight:700}#roam output,#roam small{display:block;white-space:pre-line;font:12px/1.5 monospace;color:#ffd794}#roam label{display:flex;justify-content:space-between;align-items:center}#roam :is(button,input,select){background:#183955;color:white;border:1px solid #446580;border-radius:6px;padding:5px;margin:2px;max-width:96%}#roam input{width:105px}#roam input[type=checkbox]{width:auto}#roam button{cursor:pointer}`;
  document.head.append(style);document.body.append(menu);
  for(const event of ['keydown','keyup','pointerdown','wheel'])menu.addEventListener(event,e=>e.stopPropagation());
  const get=(id:string)=>menu.querySelector<HTMLInputElement>('#fr-'+id)!;
  const ids:LineChoice[]=[false,true,'cikarang','priuk','rangkas','tangerang'];
  const names=['Bogor','Nambo','Cikarang','Tanjung Priuk','Rangkasbitung','Tangerang'];
  get('line').innerHTML=names.map((n,i)=>`<option value="${i}">${n}</option>`).join('');
  const line=()=>ids[+get('line').value];
  const list=()=>{get('stop').innerHTML=itinerary(line()).map(s=>`<option value="${s.z}">${s.name}</option>`).join('');get('z').value=get('stop').value};
  get('line').onchange=list;get('stop').onchange=()=>get('z').value=get('stop').value;
  let ride:Driving=initial,last=0,frames=0;
  const state={scale:1,green:false,far:false,update};
  function jump(id:LineChoice,z:number,dir:number,keep=false){
    const old=ride;
    install(id,()=>{
      const end=dir>0?stops.length-1:0;
      const r=new TestDrive(dir>0?0:stops.length-1,end,old.clock,-1);
      r.distance=Math.max(stops[0].z-(dir<0?155:0),Math.min(stops.at(-1)!.z,z))-noseZ;
      r.unlimited=get('unlimited').checked;
      if(keep){r.speed=old.speed;r.notch=old.notch;r.camera=old.camera;r.gear=old.gear}
      r.tick(0);ride=r;return r;
    });
    get('line').value=String(ids.indexOf(id));list();get('z').value=String(ride.position);get('track').value=String(dir);
  }
  get('go').onclick=()=>{
    const z=get('z').valueAsNumber,choice=+get('track').value,dir=Math.sign(choice);if(!Number.isFinite(z))return;
    const at=physical(line(),z,dir);
    const r=roads.find(r=>r.line===trunk(line(),z)&&r.dir===at.dir&&at.z>=r.a&&at.z<=r.b);
    if(!r&&Math.abs(choice)===2){menu.querySelector('small')!.textContent='Tidak ada belokan di titik ini';return}
    if(r&&isRoadLocked(r,scheduledTrains(ride.clock,ride.service))){menu.querySelector('small')!.textContent='Wesel terkunci oleh NPC';return}
    if(r)setRoad(r,Math.abs(choice)===2?'branch':'main');jump(line(),z,dir);
  };
  get('reverse').onclick=()=>jump(currentLine(),ride.position,-ride.direction);
  get('unlimited').onchange=()=>{(ride as TestDrive).unlimited=get('unlimited').checked;ride.emergency=false;ride.control('Space')};
  get('set').onclick=()=>{const v=get('speed').valueAsNumber;if(Number.isFinite(v))ride.speed=Math.max(0,Math.min(v,get('unlimited').checked?Infinity:ride.limit))/3.6};
  get('scale').onchange=()=>state.scale=+get('scale').value;
  get('green').onchange=()=>state.green=get('green').checked;
  get('npc').onchange=()=>setTraffic(get('npc').checked);
  get('reset').onclick=()=>{setTraffic(false);get('npc').checked=true;setTraffic(true)};
  get('time').onchange=()=>{const t=get('time').valueAsNumber;if(Number.isFinite(t))ride.elapsed=t/1000-ride.startTime};
  get('orbit').onclick=()=>{state.far=!state.far;ride.camera=state.far?2:1};get('map').onclick=map;
  const ahead=()=>{
    const {z,dir}=physical(currentLine(),ride.position,ride.direction);
    const distance=(r:typeof citayam)=>dir>0?r.a-z:z-r.b;
    return [...roads,citayam].filter(r=>r.line===trunk(currentLine(),z)&&r.dir===dir&&distance(r)>=0).sort((a,b)=>distance(a)-distance(b))[0];
  };
  get('next').onclick=()=>{
    const r=ahead();if(!r)return;
    const locked=isRoadLocked(r,scheduledTrains(ride.clock,ride.service),{line:currentLine(),front:ride.position,dir:ride.direction});
    menu.querySelector('small')!.textContent=locked?'Wesel terkunci':'';
    if(!locked)setRoad(r,mode(r)==='branch'?'main':'branch');
  };
  function update(now:number){
    if(typeof currentLine()==='boolean'&&ride.direction===1&&ride.position>=citayam.a-20&&ride.position<citayam.a+200&&mode(citayam)!=='auto'&&currentLine()!==(mode(citayam)==='branch'))jump(mode(citayam)==='branch',ride.position,1,true);
    frames++;if(now-last<300)return;
    const z=ride.position,p=trackPoint(z,ride.direction),r=ahead();
    menu.querySelector('output')!.textContent=`${names[ids.indexOf(currentLine())]} · ${Math.round(ride.speed*3.6)} km/jam · ${Math.round(frames*1000/(now-last))} FPS\nXYZ ${p.toArray().map(x=>x.toFixed(1)).join(' ')}\n${z.toFixed(1)} m · ${manual(currentLine(),z,ride.direction)?.name??(ride.direction>0?'Pergi':'Balik')}\nWesel: ${r?.name??'—'} ${r?mode(r):''}`;
    frames=0;last=now;
  }
  jump(currentLine(),initial.position,initial.direction);return state;
}

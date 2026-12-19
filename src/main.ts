import {packBoards,packPaint} from './batches';
import {syncCurves,updateCurves} from './curveRuntime';
import {applyOverridesToContainer,initOverrides,syncCustomObjects} from './overrides';
import {initSfxOverrides} from './sfxOverrides';
import {effects,focalPixels,setupFps,setupGraphics,configureShadows,graphics} from './graphics';
import {setupDisplay} from './offline';
import * as T from 'three';
import { canWalk, createStation } from './station';
import { loadEnvironment } from './surfaces';
import { stationFilm, sunDir, updateDaylight } from './optics';
import { createCab } from './cab';
import { Driving } from './driving';
import {stationPicker} from './picker';
import {createAtlas} from './atlas';
import {routeMap} from './minimap';
import { stops, marker, platformBounds, manggarai, west, isRegional, isWest, lineName, noseZ, trainX, isNambo, itinerary, selectLine, isPriuk, isLoop, currentLine, passes, type LineChoice } from './line';
import {crossingScene} from './crossingScene';
import {nightLighting} from './night';
import { setDestination } from './series205';
import { createRun, lightWindows } from './route';
import { clockLabel, departures } from './operations';
import {trafficScene,localTraffic,type Player} from './fleet';
import { signalSystem } from './signals';
import {layout,platformSide,parallelX} from './layout';
import { trainPose, trackPoint, locationAt, pose } from './geometry';
import { trainAudio } from './audio';
import { createTrainMotion, type MotionSetting } from './motion';
import {analogStick,cameraGestures,orbit} from './gestures';
import './style.css';

const settingsToggle = document.querySelector<HTMLButtonElement>('#settings-toggle')!;
const settingsPanel = document.querySelector<HTMLElement>('#settings-panel')!;
setupDisplay();
setupGraphics();
const fps=setupFps();
const sound = trainAudio(settingsToggle, undefined, settingsPanel);
const experience = document.querySelector<HTMLElement>('#experience')!;
const viewport = document.querySelector<HTMLElement>('#viewport')!;
const entry = document.querySelector<HTMLButtonElement>('#enter')!;
const exploreStop = document.querySelector<HTMLButtonElement>('#explore-stop')!;
const drive = document.querySelector<HTMLButtonElement>('#drive')!;
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!;
const cabHud = document.querySelector<HTMLElement>('#cab-hud')!;
const speedText = document.querySelector<HTMLElement>('#speed')!;
const notchText = document.querySelector<HTMLElement>('#notch')!;
const remainingText = document.querySelector<HTMLElement>('#remaining')!;
const guidanceText = document.querySelector<HTMLElement>('#guidance')!;
const progress = document.querySelector<HTMLElement>('#progress')!;
const title = document.querySelector<HTMLElement>('#scene-title')!;
const reset = document.querySelector<HTMLButtonElement>('#reset')!;
const controls = document.querySelector<HTMLElement>('#control-hint')!;
const crosshair = document.querySelector<HTMLElement>('.crosshair')!;
const touchControls = document.querySelector<HTMLElement>('.touch-controls')!;
const coarse = matchMedia('(pointer: coarse)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motion = createTrainMotion(reduceMotion.matches);
function syncMotionUi() {
  const cfg = motion.get();
  for (const input of settingsPanel.querySelectorAll<HTMLInputElement>('input[data-motion]')) {
    const key = input.dataset.motion as MotionSetting;
    const pct = Math.round(cfg[key] * 100);
    if (input.value !== String(pct)) input.value = String(pct);
    const out = input.closest('label')?.querySelector('output');
    if (out) out.textContent = pct + '%';
  }
}
for (const input of settingsPanel.querySelectorAll<HTMLInputElement>('input[data-motion]')) {
  input.addEventListener('input', () => {
    motion.set(input.dataset.motion as MotionSetting, Number(input.value) / 100);
    syncMotionUi();
    updated = true;
  });
}
type ThrottleMode = 'slider' | 'stepper';
const throttleStorageKey = 'jaboden.throttle.v1';
const defaultThrottleMode = (): ThrottleMode => (coarse.matches ? 'stepper' : 'slider');
function readSavedThrottle(): ThrottleMode | null {
  try {
    const saved = localStorage.getItem(throttleStorageKey);
    if (saved === 'slider' || saved === 'stepper') return saved;
  } catch { /* Session only */ }
  return null;
}
let savedThrottle: ThrottleMode | null = readSavedThrottle();
const throttleHint = document.querySelector<HTMLElement>('#throttle-hint');
function applyThrottleMode(next: ThrottleMode) {
  cabHud.dataset.throttle = next;
  for (const btn of settingsPanel.querySelectorAll<HTMLButtonElement>('button[data-throttle-choice]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.throttleChoice === next));
  }
  if (throttleHint) {
    throttleHint.textContent = next === 'slider'
      ? 'Tuas Power dan Rem model geser vertikal, langsung tarik ke notch tujuan.'
      : 'Tombol Power + dan Rem − besar bertahap per notch, nyaman di layar sentuh.';
  }
}
function setThrottleMode(next: ThrottleMode | null) {
  savedThrottle = next;
  try {
    if (next) localStorage.setItem(throttleStorageKey, next);
    else localStorage.removeItem(throttleStorageKey);
  } catch { /* Session only */ }
  applyThrottleMode(next ?? defaultThrottleMode());
  updated = true;
}
for (const btn of settingsPanel.querySelectorAll<HTMLButtonElement>('button[data-throttle-choice]')) {
  btn.addEventListener('click', () => {
    const chosen = btn.dataset.throttleChoice;
    if (chosen === 'slider' || chosen === 'stepper') setThrottleMode(chosen);
  });
}
coarse.addEventListener?.('change', () => {
  if (!savedThrottle) applyThrottleMode(defaultThrottleMode());
});
applyThrottleMode(savedThrottle ?? defaultThrottleMode());

settingsPanel.querySelector<HTMLButtonElement>('#settings-reset')?.addEventListener('click', () => {
  sound.resetVolumes();
  sound.setAnnouncerMode('mixed');
  sound.setConductor('auto');
  motion.resetConfig();
  syncMotionUi();
  setThrottleMode(null);
  updated = true;
});
syncMotionUi();
const keys = new Set<string>();
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const spawn = { x: 2.14, z: 23.4, yaw: .018, pitch: -.038 };
const eyeHeight = 1.66;
const routeDialog=document.querySelector<HTMLDialogElement>('#routes')!;
const originSelect=document.querySelector<HTMLSelectElement>('#origin')!;
const endSelect=document.querySelector<HTMLSelectElement>('#end')!;
const routeLabel=document.querySelector<HTMLElement>('#itinerary')!;
const routeHint=document.querySelector<HTMLElement>('#route-hint')!;
const stationName=document.querySelector<HTMLElement>('#station-name')!;
const segment=document.querySelector<HTMLElement>('#segment')!;
const departureSelect=document.querySelector<HTMLSelectElement>('#departure')!;
const clockText=document.querySelector<HTMLElement>('#clock')!;
const limitText=document.querySelector<HTMLElement>('#taspat')!;
const pedalAlert=document.querySelector<HTMLElement>('#pedal-alert')!;
const pedalTime=document.querySelector<HTMLElement>('#pedal-time')!;
const signalText=document.querySelector<HTMLElement>('#signal')!;
const power=document.querySelector<HTMLInputElement>('#power')!;
const brake=document.querySelector<HTMLInputElement>('#brake')!;
const notchMeter=document.querySelector<HTMLElement>('.notch-meter')!;
const handleNotch=document.querySelector<HTMLElement>('#handle-notch')!;
const notchFillPower=document.querySelector<HTMLElement>('#notch-fill-power')!;
const notchFillBrake=document.querySelector<HTMLElement>('#notch-fill-brake')!;
const powerButton=document.querySelector<HTMLButtonElement>('.handles [data-control="KeyW"]')!;
const brakeButton=document.querySelector<HTMLButtonElement>('.handles [data-control="KeyX"]')!;
const forward=document.querySelector<HTMLButtonElement>('[data-control="KeyF"]')!;
const backward=document.querySelector<HTMLButtonElement>('[data-control="KeyR"]')!;
function syncHandles(run:Driving){
  for(const input of [power,brake]){
    const traction=input===power;
    const value=Math.max(0,run.notch*(traction?1:-1));
    const display=(traction?'P':'B')+value;
    if(input.getAttribute('aria-valuetext')!==display){
      input.setAttribute('aria-valuetext',display);
      input.nextElementSibling!.textContent=display;
      input.style.setProperty('--fill',100*value/Number(input.max)+'%');
    }
    input.value=String(value);
    input.disabled=run.emergency||run.arrived;
  }
  const label=run.label;
  if(handleNotch.textContent!==label)handleNotch.textContent=label;
  const state=run.emergency?'emergency':run.notch>0?'power':run.notch<0?'brake':'neutral';
  if(notchMeter.dataset.state!==state)notchMeter.dataset.state=state;
  const pPct=(run.emergency?0:100*Math.max(0,run.notch)/5)+'%';
  const bPct=(run.emergency?100:100*Math.max(0,-run.notch)/8)+'%';
  if(notchFillPower.style.width!==pPct)notchFillPower.style.width=pPct;
  if(notchFillBrake.style.width!==bPct)notchFillBrake.style.width=bPct;
  const maxNotch=run.overrun&&run.gear>0?0:5;
  powerButton.disabled=run.emergency||run.arrived||run.notch>=maxNotch;
  brakeButton.disabled=run.emergency||run.arrived||run.notch<=-8;
  forward.setAttribute('aria-pressed',String(run.gear===1));
  backward.setAttribute('aria-pressed',String(run.gear===-1));
}
const gearText=document.querySelector<HTMLElement>('#gear')!;
const params=new URLSearchParams(location.search);
const branchSelect=document.querySelector<HTMLSelectElement>('#branch')!;
const visitors=document.querySelector<HTMLButtonElement>('#visit')!;
const picker=stationPicker();
const map=routeMap(document.querySelector<HTMLCanvasElement>('#route-map')!);
const lineKey=(branch:LineChoice)=>typeof branch==='string'?branch:branch?'nambo':'bogor';
const choice=(value:string|null):LineChoice=>value==='rangkas'||value==='tangerang'||value==='priuk'||value==='cikarang'?value:value==='nambo';
const requested=choice(params.get('line'));
const initial=itinerary(requested);
const stationAt=(key:string,fallback:number)=>{
  const n=Number(params.get(key)??fallback);
  return Number.isInteger(n)&&initial[n]?n:fallback;
};
let visit=stationAt('station',typeof requested==='string'?0:manggarai);
let from=stationAt('from',visit);
let to=stationAt('to',params.get('start')==='manggarai'?manggarai+1:initial.length-1);
function validEnd(branch:LineChoice,a:number,b:number){
  const list=itinerary(branch);
  if(list[b]&&b!==a&&!passes(list[a],b-a)&&!passes(list[b],b-a))return b;
  return a===list.length-1||passes(list[a],1)?0:list.length-1;
}
to=validEnd(requested,from,to);
const selectedTime=(a:number,b:number,t:number,branch:LineChoice)=>{
  const entries=departures(a,b,branch);
  return entries.reduce((v,w)=>Math.abs(v.time-t)<=Math.abs(w.time-t)?v:w).time;
};
let startTime=selectedTime(from,to,Number(params.get('time'))||17*3600,requested);
let worldClock=startTime;
const branchChoice=()=>choice(branchSelect.value);
const lastIndex=()=>itinerary(branchChoice()).length-1;
const originButton=document.querySelector<HTMLButtonElement>('#choose-origin')!;
const endButton=document.querySelector<HTMLButtonElement>('#choose-end')!;
function practicePair(branch:LineChoice){
  if(branch==='rangkas')return [9,10];
  if(branch==='tangerang')return [1,2];
  if(branch==='priuk')return [2,1];
  if(branch==='cikarang')return [5,6];
  return [manggarai,manggarai+1];
}
function routeOptions(branch:LineChoice){
  const loop=branch==='cikarang';
  branchSelect.value=lineKey(branch);
  routeDialog.dataset.west=isWest(branch)?branch:'';
  const start=itinerary(branch)[0].name;
  routeDialog.classList.toggle('loop',loop);
  routeDialog.classList.toggle('priuk',branch==='priuk');
  document.querySelector('#whole-line')!.textContent=loop?'Via Manggarai':'Dari '+start;
  document.querySelector('#reverse')!.textContent=loop?'Via Pasar Senen':'Ke '+start;
  const list=itinerary(branch);
  document.querySelector('#practice')!.textContent=practicePair(branch).map(i=>list[i].name).join(' → ');
  for(const select of [originSelect,endSelect]){
    select.replaceChildren(...itinerary(branch).map((s,i)=>new Option(s.code+'  '+s.name,String(i))));
  }
}
function travelUrl(branch:LineChoice,a:number,b:number,t:number,platform:number){
  const url=new URL(location.href);
  url.search=new URLSearchParams({line:lineKey(branch),from:String(a),to:String(b),time:String(t),station:String(platform)}).toString();
  return url;
}
function updateStationName(){
  const stop=stops[visit];
  const label=visitors.querySelector('strong')!;
  label.textContent=stop.code==='TP04'&&viewport.clientWidth<600?'JIS':stop.name;
  label.title=stop.name;
}
function stationLabel(){
  const stop=stops[visit];
  visitors.dataset.west=west??'';
  const key=west?west[0]+visit:isPriuk?'p'+visit:isLoop?'c'+stops.findIndex(s=>s.name===stop.name):(isNambo&&visit>20?'n':'b')+visit;
  visitors.value=key;
  visitors.classList.toggle('loop',isLoop);
  visitors.classList.toggle('priuk',isPriuk);
  visitors.querySelector('.line-mark b')!.textContent=stop.code.slice(0,-2);
  visitors.querySelector('.line-mark span')!.textContent=stop.code.slice(-2);
  updateStationName();
  const tracks=layout(stop).numbers;
  document.querySelector('.track-mark')!.textContent=!isRegional&&visit===manggarai?'11 · 12':tracks.length===1?String(tracks[0]):Math.min(...tracks)+' – '+Math.max(...tracks);
  const footer=document.querySelector('.place')!;
  footer.lastElementChild!.textContent=lineName()+' · JR 205-46';
  footer.removeAttribute('aria-label');
  viewport.setAttribute('aria-label','Peron '+stop.name);
}
function summary(){
  const loop=isLoop&&stops[from].name===stops[to].name;
  const label=loop?stops[from].name+' ↻ '+(from<to?'via Manggarai':'via Pasar Senen'):stops[from].name+' → '+stops[to].name;
  routeLabel.textContent=label+' · '+clockLabel(worldClock);
}
function refreshTrip(){
  const branch=branchChoice(),list=itinerary(branch);
  const i=Number(originSelect.value);
  for(const option of endSelect.options)option.disabled=validEnd(branch,i,Number(option.value))!==Number(option.value);
  const j=validEnd(branch,i,Number(endSelect.value));
  endSelect.value=String(j);
  originButton.textContent=list[i].name;
  endButton.textContent=list[j].name;
  const distance=Math.abs(list[j].z-list[i].z)/1000;
  const options=departures(i,j,branch);
  const previous=Number(departureSelect.value)||startTime;
  departureSelect.replaceChildren(...options.map(t=>new Option(clockLabel(t.time)+' WIB   ·   KA '+t.id+'   ·   '+t.end,String(t.time))));
  departureSelect.value=String(options.reduce((a,b)=>Math.abs(a.time-previous)<=Math.abs(b.time-previous)?a:b).time);
  const calls=list.slice(Math.min(i,j),Math.max(i,j)+1);
  if(i>j)calls.reverse();
  const served=calls.filter(s=>!passes(s,j-i));
  routeHint.textContent=served.length+' pemberhentian · '+distance.toLocaleString('id-ID',{maximumFractionDigits:2})+' km'+(branch==='cikarang'&&i!==j&&list[i].name===list[j].name?' · via '+(i<j?'Manggarai':'Pasar Senen'):'');
  document.querySelector('#stops')!.replaceChildren(...calls.map(s=>{
    const element=document.createElement('li');
    const badge=document.createElement('b');
    badge.textContent=s.code;
    element.append(badge,s.name+(passes(s,j-i)?' · lewat langsung':''));
    return element;
  }));
}
for(const [button,field] of [[originButton,originSelect],[endButton,endSelect]] as const){
  button.onclick=()=>{
    const branch=branchChoice();
    const rows=itinerary(branch).map((stop,i)=>({
      stop,id:String(i),disabled:field.options[i].disabled,
      note:stop.code==='TP04'?'Ke Jakarta Kota':branch!=='cikarang'?'':i<=11?'Sisi Manggarai':i>=26?'Sisi Pasar Senen':stop.code==='C04'?'Ke Kemayoran':'',
    }));
    picker.open(field===originSelect?'Berangkat dari':'Pilih tujuan',field.value,id=>{field.value=id;refreshTrip()},rows);
  };
}
function preset(start:number,finish:number){
  originSelect.value=String(start);
  endSelect.value=String(finish);
  refreshTrip();
}
originSelect.onchange=endSelect.onchange=refreshTrip;
branchSelect.onchange=()=>{
  const a=Number(originSelect.value),b=Number(endSelect.value);
  const reset=(originSelect.options.length!==itinerary(branchChoice()).length);
  routeOptions(branchChoice());
  if(reset)preset(0,lastIndex());else preset(a,b);
};
document.querySelector('#whole-line')!.addEventListener('click',()=>preset(0,lastIndex()));
document.querySelector('#reverse')!.addEventListener('click',()=>preset(lastIndex(),0));
document.querySelector('#practice')!.addEventListener('click',()=>{
  const [a,b]=practicePair(branchChoice());
  preset(a,b);
});
document.querySelector('#route-choice')!.addEventListener('click',()=>{
  departureSelect.replaceChildren();
  routeOptions(currentLine());
  preset(from,to);
  routeDialog.showModal();
});
document.querySelector('#select-route')!.addEventListener('click',()=>{
  worldClock=startTime=Number(departureSelect.value);
  from=Number(originSelect.value);to=Number(endSelect.value);
  const branch=branchChoice();
  const url=travelUrl(branch,from,to,startTime,from);
  selectLine(branch);
  history.replaceState(null,'',url);
  visit=from;
  stationLabel();
  relocate();
  summary();
  routeDialog.close();
  drive.focus();
});

let relocate=()=>{};
let mode: 'intro' | 'walking' | 'driving' | 'paused' = 'intro';
let run: Driving | undefined;
let locked = false;
let yaw = spawn.yaw;
let pitch = spawn.pitch;
let step = 0;
let frame = 0;
let updated = true;
let usesDrag = coarse.matches;
const stick=analogStick(touchControls.querySelector<HTMLElement>('.movement-pad')!);
let clearDrag=()=>{};
const exterior=document.querySelector<HTMLButtonElement>('[data-control="Digit2"]')!;
let pedalHeld = false;
const pedalButton=document.querySelector<HTMLButtonElement>('[data-control="Space"]')!;
let pedalTimer=0;
function pedal(held:boolean){
  if(held===pedalHeld)return;
  pedalHeld=held;
  sound.pedal(held);
  pedalButton.setAttribute('aria-pressed',String(held));
  clearTimeout(pedalTimer);
  if(held)pedalButton.classList.add('ack');
  else pedalTimer=window.setTimeout(()=>pedalButton.classList.remove('ack'),230);
}

const hornButton=document.querySelector<HTMLButtonElement>('[data-control="KeyH"]')!;
const hornHolds=new Set<string|number>();
function pressHorn(input:string|number,secondary:boolean){
  if(!run||mode!=='driving')return;
  if(!hornHolds.size)void sound.horn(secondary);
  hornHolds.add(input);
  hornButton.setAttribute('aria-pressed','true');
}
function releaseHorn(input?:string|number){
  if(!hornHolds.size)return;
  if(input===undefined)hornHolds.clear();
  else hornHolds.delete(input);
  if(hornHolds.size)return;
  hornButton.setAttribute('aria-pressed','false');
  sound.releaseHorn();
}

function setMode(next: typeof mode) {
  if(mode!==next){clearDrag();stick.reset();releaseHorn()}
  mode = next;
  experience.dataset.mode = mode;
  experience.dataset.trip = String(Boolean(run));
  const walking = mode === 'walking';
  const driving = mode === 'driving';
  const isPlaying = driving || walking;
  if(walking)sound.platform(stops[visit].name,worldClock);
  sound.setActive(isPlaying,run);
  const touch = coarse.matches;
  pedalAlert.querySelector('kbd')!.textContent=touch?'Pedal':'Spasi';
  crosshair.hidden = !walking || touch;
  touchControls.hidden = !walking || !touch;
  cabHud.hidden = !driving;
  pauseButton.hidden = !isPlaying || (walking && !usesDrag && !touch);
  fps.mode(walking,driving,pauseButton.hidden);
  reset.hidden = mode !== 'paused' && !(walking && usesDrag);
  reset.textContent = run ? 'Ulangi segmen' : 'Posisi awal';
  title.textContent = run?.finished ? run.guidance + ' · ' + Math.abs(run.remaining).toFixed(1) + ' m dari penanda'
    : run ? 'Perjalanan dijeda' : mode === 'intro' ? stops[visit].name : 'Penjelajahan dijeda';
  const here=mode==='paused'?run?.stoppedAt:undefined;
  exploreStop.hidden=here===undefined;
  if(here!==undefined){
    const name=stops[here].name;
    const label=run?.finished?'Lanjutkan eksplorasi':'Berhenti di sini';
    if(!run?.finished)title.textContent='Jeda di '+name;
    exploreStop.querySelector('span')!.textContent=label;
    exploreStop.setAttribute('aria-label',label+' di '+name);
    entry.textContent='Peron awal';
  }else entry.textContent = run ? 'Kembali ke peron' : mode === 'paused' ? 'Lanjutkan' : 'Masuk ke peron';
  drive.textContent = !run ? 'Mode masinis' : run.finished ? 'Coba lagi' : 'Lanjutkan mengemudi';
  reset.hidden ||= Boolean(run?.finished);
  const hints = walking
    ? [['WASD', 'Jalan'], ['Mouse', 'Lihat'], ['B', 'Masinis'], ['M', 'Peta'], ['Esc', 'Jeda']]
    : [['WASD', 'Jalan'], ['Mouse', 'Lihat'], ['Shift', 'Cepat']];
  if (touch) {
    controls.textContent = walking ? 'Geser untuk melihat' : 'Kontrol sentuh';
  } else if (usesDrag && walking) {
    controls.textContent = 'WASD jalan · Seret untuk melihat · B masinis · M peta · Esc jeda';
  } else {
    controls.replaceChildren();
    for (const [key, label] of hints) {
      const span = document.createElement('span');
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      span.append(kbd, label);
      controls.append(span);
    }
  }
}

function pause(focusEntry = true) {
  if (mode !== 'walking' && mode !== 'driving') return;
  keys.clear();
  pedal(false);
  setMode('paused');
  if (document.pointerLockElement) document.exitPointerLock();
  if (focusEntry) (run?.finished ? exploreStop : run ? drive : entry).focus({ preventScroll: true });
  updated = true;
}

async function start() {
  const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' });
  renderer.setClearColor(0x6c5e50);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-label', 'Peron interaktif. Gunakan tombol WASD atau panah untuk bergerak.');
  viewport.append(renderer.domElement);

  const camera = new T.PerspectiveCamera(58, 1, .075, 5350);
  camera.rotation.order = 'YXZ';
  const [environment] = await Promise.all([loadEnvironment(), initOverrides(), initSfxOverrides()]);
  const { scene, sun, hemi, train, place, setDoors, reflect, showManggarai } = createStation(graphics.compact, environment);
  configureShadows(renderer,sun);
  const line = createRun(environment,graphics.compact);
  for(const group of scene.children)if(group.userData.staticScenery){
    packPaint(group);
    applyOverridesToContainer(group, String(group.userData.physical ?? 'manggarai'));
  }
  syncCustomObjects(scene);
  syncCurves(scene);
  let dev:ReturnType<typeof import('./freeroam').devMenu>|undefined;
  if(import.meta.env.DEV && /^\/world\/?$/.test(location.pathname)){
    const {explore}=await import('./world');
    explore({fps,renderer,camera,scene,sun,hemi,train,place,showManggarai,line,
      initial:requested,index:visit,time:params.get('time')==='0'?0:Number(params.get('time'))||startTime,mobile:coarse.matches});
    return;
  }
  for(const group of scene.children)if(group.userData.staticScenery){
    if(renderer.extensions.has('WEBGL_multi_draw'))packBoards(group);
  }
  const signals=signalSystem();
  const fleet=trafficScene(scene,train,place);
  scene.add(signals.root);
  const cab = createCab();
  scene.add(line.root, cab.root);
  reflect(renderer,scene,train);
  const updateGates=crossingScene(scene);
  const night=nightLighting(scene,graphics.compact);
  const film = stationFilm(renderer, camera, scene, sun, coarse.matches);
  const direction = new T.Vector2();
  const origin = new T.Vector2();

  const zoom=(factor:number)=>{
    camera.zoom=factor===0?1:T.MathUtils.clamp(camera.zoom*factor,.76,4);
    camera.updateProjectionMatrix();
    updated=true;
  };
  function resize() {
    updateStationName();
    const width = viewport.clientWidth || 1;
    const height = viewport.clientHeight || 1;
    film.resize(width, height);
    camera.aspect = width / height;
    camera.fov = run && !run.outside ? (camera.aspect < .85 ? 84 : 68) : (camera.aspect < .85 ? 76 : 58);
    camera.updateProjectionMatrix();
    updated = true;
  }

  // Walk in track-local metres, then project each footstep onto the same
  // curve and grade used to place the station. Manggarai has its own mesh.
  const walkPos=new T.Vector2();
  const walkFrame=new T.Matrix4();
  const facing=new T.Quaternion();
  let arrival:{front:number;dir:number;destination:string}|undefined;
  function parkedDirection(){
    if(arrival)return arrival.dir;
    const {code}=stops[visit];
    return code==='TP04'||((west||code==='B22')&&to<visit)?-1:1;
  }
  const upperIsland=()=>parkedDirection()<0?trainX+parallelX(stops[visit].z):0;
  function parkedFront(){
    return arrival?.front??(!isRegional&&visit===manggarai?noseZ:marker(stops[visit],parkedDirection()));
  }
  function platformSign(){
    const dir=parkedDirection();
    return platformSide(stops[visit],dir)*dir;
  }
  function platformX(){
    const stop=stops[visit],track=parkedDirection()<0?parallelX(stop.z):trainX;
    return track+platformSign()*(stop.code==='C14'?4.175:4.35);
  }
  function onDeck(z:number){
    const stop=stops[visit],{lo,hi}=platformBounds(stop);
    return T.MathUtils.clamp(z,stop.z+Math.max(lo+3,parkedDirection()<0||west?-163:-158),stop.z+Math.min(hi-4,58));
  }
  function goToSpawn() {
    zoom(0);
    yaw = viewport.clientWidth / viewport.clientHeight < .85 ? .073 : spawn.yaw;
    pitch = spawn.pitch;
    step = 0;
    keys.clear();
    camera.position.set(spawn.x, eyeHeight, spawn.z);
    if(isRegional||visit!==manggarai){
      const sign=platformSign();
      const dir=parkedDirection();
      const front=parkedFront();
      walkPos.set(platformX()-sign*1.18,onDeck(front+dir*(arrival?-2.8:6.36)));
      yaw=dir<0?Math.PI-sign*.398:sign*.398;pitch=-.069;
      place(front,train,0,dir);
    }else if(arrival){
      const {front,dir}=arrival;
      camera.position.set(upperIsland()+dir*2.05,eyeHeight,onDeck(front-dir*6.6));
      yaw=(dir<0?Math.PI:0)-.45;pitch=-.069;
      place(front,train,0,dir);
    }
    if(arrival)setDoors(platformSide(stops[visit],arrival.dir),1);
    setDestination(arrival?.destination??stops[to].name);
    updated = true;
  }

  let shadowZ = -5;
  let nearby=false;
  let liveTraffic: ReturnType<typeof localTraffic> = [];
  let trafficClock=NaN,trafficView=NaN,trafficTrip:Driving|undefined;
  function observer(ride?:Driving):Player{
    const dir=ride?.direction??parkedDirection();
    const front=ride?.position??parkedFront();
    return {line:currentLine(),dir,front,service:ride?.service};
  }
  function currentTraffic(ride:Driving){
    if(trafficClock!==ride.clock||trafficView!==ride.viewZ||trafficTrip!==ride){
      trafficClock=ride.clock;trafficView=ride.viewZ;trafficTrip=ride;
      const player=observer(ride);
      liveTraffic=localTraffic(fleet.sample(ride.clock,player),player,ride.viewZ);
    }
    return liveTraffic;
  }
  function draw() {
    const z = run?.position ?? stops[visit].z;
    const previousSun=sunDir.clone();
    updateDaylight(run?.clock??worldClock,scene,sun,hemi);
    lightWindows(sunDir.y);
    const focus=run?.viewZ??z;

    signals.root.visible=!!run;
    if(run){
      const dir=run.direction;
      const traffic=currentTraffic(run);
      map(run,traffic);
      const {aspect,nearest}=signals.update(run,traffic,focus,dev?.green);
      signalText.dataset.aspect=String(aspect);
      signalText.textContent=Number.isFinite(nearest)?['Merah','Kuning','Hijau'][aspect]+' '+Math.round(nearest)+' m':'Sepur buntu';
      clockText.textContent=clockLabel(run.clock);
      limitText.textContent=String(run.limit);
      limitText.classList.toggle('excess',run.speed*3.6>run.limit+.5);
      syncHandles(run);
      gearText.textContent=run.gear===1?'F':'R';
      for(const button of document.querySelectorAll<HTMLButtonElement>('[data-control^="Digit"]')){
        button.setAttribute('aria-pressed',String(button.dataset.control==='Digit'+run.camera));
      }
      const label=run.rear?'Ekor':'Luar';
      if(exterior.lastChild!.textContent!==' '+label)exterior.lastChild!.textContent=' '+label;
      cab.update(run);
      const axes=trainPose(z,dir);
      const cabAxes=motion.applyToPose(axes,new T.Matrix4(),1,1);
      const cabHeading=new T.Quaternion().setFromRotationMatrix(cabAxes);
      if(train.visible!==run.outside)renderer.shadowMap.needsUpdate=true;
      train.visible=run.outside;
      if(setDoors(run.doorSide,run.doorProgress)&&run.outside)renderer.shadowMap.needsUpdate=true;
      const speed=run.speed;
      if(run.outside)place(z,train,0,dir,(carZ,car)=>motion.carRoll(carZ,car,dir,speed,true));
      cab.root.position.set(0,0,-1.22).applyMatrix4(cabAxes);
      cab.root.quaternion.copy(cabHeading);
      cab.root.visible = !run.outside;
      if(run.camera===3){
        const side=run.doorSide;
        const local=trainPose(focus,dir);
        camera.position.set(side*2.74,2.08,8.7).applyMatrix4(local);
        const target=trackPoint(focus-dir*Math.min(78,Math.max(0,run.remaining)),dir);
        target.y+=1.42;
        camera.lookAt(target);
        camera.rotateY(yaw);
        camera.rotateX(pitch+.17);
      }else if (run.outside) {
        const end=run.rear?trainPose(focus,dir):axes;
        orbit(camera,motion.applyToPose(end,new T.Matrix4(),.35,.2),run.rear,yaw,pitch);
        if(dev?.far){const pivot=trackPoint(focus,dir);camera.position.sub(pivot).multiplyScalar(6).add(pivot);camera.lookAt(pivot)}
      } else {
        camera.position.set(.51,1.963,-1.33).applyMatrix4(cabAxes);
        camera.rotation.set(pitch, Math.PI + yaw, 0);
        camera.quaternion.premultiply(cabHeading);
      }
      speedText.textContent = Math.round(run.speed*3.6).toString();
      notchText.textContent = run.label;
      remainingText.textContent = run.arrived
        ? (run.next===run.end?'Tujuan akhir':run.dwellLeft+' detik')
        : Math.round(Math.abs(run.remaining))+' m';
      guidanceText.textContent = run.guidance;
      const countdown=run.pedalCountdown;
      pedalAlert.hidden=!countdown;
      if(countdown){
        pedalAlert.classList.toggle('urgent',countdown<=3);
        const text=countdown+' detik';
        if(pedalTime.textContent!==text)pedalTime.textContent=text;
      }
      stationName.textContent=run.target.name;
      const legs=(index:number)=>Math.abs(index-run!.origin)-(run!.direction>0&&((isLoop&&run!.origin<22&&index>22)||(isPriuk&&run!.origin<3&&index>3))?1:0);
      segment.textContent=run.last.name+' · '+legs(run.next)+'/'+legs(run.end);
      progress.style.width = run.fraction * 100 + '%';
    } else {
      camera.rotation.set(pitch, yaw, 0);
      if(isRegional||visit!==manggarai){
        pose(walkPos.y,walkFrame);
        camera.position.set(walkPos.x-trainX,eyeHeight,0).applyMatrix4(walkFrame);
        camera.quaternion.premultiply(facing.setFromRotationMatrix(walkFrame));
      }
    }
    showManggarai(camera.position);
    const pixels=focalPixels(camera);
    line.update(focus,camera.position,1100,pixels);
    updateCurves(camera.position);
    const clock=run?.clock??worldClock,player=observer(run);
    camera.userData.serviceTime=clock;
    const all=fleet.sample(clock,player);
    sound.spatialTraffic(camera,all,run?.camera===1,run?{
      ...player,id:'@player',end:'',speed:run.speed*run.gear,
    }:undefined,run?.camera===3);
    nearby=fleet.update(camera.position,all,(z,i,dir)=>motion.carRoll(z,i,dir,14,false),1100,pixels);
    updateGates(camera.position,clock,all,player);
    const lightZ = run ? focus + 14*run.direction : (!isRegional&&visit===manggarai)?camera.position.z:walkPos.y;
    night(sunDir.y,run,run?focus:lightZ,run?.position??parkedFront());
    if (!effects.cascades && (previousSun.distanceToSquared(sunDir)>1e-12 || Math.abs(lightZ - shadowZ) > 30 || (run && run.distance !== 0 && shadowZ !== lightZ))) {
      shadowZ = lightZ;
      if(run||isRegional||visit!==manggarai)locationAt(shadowZ,sun.target.position);
      else sun.target.position.set(0,0,shadowZ);
      sun.position.copy(sunDir).setY(Math.abs(sunDir.y)).multiplyScalar(130).add(sun.target.position);
      renderer.shadowMap.needsUpdate = true;
    }
    film.draw(reduceMotion.matches ? 0 : performance.now() / 1000, !run && !reduceMotion.matches, focus, 0);
    updated = false;
  }

  function look(dx: number, dy: number) {
    yaw -= dx * .00225;
    if (run&&run.camera!==2) yaw = T.MathUtils.clamp(yaw, run.outside ? -1.4 : -.8, run.outside ? 1.4 : .8);
    pitch = T.MathUtils.clamp(pitch - dy * .00225, run?.camera===2?-1.33:run ? -.56 : -1.27, run ? .28 : 1.27);
    updated = true;
  }

  function useDrag() {
    usesDrag = true;
    if (mode === 'walking') setMode('walking');
  }

  function resetTrain() {
    if(run)worldClock=run.clock;
    run = undefined;
    liveTraffic=[];
    motion.resetState();
    setDoors(0,0);
    place(noseZ);
    train.visible=true;
    cab.root.visible = false;
    shadowZ = -5;
    sun.target.position.set(0, 0, shadowZ);
    sun.position.copy(sunDir).setY(Math.abs(sunDir.y)).multiplyScalar(130).add(sun.target.position);
    renderer.shadowMap.needsUpdate = true;
    goToSpawn();
    resize();
  }

  relocate=()=>{
    arrival=undefined;
    resetTrain();
    setMode('intro');
    draw();
  };
  visitors.onclick=()=>picker.open('Pindah stasiun',visitors.value,id=>{
    const index=Number(id.slice(1));
    const branch=id[0]==='r'?'rangkas':id[0]==='t'?'tangerang':id[0]==='p'?'priuk':id[0]==='c'?'cikarang':index<=20?isNambo:id[0]==='n';
    visitStation(branch,index);
  });
  function visitStation(branch:LineChoice,index:number){
    const dest=validEnd(branch,index,itinerary(branch).length-1);
    const time=selectedTime(index,dest,worldClock,branch);
    selectLine(branch);
    history.replaceState(null,'',travelUrl(branch,index,dest,time,index));
    visit=from=index;to=dest;startTime=time;
    summary();stationLabel();relocate();
    visitors.blur();
  }

  function startDrive(restart = false) {
    if (run && restart) {
      sound.setActive(false);
      run.retry();
      zoom(0);
      motion.resetState();
      yaw=0; pitch=run.camera===1?0:-.17;
      renderer.shadowMap.needsUpdate=true;
    } else if (!run || run.finished) {
      arrival=undefined;
      resetTrain();
      run = new Driving(from,to,worldClock,startTime);
      setDestination(run.finalStop.name);
      yaw = 0;
      pitch = run.camera===1?0:-.17;
    }
    if (document.pointerLockElement) document.exitPointerLock();
    keys.clear();
    setMode('driving');
    resize();
    renderer.domElement.focus({ preventScroll: true });
  }

  function cabInput(code: string, secondary=false) {
    if (!run || mode !== 'driving') return;
    if(code==='KeyH')return pressHorn(code,secondary);
    if(code==='KeyP'){
      if(secondary)sound.cycleAnnouncer();
      else sound.announce();
      return;
    }
    run.control(code);
    syncHandles(run);
    notchText.textContent = run.label;
    sound.mix(run,liveTraffic,yaw);
    if (code === 'KeyC'||code.startsWith('Digit')) {
      zoom(0);
      pitch = run.camera===1?0:-.17;
      yaw = 0;
      resize();
    }
    updated = true;
  }

  for(const input of [power,brake]){
    input.addEventListener('input',()=>{
      if(!run||mode!=='driving')return;
      const before=run.notch;
      run.setHandle(input===power?input.valueAsNumber:-input.valueAsNumber);
      if(run.notch!==before&&coarse.matches)navigator.vibrate?.(8);
      syncHandles(run);
      notchText.textContent=run.label;
      sound.mix(run,liveTraffic,yaw);
      updated=true;
    });
  }
  drive.addEventListener('click', () => startDrive());
  document.querySelector<HTMLButtonElement>('#board')!.onclick=()=>startDrive();
  pauseButton.addEventListener('click', () => pause());
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')) {
    const code = button.dataset.control!;
    if(code==='KeyH'){
      button.addEventListener('pointerdown',event=>{
        if(event.button!==0||!run||mode!=='driving')return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        pressHorn(event.pointerId,event.shiftKey);
        renderer.domElement.focus({preventScroll:true});
      });
      for(const type of ['pointerup','pointercancel','lostpointercapture'] as const){
        button.addEventListener(type,event=>releaseHorn(event.pointerId));
      }
      button.addEventListener('contextmenu',event=>event.preventDefault());
      // Assistive activation has no pointer events. Ordinary clicks have
      // already sounded on pointerdown, so don't retrigger on release.
      button.addEventListener('click',event=>{
        if(event.detail===0){pressHorn('click',event.shiftKey);releaseHorn('click')}
      });
      continue;
    }
    if (code === 'Space') {
      button.addEventListener('pointerdown', (event) => {
        if (!run || mode !== 'driving') return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        if (!pedalHeld) {
          pedal(true);
        }
        cabInput('Space');
        renderer.domElement.focus({ preventScroll: true });
      });
      const releasePedal = () => {
        if (!pedalHeld) return;
        pedal(false);
      };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.addEventListener(type, releasePedal);
      }
      continue;
    }
    const activate=()=>{
      cabInput(code);
      renderer.domElement.focus({ preventScroll: true });
    };
    // Chrome may suppress a follow-up click immediately after a pinch.
    // Accept each touch directly and ignore its synthetic click.
    button.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='touch')return;
      event.preventDefault();
      if(code==='KeyW'||code==='KeyX'||code==='KeyS')navigator.vibrate?.(10);
      activate();
    });
    button.addEventListener('click',event=>{
      if(event.pointerType!=='touch')activate();
    });
  }

  exploreStop.addEventListener('click',()=>{
    const here=run?.stoppedAt;
    if(mode!=='paused'||!run||here===undefined)return;
    const branch=currentLine();
    // Keep the stopped train where it actually came to rest. A new service
    // can start here, even if this was a northbound or loop-line arrival.
    arrival={front:run.position,dir:run.direction,destination:run.finalStop.name};
    visit=from=here;
    to=validEnd(branch,here,here===run.end?run.origin:run.end);
    startTime=selectedTime(from,to,run.clock,branch);
    history.replaceState(null,'',travelUrl(branch,from,to,startTime,visit));
    stationLabel();
    if(!isRegional&&visit===manggarai&&arrival.dir<0)document.querySelector('.track-mark')!.textContent='9 · 10';
    walk();
    summary();
    draw();
  });

  function walk() {
    sound.closeMixer();
    if (run) resetTrain();
    setMode('walking');
    renderer.domElement.focus({ preventScroll: true });
    if (!usesDrag && renderer.domElement.requestPointerLock) {
      try {
        renderer.domElement.requestPointerLock()?.catch(useDrag);
      } catch {
        useDrag();
      }
    } else {
      useDrag();
    }
  }

  settingsPanel.addEventListener('settings-open',()=>{
    keys.clear();stick.reset();clearDrag();releaseHorn();
    if(mode==='driving'||mode==='walking')sound.setActive(false,run);
  });
  settingsPanel.addEventListener('close',()=>{
    if(mode==='driving'||mode==='walking')sound.setActive(true,run);
    updated=true;
  });
  const leave=document.querySelector<HTMLDialogElement>('#leave-cab')!;
  function confirmLeave(){
    if(!run||leave.open)return;
    keys.clear();stick.reset();clearDrag();pedal(false);releaseHorn();
    sound.setActive(false,run);
    leave.returnValue='cancel';
    leave.showModal();
  }
  leave.onclose=()=>{
    if(leave.returnValue==='leave')return walk();
    renderer.domElement.focus({preventScroll:true});
    if(mode==='driving')sound.setActive(true,run);
    updated=true;
  };

  const atlas=createAtlas(()=>{
    updated=true;
    if(mode==='walking')walk();
    else if(mode==='driving'){
      // Return Space to the pedal even if the minimap had keyboard focus.
      renderer.domElement.focus({preventScroll:true});
      sound.setActive(true,run);
    }
  },(line,index)=>{
    if(run)return;
    const exploring=mode==='walking';
    visitStation(line,index);
    if(exploring)walk();
  });
  function toggleMap(){
    if(atlas.dialog.open)return atlas.close();
    sound.closeMixer();
    keys.clear();
    clearDrag();
    stick.reset();
    pedal(false);
    releaseHorn();
    if(mode==='driving'||mode==='walking')sound.setActive(false,run);
    const local=!isRegional&&visit===manggarai;
    const z=run?.position??(local?camera.position.z:walkPos.y);
    const x=run?(run.direction<0?parallelX(z):trainX):(local?camera.position.x:walkPos.x);
    locked=false;
    if(document.pointerLockElement)document.exitPointerLock();
    atlas.open({canVisit:!run,dir:run?.direction,z,offset:x-trainX,yaw:run?(run.direction>0?Math.PI:0):yaw,
      seconds:run?.clock??worldClock,service:run?.service,clock:clockLabel(run?.clock??worldClock),here:run?.last??stops[visit],
      next:run&&!run.finished?run.target:undefined,remaining:run?.remaining});
  }
  const mapButton=document.querySelector<HTMLButtonElement>('#map-toggle')!;
  mapButton.disabled=false;
  mapButton.onclick=toggleMap;
  const miniMap=document.querySelector<HTMLCanvasElement>('#route-map')!;
  miniMap.onclick=toggleMap;
  miniMap.onkeydown=event=>{
    if(event.code==='Enter'||event.code==='Space'){
      event.preventDefault();
      event.stopPropagation();
      if(!event.repeat)toggleMap();
    }
  };

  entry.addEventListener('click', walk);
  reset.addEventListener('click', () => run ? startDrive(true) : goToSpawn());
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === renderer.domElement) {
      if (mode !== 'walking'||atlas.dialog.open) {
        document.exitPointerLock();
        return;
      }
      usesDrag = false;
      locked = true;
      setMode('walking');
    } else if (locked) {
      locked = false;
      if (mode === 'walking'&&!atlas.dialog.open) pause();
    }
  });
  document.addEventListener('pointerlockerror', useDrag);
  document.addEventListener('mousemove', (event) => {
    if (mode === 'walking' && document.pointerLockElement === renderer.domElement) look(event.movementX, event.movementY);
  });
  clearDrag=cameraGestures(viewport,()=>mode==='driving'||mode==='walking',
    ()=>mode==='driving'||usesDrag,look,zoom);

  document.addEventListener('keydown', (event) => {
    if (sound.isMixerOpen() || routeDialog.open || picker.dialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const escape=event.code==='Escape'||event.key==='Escape';
    if(leave.open){
      if(escape){
        event.preventDefault();
        if(!event.repeat)leave.close('cancel');
      }
      return;
    }
    if(atlas.dialog.open){
      if(escape||event.code==='KeyM'){
        // Consume the key before the browser cancels another dialog or
        // propagates the same press into the normal pause handler.
        event.preventDefault();
        event.stopImmediatePropagation();
        if(!event.repeat)atlas.close();
      }
      return;
    }
    if(event.code==='KeyM'){
      event.preventDefault();
      if(!event.repeat)toggleMap();
      return;
    }
    if (escape) {
      // Native dialogs and the mixer consume Escape first. Resuming must
      // preserve the existing trip and never restart a completed service.
      if(event.repeat||mode==='intro'||run?.finished)return;
      event.preventDefault();
      if(mode==='paused'){
        if(run)startDrive();
        else void walk();
      }else pause();
      return;
    }
    if (event.target===visitors||mode !== 'walking' && mode !== 'driving') return;
    if(['Equal','NumpadAdd','Minus','NumpadSubtract','Digit0','Numpad0'].includes(event.code)){
      event.preventDefault();
      zoom(event.code.endsWith('0')?0:event.code==='Equal'||event.code==='NumpadAdd'?1.16:1/1.16);
      return;
    }
    if (event.code === 'KeyB' && !event.repeat) return run ? confirmLeave() : startDrive();
    if(event.code==='KeyR'&&!run&&!event.repeat)return goToSpawn();
    if (mode === 'driving') {
      if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'KeyC','KeyN','Space','KeyH','KeyP','KeyQ','KeyF','KeyR','KeyX','Digit1','Digit2','Digit3'].includes(event.code)) {
        event.preventDefault();
        if (event.code === 'Space') {
          if (!event.repeat) {
            pedal(true);
            cabInput('Space');
          }
          return;
        }
        if(!event.repeat||['KeyW','KeyX','ArrowUp','ArrowDown'].includes(event.code)) cabInput(event.code,event.shiftKey);
      }
      return;
    }
    if (movementKeys.has(event.code) || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      event.preventDefault();
      keys.add(event.code);
    }
  });
  document.addEventListener('keyup',event=>{
    keys.delete(event.code);
    if(event.code==='KeyH')releaseHorn(event.code);
    if (event.code === 'Space' && pedalHeld) {
      pedal(false);
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    if (!atlas.dialog.open&&!leave.open&&!sound.isMixerOpen()) pause(false);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden&&!atlas.dialog.open&&!leave.open&&!sound.isMixerOpen()) pause(false); });
  window.addEventListener('resize', resize);
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    pause(false);
    sceneError('Koneksi ke grafis terputus. Muat ulang halaman untuk masuk lagi.');
  });

  let previous = performance.now();
  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    const lastDriveTick = previous;
    const delta = Math.min((now - previous) / 1000, .09);
    previous = now;
    if(atlas.dialog.open||leave.open||sound.isMixerOpen())return;
    const pressed = (primary: string, secondary: string) => Number(keys.has(primary) || keys.has(secondary));
    if(mode==='walking'){
      const prev=Math.floor(worldClock);
      worldClock+=delta;
      if(Math.floor(worldClock)!==prev)sound.platform(stops[visit].name,worldClock);
      updated ||= nearby||Math.floor(worldClock)!==prev;
    }
    if (mode === 'driving' && run) {
      if(!run.finished){
        const prior=run.elapsed;
        const phase=run.doorPhase,leg=run.next;
        const stepDt=Math.min(.25, Math.max(0, (now - lastDriveTick) / 1000))*(dev?.scale??1);
        updated ||= run.speed>0 || motion.isSettling();
        if(dev){
          for(let t=stepDt;t>0;t-=.05)run.tick(Math.min(t,.05));
          dev.update(now);updated=true;
        }else run.tick(stepDt);
        if(stepDt>0)motion.update(run, Math.min(.25,stepDt));
        updated ||= nearby||run.speed>0||motion.isSettling()||run.finished||leg!==run.next||phase!==run.doorPhase||
          phase==='opening'||phase==='closing'||Math.floor(prior*3)!==Math.floor(run.elapsed*3);
        sound.mix(run,currentTraffic(run),yaw,motion);
      }
      if(run.finished&&!sound.paBusy())pause();
    } else if (mode === 'walking' && (keys.size||stick.axis.lengthSq())) {
      const across = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')+stick.axis.x;
      const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown')-stick.axis.y;
      if (across || forward) {
        const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.4 : 2.65;
        direction.set(across, -forward).clampLength(0,1).rotateAround(origin, -yaw).multiplyScalar(speed * delta);
        const pos = camera.position;
        if(!isRegional&&visit===manggarai){
          if(canWalk(pos.x+direction.x-upperIsland(),pos.z))pos.x+=direction.x;
          if(canWalk(pos.x-upperIsland(),pos.z+direction.y))pos.z+=direction.y;
        }else{
          const s=platformSign();
          walkPos.x=platformX()-s*T.MathUtils.clamp((platformX()-walkPos.x-direction.x)*s,.78,2.27);
          walkPos.y=onDeck(walkPos.y+direction.y);
        }
        step += direction.length() * 3.85;
        pos.y = eyeHeight + (reduceMotion.matches ? 0 : Math.sin(step) * .022);
        updated = true;
      }
    } else if (!run && (!isRegional&&visit===manggarai) && camera.position.y !== eyeHeight) {
      camera.position.y = eyeHeight;
      updated = true;
    }
    film.frameBudget(now,updated);
    const before=renderer.info.render.frame;
    if (updated) draw();
    else film.settle?.();
    fps.sample(now,before!==renderer.info.render.frame);
  }

  // Build the hand-modelled Bogor precinct in its native coordinate frame
  // before activating a different alignment from a deep link.
  selectLine(requested);
  stationLabel();summary();
  goToSpawn();
  resize();
  draw();
  setMode('intro');
  entry.disabled = false;
  drive.disabled = false;
  if(import.meta.env.DEV&&/^\/freeroam\/?$/.test(location.pathname)){
    const {devMenu}=await import('./freeroam');
    startDrive();
    dev=devMenu(run!,(id,make)=>{
      selectLine(id);run=make();from=run.origin;to=run.end;visit=from;
      setDestination(run.finalStop.name);motion.resetState();keys.clear();updated=true;
    },()=>{toggleMap();const b=document.querySelector<HTMLButtonElement>('#atlas-switches')!;if(b.getAttribute('aria-pressed')!=='true')b.click()});
  }
  frame = requestAnimationFrame(animate);
}

function sceneError(message: string) {
  const error = document.querySelector<HTMLElement>('#scene-error')!;
  error.hidden = false;
  error.textContent = message;
  entry.hidden = true;
  drive.hidden = true;
}

start().catch((error) => {
  console.error(error);
  sceneError('Peron tidak dapat dimuat. Walkthrough ini memerlukan browser dengan WebGL 2.');
});

import type {DirectionalLight,WebGLRenderer} from 'three';

const ua=typeof navigator!=='undefined'?navigator.userAgent:'';
export const isIOS=typeof navigator!=='undefined'&&(
  /iP(ad|hone|od)/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
);
export const isWebKit=isIOS||(/Safari/i.test(ua)&&!/Chrome|Chromium|Edg|OPR|Firefox|Android/i.test(ua));
export function maxPixelRatio():number{
  const dpr=typeof window!=='undefined'?window.devicePixelRatio||1:1;
  if(isIOS)return Math.min(dpr,1.25);
  if(isWebKit)return Math.min(dpr,1.5);
  return Math.min(dpr,2);
}
export function supportsHalfFloatRT(gl:WebGLRenderingContext|WebGL2RenderingContext):boolean{
  return Boolean(gl.getExtension('EXT_color_buffer_half_float')||gl.getExtension('EXT_color_buffer_float'));
}

const presets={
  low:    {pixels:  520000,dpr:1,  msaa:0,shadow:1024,radii:[175,410,690,900], compact:true},
  medium: {pixels: 1100000,dpr:1.3,msaa:0,shadow:2048,radii:[300,670,1400,2400],compact:true},
  high:   {pixels: 2900000,dpr:1.6,msaa:4,shadow:4096,radii:[500,800,2000,5000],compact:false},
  ultra:  {pixels: 8294400,dpr:2,  msaa:4,shadow:8192,radii:[5350,5350,5350,5350],compact:false},
};
type Preset=keyof typeof presets;
const storageKey='jaboden.graphics.v1';
const defaultPreset:Preset=typeof matchMedia!=='undefined'&&matchMedia('(pointer: coarse)').matches?'medium':'high';
function preference():Preset{
  try{
    const key=localStorage.getItem(storageKey);
    if(key&&Object.hasOwn(presets,key))return key as Preset;
  }catch{/* Node route checks and private browsing */}
  return defaultPreset;
}
const effectsKey='jaboden.graphics.effects.v1';
const choices={
  ao: ['Mati','Standar','Tinggi'],
  cascades: ['Tunggal','3 tingkat'],
  reflections: ['Mati','Aktif'],
  fog: ['Standar','Volumetrik'],
  target: ['Mati','30 FPS','45 FPS','60 FPS','75 FPS','90 FPS','120 FPS'],
  occlusion: ['Mati','Aktif'],
  msaa: ['Mati','2×','4×'],
  radius: ['175 m','300 m','500 m','Tanpa LOD','Adaptif'],
};
type Option=keyof typeof choices;
type Effects=Record<Option,number>;
const controls: [Option,string,string][]=[
  ['radius','Detail penuh','Jarak sebelum model disederhanakan.'],
  ['target','Resolusi dinamis','Sesuaikan resolusi dengan target FPS.'],
  ['msaa','Antialiasing (MSAA)','Haluskan tepi rel dan kabel listrik.'],
  ['occlusion','Occlusion culling','Lewati objek yang tertutup bangunan.'],
  ['ao','Bayangan kontak (SSAO)','Pertegas celah dan sudut di bawah objek.'],
  ['cascades','Bayangan matahari','Atur detail bayangan dekat dan jauh.'],
  ['reflections','Refleksi layar (SSR)','Pantulan pada kaca dan bodi KRL.'],
  ['fog','Kabut','Sebarkan cahaya di antara bangunan.'],
];
function defaults(base:Preset):Effects{
  const best=base==='ultra'?1:0;
  // WebKit/ANGLE-Metal stalls on MSAA FBO depth resolves; iOS Safari also
  // benefits from dynamic resolution and lighter default screen-space passes.
  const msaa=!isWebKit&&presets[base].msaa?2:0;
  const reflections=isIOS?0:best;
  const fog=isIOS?0:best;
  const occlusion=isWebKit?0:best;
  const target=isIOS?(base==='low'?0:2):best*4;
  return {ao:base==='low'?0:isIOS?1:best+1,cascades:isIOS?0:best,reflections,fog,target,
    occlusion,msaa,radius:({low:0,medium:1,high:2,ultra:4})[base]};
}
function readEffects(base:Preset) {
  const result=defaults(base);
  try{
    const data=JSON.parse(localStorage.getItem(effectsKey)??'null');
    // Only migrate a saved, unmodified pre-adaptive Ultra preset.
    if(base==='ultra'&&data?.base===base&&!data.version){
      const old={...result,target:3,radius:3};
      if(controls.every(([k])=>data.options?.[k]===old[k]))return result;
    }
    if(data?.base===base)for(const [key] of controls){
      const n=data.options?.[key];
      if(Number.isInteger(n)&&n>=0&&n<choices[key].length)result[key]=n;
    }
  }catch{/* Invalid or unavailable storage. */}
  return result;
}
export const quality=preference();
export const effects=readEffects(quality);
export const ultra=quality==='ultra';
export const worldMode=typeof location!=='undefined'&&/^\/world\/?$/.test(location.pathname);
export const adaptive=effects.radius===4;
export const fullNetwork=effects.radius>=3;
export const noLod=effects.radius===3||worldMode&&!adaptive;

// Projected height in pixels of a one-metre feature at unit distance.
// Use the native viewport, independent of temporary resolution changes.
export function focalPixels(camera:{projectionMatrix:{elements:ArrayLike<number>}}){
  return Math.abs(camera.projectionMatrix.elements[5])*.5*
    Math.min(innerHeight*Math.min(devicePixelRatio,graphics.dpr),Math.sqrt(graphics.pixels*innerHeight/innerWidth));
}
const radii=[...(ultra?presets.high:presets[quality]).radii];
radii[0]=[presets.low,presets.medium,presets.high,presets.ultra][Math.min(3,effects.radius)].radii[0];
radii[1]=Math.max(radii[1],radii[0]+100);
// Slightly trim normal-mode streaming radii on iOS Safari to stay below Jetsam RAM caps.
const activeRadii=isIOS&&!worldMode&&!fullNetwork
  ?radii.map((r,i)=>Math.round(r*(i<2?.85:.78)))
  :radii;
const worldRadii=[1800,1800,1800,1800];
const basePreset=presets[quality];
export const graphics={
  ...basePreset,
  dpr:isIOS?Math.min(basePreset.dpr,1.25):isWebKit?Math.min(basePreset.dpr,1.5):basePreset.dpr,
  pixels:isIOS?Math.min(basePreset.pixels,quality==='low'?520000:1200000):basePreset.pixels,
  shadow:isIOS?Math.min(basePreset.shadow,2048):isWebKit?Math.min(basePreset.shadow,4096):basePreset.shadow,
  compact:basePreset.compact||isIOS,
  radii:fullNetwork?presets.ultra.radii:worldMode?worldRadii:activeRadii,
  msaa:[0,2,4][effects.msaa],target:[0,30,45,60,75,90,120][effects.target],
};
export const needsFilm=(o:Effects)=>Boolean(o.ao||o.msaa||o.fog||o.reflections);

export function setupGraphics(){
  const panel=document.querySelector<HTMLDialogElement>('#settings-panel')!;
  const tabs=Array.from(panel.querySelectorAll<HTMLButtonElement>('[role=tab]'));
  const pages=panel.querySelectorAll<HTMLElement>('[role=tabpanel]');
  function tab(active:HTMLButtonElement){
    for(const button of tabs){
      button.setAttribute('aria-selected',String(button===active));
      button.tabIndex=button===active?0:-1;
    }
    for(const page of pages){
      page.hidden=page.id!==active.getAttribute('aria-controls');
      if(!page.hidden)page.scrollTop=0;
    }
  }
  tabs.forEach((button,i)=>{
    button.onclick=()=>tab(button);
    button.onkeydown=e=>{
      const index=({ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:tabs.length-1} as Record<string,number>)[e.key];
      if(index===undefined)return;
      e.preventDefault();
      const next=tabs[(index+tabs.length)%tabs.length];
      tab(next);next.focus();
    };
  });
  const apply=panel.querySelector<HTMLButtonElement>('#apply-graphics')!;
  const help=panel.querySelector<HTMLElement>('#graphics-hint')!;
  const notice=panel.querySelector<HTMLElement>('#graphics-notice')!;
  const presetsUi=panel.querySelectorAll<HTMLButtonElement>('[data-quality]');
  const reset=panel.querySelector<HTMLButtonElement>('#restore-preset')!;
  const badge=panel.querySelector<HTMLElement>('#preset-name')!;
  const list=panel.querySelector<HTMLElement>('#effect-list')!;
  const notices=panel.querySelector<HTMLElement>('#effects-hint')!;
  const descriptions={
    low:'Hemat daya dan memori untuk ponsel kelas bawah.',
    medium:'Efek cahaya dengan beban grafis sedang.',
    high:'Detail lingkungan lebih padat dan tepian lebih halus.',
    ultra:'Efek lengkap untuk PC dengan detail adaptif.',
  };
  const fields=new Map<Option,HTMLSelectElement>();
  let pending=quality,draft={...effects};
  for(const [key,title,detail] of controls){
    const label=document.createElement('label');
    label.className='effect-field';
    const text=document.createElement('span');
    text.textContent=title;
    const hint=document.createElement('small');
    hint.textContent=detail;
    text.append(hint);
    const select=document.createElement('select');
    select.dataset.effect=key;
    select.setAttribute('aria-label',title);
    choices[key].forEach((caption,i)=>select.add(new Option(caption,String(i))));
    select.onchange=()=>{draft[key]=select.selectedIndex;sync()};
    fields.set(key,select);
    label.append(text,select);
    list.append(label);
  }
  function sync(){
    const standard=defaults(pending);
    const custom=controls.some(([k])=>draft[k]!==standard[k]);
    const changed=pending!==quality||controls.some(([k])=>draft[k]!==effects[k]);
    for(const [key,select] of fields)select.selectedIndex=draft[key];
    for(const button of presetsUi)button.setAttribute('aria-pressed',String(button.dataset.quality===pending));
    const name=panel.querySelector('[data-quality='+pending+']')!.textContent;
    badge.textContent=name+(custom?' · Kustom':'');
    help.textContent=descriptions[pending]+(custom?' Efek disesuaikan.':'');
    reset.disabled=!custom;
    notices.textContent=draft.radius===4?'Detail mengikuti ukuran objek di layar dan zoom. Seluruh jaringan dimuat bertahap ke RAM.':draft.radius===3?'Tanpa LOD, seluruh jaringan dimuat ke RAM secara bertahap.':
      pending==='low'&&needsFilm(draft)?'Efek ini mengaktifkan pascaproses pada Low.':'';
    notices.hidden=!notices.textContent;
    notice.textContent=changed&&document.querySelector('[data-trip=true]')?'Perjalanan akan berakhir.':'';
    apply.hidden=!changed;
  }
  function choose(key:Preset){pending=key;draft=defaults(key);sync()}
  for(const button of presetsUi)button.onclick=()=>choose(button.dataset.quality as Preset);
  reset.onclick=()=>choose(pending);
  panel.addEventListener('close',()=>{pending=quality;draft={...effects};sync();tab(tabs[0])});
  panel.addEventListener('settings-open',sync);
  panel.querySelector<HTMLButtonElement>('#settings-reset')!.addEventListener('click',()=>choose(defaultPreset));
  apply.onclick=()=>{
    try{
      localStorage.setItem(effectsKey,JSON.stringify({version:2,base:pending,options:draft}));
      localStorage.setItem(storageKey,pending);
    }catch{notice.textContent='Izinkan penyimpanan situs.';return}
    location.reload();
  };
  sync();
}

export function configureShadows(renderer:WebGLRenderer,sun:DirectionalLight){
  const cap=isIOS?2048:isWebKit?4096:effects.cascades?4096:8192;
  const size=Math.min(graphics.shadow,renderer.capabilities.maxTextureSize,cap);
  sun.shadow.mapSize.set(size,(ultra||effects.cascades)?size:Math.floor(size/2));
  if(ultra){
    Object.assign(sun.shadow.camera,{left:-122,right:122,top:110,bottom:-102,near:.1,far:330});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias=.026;
  }
}

// Count one frame per presented image. Shadow, bloom and other rendering
// passes must never be counted separately. Do not force redraws when idle.
export function setupFps(){
  const label=document.querySelector<HTMLElement>('#fps')!;
  const toggle=document.querySelector<HTMLInputElement>('#show-fps')!;
  const root=document.querySelector<HTMLElement>('#experience')!;
  const actions=root.querySelector<HTMLElement>('.hud-actions')!;
  const settings=actions.querySelector<HTMLElement>('.settings-menu')!;
  const storage='jaboden.fps.v1';
  let since=0,frames=0,active=false;
  toggle.checked=worldMode;
  try{
    const saved=localStorage.getItem(storage);
    if(saved!==null)toggle.checked=saved==='1';
  }catch{/* Session only */}
  function sync(){
    since=frames=0;
    label.textContent='– FPS';
    label.hidden=!active||!toggle.checked;
  }
  function save(){
    sync();
    try{localStorage.setItem(storage,toggle.checked?'1':'0')}catch{/* Session only */}
  }
  toggle.addEventListener('change',save);
  document.querySelector('#settings-reset')!.addEventListener('click',()=>{
    toggle.checked=false;
    save();
  });
  function mode(walking:boolean,driving:boolean,locked:boolean){
    active=walking||driving;
    const host=driving?settings:walking&&!locked?actions:root;
    if(label.parentElement!==host)host.append(label);
    sync();
  }
  function sample(now:number,rendered:boolean){
    if(label.hidden)return;
    if(!since||now-since>2500){since=now;frames=0;return}
    if(rendered)frames++;
    if(now-since<800)return;
    const next=Math.round(1000*frames/(now-since))+' FPS';
    if(label.textContent!==next)label.textContent=next;
    since=now;frames=0;
  }
  function world(panel:HTMLElement){
    active=true;
    panel.querySelector('strong')!.after(label);
    sync();
  }
  return {mode,sample,world};
}

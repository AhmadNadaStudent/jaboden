import * as T from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import './worldEditor.css';
import {construction,type Picked} from './worldConstruction';
import {generators,type Generator} from './curveData';
import { createSfxManager } from './sfxManager';
import {
  composeWorldMatrix,
  decomposeWorldMatrix,
  getCustomMesh,
  getLiveTarget,
  moveCustom,
  getOverrideStore,
  lookupKeyForHit,
  replaceOverrideStore,
  setLiveOverride,
  snapshotStore,
  syncCustomObjects,
  type CustomObject,
  type LiveTarget,
  type OverrideStore,
  type TransformOverride,
  type Vec3,
} from './overrides';

export type ViewportShading = 'rendered' | 'material' | 'wireframe';

export interface WorldCameraBridge {
  getCamera: () => T.PerspectiveCamera;
  focusPoint: (point: T.Vector3, radius: number) => void;
  orbitBy: (dx: number, dy: number, pivot: T.Vector3) => void;
  panBy: (dx: number, dy: number, distance: number) => void;
  dollyBy: (amount: number) => void;
  lookBy: (dx: number, dy: number) => void;
  requestRender: () => void;
  onEditModeChange: (active: boolean) => void;
  openMap: () => void;
  exportGlb: () => void;
  copyPosition: () => void;
  getReturnHref: () => string;
}

type Selection = Picked;

type ModalKind = 'translate' | 'rotate' | 'scale';
type AxisConstraint = '' | 'X' | 'Y' | 'Z' | 'XY' | 'XZ' | 'YZ';

interface ModalState {
  kind: ModalKind;
  axis: AxisConstraint;
  localAxis: boolean;
  startX: number;
  startY: number;
  startPos: T.Vector3;
  startQuat: T.Quaternion;
  startScale: T.Vector3;
  numeric: string;
  preSnapshot: OverrideStore;
  active: boolean;
}

interface BackupEntry {
  file: string;
  mtime: string;
  size: number;
  editCount: number;
  customCount: number;
}

const DRAFT_KEY = 'jaboden.worldEditor.draft.v1';
const MAX_HISTORY = 100;
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

const tmpMat = new T.Matrix4();
const tmpPos = new T.Vector3();
const tmpQuat = new T.Quaternion();
const tmpScale = new T.Vector3();
const tmpEuler = new T.Euler(0, 0, 0, 'XYZ');
const tmpVecA = new T.Vector3();
const tmpVecB = new T.Vector3();
const tmpBox = new T.Box3();
const tmpSize = new T.Vector3();
const tmpCenter = new T.Vector3();

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

function isTypingTarget(el: EventTarget | null) {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

function formatTime(iso: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function shortScopeName(key: string) {
  const [scope, geo] = key.split('|');
  return `${scope} · ${geo}`;
}

export function createWorldEditor(
  app: HTMLElement,
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  bridge: WorldCameraBridge,
) {
  const camera = bridge.getCamera();
  const canvas = renderer.domElement;

  // Separate crisp overlay scene so gizmos & selection outlines never bloom or fog.
  const overlayScene = new T.Scene();
  const pivot = new T.Object3D();
  pivot.name = 'EditorPivot';
  overlayScene.add(pivot);

  const controls = new TransformControls(camera, canvas);
  controls.setSpace('world');
  controls.setSize(0.9);
  const gizmoHelper = controls.getHelper();
  overlayScene.add(gizmoHelper);
  controls.enabled = false;

  // Blender-orange double-layer selection outline + translucent silhouette so it pops on bright roofs & wireframes.
  const boxGeo = new T.BoxGeometry(1, 1, 1);
  const edgesGeo = new T.EdgesGeometry(boxGeo);

  const selGroup = new T.Group();
  const selWire = new T.LineSegments(
    edgesGeo,
    new T.LineBasicMaterial({ color: 0xffa62b, depthTest: false, transparent: true, opacity: 1, toneMapped: false }),
  );
  const selWireOuter = new T.LineSegments(
    edgesGeo,
    new T.LineBasicMaterial({ color: 0xff6a00, depthTest: false, transparent: true, opacity: 0.88, toneMapped: false }),
  );
  selWireOuter.scale.setScalar(1.018);
  const selFill = new T.Mesh(
    boxGeo,
    new T.MeshBasicMaterial({ color: 0xff8800, depthTest: false, transparent: true, opacity: 0.24, toneMapped: false }),
  );
  selWire.renderOrder = 1001;
  selWireOuter.renderOrder = 1000;
  selFill.renderOrder = 998;
  selGroup.add(selFill, selWireOuter, selWire);
  selGroup.visible = false;
  overlayScene.add(selGroup);

  const hoverWire = new T.LineSegments(
    edgesGeo,
    new T.LineBasicMaterial({ color: 0x6ee7ff, depthTest: false, transparent: true, opacity: 0.65, toneMapped: false }),
  );
  hoverWire.renderOrder = 997;
  hoverWire.visible = false;
  overlayScene.add(hoverWire);

  // Blender-style infinite colored axis line during modal G/R/S + X/Y/Z.
  const axisLineGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(-400, 0, 0), new T.Vector3(400, 0, 0)]);
  const axisLineMat = new T.LineBasicMaterial({ color: 0xff4b5c, depthTest: false, transparent: true, opacity: 0.9, toneMapped: false });
  const axisLine = new T.Line(axisLineGeo, axisLineMat);
  axisLine.visible = false;
  axisLine.renderOrder = 1000;
  overlayScene.add(axisLine);

  const raycaster = new T.Raycaster();
  const pointerNDC = new T.Vector2();

  let enabled = false;
  let selection: Selection | null = null;
  let hovered: Selection | null = null;
  let snapEnabled = false;
  let autosaveEnabled = true;
  let snapStepMove = 0.25;
  let snapStepRotDeg = 15;
  let snapStepScale = 0.1;
  let shading: ViewportShading = 'rendered';
  let xray = false;

  // Non-destructive shading helpers (never mutate original scene materials)
  // Strip instance/vertex color in wireframe shader so all meshes share clean, uniform Blender cool-grey edges.
  const wireMat = new T.MeshBasicMaterial({
    color: 0x7e92ad,
    wireframe: true,
    transparent: true,
    opacity: 0.52,
    depthWrite: true,
    fog: true,
    toneMapped: false,
  });
  wireMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '');
  };
  const wireBg = new T.Color(0x161920);
  const wireFog = new T.Fog(0x161920, 110, 760);
  const matBg = new T.Color(0xcbd5e2);
  const matFog = new T.Fog(0xcbd5e2, 520, 2600);
  const savedClear = new T.Color();
  const studioHemi = new T.HemisphereLight(0xf5f8ff, 0x8b929d, 1.55);
  const studioKey = new T.DirectionalLight(0xffffff, 0.8);
  studioKey.position.set(45, 85, 55);
  const studioFill = new T.DirectionalLight(0xd2e4ff, 0.5);
  studioFill.position.set(-55, 40, -45);
  let lastHudPlace = 'Manggarai';
  let lastHudCoords = '';

  let undoStack: OverrideStore[] = [];
  let redoStack: OverrideStore[] = [];
  let dragStartSnapshot: OverrideStore | null = null;
  let modal: ModalState | null = null;
  let lastPointerClient = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  let lastHover=-Infinity;
  let lastPress=-Infinity;
  let lastClickSpot = { x: -999, y: -999, cycle: 0 };

  let saveTimer = 0;
  let toastTimer = 0;
  let backups: BackupEntry[] = [];
  let rightMouseDown = false;
  // If browser policy rejects pointer lock, continue turning at the viewport edge.
  let edgeFrame=0,edgeTime=0;
  function edgeLook(now:number){
    edgeFrame=0;
    if(!enabled||!rightMouseDown||document.pointerLockElement)return;
    const x=lastNavX<=3?-1:lastNavX>=innerWidth-4?1:0;
    const y=lastNavY<=3?-1:lastNavY>=innerHeight-4?1:0;
    if(!x&&!y)return;
    const delta=Math.min(50,now-edgeTime)*.52;edgeTime=now;
    bridge.lookBy(x*delta,y*delta);
    edgeFrame=requestAnimationFrame(edgeLook);
  }
  function endFly(){
    cancelAnimationFrame(edgeFrame);edgeFrame=0;
    if(!rightMouseDown)return;
    rightMouseDown=false;
    if(document.pointerLockElement===canvas)document.exitPointerLock();
  }
  window.addEventListener('blur',endFly);
  window.addEventListener('pointercancel',endFly);
  let flyRequested=false;
  document.addEventListener('pointerlockerror',()=>{flyRequested=false});
  document.addEventListener('pointerlockchange',()=>{
    if(flyRequested&&document.pointerLockElement===canvas&&!rightMouseDown)document.exitPointerLock();
    flyRequested=false;
    if(enabled&&document.pointerLockElement!==canvas)rightMouseDown=false;
  });
  // Keep compatibility mouse events alive. Gecko may reject a lock until focus settles.
  let retryFly=false;
  function lockFly(){
    flyRequested=true;
    try{canvas.requestPointerLock?.()?.catch(()=>{flyRequested=false})}catch{flyRequested=false}
  }
  canvas.addEventListener('mousedown',e=>{
    if(!enabled||!rightMouseDown||e.button!==2)return;
    retryFly=true;
    lockFly();
  });
  document.addEventListener('mousemove',e=>{
    if(enabled&&rightMouseDown&&document.pointerLockElement===canvas)bridge.lookBy(e.movementX,e.movementY);
  });
  let middleMouseDown = false;
  let lastNavX = 0;
  let lastNavY = 0;
  let orbitPivot = new T.Vector3();
  let activeTab: 'item' | 'list' | 'sfx' | 'backup' = 'item';
  let listFilter = '';
  let pendingDraft: OverrideStore | null = null;

  // Build Editor UI — unified zero-overlap Blender layout
  const root = document.createElement('div');
  root.id = 'ed-root';
  root.hidden = true;
  root.innerHTML = `
    <header id="ed-topbar" role="toolbar" aria-label="Header Editor 3D Blender">
      <div class="ed-bar-group">
        <button type="button" class="ed-mode-btn" id="ed-exit-mode" title="Kembali ke mode Freecam (Tab)">Edit Mode · Tab</button>
        <div class="ed-loc-chip"><strong id="ed-loc-name">Manggarai</strong><span id="ed-loc-fps"></span></div>
        <button type="button" class="ed-btn" id="ed-w-map" title="Buka peta jaringan (M)">Peta <kbd>M</kbd></button>
        <button type="button" class="ed-btn" id="ed-w-copy" title="Salin koordinat XYZ & tautan kamera">Salin XYZ</button>
        <button type="button" class="ed-btn" id="ed-w-glb" title="Ekspor area sekitar kamera ke file GLB">Ekspor GLB</button>
        <button class="ed-btn" id="ed-sound" type="button">Suara</button>
        <a class="ed-btn" id="ed-w-back" href="/" title="Kembali ke Simulator KRL">Simulator</a>
      </div>

      <div class="ed-bar-group">
        <button type="button" class="ed-btn" id="ed-undo" title="Undo (Ctrl+Z)" disabled>↶</button>
        <button type="button" class="ed-btn" id="ed-redo" title="Redo (Ctrl+Shift+Z)" disabled>↷</button>
        <span class="ed-sep"></span>
        <div class="ed-shading-seg" role="group" aria-label="Viewport Shading (Z)">
          <button type="button" data-shade="wireframe" title="Wireframe Mode (Z → 1 / Shift+Z)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.5" ry="9"/><path d="M3.5 9h17M3.5 15h17"/></svg>
            Wire
          </button>
          <button type="button" data-shade="material" title="Material Preview tanpa kabut/bloom (Z → 2)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" opacity="0.55"/></svg>
            Material
          </button>
          <button type="button" class="active" data-shade="rendered" title="Fully Rendered PBR + Cahaya (Z → 3)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.28"/><circle cx="9.2" cy="9.2" r="2.6" fill="currentColor"/></svg>
            Rendered
          </button>
        </div>
        <button type="button" class="ed-btn" id="ed-xray" title="Toggle X-Ray di Wireframe (Alt+Z)">X-Ray</button>
        <span class="ed-sep"></span>
        <span class="ed-save-pill" id="ed-save-pill" data-state="saved"><span class="ed-save-dot"></span><span id="ed-save-text">Siap</span></span>
        <button type="button" class="ed-btn accent" id="ed-save-now" title="Simpan 3D + SFX ke disk & buat backup (Ctrl+S)">Simpan <kbd>Ctrl+S</kbd></button>
        <button type="button" class="ed-btn" id="ed-open-sfx" title="Buka Manajemen & Live Preview SFX (U)">SFX <kbd>U</kbd></button>
        <button type="button" class="ed-btn active" id="ed-toggle-panel" title="Buka/Tutup N-Panel (N)">Panel <kbd>N</kbd></button>
      </div>
    </header>

    <nav id="ed-tools" aria-label="Toolbar Transformasi (T)">
      <button type="button" class="ed-tool-btn active" data-mode="translate" title="Geser / Grab (G)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 2v20M2 12h20M12 2l-3 3m3-3 3 3M12 22l-3-3m3 3 3-3M2 12l3-3m-3 3 3 3M22 12l-3-3m3 3-3 3"/></svg>
        <span>G</span>
      </button>
      <button type="button" class="ed-tool-btn" data-mode="rotate" title="Putar / Rotate (R)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/></svg>
        <span>R</span>
      </button>
      <button type="button" class="ed-tool-btn" data-mode="scale" title="Skala / Scale (S)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="4" y="10" width="10" height="10" rx="1.5"/><path d="M14 10l6-6m0 0h-5m5 0v5"/></svg>
        <span>S</span>
      </button>
      <div class="ed-tool-div"></div>
      <button type="button" class="ed-tool-btn" id="ed-space" title="Koordinat Global / Local (L)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4a12 12 0 0 1 0 16M12 4a12 12 0 0 0 0 16"/></svg>
        <span>Glb</span>
      </button>
      <button type="button" class="ed-tool-btn" id="ed-snap" title="Snap Grid (atau tahan Ctrl)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 4v7a6 6 0 0 0 12 0V4M6 8h3M15 8h3"/></svg>
        <span>Snap</span>
      </button>
      <div class="ed-tool-div"></div>
      <button type="button" class="ed-tool-btn" id="ed-dup" title="Duplikat objek terpilih (Shift+D)" disabled>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M5 16H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v1"/></svg>
        <span>⇧D</span>
      </button>
      <button type="button" class="ed-tool-btn" id="ed-add" title="Tambah objek baru (Shift+A)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
        <span>⇧A</span>
      </button>
      <button type="button" class="ed-tool-btn" id="ed-hide" title="Sembunyikan objek terpilih (H)" disabled>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.4 10.4 0 0 1 12 5c5.5 0 9.5 4.2 10 7-.2 1.2-1.1 2.8-2.6 4.2M6.2 6.2C4.1 7.6 2.5 9.8 2 12c.5 2.8 4.5 7 10 7 1.6 0 3.1-.4 4.5-1"/></svg>
        <span>H</span>
      </button>
    </nav>

    <aside id="ed-panel" aria-label="Panel Properti Editor">
      <div class="ed-tabs">
        <button type="button" class="active" data-tab="item">Transform</button>
        <button type="button" data-tab="list">Edit (<span id="ed-count">0</span>)</button>
        <button type="button" data-tab="sfx">SFX (<span id="ed-sfx-count">0</span>)</button>
        <button type="button" data-tab="backup">Backup</button>
      </div>
      <div class="ed-body" id="ed-tab-item"><div id="ed-workshop"></div><div id="ed-transform"></div></div>
      <div class="ed-body" id="ed-tab-list" hidden></div>
      <div class="ed-body" id="ed-tab-sfx" hidden></div>
      <div class="ed-body" id="ed-tab-backup" hidden></div>
    </aside>

    <div id="ed-add-menu" hidden>
      <small>Tambah Objek (Shift+A)</small>
      <button type="button" id="ed-draw-rail">Gambar rel dekorasi</button>
      <button type="button" data-add="box">Kotak (Box)</button>
      <button type="button" data-add="cyl">Silinder (Tiang)</button>
      <button type="button" data-add="plane">Bidang (Papan)</button>
      <small>Kurva</small>
      <div class="wc-grid">${Object.entries(generators).map(([k,name])=>'<button type="button" data-curve-add="'+k+'">'+name+'</button>').join('')}</div>
    </div>

    <div id="ed-pie" hidden>
      <div class="ed-pie-hub">Z</div>
      <button type="button" class="pie-top" id="ed-pie-xray">
        <span class="ed-dot-ind" id="ed-pie-xray-dot"></span>
        <span>X-Ray</span>
        <kbd>Alt+Z</kbd>
      </button>
      <button type="button" class="pie-left" data-pie-shade="wireframe">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.5" ry="9"/><path d="M3.5 9h17M3.5 15h17"/></svg>
        <span>Wireframe</span>
        <kbd>1</kbd>
      </button>
      <button type="button" class="pie-bottom" data-pie-shade="material">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" opacity="0.55"/></svg>
        <span>Material</span>
        <kbd>2</kbd>
      </button>
      <button type="button" class="pie-right active" data-pie-shade="rendered">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.28"/><circle cx="9.2" cy="9.2" r="2.6" fill="currentColor"/></svg>
        <span>Rendered</span>
        <kbd>3</kbd>
      </button>
    </div>

    <footer id="ed-status">
      <span id="ed-status-left"></span>
      <span id="ed-status-right"></span>
    </footer>
    <div id="ed-toast" hidden></div>
  `;
  app.append(root);

  const topbar = root.querySelector<HTMLElement>('#ed-topbar')!;
  const toolsEl = root.querySelector<HTMLElement>('#ed-tools')!;
  const panelEl = root.querySelector<HTMLElement>('#ed-panel')!;
  const tabItemWrap = root.querySelector<HTMLElement>('#ed-tab-item')!;
  const tabItemEl = root.querySelector<HTMLElement>('#ed-transform')!;
  const kitEl = root.querySelector<HTMLElement>('#ed-workshop')!;
  const tabListEl = root.querySelector<HTMLElement>('#ed-tab-list')!;
  const tabSfxEl = root.querySelector<HTMLElement>('#ed-tab-sfx')!;
  const tabBackupEl = root.querySelector<HTMLElement>('#ed-tab-backup')!;
  const countEl = root.querySelector<HTMLElement>('#ed-count')!;
  const sfxCountEl = root.querySelector<HTMLElement>('#ed-sfx-count')!;
  const statusLeftEl = root.querySelector<HTMLElement>('#ed-status-left')!;
  const statusRightEl = root.querySelector<HTMLElement>('#ed-status-right')!;
  const locNameEl = root.querySelector<HTMLElement>('#ed-loc-name')!;
  const locFpsEl = root.querySelector<HTMLElement>('#ed-loc-fps')!;
  const backLinkEl = root.querySelector<HTMLAnchorElement>('#ed-w-back')!;
  const toastEl = root.querySelector<HTMLElement>('#ed-toast')!;
  const addMenuEl = root.querySelector<HTMLElement>('#ed-add-menu')!;
  const pieMenuEl = root.querySelector<HTMLElement>('#ed-pie')!;
  const savePillEl = root.querySelector<HTMLElement>('#ed-save-pill')!;
  const saveTextEl = root.querySelector<HTMLElement>('#ed-save-text')!;
  const undoBtn = root.querySelector<HTMLButtonElement>('#ed-undo')!;
  const redoBtn = root.querySelector<HTMLButtonElement>('#ed-redo')!;
  const dupBtn = root.querySelector<HTMLButtonElement>('#ed-dup')!;
  const hideBtn = root.querySelector<HTMLButtonElement>('#ed-hide')!;
  const spaceBtn = root.querySelector<HTMLButtonElement>('#ed-space')!;
  const snapBtn = root.querySelector<HTMLButtonElement>('#ed-snap')!;
  const xrayBtn = root.querySelector<HTMLButtonElement>('#ed-xray')!;
  const togglePanelBtn = root.querySelector<HTMLButtonElement>('#ed-toggle-panel')!;
  const openSfxBtn = root.querySelector<HTMLButtonElement>('#ed-open-sfx')!;

  const kit=construction({
    scene,overlay:overlayScene,camera,canvas,toast,focus:bridge.focusPoint,
    translate:()=>setGizmoMode('translate'),
    show(next){
      selection=next;
      if(next?.kind==='kit')openWorkshop();
      hoverWire.visible=false;
      syncPivotFromSelection();renderPanels();updateStatusBar();
    },
    refresh(){syncPivotFromSelection();renderPanels()},
    commit(before){pushUndo(before);scheduleAutosave();bridge.requestRender()},
    startDuplicate(before){
      startModal('translate');
      if(modal)modal.preSnapshot=before;
    },
  });
  function openWorkshop(){
    panelEl.hidden=false;togglePanelBtn.classList.add('active');
    if(activeTab!=='item')switchTab('item');
  }
  function restored(){
    kit.restore();kit.show();
  }

  const sfxManager = createSfxManager(tabSfxEl, {
    overlayScene,
    getCamera: () => camera,
    getSelectedPosition: () => {
      if (!selection) return null;
      const info = getTransformFor(selection);
      return info ? new T.Vector3(...info.pos) : null;
    },
    focusPoint: (pt, r) => bridge.focusPoint(pt, r),
    requestRender: () => bridge.requestRender(),
    toast: msg => toast(msg),
    onCountChange: () => {
      sfxCountEl.textContent = String(sfxManager.getModifiedCount());
    },
  });

  function toast(msg: string) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function setSaveStatus(state: 'saved' | 'saving' | 'dirty' | 'error', text: string) {
    savePillEl.dataset.state = state;
    saveTextEl.textContent = text;
  }

  function writeLocalDraft() {
    try {
      const snap = snapshotStore();
      snap.updatedAt = new Date().toISOString();
      localStorage.setItem(DRAFT_KEY, JSON.stringify(snap));
    } catch {}
  }

  function clearLocalDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    pendingDraft = null;
  }

  function checkLocalDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as OverrideStore;
      const disk = getOverrideStore();
      const sameEdits = JSON.stringify(draft.edits ?? {}) === JSON.stringify(disk.edits ?? {});
      const sameCustom = JSON.stringify(draft.custom ?? []) === JSON.stringify(disk.custom ?? []);
      const sameTools = (['curves','groups','ungrouped','prefabs'] as const).every(k=>JSON.stringify(draft[k]??[])===JSON.stringify(disk[k]));
      if (!sameEdits || !sameCustom || !sameTools) {
        pendingDraft = draft;
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch {}
  }

  async function saveToDisk(forceBackup = false, label = '') {
    window.clearTimeout(saveTimer);
    setSaveStatus('saving', forceBackup ? 'Backup…' : 'Menyimpan…');
    const store = snapshotStore();
    try {
      const res = await fetch('/__editor/overrides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store, forceBackup, label }),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      getOverrideStore().updatedAt = data.updatedAt ?? new Date().toISOString();
      clearLocalDraft();
      setSaveStatus('saved', 'Tersimpan ' + formatTime(getOverrideStore().updatedAt));
      if (forceBackup) {
        toast('Tersimpan & backup dibuat: ' + (data.backupFile ?? 'ok'));
        void refreshBackups();
      } else if (data.backupFile) {
        void refreshBackups();
      }
    } catch {
      setSaveStatus('error', 'Draft lokal (dev server offline)');
      if (forceBackup) toast('Gagal simpan ke disk — draft tetap aman di browser');
    }
  }

  function scheduleAutosave() {
    kit.sync();
    writeLocalDraft();
    updateCounts();
    if (!autosaveEnabled) {
      setSaveStatus('dirty', 'Belum disimpan (Ctrl+S)');
      return;
    }
    setSaveStatus('dirty', 'Autosave…');
    window.clearTimeout(saveTimer);
    const saveWhenIdle=()=>{
      if(modal?.active||controls.dragging){
        saveTimer=window.setTimeout(saveWhenIdle,350);
        return;
      }
      void saveToDisk(false);
    };
    saveTimer=window.setTimeout(saveWhenIdle,700);
  }

  async function refreshBackups() {
    try {
      const res = await fetch('/__editor/backups', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      backups = Array.isArray(data.backups) ? data.backups : [];
      if (activeTab === 'backup') renderBackupTab();
    } catch {}
  }

  function pushUndo(before: OverrideStore) {
    kit.propagate(before);
    undoStack.push(before);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
    undoBtn.title = `Undo (${undoStack.length}) · Ctrl+Z`;
    redoBtn.title = `Redo (${redoStack.length}) · Ctrl+Shift+Z`;
  }

  function updateCounts() {
    const st = getOverrideStore();
    const total = Object.keys(st.edits).length + st.custom.length + st.groups.length + st.curves.length + st.prefabs.length;
    countEl.textContent = String(total);
  }

  function getSelectedCustom(): CustomObject | undefined {
    if (selection?.kind !== 'custom') return undefined;
    const id = selection.id;
    return getOverrideStore().custom.find(c => c.id === id);
  }

  function getSelectedTarget(): LiveTarget | undefined {
    if (selection?.kind !== 'procedural') return undefined;
    return getLiveTarget(selection.key);
  }

  function getTransformFor(sel: Selection): { pos: Vec3; rot: Vec3; scale: Vec3; hidden?: boolean; geo: T.BufferGeometry } | null {
    if (sel.kind === 'kit') return {...kit.pose(),geo:boxGeo};
    if (sel.kind === 'custom') {
      const item = getOverrideStore().custom.find(c => c.id === sel.id);
      const mesh = getCustomMesh(sel.id);
      if (!item || !mesh) return null;
      return { pos: [...item.pos], rot: [...item.rot], scale: [...item.scale], hidden: item.hidden, geo: mesh.geometry };
    }
    const target = getLiveTarget(sel.key);
    if (!target) return null;
    const ov = getOverrideStore().edits[sel.key];
    const tr = ov ?? decomposeWorldMatrix(target.origWorld);
    return { pos: [...tr.pos], rot: [...tr.rot], scale: [...tr.scale], hidden: ov?.hidden, geo: target.mesh.geometry };
  }

  function positionHighlight(group: T.Object3D, sel: Selection | null) {
    if (!sel || sel.kind==='kit') {
      group.visible = false;
      return;
    }
    const info = getTransformFor(sel);
    if (!info || info.hidden) {
      group.visible = false;
      return;
    }
    if(!info.geo.boundingBox)info.geo.computeBoundingBox();
    const bb = info.geo.boundingBox ?? tmpBox.set(tmpVecA.set(-0.5, -0.5, -0.5), tmpVecB.set(0.5, 0.5, 0.5));
    bb.getSize(tmpSize);
    bb.getCenter(tmpCenter);

    composeWorldMatrix({ pos: info.pos, rot: info.rot, scale: info.scale }, tmpMat);
    const localOffset = new T.Matrix4().compose(
      tmpCenter,
      new T.Quaternion(),
      new T.Vector3(Math.max(0.04, tmpSize.x) * 1.006, Math.max(0.04, tmpSize.y) * 1.006, Math.max(0.04, tmpSize.z) * 1.006),
    );
    tmpMat.multiply(localOffset);
    tmpMat.decompose(group.position, group.quaternion, group.scale);
    group.updateMatrixWorld(true);
    group.visible = true;
  }

  let trackedTarget:LiveTarget|undefined;
  function syncPivotFromSelection() {
    trackedTarget=getSelectedTarget();
    if (!selection) {
      controls.detach();
      selGroup.visible = false;
      dupBtn.disabled = true;
      hideBtn.disabled = true;
      bridge.requestRender();
      return;
    }
    const info = getTransformFor(selection);
    if (!info || info.hidden) {
      controls.detach();
      selGroup.visible = false;
      dupBtn.disabled = !info;
      hideBtn.disabled = !info;
      bridge.requestRender();
      return;
    }
    pivot.position.set(info.pos[0], info.pos[1], info.pos[2]);
    pivot.rotation.set(info.rot[0], info.rot[1], info.rot[2], 'XYZ');
    pivot.scale.set(info.scale[0], info.scale[1], info.scale[2]);
    pivot.updateMatrixWorld(true);
    if (enabled) controls.attach(pivot);
    positionHighlight(selGroup, selection);
    dupBtn.disabled = false;
    hideBtn.disabled = false;
    bridge.requestRender();
  }

  function applyPivotToSelection() {
    if (!selection) return;
    tmpEuler.setFromQuaternion(pivot.quaternion, 'XYZ');
    const pos: Vec3 = [round4(pivot.position.x), round4(pivot.position.y), round4(pivot.position.z)];
    const rot: Vec3 = [round4(tmpEuler.x), round4(tmpEuler.y), round4(tmpEuler.z)];
    const scale: Vec3 = [
      round4(Math.max(0.005, Math.abs(pivot.scale.x)) * Math.sign(pivot.scale.x || 1)),
      round4(Math.max(0.005, Math.abs(pivot.scale.y)) * Math.sign(pivot.scale.y || 1)),
      round4(Math.max(0.005, Math.abs(pivot.scale.z)) * Math.sign(pivot.scale.z || 1)),
    ];

    if(selection.kind==='kit'){
      kit.apply({pos,rot,scale});bridge.requestRender();return;
    }
    if (selection.kind === 'procedural') {
      const prev = getOverrideStore().edits[selection.key];
      setLiveOverride(selection.key, { pos, rot, scale, ...(prev?.label ? { label: prev.label } : {}) });
    } else {
      const item = getSelectedCustom();
      if (!item) return;
      item.pos = pos;
      item.rot = rot;
      item.scale = scale;
      moveCustom(scene,[item]);
    }
    positionHighlight(selGroup, selection);
    updateInspectorInputs();
    bridge.requestRender();
  }

  function select(next: Selection | null,extend=false,part=false) {
    if(modal?.active)cancelModal();
    kit.pick(next,extend,part);
  }

  function applySnapSettings(tempSnap = false) {
    const active = snapEnabled !== tempSnap;
    controls.setTranslationSnap(active ? snapStepMove : null);
    controls.setRotationSnap(active ? snapStepRotDeg * DEG : null);
    controls.setScaleSnap(active ? snapStepScale : null);
    snapBtn.classList.toggle('active', snapEnabled);
  }

  function setGizmoMode(mode: ModalKind) {
    controls.setMode(mode);
    for (const btn of toolsEl.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    }
    updateStatusBar();
    bridge.requestRender();
  }

  function toggleSpace() {
    const next = controls.space === 'world' ? 'local' : 'world';
    controls.setSpace(next);
    const lbl = spaceBtn.querySelector('span');
    if (lbl) lbl.textContent = next === 'world' ? 'Glb' : 'Loc';
    spaceBtn.classList.toggle('active', next === 'local');
    toast('Koordinat Gizmo: ' + (next === 'world' ? 'Global (World)' : 'Local'));
    bridge.requestRender();
  }

  function setShading(next: ViewportShading, silent = false) {
    shading = next;
    pieMenuEl.hidden = true;
    for (const btn of topbar.querySelectorAll<HTMLButtonElement>('[data-shade]')) {
      btn.classList.toggle('active', btn.dataset.shade === next);
    }
    for (const btn of pieMenuEl.querySelectorAll<HTMLButtonElement>('[data-pie-shade]')) {
      btn.classList.toggle('active', btn.dataset.pieShade === next);
    }
    updateStatusBar();
    bridge.requestRender();
    if (!silent) {
      const names: Record<ViewportShading, string> = {
        wireframe: 'Wireframe Mode',
        material: 'Material Preview',
        rendered: 'Fully Rendered',
      };
      toast('Shading: ' + names[next]);
    }
  }

  function toggleXray() {
    xray = !xray;
    wireMat.opacity = xray ? 0.24 : 0.52;
    wireMat.depthWrite = !xray;
    wireMat.depthTest = !xray;
    wireMat.needsUpdate = true;
    xrayBtn.classList.toggle('active', xray);
    const dot = pieMenuEl.querySelector<HTMLElement>('#ed-pie-xray-dot');
    if (dot) dot.classList.toggle('on', xray);
    pieMenuEl.querySelector<HTMLButtonElement>('#ed-pie-xray')?.classList.toggle('active', xray);
    if (xray && shading !== 'wireframe') setShading('wireframe', true);
    toast(xray ? 'X-Ray aktif (Wireframe tembus pandang)' : 'X-Ray nonaktif');
    updateStatusBar();
    bridge.requestRender();
  }

  // TransformControls events
  controls.addEventListener('dragging-changed', e => {
    const dragging = Boolean(e.value);
    if (dragging) {
      kit.begin();
      dragStartSnapshot = snapshotStore();
    } else if (dragStartSnapshot) {
      const changed = JSON.stringify(dragStartSnapshot) !== JSON.stringify(getOverrideStore());
      if (changed) {
        pushUndo(dragStartSnapshot);
        scheduleAutosave();
        if (activeTab === 'list') renderListTab();
      }
      dragStartSnapshot = null;
      if(selection?.kind==='kit'){syncPivotFromSelection();renderPanels()}
    }
  });

  controls.addEventListener('objectChange', () => {
    if (controls.dragging) applyPivotToSelection();
  });

  // Axis Guide Line helper
  function updateAxisGuide() {
    if (!modal?.active || !modal.axis || modal.axis.length !== 1) {
      axisLine.visible = false;
      return;
    }
    const dir = new T.Vector3(
      modal.axis === 'X' ? 1 : 0,
      modal.axis === 'Y' ? 1 : 0,
      modal.axis === 'Z' ? 1 : 0,
    );
    if (modal.localAxis&&kit.pointMode()&&modal.kind==='translate'&&modal.axis==='X')dir.copy(kit.relativeAxis());
    else if (modal.localAxis) dir.applyQuaternion(modal.startQuat).normalize();
    const color = modal.axis === 'X' ? 0xff4b5c : modal.axis === 'Y' ? 0x4ee44e : 0x4b9bff;
    axisLineMat.color.setHex(color);
    const pts = axisLineGeo.attributes.position as T.BufferAttribute;
    pts.setXYZ(0, modal.startPos.x - dir.x * 300, modal.startPos.y - dir.y * 300, modal.startPos.z - dir.z * 300);
    pts.setXYZ(1, modal.startPos.x + dir.x * 300, modal.startPos.y + dir.y * 300, modal.startPos.z + dir.z * 300);
    pts.needsUpdate = true;
    axisLine.visible = true;
  }

  function startModal(kind: ModalKind) {
    if (!selection) {
      toast('Pilih objek dulu sebelum menekan ' + (kind === 'translate' ? 'G' : kind === 'rotate' ? 'R' : 'S'));
      return;
    }
    const info = getTransformFor(selection);
    if (!info || info.hidden) return;
    if (modal?.active) cancelModal();
    kit.begin();
    setGizmoMode(kind);
    controls.enabled = false;
    modal = {
      kind,
      axis: '',
      localAxis: false,
      startX: lastPointerClient.x,
      startY: lastPointerClient.y,
      startPos: pivot.position.clone(),
      startQuat: pivot.quaternion.clone(),
      startScale: pivot.scale.clone(),
      numeric: '',
      preSnapshot: snapshotStore(),
      active: true,
    };
    updateAxisGuide();
    updateStatusBar();
    bridge.requestRender();
  }

  function computeModalDelta(clientX: number, clientY: number, ctrlSnap: boolean) {
    if (!modal?.active) return;
    const dx = clientX - modal.startX;
    const dy = clientY - modal.startY;
    const dist = Math.max(2, camera.position.distanceTo(modal.startPos));
    const hasNum = modal.numeric.length > 0 && modal.numeric !== '-' && modal.numeric !== '.' && modal.numeric !== '-.';
    const numVal = hasNum ? Number(modal.numeric) : NaN;
    const doSnap = snapEnabled !== ctrlSnap;

    const axisDir = (a: 'X' | 'Y' | 'Z') => {
      const v = new T.Vector3(a === 'X' ? 1 : 0, a === 'Y' ? 1 : 0, a === 'Z' ? 1 : 0);
      if(modal!.localAxis&&kit.pointMode()&&modal!.kind==='translate'&&a==='X')return kit.relativeAxis();
      if (modal!.localAxis) v.applyQuaternion(modal!.startQuat).normalize();
      return v;
    };

    if (modal.kind === 'translate') {
      const move = new T.Vector3();
      if (Number.isFinite(numVal)) {
        if (modal.axis === 'X' || modal.axis === 'Y' || modal.axis === 'Z') {
          move.copy(axisDir(modal.axis)).multiplyScalar(numVal);
        } else {
          move.set(numVal, 0, 0);
        }
      } else {
        const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
        const scalePx = (dist * Math.tan((camera.fov * DEG) / 2) * 2) / (window.innerHeight * camera.zoom);
        move.addScaledVector(right, dx * scalePx).addScaledVector(up, -dy * scalePx);

        if (modal.axis === 'X' || modal.axis === 'Y' || modal.axis === 'Z') {
          const dir = axisDir(modal.axis);
          let amount = move.dot(dir);
          if (doSnap) amount = Math.round(amount / snapStepMove) * snapStepMove;
          move.copy(dir).multiplyScalar(amount);
        } else if (modal.axis.length === 2) {
          const locked = (['X', 'Y', 'Z'] as const).find(a => !modal!.axis.includes(a))!;
          const normal = axisDir(locked);
          move.addScaledVector(normal, -move.dot(normal));
          if (doSnap) {
            move.x = Math.round(move.x / snapStepMove) * snapStepMove;
            move.y = Math.round(move.y / snapStepMove) * snapStepMove;
            move.z = Math.round(move.z / snapStepMove) * snapStepMove;
          }
        } else if (doSnap) {
          move.x = Math.round(move.x / snapStepMove) * snapStepMove;
          move.y = Math.round(move.y / snapStepMove) * snapStepMove;
          move.z = Math.round(move.z / snapStepMove) * snapStepMove;
        }
      }
      pivot.position.copy(modal.startPos).add(move);
      pivot.quaternion.copy(modal.startQuat);
      pivot.scale.copy(modal.startScale);
    } else if (modal.kind === 'rotate') {
      const rotAxis =
        modal.axis === 'X' || modal.axis === 'Y' || modal.axis === 'Z'
          ? axisDir(modal.axis)
          : kit.pointMode()?axisDir('Y'):new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
      let angleRad = Number.isFinite(numVal) ? numVal * DEG : (dx - dy * 0.4) * 0.008;
      if (doSnap && !Number.isFinite(numVal)) {
        const step = snapStepRotDeg * DEG;
        angleRad = Math.round(angleRad / step) * step;
      }
      const q = new T.Quaternion().setFromAxisAngle(rotAxis, angleRad);
      pivot.position.copy(modal.startPos);
      pivot.quaternion.copy(q).multiply(modal.startQuat);
      pivot.scale.copy(modal.startScale);
    } else if (modal.kind === 'scale') {
      let factor = Number.isFinite(numVal) ? Math.max(0.01, numVal) : Math.max(0.02, 1 + (dx - dy) * 0.0045);
      if (doSnap && !Number.isFinite(numVal)) {
        factor = Math.max(0.05, Math.round(factor / snapStepScale) * snapStepScale);
      }
      const nextScale = modal.startScale.clone();
      if (!modal.axis) nextScale.multiplyScalar(factor);
      else {
        if (modal.axis.includes('X')) nextScale.x *= factor;
        if (modal.axis.includes('Y')) nextScale.y *= factor;
        if (modal.axis.includes('Z')) nextScale.z *= factor;
      }
      pivot.position.copy(modal.startPos);
      pivot.quaternion.copy(modal.startQuat);
      pivot.scale.copy(nextScale);
    }
    pivot.updateMatrixWorld(true);
    applyPivotToSelection();
    updateStatusBar();
  }

  function confirmModal() {
    if (!modal?.active) return;
    const before = modal.preSnapshot;
    modal = null;
    axisLine.visible = false;
    controls.enabled = enabled;
    const changed = JSON.stringify(before) !== JSON.stringify(getOverrideStore());
    if (changed) {
      pushUndo(before);
      scheduleAutosave();
      if (activeTab === 'list') renderListTab();
    }
    if(selection?.kind==='kit'){syncPivotFromSelection();renderPanels()}
    updateStatusBar();
    bridge.requestRender();
  }

  function cancelModal() {
    if (!modal?.active) return;
    const before = modal.preSnapshot;
    modal = null;
    axisLine.visible = false;
    controls.enabled = enabled;
    replaceOverrideStore(before, scene);
    restored();
    renderPanels();
    updateStatusBar();
    bridge.requestRender();
  }

  // Operations (Undo, Redo, Reset, Hide, Duplicate, Add, Focus)
  function undo() {
    if (!undoStack.length) return;
    if (modal?.active) cancelModal();
    const current = snapshotStore();
    const prev = undoStack.pop()!;
    redoStack.push(current);
    replaceOverrideStore(prev, scene);
    restored();
    updateHistoryButtons();
    renderPanels();
    scheduleAutosave();
    toast('Undo');
  }

  function redo() {
    if (!redoStack.length) return;
    if (modal?.active) cancelModal();
    const current = snapshotStore();
    const next = redoStack.pop()!;
    undoStack.push(current);
    replaceOverrideStore(next, scene);
    restored();
    updateHistoryButtons();
    renderPanels();
    scheduleAutosave();
    toast('Redo');
  }

  function resetSelectedChannel(channel: 'all' | 'pos' | 'rot' | 'scale') {
    if (!selection) return;
    if(selection.kind==='kit'){
      if(kit.pointMode()||kit.curve()?.bind)return;
      const before=snapshotStore(),tr=structuredClone(kit.pose());
      if(channel==='pos')tr.pos=[0,0,0];
      if(channel==='rot')tr.rot=[0,0,0];
      if(channel==='scale')tr.scale=[1,1,1];
      kit.begin();kit.apply(tr);pushUndo(before);scheduleAutosave();syncPivotFromSelection();renderPanels();return;
    }
    const before = snapshotStore();
    if (selection.kind === 'procedural') {
      const target = getLiveTarget(selection.key);
      if (!target) return;
      if (channel === 'all') {
        setLiveOverride(selection.key, null);
      } else {
        const orig = decomposeWorldMatrix(target.origWorld);
        const cur = getOverrideStore().edits[selection.key] ?? decomposeWorldMatrix(target.origWorld);
        const next: TransformOverride = {
          pos: channel === 'pos' ? orig.pos : [...cur.pos],
          rot: channel === 'rot' ? orig.rot : [...cur.rot],
          scale: channel === 'scale' ? orig.scale : [...cur.scale],
          ...(cur.label ? { label: cur.label } : {}),
        };
        setLiveOverride(selection.key, next);
      }
    } else {
      const item = getSelectedCustom();
      if (!item) return;
      if (channel === 'rot') item.rot = [0, 0, 0];
      if (channel === 'scale') item.scale = [1, 1, 1];
      if (channel === 'pos') item.pos = [0, 0, 0];
      syncCustomObjects(scene);
    }
    pushUndo(before);
    syncPivotFromSelection();
    renderPanels();
    scheduleAutosave();
    toast(channel === 'all' ? 'Objek dikembalikan ke posisi asli' : 'Reset ' + channel.toUpperCase());
  }

  function hideSelected(deleteCustom = false) {
    if (!selection) return;
    if(selection.kind==='kit')return kit.hide(deleteCustom);
    const before = snapshotStore();
    if (selection.kind === 'procedural') {
      const target = getLiveTarget(selection.key);
      if (!target) return;
      const cur = getOverrideStore().edits[selection.key] ?? decomposeWorldMatrix(target.origWorld);
      setLiveOverride(selection.key, { ...cur, hidden: true });
      toast('Objek disembunyikan (Alt+H untuk tampilkan lagi)');
    } else {
      const st = getOverrideStore();
      const id = selection.id;
      if (deleteCustom) {
        st.custom = st.custom.filter(c => c.id !== id);
        toast('Objek custom dihapus');
      } else {
        const item = st.custom.find(c => c.id === id);
        if (item) item.hidden = true;
        toast('Objek custom disembunyikan');
      }
      syncCustomObjects(scene);
    }
    pushUndo(before);
    selection = null;kit.clear();
    syncPivotFromSelection();
    renderPanels();
    scheduleAutosave();
  }

  function unhideAll() {
    const st = getOverrideStore();
    let count = 0;
    const before = snapshotStore();
    const replaced=new Set(st.curves.flatMap(c=>c.source??[]));
    for(const c of st.curves)if(c.hidden){delete c.hidden;count++}
    for (const [k, ov] of Object.entries(st.edits)) {
      if(replaced.has(k))continue;
      if (ov.hidden) {
        delete ov.hidden;
        setLiveOverride(k, ov);
        count++;
      }
    }
    for (const c of st.custom) {
      if (c.hidden) {
        c.hidden = false;
        count++;
      }
    }
    if (!count) {
      toast('Tidak ada objek tersembunyi');
      return;
    }
    syncCustomObjects(scene);
    pushUndo(before);
    syncPivotFromSelection();
    renderPanels();
    scheduleAutosave();
    toast(`${count} objek tersembunyi ditampilkan kembali`);
  }

  function duplicateSelected() {
    if(selection)kit.duplicate();
  }

  function addCustomObject(geo: CustomObject['geo']) {
    addMenuEl.hidden = true;
    const before = snapshotStore();
    const id = 'obj-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const fwd = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const spawnPos = camera.position.clone().addScaledVector(fwd, 12);
    const item: CustomObject = {
      id,
      label: geo === 'cyl' ? 'Tiang Baru' : geo === 'plane' ? 'Papan Baru' : 'Kotak Baru',
      geo,
      pos: [round4(spawnPos.x), round4(spawnPos.y), round4(spawnPos.z)],
      rot: [0, 0, 0],
      scale: geo === 'cyl' ? [0.5, 4, 0.5] : geo === 'plane' ? [3, 1.5, 1] : [2, 2, 2],
      color: '#c7bfb0',
      roughness: 0.78,
      metalness: 0.08,
    };
    openWorkshop();kit.clear();
    getOverrideStore().custom.push(item);
    syncCustomObjects(scene);
    pushUndo(before);
    scheduleAutosave();
    select({ kind: 'custom', id });
    toast(`Ditambahkan: ${item.label}`);
  }

  function focusSelection() {
    if (!selection) return;
    if(selection.kind==='kit')return kit.focus();
    const info = getTransformFor(selection);
    if (!info) return;
    const radius = Math.max(1.5, Math.hypot(info.scale[0], info.scale[1], info.scale[2]) * 0.85);
    bridge.focusPoint(new T.Vector3(...info.pos), radius);
  }

  // Raycast picking
  function collectPickables(): T.Object3D[] {
    const out: T.Object3D[] = [];
    for (const child of scene.children) {
      if (!child.visible) continue;
      if(child.userData.curveRoot){
        child.traverseVisible(m=>{if(m instanceof T.Mesh)out.push(m)});
        continue;
      }
      if (child.userData.editorCustomRoot) {
        for (const m of child.children) if (m.visible) out.push(m);
        continue;
      }
      if (!child.userData.staticScenery) continue;
      child.traverseVisible(obj => {
        if (obj.userData.tier > 0 || obj.userData.editorIgnore) return;
        if (obj instanceof T.InstancedMesh) {
          if (obj.instanceMatrix.usage === T.StaticDrawUsage && obj.count > 0) out.push(obj);
        } else if (obj instanceof T.Mesh && !(obj instanceof T.BatchedMesh)) {
          if (lookupKeyForHit(obj)) out.push(obj);
        }
      });
    }
    return out;
  }

  function pickAt(clientX: number, clientY: number, cycleIndex = 0): Selection | null {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(collectPickables(), false);
    const valid: Selection[] = [];
    const seen = new Set<string>();
    for (const hit of hits) {
      if(hit.object.userData.curveId){
        const id=hit.object.userData.curveId;
        if(!seen.has('k:'+id)){seen.add('k:'+id);valid.push({kind:'kit',id})}
      }else if (hit.object.userData.editorCustom && hit.instanceId!==undefined) {
        const id = hit.object.userData.ids[hit.instanceId];
        if (!seen.has('c:' + id)) {
          seen.add('c:' + id);
          valid.push({ kind: 'custom', id });
        }
      } else {
        const key = lookupKeyForHit(hit.object, hit.instanceId);
        if (key && !seen.has('p:' + key)) {
          seen.add('p:' + key);
          valid.push({ kind: 'procedural', key });
        }
      }
    }
    if (!valid.length) return null;
    return valid[cycleIndex % valid.length];
  }

  // UI Rendering
  function updateStatusBar() {
    if (!enabled) return;
    const shadeLabel = shading === 'wireframe' ? (xray ? 'WIRE+XRAY' : 'WIREFRAME') : shading === 'material' ? 'MATERIAL' : 'RENDERED';
    statusRightEl.textContent = `${shadeLabel} · ${lastHudCoords || lastHudPlace}`;
    if (modal?.active) {
      const modeName = modal.kind === 'translate' ? 'GRAB' : modal.kind === 'rotate' ? 'ROTATE' : 'SCALE';
      const axCls = modal.axis === 'X' ? 'ax-x' : modal.axis === 'Y' ? 'ax-y' : modal.axis === 'Z' ? 'ax-z' : '';
      const axLabel = modal.axis
        ? ` · Sumbu <span class="${axCls}">${modal.axis}</span> (${modal.localAxis ? 'Local' : 'Global'})`
        : ' · Sumbu Bebas (tekan X / Y / Z)';
      const numLabel = modal.numeric ? ` · Nilai: <strong>${modal.numeric}</strong>` : '';
      statusLeftEl.innerHTML = `<strong>${modeName}</strong>${axLabel}${numLabel} · <strong>Klik / Enter</strong> Konfirmasi · <strong>Klik Kanan / Esc</strong> Batal`;
      return;
    }
    if(kit.pointMode()){
      statusLeftEl.textContent='G Geser · G G Melintang relatif · R Putar tangen · S Skala gagang · Enter Terapkan · Esc Batal';
      return;
    }
    const selHint = selection
      ? 'G Geser · R Putar · S Skala · ⇧Klik Pilih beberapa · Ctrl+G Grup · ⇧D Salin · Alt+D Tertaut · F Fokus'
      : 'Klik Pilih · ⇧Klik Multi · ⇧A Tambah · Z Shading · N Panel · MMB Orbit · RMB+WASD Terbang · Tab Freecam';
    statusLeftEl.textContent = selHint;
  }

  function updateInspectorInputs() {
    if (activeTab !== 'item' || !selection) return;
    const info = getTransformFor(selection);
    if (!info) return;
    const setVal = (name: string, val: number) => {
      const input = tabItemEl.querySelector<HTMLInputElement>(`input[data-field="${name}"]`);
      if (input && document.activeElement !== input) input.value = String(Math.round(val * 1000) / 1000);
    };
    setVal('px', info.pos[0]); setVal('py', info.pos[1]); setVal('pz', info.pos[2]);
    setVal('rx', info.rot[0] * RAD); setVal('ry', info.rot[1] * RAD); setVal('rz', info.rot[2] * RAD);
    setVal('sx', info.scale[0]); setVal('sy', info.scale[1]); setVal('sz', info.scale[2]);
  }

  function renderItemTab() {
    if (!selection) {
      tabItemEl.innerHTML = `
        <div class="ed-empty">
          <strong>Belum ada objek dipilih</strong><br><br>
          Klik kiri pada bangunan, peron, tiang, papan, atau elemen stasiun untuk mengedit.<br><br>
          <small>Navigasi: <b>MMB</b> Orbit · <b>Shift+MMB</b> Pan · <b>RMB + WASD</b> Terbang · <b>Scroll</b> Maju/Mundur · <b>Tab</b> kembali ke Freecam</small>
        </div>
        <div class="ed-card">
          <h4>Pengaturan Snap</h4>
          <label class="ed-field"><span>Geser (m)</span><input type="text" id="ed-snap-move" value="${snapStepMove}"></label>
          <label class="ed-field"><span>Putar (°)</span><input type="text" id="ed-snap-rot" value="${snapStepRotDeg}"></label>
          <label class="ed-field"><span>Skala</span><input type="text" id="ed-snap-scale" value="${snapStepScale}"></label>
        </div>
      `;
      bindSnapInputs();
      return;
    }

    const info = getTransformFor(selection);
    if (!info) {
      tabItemEl.innerHTML = `<div class="ed-empty">Objek ini berada di chunk yang sedang tidak dimuat di sekitar kamera. Dekati lokasinya lalu pilih ulang.</div>`;
      return;
    }
    const isCustom = selection.kind === 'custom';
    const customItem = isCustom ? getSelectedCustom() : undefined;
    const procKey = selection.kind === 'procedural' ? selection.key : '';
    const procEdit = procKey ? getOverrideStore().edits[procKey] : undefined;
    const title = isCustom ? customItem!.label : (procEdit?.label || shortScopeName(procKey));
    const sub = isCustom ? `Custom ${customItem!.geo.toUpperCase()} · ${customItem!.id}` : procKey;

    tabItemEl.innerHTML = `
      <div class="ed-card">
        <h4>Objek Terpilih <span>${isCustom ? 'Custom' : 'Prosedural'}</span></h4>
        <div class="ed-meta">
          <strong>${title}</strong>
          <span class="ed-id-code" title="${sub.replace(/"/g, '&quot;')}">${sub}</span>
        </div>
        <label class="ed-field">
          <span>Label</span>
          <input type="text" id="ed-obj-label" value="${(isCustom ? customItem!.label : procEdit?.label ?? '').replace(/"/g, '&quot;')}" placeholder="Beri catatan objek…">
        </label>
      </div>

      <div class="ed-card">
        <h4>Transformasi (World)</h4>
        <div class="ed-vec-group">
          <div class="ed-vec-label"><span>Posisi (m)</span><button type="button" class="ed-mini-btn" data-reset="pos">Alt+G</button></div>
          <div class="ed-vec-row">
            <label class="ed-axis-input ax-x"><span>X</span><input type="text" inputmode="decimal" data-field="px" value="${round4(info.pos[0])}"></label>
            <label class="ed-axis-input ax-y"><span>Y</span><input type="text" inputmode="decimal" data-field="py" value="${round4(info.pos[1])}"></label>
            <label class="ed-axis-input ax-z"><span>Z</span><input type="text" inputmode="decimal" data-field="pz" value="${round4(info.pos[2])}"></label>
          </div>
        </div>
        <div class="ed-vec-group">
          <div class="ed-vec-label"><span>Rotasi (°)</span><button type="button" class="ed-mini-btn" data-reset="rot">Alt+R</button></div>
          <div class="ed-vec-row">
            <label class="ed-axis-input ax-x"><span>X</span><input type="text" inputmode="decimal" data-field="rx" value="${round4(info.rot[0] * RAD)}"></label>
            <label class="ed-axis-input ax-y"><span>Y</span><input type="text" inputmode="decimal" data-field="ry" value="${round4(info.rot[1] * RAD)}"></label>
            <label class="ed-axis-input ax-z"><span>Z</span><input type="text" inputmode="decimal" data-field="rz" value="${round4(info.rot[2] * RAD)}"></label>
          </div>
        </div>
        <div class="ed-vec-group">
          <div class="ed-vec-label"><span>Skala</span><button type="button" class="ed-mini-btn" data-reset="scale">Alt+S</button></div>
          <div class="ed-vec-row">
            <label class="ed-axis-input ax-x"><span>X</span><input type="text" inputmode="decimal" data-field="sx" value="${round4(info.scale[0])}"></label>
            <label class="ed-axis-input ax-y"><span>Y</span><input type="text" inputmode="decimal" data-field="sy" value="${round4(info.scale[1])}"></label>
            <label class="ed-axis-input ax-z"><span>Z</span><input type="text" inputmode="decimal" data-field="sz" value="${round4(info.scale[2])}"></label>
          </div>
        </div>
      </div>

      ${isCustom && customItem ? `
      <div class="ed-card">
        <h4>Material & Bentuk</h4>
        <label class="ed-field">
          <span>Bentuk</span>
          <select id="ed-c-geo">
            <option value="box" ${customItem.geo === 'box' ? 'selected' : ''}>Kotak (Box)</option>
            <option value="cyl" ${customItem.geo === 'cyl' ? 'selected' : ''}>Silinder</option>
            <option value="plane" ${customItem.geo === 'plane' ? 'selected' : ''}>Bidang (Plane)</option>
          </select>
        </label>
        <label class="ed-field"><span>Warna</span><input type="color" id="ed-c-color" value="${customItem.color}"></label>
        <label class="ed-field"><span>Roughness</span><input type="range" min="0" max="1" step="0.02" id="ed-c-rough" value="${customItem.roughness}"></label>
        <label class="ed-field"><span>Metalness</span><input type="range" min="0" max="1" step="0.02" id="ed-c-metal" value="${customItem.metalness}"></label>
      </div>` : ''}

      <div class="ed-card">
        <h4>Aksi Cepat</h4>
        <div class="ed-btn-grid">
          <button type="button" class="ed-btn" id="ed-act-focus">Fokus <kbd>F</kbd></button>
          <button type="button" class="ed-btn" id="ed-act-dup">Duplikat <kbd>⇧D</kbd></button>
          <button type="button" class="ed-btn" id="ed-act-hide">Sembunyikan <kbd>H</kbd></button>
          <button type="button" class="ed-btn danger" id="ed-act-reset">${isCustom ? 'Hapus' : 'Reset Asli'}</button>
        </div>
      </div>

      <div class="ed-card">
        <h4>Pengaturan Snap</h4>
        <label class="ed-field"><span>Geser (m)</span><input type="text" id="ed-snap-move" value="${snapStepMove}"></label>
        <label class="ed-field"><span>Putar (°)</span><input type="text" id="ed-snap-rot" value="${snapStepRotDeg}"></label>
        <label class="ed-field"><span>Skala</span><input type="text" id="ed-snap-scale" value="${snapStepScale}"></label>
      </div>
    `;

    bindSnapInputs();

    const applyNumericInputs = () => {
      if (!selection) return;
      const val = (name: string, fallback: number) => {
        const el = tabItemEl.querySelector<HTMLInputElement>(`input[data-field="${name}"]`);
        const n = Number(el?.value);
        return Number.isFinite(n) ? n : fallback;
      };
      const cur = getTransformFor(selection);
      if (!cur) return;
      const before = snapshotStore();
      pivot.position.set(val('px', cur.pos[0]), val('py', cur.pos[1]), val('pz', cur.pos[2]));
      pivot.rotation.set(val('rx', cur.rot[0] * RAD) * DEG, val('ry', cur.rot[1] * RAD) * DEG, val('rz', cur.rot[2] * RAD) * DEG, 'XYZ');
      pivot.scale.set(val('sx', cur.scale[0]), val('sy', cur.scale[1]), val('sz', cur.scale[2]));
      pivot.updateMatrixWorld(true);
      applyPivotToSelection();
      pushUndo(before);
      scheduleAutosave();
    };

    for (const input of tabItemEl.querySelectorAll<HTMLInputElement>('input[data-field]')) {
      input.addEventListener('change', applyNumericInputs);
    }
    for (const btn of tabItemEl.querySelectorAll<HTMLButtonElement>('[data-reset]')) {
      btn.onclick = () => resetSelectedChannel(btn.dataset.reset as 'pos' | 'rot' | 'scale');
    }

    const labelInput = tabItemEl.querySelector<HTMLInputElement>('#ed-obj-label');
    if (labelInput) {
      labelInput.addEventListener('change', () => {
        if (!selection) return;
        const before = snapshotStore();
        if(selection.kind==='kit')return;
        const text = labelInput.value.trim();
        if (selection.kind === 'custom') {
          const c = getSelectedCustom();
          if (c) c.label = text || 'Objek Baru';
          syncCustomObjects(scene);
        } else {
          const target = getLiveTarget(selection.key);
          if (!target) return;
          const cur = getOverrideStore().edits[selection.key] ?? decomposeWorldMatrix(target.origWorld);
          setLiveOverride(selection.key, { ...cur, ...(text ? { label: text } : {}) });
        }
        pushUndo(before);
        scheduleAutosave();
      });
    }

    if (isCustom && customItem) {
      tabItemEl.querySelector<HTMLSelectElement>('#ed-c-geo')?.addEventListener('change', e => {
        const before = snapshotStore();
        customItem.geo = (e.target as HTMLSelectElement).value as CustomObject['geo'];
        syncCustomObjects(scene);
        syncPivotFromSelection();
        pushUndo(before);
        scheduleAutosave();
      });
      tabItemEl.querySelector<HTMLInputElement>('#ed-c-color')?.addEventListener('change', e => {
        const before = snapshotStore();
        customItem.color = (e.target as HTMLInputElement).value;
        syncCustomObjects(scene);
        pushUndo(before);
        scheduleAutosave();
        bridge.requestRender();
      });
      tabItemEl.querySelector<HTMLInputElement>('#ed-c-rough')?.addEventListener('change', e => {
        const before = snapshotStore();
        customItem.roughness = Number((e.target as HTMLInputElement).value);
        syncCustomObjects(scene);
        pushUndo(before);
        scheduleAutosave();
        bridge.requestRender();
      });
      tabItemEl.querySelector<HTMLInputElement>('#ed-c-metal')?.addEventListener('change', e => {
        const before = snapshotStore();
        customItem.metalness = Number((e.target as HTMLInputElement).value);
        syncCustomObjects(scene);
        pushUndo(before);
        scheduleAutosave();
        bridge.requestRender();
      });
    }

    tabItemEl.querySelector<HTMLButtonElement>('#ed-act-focus')!.onclick = focusSelection;
    tabItemEl.querySelector<HTMLButtonElement>('#ed-act-dup')!.onclick = duplicateSelected;
    tabItemEl.querySelector<HTMLButtonElement>('#ed-act-hide')!.onclick = () => hideSelected(false);
    tabItemEl.querySelector<HTMLButtonElement>('#ed-act-reset')!.onclick = () => {
      if (isCustom) hideSelected(true);
      else resetSelectedChannel('all');
    };
  }

  function bindSnapInputs() {
    tabItemEl.querySelector<HTMLInputElement>('#ed-snap-move')?.addEventListener('change', e => {
      const n = Number((e.target as HTMLInputElement).value);
      if (n > 0) { snapStepMove = n; applySnapSettings(); }
    });
    tabItemEl.querySelector<HTMLInputElement>('#ed-snap-rot')?.addEventListener('change', e => {
      const n = Number((e.target as HTMLInputElement).value);
      if (n > 0) { snapStepRotDeg = n; applySnapSettings(); }
    });
    tabItemEl.querySelector<HTMLInputElement>('#ed-snap-scale')?.addEventListener('change', e => {
      const n = Number((e.target as HTMLInputElement).value);
      if (n > 0) { snapStepScale = n; applySnapSettings(); }
    });
  }

  function renderListTab() {
    const st = getOverrideStore();
    const q = listFilter.toLowerCase();
    const replaced=new Set(st.curves.flatMap(c=>c.source??[]));
    const editEntries = Object.entries(st.edits).filter(([k, v]) =>
      !replaced.has(k)&&(!q || k.toLowerCase().includes(q) || (v.label ?? '').toLowerCase().includes(q)),
    );
    const customEntries = st.custom.filter(c =>
      !q || c.label.toLowerCase().includes(q) || c.id.toLowerCase().includes(q),
    );

    tabListEl.innerHTML = `
      <label class="ed-field">
        <input type="text" id="ed-list-search" placeholder="Cari objek yang diedit…" value="${listFilter.replace(/"/g, '&quot;')}">
      </label>
      <div class="ed-btn-row">
        <button type="button" class="ed-btn" id="ed-unhide-all">Tampilkan Semua Tersembunyi (Alt+H)</button>
      </div>
      <div class="ed-card">
        <h4>Custom Objek (${customEntries.length})</h4>
        <div class="ed-list" id="ed-custom-list"></div>
      </div>
      <div class="ed-card">
        <h4>Edit Prosedural (${editEntries.length})</h4>
        <div class="ed-list" id="ed-proc-list"></div>
      </div>
    `;

    const searchInput = tabListEl.querySelector<HTMLInputElement>('#ed-list-search')!;
    searchInput.addEventListener('input', () => {
      listFilter = searchInput.value;
      renderListTab();
    });
    tabListEl.querySelector<HTMLButtonElement>('#ed-unhide-all')!.onclick = unhideAll;

    const customList = tabListEl.querySelector<HTMLElement>('#ed-custom-list')!;
    if (!customEntries.length) {
      customList.innerHTML = `<div class="ed-empty">Belum ada objek custom (Shift+A / Shift+D)</div>`;
    } else {
      for (const c of customEntries) {
        const row = document.createElement('div');
        row.className = 'ed-item' + (selection?.kind === 'custom' && selection.id === c.id ? ' selected' : '');
        row.innerHTML = `
          <div class="ed-item-main">
            <div class="ed-item-title">${c.hidden ? '[Hidden] ' : ''}${c.label}</div>
            <div class="ed-item-sub">${c.geo.toUpperCase()} · (${c.pos.map(n => n.toFixed(1)).join(', ')})</div>
          </div>
          <div class="ed-item-actions">
            <button type="button" class="ed-mini-btn" data-act="eye">${c.hidden ? 'Show' : 'Hide'}</button>
            <button type="button" class="ed-mini-btn" data-act="del">✕</button>
          </div>
        `;
        row.onclick = e => {
          const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
          if (btn?.dataset.act === 'eye') {
            const before = snapshotStore();
            c.hidden = !c.hidden;
            syncCustomObjects(scene);
            pushUndo(before);
            scheduleAutosave();
            syncPivotFromSelection();
            renderListTab();
            return;
          }
          if (btn?.dataset.act === 'del') {
            const before = snapshotStore();
            st.custom = st.custom.filter(item => item.id !== c.id);
            syncCustomObjects(scene);
            if (selection?.kind === 'custom' && selection.id === c.id) selection = null;
            pushUndo(before);
            scheduleAutosave();
            syncPivotFromSelection();
            renderListTab();
            return;
          }
          select({ kind: 'custom', id: c.id },e.shiftKey);
          bridge.focusPoint(new T.Vector3(...c.pos), Math.max(2, Math.hypot(...c.scale)));
        };
        customList.append(row);
      }
    }

    const procList = tabListEl.querySelector<HTMLElement>('#ed-proc-list')!;
    if (!editEntries.length) {
      procList.innerHTML = `<div class="ed-empty">Belum ada objek prosedural yang diubah</div>`;
    } else {
      for (const [k, ov] of editEntries) {
        const row = document.createElement('div');
        row.className = 'ed-item' + (selection?.kind === 'procedural' && selection.key === k ? ' selected' : '');
        row.innerHTML = `
          <div class="ed-item-main">
            <div class="ed-item-title">${ov.hidden ? '[Hidden] ' : ''}${ov.label || shortScopeName(k)}</div>
            <div class="ed-item-sub">(${ov.pos.map(n => n.toFixed(1)).join(', ')})</div>
          </div>
          <div class="ed-item-actions">
            <button type="button" class="ed-mini-btn" data-act="eye">${ov.hidden ? 'Show' : 'Hide'}</button>
            <button type="button" class="ed-mini-btn" data-act="reset">↺</button>
          </div>
        `;
        row.onclick = e => {
          const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
          if (btn?.dataset.act === 'eye') {
            const before = snapshotStore();
            const next: TransformOverride = { ...ov };
            if (next.hidden) delete next.hidden;
            else next.hidden = true;
            setLiveOverride(k, next);
            pushUndo(before);
            scheduleAutosave();
            syncPivotFromSelection();
            renderListTab();
            return;
          }
          if (btn?.dataset.act === 'reset') {
            const before = snapshotStore();
            setLiveOverride(k, null);
            if (selection?.kind === 'procedural' && selection.key === k) selection = null;
            pushUndo(before);
            scheduleAutosave();
            syncPivotFromSelection();
            renderListTab();
            toast('Reset ke posisi asli');
            return;
          }
          select({ kind: 'procedural', key: k },e.shiftKey);
          bridge.focusPoint(new T.Vector3(...ov.pos), Math.max(3, Math.hypot(...ov.scale)));
        };
        procList.append(row);
      }
    }
  }

  function renderBackupTab() {
    const st = getOverrideStore();
    tabBackupEl.innerHTML = `
      ${pendingDraft ? `
      <div class="ed-draft-banner">
        <strong>Draft lokal belum tersimpan ditemukan!</strong>
        <span>Dari ${formatDateTime(pendingDraft.updatedAt)} (${Object.keys(pendingDraft.edits).length} edit, ${pendingDraft.custom.length} custom).</span>
        <div class="ed-btn-row">
          <button type="button" class="ed-btn accent" id="ed-restore-draft">Pulihkan Draft</button>
          <button type="button" class="ed-btn" id="ed-discard-draft">Abaikan</button>
        </div>
      </div>` : ''}

      <div class="ed-card">
        <h4>Autosave & Snapshot</h4>
        <label class="ed-field">
          <span>Autosave otomatis (0.7 dtk)</span>
          <input type="checkbox" id="ed-auto-toggle" ${autosaveEnabled ? 'checked' : ''}>
        </label>
        <div class="ed-meta">File aktif: <code>src/world-overrides.json</code><br>Terakhir simpan: ${formatDateTime(st.updatedAt)}</div>
        <label class="ed-field">
          <input type="text" id="ed-snap-label" placeholder="Nama backup (opsional, mis. manggarai)">
        </label>
        <div class="ed-btn-row">
          <button type="button" class="ed-btn accent" id="ed-make-snap">Buat Snapshot Backup</button>
        </div>
      </div>

      <div class="ed-card">
        <h4>File Portabel (Offline)</h4>
        <div class="ed-btn-grid">
          <button type="button" class="ed-btn" id="ed-export-json">Ekspor JSON</button>
          <button type="button" class="ed-btn" id="ed-import-json">Impor JSON</button>
        </div>
        <input type="file" id="ed-import-file" accept=".json,application/json" hidden>
      </div>

      <div class="ed-card">
        <h4>Riwayat Backup Disk (${backups.length}) <button type="button" class="ed-mini-btn" id="ed-refresh-bk">↻</button></h4>
        <div class="ed-list" id="ed-bk-list"></div>
      </div>

      <div class="ed-card">
        <h4>Zona Aman</h4>
        <button type="button" class="ed-btn danger" id="ed-reset-all">Reset Semua Edit (Auto-Backup dulu)</button>
      </div>
    `;

    tabBackupEl.querySelector<HTMLButtonElement>('#ed-restore-draft')?.addEventListener('click', () => {
      if (!pendingDraft) return;
      const before = snapshotStore();
      replaceOverrideStore(pendingDraft, scene);kit.clear();restored();
      pushUndo(before);
      clearLocalDraft();
      syncPivotFromSelection();
      void saveToDisk(true, 'pulih-draft');
      renderPanels();
    });
    tabBackupEl.querySelector<HTMLButtonElement>('#ed-discard-draft')?.addEventListener('click', () => {
      clearLocalDraft();
      renderBackupTab();
    });

    tabBackupEl.querySelector<HTMLInputElement>('#ed-auto-toggle')!.onchange = e => {
      autosaveEnabled = (e.target as HTMLInputElement).checked;
      if(!autosaveEnabled)window.clearTimeout(saveTimer);
      toast(autosaveEnabled ? 'Autosave diaktifkan' : 'Autosave dimatikan (simpan manual Ctrl+S)');
    };

    tabBackupEl.querySelector<HTMLButtonElement>('#ed-make-snap')!.onclick = async () => {
      const label = tabBackupEl.querySelector<HTMLInputElement>('#ed-snap-label')!.value.trim();
      await saveToDisk(true, label || 'manual');
      renderBackupTab();
    };

    tabBackupEl.querySelector<HTMLButtonElement>('#ed-refresh-bk')!.onclick = () => void refreshBackups();

    tabBackupEl.querySelector<HTMLButtonElement>('#ed-export-json')!.onclick = () => {
      const blob = new Blob([JSON.stringify(snapshotStore(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jaboden-overrides-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast('JSON backup diunduh');
    };

    const fileInput = tabBackupEl.querySelector<HTMLInputElement>('#ed-import-file')!;
    tabBackupEl.querySelector<HTMLButtonElement>('#ed-import-json')!.onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const before = snapshotStore();
        replaceOverrideStore(parsed, scene);kit.clear();restored();
        pushUndo(before);
        selection = null;
        syncPivotFromSelection();
        await saveToDisk(true, 'import');
        renderPanels();
        toast('Backup JSON berhasil diimpor');
      } catch {
        toast('File JSON tidak valid');
      }
      fileInput.value = '';
    };

    tabBackupEl.querySelector<HTMLButtonElement>('#ed-reset-all')!.onclick = async () => {
      if (!confirm('Reset semua edit & objek custom? Backup otomatis akan dibuat di work/editor-backups/ sebelum reset.')) return;
      const before = snapshotStore();
      await saveToDisk(true, 'pre-reset');
      replaceOverrideStore({ version: 1, updatedAt: '', edits: {}, custom: [] }, scene);kit.clear();restored();
      pushUndo(before);
      selection = null;
      syncPivotFromSelection();
      await saveToDisk(false);
      renderPanels();
      toast('Semua edit direset (bisa Ctrl+Z atau pulihkan dari Backup)');
    };

    const bkList = tabBackupEl.querySelector<HTMLElement>('#ed-bk-list')!;
    if (!backups.length) {
      bkList.innerHTML = `<div class="ed-empty">Belum ada backup di <code>work/editor-backups/</code>. Backup otomatis dibuat saat kamu menyimpan perubahan.</div>`;
    } else {
      for (const b of backups) {
        const row = document.createElement('div');
        row.className = 'ed-item';
        row.innerHTML = `
          <div class="ed-item-main">
            <div class="ed-item-title">${b.file}</div>
            <div class="ed-item-sub">${formatDateTime(b.mtime)} · ${b.editCount} edit · ${b.customCount} custom</div>
          </div>
          <div class="ed-item-actions">
            <button type="button" class="ed-mini-btn">Pulihkan</button>
          </div>
        `;
        row.querySelector('button')!.onclick = async () => {
          const before = snapshotStore();
          try {
            const res = await fetch('/__editor/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ file: b.file }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal');
            replaceOverrideStore(data.store, scene);kit.clear();restored();
            pushUndo(before);
            clearLocalDraft();
            selection = null;
            syncPivotFromSelection();
            renderPanels();
            void refreshBackups();
            toast('Backup dipulihkan! (Pre-restore disimpan aman)');
          } catch {
            toast('Gagal memulihkan backup');
          }
        };
        bkList.append(row);
      }
    }
    sfxManager.renderBackupSection(tabBackupEl);
  }

  function switchTab(next: typeof activeTab) {
    activeTab = next;
    for (const b of panelEl.querySelectorAll<HTMLButtonElement>('.ed-tabs button')) {
      b.classList.toggle('active', b.dataset.tab === next);
    }
    tabItemWrap.hidden = activeTab !== 'item';
    tabListEl.hidden = activeTab !== 'list';
    tabSfxEl.hidden = activeTab !== 'sfx';
    tabBackupEl.hidden = activeTab !== 'backup';
    openSfxBtn.classList.toggle('active', activeTab === 'sfx' && !panelEl.hidden);
    if (activeTab === 'backup') {
      void refreshBackups();
      void sfxManager.refreshBackups().then(() => {
        if (activeTab === 'backup') sfxManager.renderBackupSection(tabBackupEl);
      });
    }
    if (activeTab === 'sfx') sfxManager.open();
    else renderPanels();
  }

  function renderPanels() {
    updateCounts();
    sfxCountEl.textContent = String(sfxManager.getModifiedCount());
    if(activeTab==='item'){
      kit.render(kitEl);
      tabItemEl.hidden=selection?.kind==='kit';
      if(!tabItemEl.hidden)renderItemTab();
    }
    else if (activeTab === 'list') renderListTab();
    else if (activeTab === 'sfx') sfxManager.render();
    else renderBackupTab();
  }

  // Toolbar & Header bindings
  topbar.querySelector<HTMLButtonElement>('#ed-exit-mode')!.onclick = () => setEnabled(false);
  topbar.querySelector<HTMLButtonElement>('#ed-w-map')!.onclick = () => bridge.openMap();
  topbar.querySelector<HTMLButtonElement>('#ed-w-copy')!.onclick = () => { bridge.copyPosition(); toast('Koordinat & tautan kamera disalin'); };
  topbar.querySelector<HTMLButtonElement>('#ed-w-glb')!.onclick = () => bridge.exportGlb();
  for (const btn of topbar.querySelectorAll<HTMLButtonElement>('[data-shade]')) {
    btn.onclick = () => setShading(btn.dataset.shade as ViewportShading);
  }
  for (const btn of pieMenuEl.querySelectorAll<HTMLButtonElement>('[data-pie-shade]')) {
    btn.onclick = () => setShading(btn.dataset.pieShade as ViewportShading);
  }
  pieMenuEl.querySelector<HTMLButtonElement>('#ed-pie-xray')!.onclick = () => {
    pieMenuEl.hidden = true;
    toggleXray();
  };
  xrayBtn.onclick = toggleXray;

  for (const btn of toolsEl.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    btn.onclick = () => setGizmoMode(btn.dataset.mode as ModalKind);
  }
  spaceBtn.onclick = toggleSpace;
  snapBtn.onclick = () => {
    snapEnabled = !snapEnabled;
    applySnapSettings();
    toast(snapEnabled ? `Snap aktif (${snapStepMove}m / ${snapStepRotDeg}°)` : 'Snap mati');
  };
  undoBtn.onclick = undo;
  redoBtn.onclick = redo;
  dupBtn.onclick = duplicateSelected;
  hideBtn.onclick = () => hideSelected(false);
  topbar.querySelector<HTMLButtonElement>('#ed-save-now')!.onclick = () => {
    void saveToDisk(true, 'manual');
    void sfxManager.saveToDisk(true, 'manual');
  };
  openSfxBtn.onclick = () => {
    panelEl.hidden = false;
    togglePanelBtn.classList.add('active');
    switchTab('sfx');
  };
  togglePanelBtn.onclick = () => {
    panelEl.hidden = !panelEl.hidden;
    togglePanelBtn.classList.toggle('active', !panelEl.hidden);
    openSfxBtn.classList.toggle('active', activeTab === 'sfx' && !panelEl.hidden);
  };
  toolsEl.querySelector<HTMLButtonElement>('#ed-add')!.onclick = e => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    addMenuEl.style.left = `${r.right + 8}px`;
    addMenuEl.style.top = `${Math.max(44,Math.min(window.innerHeight - 346, r.top))}px`;
    addMenuEl.hidden = !addMenuEl.hidden;
  };
  root.querySelector<HTMLButtonElement>('#ed-draw-rail')!.onclick=()=>{
    addMenuEl.hidden=true;openWorkshop();kit.drawRail();
  };
  for(const btn of addMenuEl.querySelectorAll<HTMLButtonElement>('[data-curve-add]')){
    btn.onclick=()=>{addMenuEl.hidden=true;openWorkshop();kit.add(btn.dataset.curveAdd as Generator)};
  }
  for (const btn of addMenuEl.querySelectorAll<HTMLButtonElement>('[data-add]')) {
    btn.onclick = () => addCustomObject(btn.dataset.add as CustomObject['geo']);
  }

  for (const btn of panelEl.querySelectorAll<HTMLButtonElement>('.ed-tabs button')) {
    btn.onclick = () => switchTab(btn.dataset.tab as typeof activeTab);
  }

  // Pointer interactions on canvas when Edit Mode is enabled
  canvas.addEventListener('contextmenu', e => {
    if (enabled) e.preventDefault();
  });

  canvas.addEventListener('pointerdown', e => {
    if (!enabled) return;
    lastPointerClient = { x: e.clientX, y: e.clientY };
    addMenuEl.hidden = true;
    pieMenuEl.hidden = true;

    if (modal?.active) {
      e.stopPropagation();
      e.preventDefault();
      if (e.button === 0) confirmModal();
      else if (e.button === 2) cancelModal();
      return;
    }

    if (e.button === 1) {
      middleMouseDown = true;
      lastNavX = e.clientX;
      lastNavY = e.clientY;
      const selInfo = selection ? getTransformFor(selection) : null;
      if (selInfo) {
        orbitPivot.set(...selInfo.pos);
      } else {
        const fwd = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        orbitPivot.copy(camera.position).addScaledVector(fwd, 20);
      }
      e.preventDefault();
      return;
    }

    if (e.button === 2) {
      rightMouseDown = true;
      lastNavX = e.clientX;
      lastNavY = e.clientY;
      return;
    }

    if(e.button===0&&kit.drawing()){
      kit.drawAt(e.clientX,e.clientY,true,e.altKey);bridge.requestRender();return;
    }
    if (e.button === 0 && !controls.dragging && !controls.axis) {
      if((e.ctrlKey||e.metaKey)&&kit.extendAt(e.clientX,e.clientY))return;
      if(!e.altKey&&kit.hit(e.clientX,e.clientY,e.shiftKey))return;
      const sameSpot = Math.hypot(e.clientX - lastClickSpot.x, e.clientY - lastClickSpot.y) < 5;
      const cycle = e.altKey ? lastClickSpot.cycle + 1 : 0;
      lastClickSpot = { x: e.clientX, y: e.clientY, cycle };
      const picked = pickAt(e.clientX, e.clientY, cycle);
      const part=sameSpot&&e.timeStamp-lastPress<380&&!e.shiftKey&&!e.altKey;
      lastPress=e.timeStamp;
      select(picked,e.shiftKey,part);
    }
  });

  window.addEventListener('pointermove', e => {
    if (!enabled) return;
    lastPointerClient = { x: e.clientX, y: e.clientY };

    if (modal?.active) {
      computeModalDelta(e.clientX, e.clientY, e.ctrlKey);
      return;
    }

    if (middleMouseDown) {
      const dx = e.clientX - lastNavX;
      const dy = e.clientY - lastNavY;
      lastNavX = e.clientX;
      lastNavY = e.clientY;
      if (e.shiftKey) {
        bridge.panBy(dx, dy, Math.max(4, camera.position.distanceTo(orbitPivot)));
      } else {
        bridge.orbitBy(dx, dy, orbitPivot);
      }
      return;
    }

    if (rightMouseDown) {
      if(document.pointerLockElement===canvas)return;
      if(!(e.buttons&2)){endFly();return}
      if(!edgeFrame){edgeTime=performance.now();edgeFrame=requestAnimationFrame(edgeLook)}
      if(retryFly&&!flyRequested&&document.hasFocus()){
        retryFly=false;lockFly();
      }
      const dx = e.clientX - lastNavX;
      const dy = e.clientY - lastNavY;
      lastNavX = e.clientX;
      lastNavY = e.clientY;
      bridge.lookBy(dx, dy);
      return;
    }

    if(kit.drawing()&&e.target===canvas){
      kit.drawAt(e.clientX,e.clientY,false,e.altKey);bridge.requestRender();return;
    }
    if (!controls.dragging && !controls.axis && e.target === canvas) {
      if(kit.pointMode()||e.timeStamp-lastHover<50)return;
      lastHover=e.timeStamp;
      const h = pickAt(e.clientX, e.clientY, 0);
      const sameAsSel = h && selection && h.kind === selection.kind &&
        ((h.kind === 'custom' && selection.kind === 'custom' && h.id === selection.id) ||
         (h.kind === 'procedural' && selection.kind === 'procedural' && h.key === selection.key));
      hovered = sameAsSel ? null : h;
      positionHighlight(hoverWire, hovered);
      bridge.requestRender();
    } else if (hoverWire.visible) {
      hoverWire.visible = false;
      bridge.requestRender();
    }
  });

  window.addEventListener('pointerup', e => {
    if (e.button === 1) middleMouseDown = false;
    if (e.button === 2) endFly();
  });
  window.addEventListener('mouseup',e=>{if(e.button===2)endFly()});

  canvas.addEventListener('wheel', e => {
    if (!enabled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const step = (e.deltaY > 0 ? -1 : 1) * (e.shiftKey ? 14 : 3.2);
    bridge.dollyBy(step);
  }, { passive: false, capture: true });

  // Blender Keyboard Shortcuts
  window.addEventListener('keydown', e => {
    if (e.code === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      setEnabled(!enabled);
      return;
    }
    if (!enabled || isTypingTarget(e.target)) return;

    if(kit.drawing()){
      if(e.code==='Enter'||e.code==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();kit.finishRail(e.code==='Enter');
      }
      return;
    }
    // Ctrl / Cmd shortcuts
    if (e.ctrlKey || e.metaKey) {
      if(e.code==='KeyG'&&!modal?.active){
        e.preventDefault();e.stopImmediatePropagation();kit.regroup(e.shiftKey);return;
      }
      if (e.code === 'KeyZ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeTab === 'sfx' && !panelEl.hidden) {
          if (e.shiftKey) { if (!sfxManager.redo()) redo(); }
          else { if (!sfxManager.undo()) undo(); }
          return;
        }
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.code === 'KeyY') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeTab === 'sfx' && !panelEl.hidden && sfxManager.redo()) return;
        redo();
        return;
      }
      if (e.code === 'KeyS') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if(modal?.active)confirmModal();
        if(controls.dragging)return;
        void saveToDisk(true, 'manual');
        void sfxManager.saveToDisk(true, 'manual');
        return;
      }
      if (controls.dragging) applySnapSettings(true);
      return;
    }

    // While holding Right Mouse Button, let world.ts handle WASD/QE flying!
    if (rightMouseDown) return;

    // Active Modal G/R/S controls
    if (modal?.active) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape') { cancelModal(); return; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { confirmModal(); return; }
      if(e.code==='KeyG'&&!e.repeat&&kit.pointMode()&&modal.kind==='translate'){
        modal.localAxis=!(modal.localAxis&&modal.axis==='X');modal.axis=modal.localAxis?'X':'';
        updateAxisGuide();computeModalDelta(lastPointerClient.x,lastPointerClient.y,e.ctrlKey);return;
      }
      if (e.code === 'KeyX' || e.code === 'KeyY' || e.code === 'KeyZ') {
        const ax = e.code.slice(3) as 'X' | 'Y' | 'Z';
        if (e.shiftKey) {
          const plane = ax === 'X' ? 'YZ' : ax === 'Y' ? 'XZ' : 'XY';
          modal.axis = modal.axis === plane ? '' : plane;
          modal.localAxis = false;
        } else if (modal.axis === ax && !modal.localAxis) {
          modal.localAxis = true;
        } else if (modal.axis === ax && modal.localAxis) {
          modal.axis = '';
          modal.localAxis = false;
        } else {
          modal.axis = ax;
          modal.localAxis = false;
        }
        updateAxisGuide();
        computeModalDelta(lastPointerClient.x, lastPointerClient.y, e.ctrlKey);
        return;
      }
      if (/^[0-9.]$/.test(e.key)) {
        if (e.key === '.' && modal.numeric.includes('.')) return;
        modal.numeric += e.key;
        computeModalDelta(lastPointerClient.x, lastPointerClient.y, e.ctrlKey);
        return;
      }
      if (e.key === '-') {
        modal.numeric = modal.numeric.startsWith('-') ? modal.numeric.slice(1) : '-' + modal.numeric;
        computeModalDelta(lastPointerClient.x, lastPointerClient.y, e.ctrlKey);
        return;
      }
      if (e.code === 'Backspace') {
        modal.numeric = modal.numeric.slice(0, -1);
        computeModalDelta(lastPointerClient.x, lastPointerClient.y, e.ctrlKey);
        return;
      }
      return;
    }

    // Alt shortcuts (Blender Reset, Unhide & X-Ray)
    if (e.altKey) {
      if(e.code==='KeyD'){e.preventDefault();e.stopImmediatePropagation();kit.duplicate(true);return}
      if (e.code === 'KeyG') { e.preventDefault(); resetSelectedChannel('pos'); return; }
      if (e.code === 'KeyR') { e.preventDefault(); resetSelectedChannel('rot'); return; }
      if (e.code === 'KeyS') { e.preventDefault(); resetSelectedChannel('scale'); return; }
      if (e.code === 'KeyH') { e.preventDefault(); unhideAll(); return; }
      if (e.code === 'KeyA') { e.preventDefault(); select(null); return; }
      if (e.code === 'KeyZ') { e.preventDefault(); e.stopImmediatePropagation(); toggleXray(); return; }
      return;
    }

    // Shift shortcuts
    if (e.shiftKey) {
      if (e.code === 'KeyD') { e.preventDefault(); e.stopImmediatePropagation(); duplicateSelected(); return; }
      if (e.code === 'KeyZ') {
        e.preventDefault(); e.stopImmediatePropagation();
        setShading(shading === 'wireframe' ? 'rendered' : 'wireframe');
        return;
      }
      if (e.code === 'KeyA') {
        e.preventDefault();
        e.stopImmediatePropagation();
        addMenuEl.style.left = `${Math.min(window.innerWidth - 190, Math.max(66, lastPointerClient.x))}px`;
        addMenuEl.style.top = `${Math.max(44,Math.min(window.innerHeight - 346,lastPointerClient.y))}px`;
        addMenuEl.hidden = !addMenuEl.hidden;
        return;
      }
      return;
    }

    // Quick number keys when Z Shading Pie Menu is open
    if (!pieMenuEl.hidden) {
      if (e.code === 'Digit1') { e.preventDefault(); e.stopImmediatePropagation(); setShading('wireframe'); return; }
      if (e.code === 'Digit2') { e.preventDefault(); e.stopImmediatePropagation(); setShading('material'); return; }
      if (e.code === 'Digit3') { e.preventDefault(); e.stopImmediatePropagation(); setShading('rendered'); return; }
    }

    // Single-key Blender shortcuts
    switch (e.code) {
      case 'KeyG': e.preventDefault(); e.stopImmediatePropagation(); startModal('translate'); break;
      case 'KeyR': e.preventDefault(); e.stopImmediatePropagation(); startModal('rotate'); break;
      case 'KeyS': e.preventDefault(); e.stopImmediatePropagation(); startModal('scale'); break;
      case 'KeyZ':
        e.preventDefault(); e.stopImmediatePropagation();
        pieMenuEl.style.left = `${Math.min(window.innerWidth - 304, Math.max(66, lastPointerClient.x - 144))}px`;
        pieMenuEl.style.top = `${Math.min(window.innerHeight - 210, Math.max(54, lastPointerClient.y - 88))}px`;
        pieMenuEl.hidden = !pieMenuEl.hidden;
        break;
      case 'KeyT':
        e.preventDefault(); e.stopImmediatePropagation();
        toolsEl.hidden = !toolsEl.hidden;
        break;
      case 'KeyH': e.preventDefault(); e.stopImmediatePropagation(); hideSelected(false); break;
      case 'Delete':
      case 'Backspace':
        if (selection) { e.preventDefault(); e.stopImmediatePropagation(); hideSelected(selection.kind !== 'procedural'); }
        break;
      case 'KeyF':
      case 'NumpadDecimal':
        e.preventDefault(); e.stopImmediatePropagation(); focusSelection(); break;
      case 'KeyN':
        e.preventDefault(); e.stopImmediatePropagation();
        panelEl.hidden = !panelEl.hidden;
        togglePanelBtn.classList.toggle('active', !panelEl.hidden);
        openSfxBtn.classList.toggle('active', activeTab === 'sfx' && !panelEl.hidden);
        break;
      case 'KeyU':
        e.preventDefault(); e.stopImmediatePropagation();
        panelEl.hidden = false;
        togglePanelBtn.classList.add('active');
        switchTab('sfx');
        break;
      case 'KeyL':
        e.preventDefault(); e.stopImmediatePropagation(); toggleSpace(); break;
      case 'Escape':
        if (!pieMenuEl.hidden) { pieMenuEl.hidden = true; e.preventDefault(); e.stopImmediatePropagation(); }
        else if (!addMenuEl.hidden) { addMenuEl.hidden = true; e.preventDefault(); e.stopImmediatePropagation(); }
        else if (selection) { select(null); e.preventDefault(); e.stopImmediatePropagation(); }
        break;
    }
  }, true);

  window.addEventListener('keyup', e => {
    if (enabled && (e.key === 'Control' || e.key === 'Meta')) {
      applySnapSettings(false);
    }
  });

  function setEnabled(next: boolean) {
    if (enabled === next) return;
    if (!next && modal?.active) cancelModal();
    if (!next && kit.drawing()) kit.finishRail(false);
    enabled = next;
    root.hidden = !enabled;
    app.dataset.editing = String(enabled);
    controls.enabled = enabled;
    if (enabled) {
      if (document.pointerLockElement) document.exitPointerLock();
      checkLocalDraft();
      void refreshBackups();
      syncPivotFromSelection();
      renderPanels();
      updateStatusBar();
      const updated = getOverrideStore().updatedAt;
      setSaveStatus(pendingDraft ? 'dirty' : 'saved', pendingDraft ? 'Ada draft lokal' : updated ? 'Tersimpan ' + formatTime(updated) : 'Siap');
      toast('Edit Mode aktif — klik objek, tekan G/R/S (Tab kembali Freecam)');
    } else {
      controls.detach();
      selGroup.visible = false;
      hoverWire.visible = false;
      axisLine.visible = false;
      addMenuEl.hidden = true;
      pieMenuEl.hidden = true;
      endFly();
      middleMouseDown = false;
    }
    sfxManager.onEditorToggle(enabled);
    bridge.onEditModeChange(enabled);
    bridge.requestRender();
  }

  function renderViewport(renderFull: () => void) {
    if (!enabled || shading === 'rendered') {
      renderFull();
      if (enabled) renderOverlay();
      return;
    }

    const prevFog = scene.fog;
    const prevOverride = scene.overrideMaterial;
    const prevEnvIntensity = scene.environmentIntensity;
    const hiddenSkies: T.Object3D[] = [];
    const savedLights: { light: T.Light; intensity: number; castShadow: boolean }[] = [];

    if (shading === 'wireframe') {
      renderer.getClearColor(savedClear);
      const prevAlpha = renderer.getClearAlpha();
      for (const ch of scene.children) {
        // Hide skydome & flat 12km horizon plane so wireframe stays crisp and uncluttered
        if (ch instanceof T.Mesh && (ch.renderOrder >= 1000 || ch.geometry.type === 'PlaneGeometry') && ch.visible) {
          ch.visible = false;
          hiddenSkies.push(ch);
        }
      }
      scene.fog = wireFog;
      scene.overrideMaterial = wireMat;
      renderer.setRenderTarget(null);
      renderer.setClearColor(wireBg, 1);
      renderer.clear(true, true, true);
      try {
        renderer.render(scene, camera);
      } finally {
        scene.overrideMaterial = prevOverride;
        scene.fog = prevFog;
        for (const s of hiddenSkies) s.visible = true;
        renderer.setClearColor(savedClear, prevAlpha);
      }
      renderOverlay();
      return;
    }

    // Material Preview: crisp studio-lit textures/materials with gentle studio horizon fade
    renderer.getClearColor(savedClear);
    const prevAlpha = renderer.getClearAlpha();
    for (const ch of scene.children) {
      if (ch instanceof T.Mesh && ch.renderOrder >= 1000 && ch.visible) {
        ch.visible = false;
        hiddenSkies.push(ch);
      }
      if (ch instanceof T.Light) {
        savedLights.push({ light: ch, intensity: ch.intensity, castShadow: ch.castShadow });
        ch.intensity = 0;
        ch.castShadow = false;
      }
    }
    scene.fog = matFog;
    scene.environmentIntensity = 0.5;
    scene.add(studioHemi, studioKey, studioFill);
    renderer.setRenderTarget(null);
    renderer.setClearColor(matBg, 1);
    renderer.clear(true, true, true);
    try {
      renderer.render(scene, camera);
    } finally {
      scene.remove(studioHemi, studioKey, studioFill);
      scene.fog = prevFog;
      scene.environmentIntensity = prevEnvIntensity;
      for (const s of hiddenSkies) s.visible = true;
      for (const s of savedLights) {
        s.light.intensity = s.intensity;
        s.light.castShadow = s.castShadow;
      }
      renderer.setClearColor(savedClear, prevAlpha);
    }
    renderOverlay();
  }

  function renderOverlay() {
    if (!enabled) return;
    kit.updateGuides();
    sfxManager.updateSpatialAudio();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(overlayScene, camera);
    renderer.autoClear = prevAutoClear;
  }

  return {
    isEnabled: () => enabled,
    isFlyHeld: () => rightMouseDown,
    getShading: () => shading,
    setShading,
    setEnabled,
    toggle: () => setEnabled(!enabled),
    renderViewport,
    renderOverlay,
    updateHudInfo(placeName: string, coordsText: string, fpsText: string) {
      lastHudPlace = placeName;
      lastHudCoords = coordsText;
      if (enabled) {
        locNameEl.textContent = placeName;
        locFpsEl.textContent = fpsText;
        backLinkEl.href = bridge.getReturnHref();
        updateStatusBar();
      }
    },
    syncAfterStream: () => {
      if(enabled&&!modal?.active&&!controls.dragging&&getSelectedTarget()!==trackedTarget)syncPivotFromSelection();
    },
  };
}

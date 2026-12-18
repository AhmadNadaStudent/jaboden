// Only register the production worker. A dev server must never cache Vite's HMR modules.
export function setupDisplay(){
  const full=document.querySelector<HTMLButtonElement>('#fullscreen')!;
  const status=document.querySelector<HTMLElement>('#offline-status')!;
  const doc=document as Document & {
    webkitFullscreenElement?:Element|null;
    webkitFullscreenEnabled?:boolean;
    webkitExitFullscreen?:()=>Promise<void>|void;
  };
  const rootEl=document.documentElement as HTMLElement & {
    webkitRequestFullscreen?:()=>Promise<void>|void;
  };
  const isFullscreen=()=>Boolean(document.fullscreenElement||doc.webkitFullscreenElement);
  function sync(){
    const active=isFullscreen();
    full.textContent=active?'Keluar dari layar penuh':'Layar penuh';
    full.setAttribute('aria-pressed',String(active));
  }
  full.hidden=!(document.fullscreenEnabled||doc.webkitFullscreenEnabled);
  document.addEventListener('fullscreenchange',sync);
  document.addEventListener('webkitfullscreenchange',sync);
  full.onclick=async()=>{
    try{
      if(isFullscreen()){
        if(document.exitFullscreen)await document.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      }else{
        if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen({navigationUI:'hide'});
        else await rootEl.webkitRequestFullscreen?.();
      }
    }catch{full.textContent='Coba layar penuh lagi'}
  };
  sync();

  if(!import.meta.env.PROD)return;
  status.hidden=false;
  if(!('serviceWorker' in navigator)||!isSecureContext){
    status.textContent='Mode offline memerlukan HTTPS dan browser yang mendukungnya.';
    return;
  }
  const ready=()=>{status.textContent='Siap dimainkan offline'};
  const failed=()=>{status.textContent='Unduhan offline gagal. Periksa ruang kosong dan muat ulang saat online.'};
  navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').then(reg=>{
    if(reg.active)ready();
    const watch=()=>{
      const worker=reg.installing;
      if(!worker)return;
      status.textContent=reg.active?'Mengunduh pembaruan…':'Menyiapkan gim offline…';
      worker.addEventListener('statechange',()=>{
        if(worker.state==='activated')ready();
        if(worker.state==='installed'&&reg.active)status.textContent='Pembaruan siap. Tutup semua tab Jaboden untuk menerapkan.';
        if(worker.state==='redundant')failed();
      });
    };
    watch();
    reg.addEventListener('updatefound',watch);
  }).catch(failed);
}

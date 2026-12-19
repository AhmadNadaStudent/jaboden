// Only register the production worker. A dev server must never cache Vite's HMR modules.
export function setupDisplay(){
  const full=document.querySelector<HTMLButtonElement>('#fullscreen')!;
  const status=document.querySelector<HTMLElement>('#offline-status')!;
  function sync(){
    full.textContent=document.fullscreenElement?'Keluar dari layar penuh':'Layar penuh';
    full.setAttribute('aria-pressed',String(Boolean(document.fullscreenElement)));
  }
  full.hidden=!document.fullscreenEnabled;
  document.addEventListener('fullscreenchange',sync);
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({navigationUI:'hide'});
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

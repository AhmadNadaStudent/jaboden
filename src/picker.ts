import {itinerary,type Stop} from './line';

type Entry={id:string;stop:Stop;note?:string;disabled?:boolean};
const directory:Entry[]=[];
for(const [prefix,branch] of [['b',false],['n',true],['c','cikarang'],['p','priuk'],['r','rangkas'],['t','tangerang']] as const){
  for(const [i,stop] of itinerary(branch).entries()){
    if(branch===true&&i<=20||branch==='cikarang'&&i>25)continue;
    const note=branch==='rangkas'?(i===0?'Lin Rangkasbitung':i===19?'Merak':''):
      branch==='tangerang'?(i===0?'Lin Tangerang':i===8?'KA Bandara':''):branch==='priuk'?(i===3?'Ke Jakarta Kota':'Lin Tanjung Priuk'):branch===true?'Nambo':branch==='cikarang'&&['C09','C10'].includes(stop.code)?'Lin Cikarang':stop.name==='Manggarai'?(branch==='cikarang'?'Lin Cikarang':'Lin Bogor'):
      stop.code==='C04'?'Ke Kemayoran':stop.name==='Citayam'?'Cabang Nambo':'';
    directory.push({id:prefix+i,stop,note});
  }
}

export function stationPicker(){
  const dialog=document.querySelector<HTMLDialogElement>('#stations')!;
  const query=dialog.querySelector<HTMLInputElement>('input')!;
  const list=dialog.querySelector<HTMLElement>('#station-list')!;
  const tabs=dialog.querySelector<HTMLElement>('#line-filters')!;
  const filters=[...tabs.querySelectorAll('button')];
  let entries=directory,selected='',filter='all',pick:(id:string)=>void;
  function render(center=false){
    const key=query.value.trim().toLowerCase().replaceAll(' ','');
    for(const tab of filters)tab.setAttribute('aria-pressed',String(tab.dataset.filter===filter));
    list.replaceChildren();
    for(const {stop,id,note,disabled} of entries){
      const line=stop.code.slice(0,-2);
      if(filter!=='all'&&filter!==line)continue;
      if(key&&!(stop.code+stop.name).toLowerCase().replaceAll(' ','').replace('priuk','priok').concat(stop.code==='TP04'?'jis':'').includes(key.replace('priuk','priok')))continue;
      const row=document.createElement('button');
      row.type='button';row.dataset.value=id;row.dataset.line=line;
      row.disabled=!!disabled;
      const badge=document.createElement('b'),name=document.createElement('span');
      badge.textContent=stop.code;name.textContent=stop.name;
      row.append(badge,name);
      if(note){
        const hint=document.createElement('small');hint.textContent=note;row.append(hint);
      }
      if(selected===id)row.setAttribute('aria-current','true');
      row.onclick=()=>{dialog.close();pick(id)};
      list.append(row);
    }
    if(!list.children.length){
      const p=document.createElement('p');
      p.textContent='Stasiun tidak ditemukan.';list.append(p);
    }
    list.scrollTop=0;
    if(center)list.querySelector('[aria-current]')?.scrollIntoView({block:'center'});
  }
  for(const tab of filters)tab.onclick=()=>{filter=tab.dataset.filter!;render()};
  query.oninput=()=>render();
  dialog.querySelector('button')!.onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  dialog.onkeydown=e=>{
    const rows=[...list.querySelectorAll<HTMLButtonElement>('button:enabled')];
    if(e.key==='Enter'&&e.target===query){e.preventDefault();rows[0]?.click()}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    e.preventDefault();
    const i=rows.indexOf(document.activeElement as HTMLButtonElement);
    if(e.key==='ArrowUp'&&i<=0)query.focus();
    else rows[Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1))]?.focus();
  };
  return {
    dialog,
    open(title:string,active:string,choose:(id:string)=>void,items?:Entry[]){
      selected=active;entries=items??directory;pick=choose;
      tabs.hidden=!!items;filter='all';query.value='';
      dialog.querySelector('h2')!.textContent=title;
      dialog.showModal();render(true);
      if(matchMedia('(pointer: fine)').matches)query.focus();
    }
  };
}

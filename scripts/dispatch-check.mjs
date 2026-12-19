import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.route('**/probe.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/probe.html');
 const result=await page.evaluate(async()=>{
  const d=await import('/src/dispatch.ts'),g=await import('/src/geometry.ts'),l=await import('/src/line.ts'),n=await import('/src/network.ts');
  const r=d.roads.find(r=>r.name==='Manggarai'&&r.line===false&&r.dir===1);
  const locked=(road,front,dir=1,length=240,line=road.line)=>d.isRoadLocked(road,[{front,dir,line,length}]);
  if(locked(r,r.a-51)||!locked(r,r.a-25)||!locked(r,r.b+239)||locked(r,r.b+240.01))throw Error('Physical lock boundaries');
  if(d.isRoadLocked(r,[],{line:false,front:r.a-55,dir:1})||!d.isRoadLocked(r,[],{line:false,front:r.b+l.trainLength-1,dir:1}))throw Error('Player lock');
  if(locked(d.citayam,d.citayam.a,-1)||!locked(d.citayam,d.citayam.a+120,1,150,true)||locked(d.citayam,d.citayam.a+151,1,150,true))throw Error('Citayam tongue');
  const bks=d.roads.find(r=>r.name==='Bekasi'&&r.dir===-1);
  if(locked(bks,bks.b+51,-1)||!locked(bks,g.mirrorZ(bks.a-239))||locked(bks,g.mirrorZ(bks.a-241)))throw Error('Mirrored lock');
  const ka=(minute)=>n.scheduledTrains(minute*60).find(t=>t.id==='KA 5500');
  const jng=ka(288.8);
  if(jng?.road?.name!=='Jatinegara'||jng.road.dir!==-1)throw Error('Missing return Jatinegara platform');
  if(ka(293.3)?.road)throw Error('No connected Klender platform');
  d.setRoad(bks,'main');if(ka(310.5)?.road)throw Error('Explicit main');
  d.setRoad(bks,'branch');if(ka(310.6)?.road)throw Error('Moved under train');
  ka(314);const entering=ka(310.5);
  if(entering?.road!==bks)throw Error('Return Bekasi manual branch');
  d.setRoad(bks,'main');if(ka(310.6)?.road!==bks)throw Error('Lost committed path');
  const {trainPoint,lane}=await import('/src/railPosition.ts');
  const z=g.mirrorZ(entering.front),v=trainPoint(entering,entering.front);
  if(v.distanceTo(lane('cikarang',z,18.5,v.clone()))>.03||entering.p.distanceTo(g.sceneToMap(entering.p.clone().set(v.x,v.z)))>.01)throw Error('Map/3D position');
  d.setRoad(bks,'auto');if(!ka(277)||ka(277).road)throw Error('Non-stop Pasar Senen');
  l.selectLine(false);const a=g.trackPoint(0,1);d.setRoad(r,'branch');const shift=g.trackPoint(0,1).distanceTo(a);
  for(const name of ['Bekasi','Jatinegara','Jakarta Kota','Manggarai'])if(!d.roads.some(r=>r.name===name))throw Error(name);
  const gaps=d.roads.map(r=>l.withAlignment(r.line,()=>{
    d.setRoad(r,'main');const pts=[r.a,r.b].map(z=>g.trackPoint(z,r.dir));
    d.setRoad(r,'branch');const [start,end]=[r.a,r.b].map((z,i)=>g.trackPoint(z,r.dir).distanceTo(pts[i]));
    if(d.terminalRoad(r)&&Math.abs(start-4.25)>.03)throw Error('Kota buffer spacing '+start);
    if(r===d.works){
      const last=g.trackPoint(r.a,-1),p=g.sceneToMap(new (n.corridor(false).at(0).constructor)(last.x,last.z));
      if(Math.hypot(p.x-3688,p.y-8764)>.03)throw Error('Balai Yasa buffer');
    }
    if(r===d.dipoJakk){
      const last=g.trackPoint(r.b,1),p=g.sceneToMap(new (n.corridor(false).at(0).constructor)(last.x,last.z));
      if(Math.hypot(p.x-1190,p.y+402)>.05)throw Error('Dipo JAKK buffer');
    }
    d.setRoad(r,'auto');return [r.key,r===d.dipoJakk?start:d.terminalRoad(r)||r===d.works||r===d.gudang?end:Math.max(start,end)];
  }));
  let count=0;for(let t=21600;t<28800;t+=60)for(const train of n.scheduledTrains(t))if(train.road){if(!Number.isFinite(train.p.x+train.p.y))throw Error(train.id);count++}
  return {shift,count,roads:gaps.length,bad:gaps.filter(([,gap])=>gap>.03)};
 });console.log(result);assert.ok(result.shift>10&&result.count>0);assert.deepEqual(result.bad,[]);
}finally{await browser.close()}

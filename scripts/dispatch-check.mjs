import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/probe.html');
 const result=await page.evaluate(async()=>{
  const d=await import('/src/dispatch.ts'),g=await import('/src/geometry.ts'),l=await import('/src/line.ts'),n=await import('/src/network.ts');
  const r=d.roads.find(r=>r.name==='Manggarai'&&r.line===false&&r.dir===1);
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
    d.setRoad(r,'auto');return [r.key,d.terminalRoad(r)||r===d.works?end:Math.max(start,end)];
  }));
  let count=0;for(let t=21600;t<28800;t+=60)for(const train of n.scheduledTrains(t))if(train.road){if(!Number.isFinite(train.p.x+train.p.y))throw Error(train.id);count++}
  return {shift,count,roads:gaps.length,bad:gaps.filter(([,gap])=>gap>.03)};
 });console.log(result);assert.ok(result.shift>10&&result.count>0);assert.deepEqual(result.bad,[]);
}finally{await browser.close()}

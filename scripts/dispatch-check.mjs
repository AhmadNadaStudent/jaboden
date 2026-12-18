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
  const gaps=d.roads.map(r=>l.withAlignment(r.line,()=>{d.setRoad(r,'main');const pts=[r.a,r.b].map(z=>g.trackPoint(z,r.dir));d.setRoad(r,'branch');const gap=Math.max(...[r.a,r.b].map((z,i)=>g.trackPoint(z,r.dir).distanceTo(pts[i])));d.setRoad(r,'auto');return [r.key,gap]}));
  let count=0;for(let t=21600;t<28800;t+=60)for(const train of n.scheduledTrains(t))if(train.road){if(!Number.isFinite(train.p.x+train.p.y))throw Error(train.id);count++}
  return {shift,count,roads:gaps.length,bad:gaps.filter(([,gap])=>gap>.03)};
 });console.log(result);assert.ok(result.shift>10&&result.count>0);assert.deepEqual(result.bad,[]);
}finally{await browser.close()}

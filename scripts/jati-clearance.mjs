import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.route('**/probe.html',r=>r.fulfill({contentType:'text/html',body:'<title>Probe</title>'}));
 await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/probe.html');
 const result=await page.evaluate(async()=>{
  const line=await import('/src/line.ts');
  const {signalSystem,blocks}=await import('/src/signals.ts');
  const {jatiRoutes,loopSection,mirrorZ,switchSites,jatiEquipment}=await import('/src/layout.ts');
  const {trainPose}=await import('/src/geometry.ts');
  line.selectLine('cikarang');
  const j=line.stops[11].z,sys=signalSystem(),rows=[];
  for(const [index,dir] of [[11,1],[26,-1]]){
   const b=blocks.find(v=>v.exit===index&&v.dir===dir),z=b.z;
   const state=sys.update({position:z-dir*28,direction:dir,end:-1,service:''},[],z);
   const node=sys.root.children[blocks.filter(v=>Math.abs(v.z-z)<=448).indexOf(b)];
   const at=dir===1?z:mirrorZ(z);
   let distance=Infinity;
   for(let k=-5;k<=5;k+=.1){
    const p=trainPose(at+k,1).invert().multiply(node.matrix).elements;
    const s=loopSection(at+k),xs=[line.trainX,s.other,...s.leftTracks,...s.rightTracks,...Object.values(jatiRoutes(at+k-j))];
    for(const x of xs)distance=Math.min(distance,Math.hypot(p[12]+line.trainX-x,p[14]));
   }
   rows.push({index,dir,d:at-j,distance,nearest:state.nearest});
  }
  for(const d of [83,219])for(const at of [j+d,mirrorZ(j+d)]){
   if(switchSites().filter(v=>Math.abs(v-at)<2).length!==1)throw Error('Missing or duplicate turnout trigger');
  }
  for(const d of [83,98,114,152,182,219,248])for(const side of [-1,1]){
   const x=jatiEquipment(j+d,side);
   for(let k=-.6;k<=1.3;k+=.1){
    const s=loopSection(j+d+k);
    for(const u of [line.trainX,s.other,...s.leftTracks,...s.rightTracks,...Object.values(jatiRoutes(d+k))])
     if(Math.abs(x-u)<1.8)throw Error('Equipment on track at '+d);
   }
  }
  return {rows,sites:switchSites().filter(z=>z>j&&z<j+262).map(z=>z-j)};
 });
 console.log(result);
 for(const row of result.rows){assert.equal(row.nearest,28);assert.ok(row.distance>=2.05)}
}finally{await browser.close()}

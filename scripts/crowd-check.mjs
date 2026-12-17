// Run against the Vite dev server. Advance simulation time on one resident
// platform to catch stale meshes, mismatched shadows and timetable rollover.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu',...(process.platform==='win32'?['--use-angle=d3d11']:[])]});
try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('jaboden.graphics.v1','high'));
  await page.route(/\/src\/main\.ts(\?.*)?$/,async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replaceAll('requestAnimationFrame(animate)','0')
      .replace('function draw() {','window.crowdCheck={scene,time(t){worldClock=t;draw()}};function draw() {');
    await route.fulfill({response,body});
  });
  const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
  const open=async url=>{
    await page.goto(base+url);
    await page.waitForFunction(()=>window.crowdCheck&&!document.querySelector('#enter').disabled);
    await page.click('#enter');
  };
  await open('/');
  const stations=await page.evaluate(async()=>{
    const {itinerary}=await import('/src/line.ts');
    const {stationCalls}=await import('/src/operations.ts');
    const {passengerDemand}=await import('/src/demand.ts');
    const names=new Set([false,true,'cikarang','priuk','rangkas','tangerang'].flatMap(id=>itinerary(id).map(s=>s.name)));
    return [...names].map(name=>{
      const calls=stationCalls(name);
      const at=hour=>passengerDemand(name,hour*3600);
      return {name,calls:calls?.length,night:at(2),morning:at(6.75),noon:at(12),evening:at(17.4),
        late:at(23),midnight:at(24),next:at(0)};
    });
  });
  for(const s of stations){
    assert.ok(s.calls>0,s.name);
    assert.equal(s.night,0,s.name);
    assert.equal(s.midnight,s.next,s.name);
    assert.ok(s.morning>s.noon&&s.evening>s.noon&&s.noon>0,JSON.stringify(s));
  }
  const at=name=>stations.find(s=>s.name===name);
  assert.ok(at('Sudirman').evening>at('Sudirman').morning);
  assert.ok(at('Bojong Gede').morning>at('Bojong Gede').evening);
  assert.notEqual(at('Bojong Gede').calls,at('Pondok Rajeg').calls);
  console.log(stations.length,'station profiles');
  await mkdir('work',{recursive:true});
  async function check(station){
    const totals=[];
    for(const hour of [2,7,12,17,23,2,7]){
      const count=await page.evaluate(({hour,station})=>{
        const {scene,time}=window.crowdCheck;
        time(3600*hour);
        let total=0;
        scene.traverseVisible(n=>{
          if(n.name!=='Keramaian · '+station)return;
          const people=n.people.reduce((a,o)=>a+o.mesh.count,0);
          if(n.contacts&&n.contacts.count!==people)throw Error('Stale passenger shadows');
          total+=people-n.staff;
        });
        return total;
      },{hour,station});
      if(station==='Manggarai'&&totals.length<5)
        await page.screenshot({path:'work/crowd-'+hour+'.jpg',quality:92});
      totals.push(count);
    }
    console.log(station,totals);
    const [night,morning,noon,evening,late,again,repeated]=totals;
    assert.equal(night,0);
    assert.equal(again,night);
    assert.equal(repeated,morning);
    assert.ok(morning>noon&&evening>noon&&noon>late);
  }
  await check('Manggarai');
  await open('/?line=bogor&station=20&time=25200');
  await check('Citayam');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

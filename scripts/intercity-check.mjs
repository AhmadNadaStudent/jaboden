import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,420))});
  await p.route(/\/src\/main\.ts(\?.*)?$/,async r=>{
    const response=await r.fetch();
    const source=(await response.text()).replace('function draw() {',`
      const intercityTraffic=(clock,dir,z)=>{
        const player={line:currentLine(),front:z,dir};
        return localTraffic(fleet.sample(clock),player,z).filter(t=>t.stock);
      };
      window.testLine={get stops(){return stops},intercityTraffic};
      window.activeTrains=()=>liveTraffic;
      window.meet=(origin,end,time,id,focus,ahead,angle,cam)=>{
        run=new Driving(origin,end,time);
        const dir=run.direction;
        const express=intercityTraffic(time,dir,focus).find(o=>o.id===id);
        if(!express)throw Error("Missing "+id);
        run.distance=express.front-dir*ahead-noseZ;
        run.speed=14;
        run.tick=()=>{};
        run.camera=cam;
        setMode('driving');yaw=angle;pitch=-.17;draw();
        const model=scene.children.find(o=>o.visible&&o.name.startsWith(id+' '));
        const signs=model.children.slice(1,-1).map(car=>car.children.find(o=>o.material?.name.includes('('+id+')')));
        if(!signs.length||signs.some(o=>o?.count!==2||o.material!==signs[0].material))throw Error("Missing coach board "+id);
        const board=signs[0].material;
        const expected=(express.end+' ('+id+') '+express.relation).toUpperCase();
        if(board.name!==expected||!!board.isMeshBasicMaterial!==(express.stock==='NGSS2'))throw Error(board.name+' vs '+expected);
        window.trackside=(part,x,y,z,tx,ty,tz,fov)=>{
          const transform=model.children[part].matrixWorld;
          const point=(a,b,c)=>camera.position.clone().set(a,b,c).applyMatrix4(transform);
          const prev=camera.fov;
          camera.fov=fov;camera.updateProjectionMatrix();
          camera.position.copy(point(x,y,z));camera.lookAt(point(tx,ty,tz));
          film.draw(0,false,run.viewZ,0);
          const image=renderer.domElement.toDataURL('image/png');
          camera.fov=prev;camera.updateProjectionMatrix();
          return image;
        };
        return [model?.name,model?.children.length,liveTraffic.map(o=>o.id),express.right];
      };
      function draw() {`);
    await r.fulfill({response,body:source});
  });
  const load=async loop=>{
    await p.goto(base+(loop?'/?line=cikarang&station=12&from=12&to=37':'/'));
    await p.locator('#drive:enabled').waitFor();
  };
  await load(true);
  const counts=await p.evaluate(async()=>{
    const {stops,intercityTraffic}=window.testLine;
    const {intercityX}=await import('/src/intercity.ts');
    const {closure}=await import('/src/crossings.ts');
    const data=(await import('/src/timetable-intercity.json')).default;
    for(const t of data){
      for(const i of [5,32]){
        const dir=(i===5?1:-1)*(t.east?1:-1),z=stops[i].z;
        const a=intercityTraffic(t.times.BKS[0],dir,z).find(m=>m.id==='KA '+t.id);
        // The reverse projection uses the other stop board, 105 m back.
        const target=z-((t.terminal==='GMR')===(i===5)?0:105);
        if(!a||Math.abs(a.front-target)>.01||a.dir!==-dir)throw Error('Missed Bekasi '+t.id+' '+[i,z,dir,stops.length,JSON.stringify(intercityTraffic(t.times.BKS[0],dir,z))]);
        if(a.relation!==t.from+' – '+t.to||!t.from||!t.to||t.from===t.to)throw Error('Relation '+t.id);
        if(!closure(target,target-750,1,[{...a,front:target+a.dir*185}]))throw Error('Early barrier opening');
      }
    }
    for(const dir of [-1,1]){
      for(let i=0;i<=37;i++)for(let d=-400;d<=300;d+=1){
        const z=stops[i].z+d;
        if(Math.abs(intercityX(z,dir)-intercityX(z+1,dir))>.35)throw Error('Lane jump '+i+' '+d);
      }
    }
    return data.length;
  });
  console.log(counts,'trips · anchors, track transitions and barrier clearance OK');
  const shot=async(name,...args)=>{
    const info=await p.evaluate(a=>window.meet(...a),args);
    console.log(name,info);
    assert.ok(info[0]&&info[1]>8);
    await p.waitForTimeout(220);
    await p.screenshot({path:'work/ka-'+name+'.png'});
  };
  const preview=async(name,...view)=>{
    const data=await p.evaluate(a=>window.trackside(...a),view);
    await writeFile('work/ka-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
  };
  await shot('ddt',10,37,29602,'KA 2',32000,17,-.21,1);
  await shot('ng',10,37,29602,'KA 2',32000,-40,-.76,1);
  await shot('senen',24,0,33600,'KA 316',59600,14,.24,1);
  await shot('mild',24,0,33600,'KA 316',59600,-31,.77,1);
  await shot('east',28,37,28860,'KA 315',70000,26,.23,1);
  await shot('ng-side',10,37,29602,'KA 2',32000,-29,1.03,2);
  await shot('mild-side',24,0,33600,'KA 316',59600,-29,-.32,2);
  await preview('ekonomi',1,-5.9,1.43,1.4,-1.5,1.16,0,28);
  await preview('k3',1,-2.82,1.68,12.74,0,1.32,5.813,38);
  await preview('cc-mild',0,-2.47,1.5,14.9,0,1.26,5.82,29);
  await shot('trackside',10,37,29602,'KA 2',32000,22,-.21,2);
  await preview('cc',0,6.08,1.04,15.5,0,1.28,3.67,26);
  await preview('cc-low',0,6.24,.45,14.6,0,1.42,4.35,29);
  await preview('cc-front',0,1.65,1.48,18.42,0,1.32,6.11,21);
  await preview('eksekutif',1,5.6,1.86,-1.15,1.5,2.36,0,25);
  await preview('k1',1,6.45,1.38,16.2,0,1.4,5.456,29);
  await load(false);
  await shot('gambir',5,0,28892,'KA 2',-3720,24,.19,1);
  for(const [from,to,time,id] of [[9,10,30720,'KA 16'],[25,24,36420,'KA 318']]){
    await p.goto(base+'/?line=cikarang&station='+from+'&from='+from+'&to='+to+'&time='+time);
    await p.locator('#drive:enabled').waitFor();
    await p.click('#drive');
    await p.waitForFunction(n=>window.activeTrains().some(t=>t.id===n),id,{timeout:5000});
    console.log('Scheduled departure',from,time,await p.evaluate(()=>window.activeTrains().map(t=>t.id)));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const base=process.env.JABODEN_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage({viewport:{width:1200,height:710}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))});
  await p.route('**/stock-preview',r=>r.fulfill({contentType:'text/html',body:'<style>body{margin:0}</style>'}));
  await p.goto(base+'/stock-preview');
  const extents=await p.evaluate(async()=>{
    const src=await (await fetch('/src/cc206.ts')).text();
    const T=await import(src.match(/from "([^"]*three\.js[^"]*)"/)[1]);
    const {cc206}=await import('/src/cc206.ts');
    const scene=new T.Scene();
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(1200,710);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.04;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    document.body.append(renderer.domElement);
    scene.background=new T.Color(0xacc5d5);
    const sun=new T.DirectionalLight(0xfff4de,2.35);
    sun.position.set(-6,9,6);sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12});
    sun.shadow.normalBias=.008;
    scene.add(sun,new T.HemisphereLight(0xe0ecff,0xc3bba9,1.85));
    const box=(color,x,y,w,h)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,140),new T.MeshStandardMaterial({color}));
      mesh.position.set(x,y,0);mesh.receiveShadow=true;scene.add(mesh);
    };
    box(0x85837f,0,-.79,160,.16);
    for(const x of [-.534,.534])box(0x55595c,x,-.629,.075,.17);
    const engine=cc206(true);
    const {coach}=await import('/src/intercityModel.ts');
    const models=[engine,coach(false),coach(true),coach(true,true)];
    scene.add(...models);
    const bounds=new T.Box3().setFromObject(engine);
    window.show=(i,x,y,z,tx,ty,tz,fov)=>{
      models.forEach((m,j)=>m.visible=i===j);
      const cam=new T.PerspectiveCamera(fov,1200/710,.05,170);
      cam.position.set(x,y,z);cam.lookAt(tx,ty,tz);
      renderer.render(scene,cam);
    };
    return [bounds.min.toArray(),bounds.max.toArray()];
  });
  console.log('CC 206 bounds',extents);
  const [min,max]=extents;
  // Width over body, length over couplers, roof height above rail (not flange).
  for(const [actual,expected] of [[max[0]-min[0],2.743],[max[2]-min[2],15.849],[max[1]+.544,3.695]]){
    assert.ok(Math.abs(actual-expected)<.001,'CC 206 envelope '+actual+' vs '+expected);
  }
  const shot=async(name,...args)=>{
    await p.evaluate(a=>window.show(...a),args);
    await p.screenshot({path:'work/stock-'+name+'.png'});
  };
  await shot('front',0,0,1.32,24,0,1.30,7,14);
  // Compare a head-on projection at a fixed focal length. The glass and
  // seal of each pane span about 40% of the cab width and taper at the top.
  const {panes,insets}=await p.evaluate(()=>{
    const raster=document.createElement('canvas');
    raster.width=1200;raster.height=710;
    const ctx=raster.getContext('2d');
    ctx.drawImage(document.querySelector('canvas'),0,0);
    const pixels=ctx.getImageData(0,0,1200,710).data;
    const width=(y,offset)=>{
      let n=0;
      for(let x=0;x<235;x++)if(pixels[(y*1200+offset+x)*4+1]<110)n++;
      return n;
    };
    // Measure each outer pillar against the sky independently of the
    // glass cutouts. A rectangular backing can hide a tapered face.
    const edge=(y,right)=>{
      const row=y*1200*4;
      for(let i=0;i<600;i++){
        const p=row+4*(right?1199-i:i);
        if(Math.abs(pixels[p]-pixels[row])+Math.abs(pixels[p+2]-pixels[row+2])>16)return i;
      }
      throw Error('Missing cab silhouette');
    };
    return {
      panes:[365,600].map(x=>[width(117,x),width(194,x)]),
      insets:[false,true].map(right=>edge(117,right)-edge(194,right)),
    };
  });
  console.log('Cab inset on each side (px)',insets);
  assert.ok(insets.every(i=>i>=14&&i<=26)&&Math.abs(insets[0]-insets[1])<=2,'Cab pillar taper');
  console.log('Windshield widths at top / bottom',panes);
  for(const [top,bottom] of panes){
    assert.ok(top>155&&top<193&&bottom>185&&bottom<214&&bottom-top>=9,'Windscreen taper');
  }
  await shot('cab',0,-5.7,.54,13.8,0,1.22,5.76,28);
  await shot('profile',0,-31,1.39,0,0,1.22,0,18);
  await shot('perspective',0,-9.8,1.02,15.3,0,1.18,2.27,23);
  await shot('k3',1,-10,1.53,15.6,0,1.39,1.35,30);
  await shot('k1',2,-10,1.53,15.6,0,1.39,1.35,30);
  await shot('p',3,-12,2.82,-13,0,1.46,-1.84,33);
  // Change only the simulated clock and observe the actual material
  // on a reused consist, including both sides and the parked template.
  const labels=await p.evaluate(async()=>{
    const {intercityFleet,coach}=await import('/src/intercityModel.ts');
    const idleCars=[coach(false),coach(true)];
    const {scheduledExpress}=await import('/src/intercity.ts');
    const data=(await import('/src/timetable-intercity.json')).default;
    const trains=[2,1,316,315].map(id=>{
      const row=data.find(r=>r.id===String(id));
      return scheduledExpress(row.times.BKS[0]).find(t=>t.id==='KA '+id);
    });
    const pool=[],run=intercityFleet({add:group=>pool.push(group)});
    const sign=(t,clock)=>{
      run([t],(_,z,p)=>p.set(0,0,z),clock);
      const rake=pool.find(o=>o.visible);
      const screen=rake.children[1].children.find(o=>o.material?.name.includes('('+t.id+')'));
      if(screen?.count!==2)throw Error('Missing mirrored panels '+t.id);
      const {name,map}=screen.material;
      return {name,x:map.offset.x,version:map.version,id:map.uuid};
    };
    const result=[];
    for(const t of trains){
      const a=sign(t,1),b=sign(t,1.75),pause=sign(t,1.75);
      if(a.id!==b.id||a.version!==b.version||pause.x!==b.x||(a.x!==b.x)!==(t.stock==='NGSS2'))throw Error('Scroller '+t.id);
      result.push(a.name);
    }
    if(pool.length!==2)throw Error('Unexpected pool size '+pool.length);
    for(const car of [...idleCars,coach(false),coach(true)]){
      if(!car.children.some(o=>o.material?.name==='TIDAK BERDINAS'&&o.count===2))
        throw Error('Service leaked into parked cars');
    }
    return result;
  });
  console.log(labels);
  assert.deepEqual(labels,[
    'ANGGREK (KA 2) GAMBIR – SURABAYA PASARTURI',
    'ANGGREK (KA 1) SURABAYA PASARTURI – GAMBIR',
    'BENGAWAN (KA 316) PASAR SENEN – PURWOSARI',
    'BENGAWAN (KA 315) PURWOSARI – PASAR SENEN',
  ]);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

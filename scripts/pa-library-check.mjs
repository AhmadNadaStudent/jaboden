import {chromium} from 'playwright-core';
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try{
  const page=await browser.newPage();
  await page.route('**/pa-blank',r=>r.fulfill({contentType:'text/html',body:'<button></button>'}));
  await page.goto((process.env.JABODEN_URL||'http://127.0.0.1:5173')+'/pa-blank');
  const result=await page.evaluate(async()=>{
    const lib=await import('/scripts/pa-fixture.ts');

    const {announcement,announcerClips,announcerModes}=lib;
    const names=new Set(),played=new Set();
    let checks=0;
    for(const id of [false,true,'cikarang','rangkas','priuk','tangerang']){
      lib.selectLine(id);
      for(const direction of [-1,1]){
        const stops=lib.stops;
        for(let next=0;next<stops.length;next++){
          const target=stops[next],end=direction>0?stops.length-1:0;
          const name=target.name.toLowerCase().replaceAll(' ','-');
          names.add(name);
          for(const mode of announcerModes)for(const voice of ['pria','wanita','auto']){
            for(const kind of ['next','approach','doorOpen','doorClose']){
              const run={direction,next,target,end,origin:end?0:stops.length-1,startTime:61200};
              const clips=announcement(kind,mode,run,voice).map(step=>step.clip);
              const silent=mode==='off'||kind==='doorClose'&&next===end;
              if(silent!==(clips.length===0))throw Error(name+' '+kind);
              if(!silent&&['next','approach'].includes(kind)&&!clips.some(c=>c.endsWith('-stop-'+name)))throw Error('Missing station '+name);
              if(!silent&&kind==='approach'&&!clips.some(c=>c.endsWith('-gap')))throw Error('Missing gap '+name);
              for(const clip of clips){
                if(!announcerClips[clip])throw Error('Missing clip '+clip);
                played.add(clip);
              }
              checks++;
            }
          }
        }
      }
    }
    const ctx=new AudioContext(),items=Object.entries(announcerClips);
    let seconds=0;
    for(let i=0;i<items.length;i+=8)await Promise.all(items.slice(i,i+8).map(async ([key,url])=>{
      const res=await fetch(url);
      if(!res.ok)throw Error(key);
      const buf=await ctx.decodeAudioData(await res.arrayBuffer());
      if(buf.duration<.15||!buf.getChannelData(0).some(v=>Math.abs(v)>.03))throw Error('Silent '+key);
      seconds+=buf.duration;
    }));
    await ctx.close();
    return {checks,stations:names.size,used:played.size,decoded:items.length,seconds:Math.round(seconds)};
  });
  console.log(result);
}finally{await browser.close()}

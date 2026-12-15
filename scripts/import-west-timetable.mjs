// DJKA KP 116/2026, Jawa, tables pp. 1156–1258 and 1262–1308.
// Same [page, text] extraction as the Cikarang importer. Run import-west first.
// Keep ordinary all-stop services only. Omit facultative F services,
// out-of-corridor transfers, and 1607 / 2114 with non-stopping calls.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const pages=JSON.parse(readFileSync('work/jabodetabek-pages.json','utf8'));
const source=pages.filter(([p])=>p>=1156&&p<=1258||p>=1262&&p<=1309).map(([,text])=>text).join('\n');
const minutes=s=>{
  const [h,m,sec]=s.split(':').map(Number);
  return (h<3?h+24:h)*60+m+sec/60;
};
for(const [line,label,sequence] of [
  ['rangkas','Rangkasbitung','THB PLM KBY PDJ JMU SDM RU SRP CSK CC JTK PRP CJT DAR TEJ TGS CKY MJ CTR RK'],
  ['tangerang','Tangerang','DU GRG PSG TKO BOI RW KDS PI BPR THI TNG']
]){
  const {names,chainage}=JSON.parse(readFileSync('src/'+line+'.json','utf8'));
  // Cached public https://168railway.com/gapeka-2026/krl/{rangkasbitung,tangerang}
  // provides whole-minute estimates where DJKA only shows Berh Sb.
  const html=readFileSync('work/west-time-'+(line==='rangkas'?'rk':'tng')+'.html','utf8');
  const reference=new Map();
  for(const m of html.matchAll(/<details><summary>[^\n]+?KA (\d+)<.+?<\/summary>\s*<p>(.+?)<\/p>/g)){
    const rows=[...m[2].matchAll(/<span>([^<]+?) (\d\d:\d\d)<\/span>/g)];
    reference.set(m[1],new Map(rows.map(r=>[r[1].replaceAll(' ',''),minutes(r[2]+':00')])));
  }
  let filled=0;
  const codes=sequence.split(' '),trips=[];
  for(const part of source.split(/(?=KA \d+F? \()/)){
    const header=part.match(/^KA (\d+) \(Commuter Line (\w+)\) Lintas Pelayanan (\w+) - (\w+)/);
    if(!header||header[2]!==label)continue;
    const [,id,,origin,dest]=header,start=codes.indexOf(origin),finish=codes.indexOf(dest);
    if(start<0||finish<0||id==='1607'||id==='2114')continue;
    const dir=Math.sign(finish-start),n=Math.abs(finish-start)+1;
    const at=i=>start+dir*i;
    const times=[],dwell={};
    let last=0;
    for(const row of part.split('\n')){
      const code=row.match(/^\s*\d+\s+.+?\(([A-Z]+)\)\s+\d+/)?.[1];
      if(!code)continue;
      // The published 1615 table omits Jatake. The updated schedule lists the call.
      if(id==='1615'&&code==='CC')times.push(undefined);
      const i=times.length;
      assert.equal(code,codes[at(i)],id+' '+row);
      const tt=(row.match(/\d\d:\d\d:\d\d/g)??[]).map(minutes);
      times.push(tt.at(-1));
      if(!tt.length){assert(/Berh\s+Sb/.test(row),id+' '+row);continue}
      if(tt.length===2)dwell[i]=tt[1]-tt[0];
      // Interpolate only Berh Sb calls by distance with a station allowance.
      const weight=j=>Math.abs(chainage[at(j)]-chainage[at(last)])+500*(j-last);
      for(let j=last+1;j<i;j++){
        const estimate=reference.get(id)?.get(names[at(j)].replaceAll(' ',''));
        if(estimate!==undefined&&estimate>times[j-1]&&estimate<tt[0]){
          times[j]=estimate;filled++;
        }else times[j]=Math.round(60*(times[last]+weight(j)/weight(i)*(tt[0]-times[last])))/60;
      }
      last=i;
    }
    assert.equal(times.length,n,id);
    assert(times.every((v,i)=>Number.isFinite(v)&&(!i||v>times[i-1]+(dwell[i]??0))),id);
    trips.push({id,start,end:names[finish],dir,times,dwell});
  }
  assert(trips.length>=(line==='rangkas'?190:120),'Incomplete '+line+': '+trips.length);
  assert.equal(new Set(trips.map(t=>t.id)).size,trips.length);
  console.log(line,trips.length,'calls resolved from 168Railway',filled);
  writeFileSync('src/timetable-'+line+'.json',JSON.stringify(trips)+'\n');
}

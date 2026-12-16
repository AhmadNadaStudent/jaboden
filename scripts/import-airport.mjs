// DJKA KP 116/2026, Lampiran II, timetable no. 17. Prepare the local text with
// uv run --with pymupdf python -c "import pymupdf,json; p=pymupdf.open('work/djka26.pdf');json.dump([p[i].get_text() for i in range(849,897)],open('work/airport-pages.json','w'))"
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const pages=JSON.parse(readFileSync('work/airport-pages.json'));
const trips=[...pages.slice(0,3).join('\n').matchAll(/KA (\d+)(F?) .*?Lintas Pelayanan (\w+) - (\w+)/g)];
assert.equal(trips.length,140);
const parts=pages.slice(3).join('\n').split('Stasiun dan Perhentian').slice(1);
const rows=[];
for(const [,id,optional,from,to] of trips){
  let table='';
  do{
    assert(parts.length,'Missing station table '+id);
    table+=parts.shift();
  }while(!table.includes('('+to+')'));
  assert(table.includes('('+from+')'),id);
  const times=[...table.matchAll(/(\d\d):(\d\d):(\d\d)/g)].map(([,h,m,s])=>+h*3600+m*60+ +s).sort((a,b)=>a-b);
  if(optional)continue;
  rows.push({id,from,to,times});
}
assert.equal(parts.length,0);
assert.equal(rows.length,128);
for(let i=0;i<rows.length;i+=2){
  const a=rows[i],b=rows[i+1];
  assert(a.to==='DU'&&b.from==='DU'&&b.times[0]-a.times.at(-1)===180,a.id);
}
writeFileSync('src/timetable-airport.json','[\n'+rows.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n');
console.log(rows.length/2,'regular airport services');

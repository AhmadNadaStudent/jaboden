// Extract timetable anchors from DJKA KP 116/2026, Lampiran II, Jawa.
// uv run --with pymupdf python -c "import pymupdf,json; p=pymupdf.open('work/djka26.pdf');json.dump([p[i].get_text() for i in range(57,670)],open('work/kajj-pages.json','w'))"
// node scripts/import-intercity.mjs
import {readFileSync,writeFileSync} from 'node:fs';
const text=JSON.parse(readFileSync('work/kajj-pages.json','utf8')).join('\n');
const tables=[...text.matchAll(/^KA (\d+) \(([^)\n]+)\) Relasi (\w+) - (\w+) *\nNo\./gm)];
// The simulated section ends at Cikarang, but the coach boards display
// the full passenger journey. Use station names from the timetable itself.
const stations=new Map();
const labels={Surabayagubeng:'Surabaya Gubeng',Solobalapan:'Solo Balapan',Pasarsenen:'Pasar Senen'};
for(const [,name,code] of text.matchAll(/^1\n([^\n]+) \((\w+)\) *\n/gm)){
  stations.set(code,labels[name]??name);
}
const result=[];
for(const [i,match] of tables.entries()){
  const [,num,name,from,to]=match;
  const terminal=[from,to].find(c=>c==='GMR'||c==='PSE');
  if(!terminal)continue;
  const section=text.slice(match.index,tables[i+1]?.index);
  const times={},limits={};
  let last=-1;
  for(const [,code,limit,a,d] of section.matchAll(/\((GMR|PSE|MRI|JNG|BKS|TB|CKR)\)\s+(\d+|-)\s+(Ls|-|[\d:]+)\s+(-|[\d:]+)/g)){
    if(times[code])break;
    const t=[a,d].filter(x=>x.includes(':')).map(x=>{
      const [h,m,s]=x.split(':').map(Number);
      const v=(h*60+m)*60+s;
      last=v+(v<last?86400:0);
      return last;
    });
    if(t.length){times[code]=t;limits[code]=Number(limit)||0}
  }
  const east=from===terminal;
  const anchors=(terminal==='GMR'?['GMR','MRI']:['PSE']).concat('JNG','BKS','TB','CKR');
  if(anchors.some(k=>!times[k]))throw Error(match[0]+JSON.stringify(times));
  const ordered=(east?anchors:anchors.reverse()).flatMap(k=>times[k]);
  if(!ordered.every((t,i)=>!i||t>ordered[i-1]&&t-ordered[i-1]<=1500))throw Error(num+' '+ordered);
  if(!stations.has(from)||!stations.has(to))throw Error('Unknown endpoint for KA '+num);
  result.push({id:num,name,from:stations.get(from),to:stations.get(to),terminal,east,times,limits});
}
if(result.length<120||new Set(result.map(r=>r.id)).size!==result.length)throw Error('Unexpected service count '+result.length);
console.log('Intercity movements:',result.length);
writeFileSync('src/timetable-intercity.json','[\n'+result.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n');

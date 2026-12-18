// Exercise Vite's real editor middleware with a private temporary project root.
import {createServer} from 'vite';
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const configFile=resolve('vite.config.ts');
const cwd=process.cwd();
const root=await mkdtemp(join(tmpdir(),'jaboden-editor-'));
let server;
try{
  process.chdir(root);
  await mkdir('src');
  server=await createServer({configFile,root,server:{host:'127.0.0.1',port:0,hmr:false},optimizeDeps:{noDiscovery:true,entries:[]}});
  await server.listen();
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/__editor/';
  async function post(path,body){
    const res=await fetch(url+path,{method:'POST',body:JSON.stringify(body)});
    assert.equal(res.status,200);return res.json();
  }
  const data={version:1,edits:{},custom:[],groups:[{id:'g',members:['c:1','c:2']}],prefabs:[{id:'prototype',parts:[]}],
    ungrouped:['old'],curves:[{type:'road',id:'r',points:[[0,0,0],[1,0,1]]}]};
  const saved=await post('overrides',{store:data,forceBackup:true});
  assert.ok(saved.backupFile);
  await post('overrides',{store:{version:1,custom:[],edits:{}}});
  const {store}=await post('restore',{file:saved.backupFile});
  const file=JSON.parse(await readFile(join(root,'src/world-overrides.json'),'utf8'));
  for(const [key,v] of Object.entries(data)){
    assert.deepEqual(store[key],v);assert.deepEqual(file[key],v);
  }
  console.log('Pass: isolated Vite save, legacy edit and backup restore');
}finally{
  await server?.close();
  process.chdir(cwd);
  if(root.startsWith(join(tmpdir(),'jaboden-editor-')))await rm(root,{recursive:true,force:true});
}

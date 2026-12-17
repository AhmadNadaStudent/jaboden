import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name:'jaboden-offline',
    apply:'build',
    writeBundle(options){
      const dir=resolve(options.dir!);
      const files:string[]=[];
      function scan(path:string){
        for(const item of readdirSync(path,{withFileTypes:true})){
          const file=join(path,item.name);
          if(item.isDirectory())scan(file);
          else if(item.name!=='sw.js')files.push(relative(dir,file).replaceAll('\\','/'));
        }
      }
      scan(dir);
      const source=readFileSync('scripts/service-worker.js','utf8');
      const hash=createHash('sha256').update(source);
      for(const file of files.sort())hash.update(file).update(readFileSync(join(dir,file)));
      const version=hash.digest('hex').slice(0,16);
      writeFileSync(join(dir,'sw.js'),'const version="'+version+'",files='+JSON.stringify(files)+';\n'+source);
    }
  }],
  optimizeDeps: { entries: ['index.html'] },
  resolve: { dedupe: ['three'] },
  server: { watch: { ignored: ['**/work/**'] } },
});

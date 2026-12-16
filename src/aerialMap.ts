import tiles from './world-tiles.json';

// A repeated rooftop texture gives mapped neighbourhoods a sense of
// scale at altitude without allocating a 3D object per building.
function roofs(ctx:CanvasRenderingContext2D,block:number,palette:string[]){
  const patch=document.createElement('canvas');
  patch.width=patch.height=240;
  const c=patch.getContext('2d')!;
  c.fillStyle='#5d6653';c.fillRect(0,0,240,240);
  let seed=249;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<240;y+=block)for(let x=0;x<240;x+=block){
    if(rand()<.12)continue;
    const w=block*(.54+.39*rand()),h=block*(.6+.35*rand());
    c.fillStyle='#484a43';c.fillRect(x+2,y+2,w,h);
    c.fillStyle=palette[Math.floor(rand()*palette.length)];c.fillRect(x,y,w,h);
    c.fillStyle='#f5e0cf44';c.fillRect(x,y,w,h*.45);
  }
  const pattern=ctx.createPattern(patch,'repeat')!;
  pattern.setTransform(new DOMMatrix().rotate(block===12?16:-8));
  return pattern;
}

type Layer=Partial<Record<'housing'|'business'|'yard'|'green'|'water'|'river'|'major'|'road'|'local'|'rail',Path2D>>;

export function aerialMap(ctx:CanvasRenderingContext2D,invalidate:()=>void){
  const cache=new Map<string,Layer>();
  const housing=roofs(ctx,12,['#a47359','#967165','#a59787','#86604b','#6f7779']);
  const business=roofs(ctx,30,['#a2a49e','#969fa6','#85807b','#b0a791']);
  async function load(key:string,layer:Layer){
    try{
      const response=await fetch(import.meta.env.BASE_URL+'dev/world-map/'+key+'.json');
      if(!response.ok)throw Error(response.statusText);
      const data:Record<string,string>=await response.json();
      if(cache.get(key)!==layer)return;
      for(const [name,path] of Object.entries(data))layer[name as keyof Layer]=new Path2D(path);
      invalidate();
    }catch{
      // Keep the lower-resolution atlas already drawn under this tile.
      if(cache.get(key)===layer)cache.delete(key);
    }
  }
  function fill(path:Path2D|undefined,color:string|CanvasPattern){
    if(path){ctx.fillStyle=color;ctx.fill(path)}
  }
  function line(path:Path2D|undefined,color:string|CanvasPattern,width:number){
    if(path){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(path)}
  }
  return (x:number,y:number)=>{
    for(const [key,[left,top,right,bottom]] of Object.entries(tiles)){
      if(left>x+1500||top>y+1500||right<x-1500||bottom<y-1500){
        if(left>x+2100||top>y+2100||right<x-2100||bottom<y-2100)cache.delete(key);
        continue;
      }
      const data=cache.get(key);
      if(!data){
        const layer={};cache.set(key,layer);void load(key,layer);
        continue;
      }
      if(!Object.keys(data).length)continue;
      ctx.save();
      ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();
      ctx.fillStyle='#819061';ctx.fillRect(left,top,right-left,bottom-top);
      ctx.lineJoin='round';
      // Narrow street frontages soften the gaps between mapped parcels.
      line(data.local,housing,31);
      fill(data.housing,housing);fill(data.business,business);
      fill(data.yard,'#807870');fill(data.green,'#48683e');
      fill(data.water,'#407785');line(data.river,'#407785',14);
      line(data.local,'#b6ab9c',5);line(data.local,'#706d67',3);
      for(const [path,w] of [[data.road,9],[data.major,16]] as const){
        line(path,'#cabca2',w+4);line(path,'#545458',w);
      }
      line(data.rail,'#444348',5);
      ctx.restore();
    }
  };
}

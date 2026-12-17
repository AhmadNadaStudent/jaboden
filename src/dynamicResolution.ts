// Only count consecutive frames with a requested redraw. A stationary cab
// can legitimately skip frames, and menus must not lower the next trip's scale.
export function dynamicResolution(target:number){
  let scale=1,elapsed=0,frames=0,previous=0,fast=0;
  function sample(now:number,redraw:boolean){
    if(!target)return;
    const dt=now-previous;
    if(!redraw||!previous||dt<=0||dt>350){
      elapsed=frames=fast=0;
      previous=redraw?now:0;
      return;
    }
    previous=now;
    elapsed+=dt;frames++;
    if(elapsed<1350||frames<8)return;
    const fps=1000*frames/elapsed;
    elapsed=frames=0;
    fast=fps>target*.96?fast+1:0;
    const next=fps<target*.83?Math.max(.6,scale-.1):fast>=2?Math.min(1,scale+.05):scale;
    if(Math.abs(next-scale)<.001)return;
    scale=Number(next.toFixed(2));
    fast=previous=0;
    return scale;
  }
  return sample;
}

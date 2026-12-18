// Only count consecutive frames with a requested redraw. A stationary cab
// can legitimately skip frames, and menus must not lower the next trip's scale.
export function dynamicResolution(target:number,responsive=false){
  let scale=1,elapsed=0,frames=0,previous=0,fast=0;
  const windowMs=responsive?750:1350;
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
    if(elapsed<windowMs||frames<8)return;
    const fps=1000*frames/elapsed;
    elapsed=frames=0;
    fast=fps>target*.96?fast+1:0;
    const minScale=responsive?.65:.6;
    const lowThreshold=responsive?Math.min(45,target*.88):target*.83;
    const drop=responsive?(fps<35?.2:.15):.1;
    const climbNeeded=responsive?3:2;
    const climbStep=responsive?.04:.05;
    const next=fps<lowThreshold?Math.max(minScale,scale-drop):fast>=climbNeeded?Math.min(1,scale+climbStep):scale;
    if(Math.abs(next-scale)<.001)return;
    scale=Number(next.toFixed(2));
    fast=previous=0;
    return scale;
  }
  return sample;
}

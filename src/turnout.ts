import {newCurve,tangent,vector,type Curve} from './curveData';

export function eligibleRail(c:Curve){
  return c.type==='rail'&&c.rail&&!c.hidden&&!c.turnout&&c.tracks===1&&!c.offset;
}
export function anchor(c:Curve,i:number){
  const p=vector(c.points[i]);
  if(c.bind)p.y-=.5695;
  return p;
}
export function connect(a:Curve,i:number,b:Curve,j:number){
  if(a.id===b.id||!eligibleRail(a)||!eligibleRail(b)||a.gauge!==b.gauge||!a.points[i]||!b.points[j])return;
  const p=anchor(a,i),q=anchor(b,j),delta=q.clone().sub(p),length=delta.length();
  if(length<1||length>300)return;
  const c=newCurve('rail',[p.toArray(),q.toArray()]);
  c.label='Wesel · '+a.label+' / '+b.label;c.gauge=a.gauge;
  c.turnout=[{id:a.id,index:i},{id:b.id,index:j}];
  c.handles=[[a,i] as const,[b,j] as const].map(([rail,k])=>{
    const h=tangent(rail,k).normalize();
    return h.multiplyScalar((h.dot(delta)<0?-1:1)*length/3).toArray();
  });
  return c;
}
export function resolveTurnouts(curves:Curve[]){
  const byId=new Map(curves.map(c=>[c.id,c])),sites:number[]=[];
  const resolved:Curve[]=[];
  for(const c of curves){
    if(!c.turnout){resolved.push(c);continue}
    if(c.hidden)continue;
    const [u,v]=c.turnout,a=byId.get(u.id),b=byId.get(v.id);
    if(!a||!b)continue;
    const link=connect(a,u.index,b,v.index);
    if(!link)continue;
    c.points=link.points;c.handles=link.handles;c.gauge=link.gauge;
    resolved.push(c);
    for(const ref of c.turnout){
      const rail=byId.get(ref.id)!,bind=rail.bind;
      if(bind?.line===false)sites.push(bind.start+(bind.end-bind.start)*ref.index/(rail.points.length-1));
    }
  }
  return {resolved,sites};
}

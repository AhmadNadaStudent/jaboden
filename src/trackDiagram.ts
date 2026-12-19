import {Vector2,Vector3} from 'three';
import {roads,mode,roadX,trunk,citayam,type Road} from './dispatch';
import {networkLines,type Scheduled} from './network';
import {lane} from './railPosition';
import {sceneToMap,worksPoint} from './geometry';
import {works} from './dispatch';
import {trainX,withAlignment,type LineChoice} from './line';
import {parallelX,branchStart,returnJoin,mirrorZ} from './layout';
import {returnRail,running,workshopRails} from './railBranches';
import {polyline} from './curveData';

type Pick={r:Road;divert:boolean;locked:boolean};
type Stroke=Pick & {points:Vector2[];active:boolean};
const cyan='#4deaff',grey='#849ab0',amber='#ffbc57';
export function trackDiagram(c:CanvasRenderingContext2D){
  const lines:Stroke[]=[],nodes:(Pick & {p:Vector2})[]=[];
  function pick(p:Vector2,allow:(id:LineChoice)=>boolean=()=>true){
    const node=nodes.filter(n=>allow(n.r.line)&&p.distanceTo(n.p)<14).sort((a,b)=>p.distanceToSquared(a.p)-p.distanceToSquared(b.p))[0];
    if(node)return node;
    let best=10**2,hit:Pick|undefined;
    for(const s of lines)if(allow(s.r.line))for(let i=1;i<s.points.length;i++){
      const a=s.points[i-1],b=s.points[i],dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
      const d=(p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
      if(d<best){best=d;hit=s}
    }
    return hit;
  }
  function draw(project:(v:Vector2)=>Vector2,width:number,height:number,scale:number,trains:Scheduled[],player:{line:LineChoice;front:number;dir:number}|undefined,allow:(id:LineChoice)=>boolean){
    lines.length=nodes.length=0;
    const visible=(p:Vector2,pad:number)=>p.x>=-pad&&p.y>=-pad&&p.x<=width+pad&&p.y<=height+pad;
    const point=new Vector3();
    const map=(v:Vector3)=>project(sceneToMap(new Vector2(v.x,v.z)));
    const at=(id:LineChoice,z:number,x:number)=>map(lane(id,z,x,point));
    const sample=(id:LineChoice,a:number,b:number,x:(z:number)=>number)=>{
      const n=Math.ceil((b-a)/5),points=[];
      for(let i=0;i<=n;i++){const z=a+(b-a)*i/n;points.push(at(id,z,x(z)))}
      return points;
    };
    const stroke=(points:Vector2[],color:string,w:number)=>{
      c.beginPath();for(const p of points)c.lineTo(p.x,p.y);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    };
    const main=(id:LineChoice,z:number)=>returnRail(z,parallelX(z),id);
    c.save();c.fillStyle='#071425a6';c.fillRect(0,0,width,height);
    for(const {id,vertices} of networkLines){
      if(!allow(id))continue;
      const spans:[number,number][]=[];
      for(let i=1;i<vertices.length;i++){
        const {x,y,z}=vertices[i],a=vertices[i-1].z;
        if(id===true&&z<branchStart||id==='cikarang'&&a>=returnJoin)continue;
        if(!visible(project(new Vector2(x,y)),110*scale))continue;
        if(spans.at(-1)?.[1]===a)spans.at(-1)![1]=z;else spans.push([a,z]);
      }
      if(!spans.length)continue;
      withAlignment(id,()=>{
        for(const [a,b] of spans){
          stroke(sample(id,a,b,()=>trainX),'#c1cfdf',2.4);
          stroke(sample(id,a,b,z=>main(id,z)),'#c1cfdf',2.4);
        }
        for(const piece of running.get(id)?.values()??[]){
          if(piece.name==='Jalur balik'||!spans.some(([a,b])=>piece.a<=b&&piece.b>=a))continue;
          stroke(sample(id,piece.a,piece.b,piece.at),grey,2);
        }
        for(const r of roads){
          if(r.line!==id||!spans.some(([a,b])=>r.a<=b&&r.b>=a))continue;
          const occupies=(t:{line:LineChoice;front:number;dir:number})=>{
            const reverse=t.line==='cikarang'&&t.front>=returnJoin;
            const z=reverse?mirrorZ(t.front):t.front,dir=reverse?-t.dir:t.dir;
            return trunk(t.line,z)===id&&dir===r.dir&&z>=r.a-210&&z<=r.b+210;
          };
          const nearby=trains.filter(occupies),locked=!!(player&&occupies(player))||nearby.length>0;
          const diverted=mode(r)==='branch'||mode(r)==='auto'&&nearby.some(t=>t.road===r);
          for(const divert of [false,true]){
            const points=r===works&&divert?Array.from({length:143},(_,i)=>map(worksPoint(r.a+5*i))):sample(id,r.a,r.b,z=>divert?roadX(r,z):r.dir>0?trainX:main(id,z));
            if(r.dir<0)points.reverse();
            lines.push({r,points,divert,active:divert===diverted,locked});
            if(divert===diverted)nodes.push({p:points[0],r,locked,divert:!divert});
          }
        }
      });
    }
    if(visible(at(false,branchStart,trainX),400*scale)){
      const near=trains.filter(t=>typeof t.line==='boolean'&&Math.abs(t.front-branchStart)<210);
      const locked=near.length>0||!!player&&typeof player.line==='boolean'&&player.front>=branchStart-20&&player.front<branchStart+210;
      const selected=mode(citayam)==='auto'?(near[0]?.line??player?.line)===true:mode(citayam)==='branch';
      for(const divert of [false,true]){
        const points=sample(divert,branchStart,citayam.b,()=>trainX);
        lines.push({r:citayam,points,divert,active:selected===divert,locked});
        if(selected===divert)nodes.push({p:points[0],r:citayam,locked,divert:!divert});
      }
    }
    if(allow('cikarang'))for(const curve of workshopRails.values()){
      if(curve.points.some(([x,,z])=>visible(project(sceneToMap(new Vector2(x,z))),30*scale)))stroke(polyline(curve,.1).map(map),grey,1.8);
    }
    c.textAlign='center';c.textBaseline='middle';c.font='bold 12px system-ui';
    for(const s of lines)if(!s.active)stroke(s.points,grey,2.6);
    for(const {points,active} of lines){
      if(!active)continue;
      stroke(points,'#033e57',5);stroke(points,cyan,3);
      for(let i=3;i<points.length-1;i+=Math.max(4,Math.round(25/scale))){
        const p=points[i],q=points[i+1];c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(q.y-p.y,q.x-p.x));
        c.beginPath();c.moveTo(-5,-4);c.lineTo(1,0);c.lineTo(-5,4);c.strokeStyle=cyan;c.lineWidth=2.5;c.stroke();c.restore();
      }
    }
    for(const {points,active,r,divert} of lines){
      if(r.line!==false||r.name!=='Manggarai'||scale<1.6)continue;
      const p=points[Math.round(points.length*(divert?.42:.56))];
      c.fillStyle=active?cyan:'#bdcddd';c.beginPath();c.arc(p.x,p.y,11,0,2*Math.PI);c.fill();c.fillStyle='#061728';
      c.fillText(String(r.dir>0?(divert?12:11):(divert?9:10)),p.x,p.y);
    }
    for(const {p,locked,r} of nodes){
      const color=locked?amber:cyan;
      c.fillStyle='#071b32';c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(p.x,p.y,11,0,2*Math.PI);c.fill();c.stroke();
      c.fillStyle=color;c.fillText(locked?'Ⅱ':'⇄',p.x,p.y);
      if(mode(r)!=='auto'){c.fillStyle='#fff';c.fillRect(p.x+7,p.y-11,6,6)}
    }
    c.restore();
  }
  return {draw,pick};
}

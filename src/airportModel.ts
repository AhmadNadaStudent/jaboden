import * as T from 'three';
import {Model,paint,unbaked} from './model';
import {wheelset,finishVehicle,glazing,plate,steel,iron,rubber,enamel,orange,lamp,tail} from './stockParts';

const blue=paint(0x1c569b),navy=paint(0x142c48),seats=paint(0x307db1),glass=glazing(0x4e757c,.57);
const logo=plate('KAI  Bandara','#f8f8f4','#163c71');
const templates=new Map<string,T.Group>();

// Approximate six-car airport EMU. Reuse the centre cars, glazing,
// running gear and upholstery on both legs of the Duri reversal.
export function airportCar(cab:number,pantograph:boolean){
  const key=cab+':'+pantograph;
  if(!templates.has(key)){
    templates.set(key,unbaked(()=>{
    const m=new Model();
    m.box(iron,[0,.23,0],[2.32,.37,18.94]);
    m.box(enamel,[0,.55,0],[2.92,.19,19.55]);
    m.box(steel,[0,3.28,0],[2.82,.19,19.53]);
    m.box(enamel,[0,3.44,0],[2.36,.17,19.15]);
    for(let i=-6;i<=6;i++)for(const s of [-1,1])for(const x of [.46,.96]){
      m.box(seats,[s*x,.93,i],[.45,.15,.52],0);
      m.box(seats,[s*x,1.26,i-.27],[.46,.74,.11],0);
      m.box(enamel,[s*x,1.62,i-.26],[.4,.16,.14],0);
    }
    for(const s of [-1,1]){
      wheelset(m,s*5.98);wheelset(m,s*8.15);
      m.box(iron,[0,.03,s*7.05],[2.11,.28,2.71]);
      m.box(steel,[0,3.65,s*5],[1.89,.31,3.45]);
      m.box(enamel,[1.42*s,1.1,0],[.1,1.03,19.55]);
      m.box(blue,[1.48*s,.88,0],[.03,.48,19.55]);
      m.box(orange,[1.48*s,1.24,0],[.031,.12,19.55]);
      m.box(navy,[1.44*s,2.92,0],[.115,.55,19.55]);
      m.box(glass,[1.422*s,2.13,0],[.044,1.09,19.51]);
      m.box(logo,[1.49*s,1.46,0],[.02,.28,1.95],0);
      for(let z=-7;z<=7;z+=1.4)m.box(navy,[1.44*s,2.13,z],[.11,1.1,.18]);
      for(const end of [-1,1]){
        m.box(navy,[1.43*s,2.11,9.47*end],[.12,1.1,.61]);
        m.box(orange,[1.48*s,1.75,8.07*end],[.12,2.37,1.47]);
        m.box(navy,[1.55*s,2.16,8.07*end],[.05,.94,1.09]);
        m.box(rubber,[1.56*s,1.75,8.07*end],[.02,2.34,.046]);
      }
      if(s!==cab){
        m.box(enamel,[0,1.89,9.69*s],[2.87,2.63,.14]);
        m.box(rubber,[0,1.74,9.85*s],[1.45,2.36,.29]);
        continue;
      }
      m.box(blue,[0,.81,9.74*s],[2.92,1.08,.24]);
      m.box(orange,[0,1.45,9.79*s],[2.91,.22,.21]);
      m.box(navy,[0,2.39,9.74*s],[2.91,1.68,.16]);
      m.box(glass,[0,2.42,9.84*s],[2.58,1.27,.064]);
      m.box(logo,[0,.98,9.87*s],[1.29,.32,.039]);
      for(const x of [-1.11,1.11])m.cylinder(s>0?lamp:tail,[x,.98,9.9*s],.228,.14,[Math.PI/2,0,0]);
    }
    if(pantograph){
      for(const x of [-.45,.45]){
        m.beam(iron,[x,3.58,-1],[x,4.62,.71],.064);
        m.beam(iron,[x,4.62,.71],[x,5.69,-.82],.056);
      }
      m.box(iron,[0,5.7,-.82],[1.76,.058,.22]);
    }
    return finishVehicle(m);
    }));
  }
  return templates.get(key)!.clone();
}

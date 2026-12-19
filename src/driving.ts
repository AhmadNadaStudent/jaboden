import { currentLine,isRegional,isPriuk,isLoop,passes,stops, noseZ, trainLength, manggarai, dukuhOrigin, gambir, marker } from './line';
import { elevation } from './geometry';
import {yardRoads,mode} from './dispatch';
import { platformSide, ease } from './layout';
import { departures,speedLimit } from './operations';
export { trainX, noseZ, stopDistance } from './line';

const pedalTimeout=60;
const warningTime=10;
const stationDwell=25;
const doorTravel=3.72; // duration of dooropn.wav and doorcls.wav

export class Driving {
  readonly direction:number;
  readonly service:string;
  private previous:number;
  next:number;
  private following(i:number){
    const next=i+this.direction;
    return passes(stops[next],this.direction)?next+this.direction:next;
  }
  distance:number;
  speed=0;
  notch=0;
  gear=1;
  emergency=false;
  private sincePedal=0;
  camera=1;
  rear=false;
  elapsed=0;
  private checkpoint=0;
  private dwellTime=0;
  doorSide:number;
  constructor(readonly origin=manggarai,readonly end=origin+1,readonly startTime=17*3600,departure=startTime) {
    if(!stops[origin] || !stops[end] || end===origin) throw new Error('Rute tidak tersedia');
    this.direction=Math.sign(end-origin);
    if(passes(stops[origin],this.direction)||passes(stops[end],this.direction))throw new Error(isPriuk?'JIS hanya dilayani ke arah Jakarta Kota':'Pasar Senen hanya dilayani ke arah Kemayoran');
    this.service=departures(origin,end).find(t=>t.time===departure)?.id??'';
    this.previous=origin;
    this.next=this.following(origin);
    this.doorSide=platformSide(this.target,this.direction);
    this.distance=this.startZ-noseZ;
  }

  get last(){return stops[this.previous]}
  get target(){return stops[this.next]}
  get finalStop(){return stops[this.end]}
  get startZ(){return marker(this.last,this.direction)}
  get targetZ(){return marker(this.target,this.direction)}
  get doorPhase(){
    if(!this.arrived)return 'closed';
    if(this.dwellTime<doorTravel)return 'opening';
    if(this.next!==this.end&&this.dwellTime>=stationDwell-doorTravel)return 'closing';
    return 'open';
  }
  get doorProgress(){
    if(!this.arrived)return 0;
    const t=this.doorPhase==='closing'?stationDwell-this.dwellTime:this.dwellTime;
    return ease(t,.18,doorTravel-.18);
  }
  get dwellLeft(){return Math.max(0,Math.ceil(stationDwell-this.dwellTime-1e-8))}
  get fraction(){return Math.min(1,Math.max(0,(this.position-this.startZ)/(this.targetZ-this.startZ)))}
  get outside(){return this.camera!==1}
  set outside(value:boolean){this.camera=value?2:1;this.rear=false}
  get viewZ(){return this.camera===3?this.targetZ:this.position-(this.rear?this.direction*trainLength:0)}
  get clock(){return this.startTime+this.elapsed}
  get limit(){return this.gear<0?10:speedLimit(this.position,this.direction,this.service)}
  private resetControls(){
    this.dwellTime=0;
    this.speed=this.notch=this.sincePedal=0;
    this.gear=1;
    this.emergency=false;
  }
  retry(){
    this.camera=1;
    this.rear=false;
    this.distance=this.startZ-noseZ;
    this.elapsed=this.checkpoint;
    this.resetControls();
  }
  get remaining(){return this.direction*(this.targetZ-this.position)}
  get arrived(){return this.speed===0&&Math.abs(this.remaining)<=8}
  get overrun(){return this.remaining< -8}
  // Once the dwell expires, next already points to the following station.
  // Keep the same platform available until the train actually leaves it.
  get stoppedAt(){
    if(this.arrived)return this.next;
    if(this.speed!==0||this.previous===this.origin||Math.abs(this.position-this.startZ)>8)return;
    return this.previous;
  }
  get finished(){return this.arrived&&this.next===this.end&&this.dwellTime>=doorTravel}
  get position(){return noseZ+this.distance}
  get pedalCountdown(){
    if(this.emergency||!this.speed||this.finished)return 0;
    const left=pedalTimeout-this.sincePedal-1e-8;
    return left>0&&left<=warningTime?Math.ceil(left):0;
  }
  get label(){
    if(this.emergency)return 'EB';
    if(!this.notch)return 'N';
    return (this.notch>0?'P':'B')+Math.abs(this.notch);
  }
  setHandle(notch:number){
    if(this.emergency||this.arrived||!Number.isFinite(notch))return;
    const max=this.overrun&&this.gear>0?0:5;
    this.notch=Math.max(-8,Math.min(max,Math.round(notch)));
  }
  control(code:string){
    if(code==='Digit2')this.rear=this.camera===2&&!this.rear;
    else if(code==='KeyC'||code==='Digit1'||code==='Digit3')this.rear=false;
    if(code==='KeyC')this.camera=this.camera===1?2:1;
    if(/^Digit[123]$/.test(code))this.camera=Number(code.at(-1));
    if(this.arrived)return;
    if(code==='Space')this.sincePedal=0;
    if(code==='KeyQ'){this.notch=-8;this.emergency=true}
    if(code==='KeyS'||code==='KeyN'){
      if(!this.speed)this.emergency=false;
      if(!this.emergency)this.notch=0;
    }
    if(this.emergency)return;
    if(!this.speed&&(code==='KeyF'||code==='KeyR')){
      this.gear=code==='KeyF'?1:-1;
      this.notch=0;
    }
    if(code==='KeyW'||code==='ArrowUp'){
      this.setHandle(this.notch+1);
    }
    if(code==='KeyX'||code==='ArrowDown')this.setHandle(this.notch-1);
  }
  tick(seconds:number){
    if(this.finished)return;
    this.elapsed+=seconds;
    if(this.arrived){
      this.dwellTime+=seconds;
      if(this.next!==this.end&&this.dwellTime>=stationDwell-1e-8){
        this.previous=this.next;
        this.next=this.following(this.next);
        this.doorSide=platformSide(this.target,this.direction);
        this.checkpoint=this.elapsed;
        // Preserve the actual stopping position, camera and clock.
        this.resetControls();
      }
      return;
    }
    if(!this.speed&&this.notch<=0){this.sincePedal=0;return}
    this.sincePedal+=seconds;
    if(this.sincePedal>=pedalTimeout-1e-8)this.control('KeyQ');
    const force=this.emergency?-1.92:this.notch>0 ? .248*this.notch/(1+this.speed*.018):.19*this.notch;
    const drag=.028+.00027*this.speed*this.speed;
    const grade=(elevation(this.position)-elevation(this.position-this.direction*159))/159;
    const previous=this.speed;
    const acceleration=force-drag-this.gear*9.81*grade;
    this.speed=Math.max(0,Math.min(Math.max(previous,this.limit/3.6),previous+acceleration*seconds));
    const before=this.position;
    this.distance+=this.direction*this.gear*(previous+this.speed)*.5*seconds;
    this.stopAtBuffer(before);
    // Limit shunting to the current segment and the clear track behind its start.
    const allowance=this.last===stops[0]?10:80;
    if(this.direction*(this.position-this.startZ)< -allowance){
      this.distance=this.startZ-this.direction*allowance-noseZ;
      this.speed=this.notch=0;
    }
    if(this.overrun&&this.gear>0)this.speed=this.notch=0;
    if(!this.speed)this.sincePedal=0;
    if(this.arrived)this.notch=0;
  }

  protected stopAtBuffer(before:number){
    for(const road of yardRoads){
      if(currentLine()!==road.line||this.direction!==road.dir||mode(road)!=='branch')continue;
      const stop=road.dir>0?road.b-6:road.a+6;
      if((before-stop)*road.dir<=0&&(this.position-stop)*road.dir>=0){
        this.distance=stop-noseZ;this.notch=this.speed=0;
      }
    }
  }
  get guidance(){
    if(this.finished)return 'Tiba di '+this.target.name;
    if(this.arrived){
      const side=this.doorSide>0?'kiri':'kanan';
      const state=this.doorPhase==='closing'?'menutup':this.doorPhase==='opening'?'membuka':'terbuka';
      return 'Pintu '+side+' '+state;
    }
    if(this.overrun&&this.gear>0&&!this.emergency)return 'Mundur · R lalu W';
    if(this.emergency)return this.speed?'Rem darurat':'Lepas rem · S';
    if(this.gear<0)return 'Mundur · maks. 10 km/jam';
    if(this.speed===0&&this.notch<=0)return 'Naikkan power';
    if(this.remaining<=8)return 'Berhenti di sini';
    if(this.remaining<=this.speed**2/2.28+this.speed*1.1){
      const level=Math.ceil(((this.speed**2/(2*this.remaining))-.028-.000135*this.speed**2)/.19);
      return 'Gunakan rem B'+Math.max(1,Math.min(8,level));
    }
    if(this.speed*3.6>this.limit+.5)return 'Kurangi kecepatan';
    if(isLoop&&Math.abs(this.position-dukuhOrigin-884)<108)return 'Karet · lewat langsung';
    if(isLoop&&this.direction>0&&Math.abs(this.position-stops[22].z+45)<150)return 'Pasar Senen · lewat langsung';
    if(isPriuk&&this.direction>0&&Math.abs(this.position-stops[3].z+45)<150)return 'JIS · lewat langsung';
    if(!isRegional&&Math.abs(this.position-gambir.z+45)<150)return 'Gambir · lewat langsung';
    if(this.remaining<240)return 'Mendekati peron';
    if(this.notch<0)return 'Pengereman';
    return this.notch>0?'Power':'Coasting';
  }
}

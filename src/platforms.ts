import {stationLife} from './stationLife';
import * as T from 'three';
import {canvasTexture,Model,paint} from './model';
import {pose} from './geometry';
import {coach} from './intercityModel';
import {coachPitch} from './intercity';
import {loopArchitecture} from './loopScene';
import {westArchitecture} from './westArchitecture';
import {west,westColor,lineName,isRegional,isPriuk,isLoop,gambir,stops,trainX,marker as stopMarker,platformBounds,type Stop} from './line';
import {parallelX,platforms,layout,platformSide} from './layout';
import {precinct} from './precincts';
import {yardTracks} from './junction';
import {stationDistrict,bridgeDetails} from './district';
import {loopDestination,concourse, destination, sheeting, stationFinishes, stoneFloor, tactile, terracotta} from './concourse';
import {weatherSurface,type Environment} from './surfaces';

const cement=paint(0x908d85), bone=paint(0xe3e1d3), navy=paint(0x132944), yellow=paint(0xf0bb35);
const grey=paint(0x636764), red=paint(0xb43a31), sill=paint(0xafa99c), steel=paint(0x566264,.56,.25);
const glass=paint(0x384951,.32,.29), rail=paint(0xa6a69d,.5,.38);
const soot=paint(0x22272c);
const light=new T.MeshStandardMaterial({color:0xfffae5,emissive:0xfff4d6,emissiveIntensity:3.6});
const translucent=new T.MeshStandardMaterial({color:0xc4ccc4,emissive:0x796f5a});
const colors:Record<string,number>={
  R01:0x73838a,R02:0x336384,R03:0x968073,R04:0x556675,R05:0x437a68,R06:0x734e3c,R07:0x405977,
  R08:0x576567,R09:0x216d9e,R10:0x8f7664,R11:0xb38753,R12:0x334e65,R13:0x95604a,R14:0x5a7279,
  R15:0x704438,R16:0x416987,R17:0x517962,R18:0x735446,R19:0x537683,R20:0x465465,
  T01:0x425570,T02:0x385779,T03:0x9b634e,T04:0x4a796f,T05:0x987155,T06:0x616d74,
  T07:0x966030,T08:0x51636f,T09:0x235888,T10:0x956345,T11:0x6f4338,
  B01:0xbcc1b9,B02:0xd9849b,B03:0xd5743a,B04:0xa08db0,B05:0x579ccd,
  B06:0x27664d,B07:0xd4a332,B08:0x926146,B10:0xb14536,B11:0x42596c,
  B12:0x76836a,B13:0x8e503a,B14:0x516070,B15:0x344d60,B16:0x993331,
  B17:0x49637d,B18:0xa34335,B19:0x386290,B20:0x445a65,B21:0x596970
};
function plaque(text:string,background='#102747',fg='#ffcf53'){
  return canvasTexture(512,128,c=>{
    c.fillStyle=background;c.fillRect(0,0,512,128);
    c.font='bold 81px Arial';c.textAlign='center';c.fillStyle=fg;c.fillText(text,256,91,480);
  });
}
function stationBoard(stop:Stop){
  const i=stops.indexOf(stop);
  return canvasTexture(896,202,c=>{
    c.fillStyle='#efefea';c.fillRect(0,0,896,202);
    c.fillStyle='#203558';c.fillRect(0,143,896,59);
    c.fillStyle=west?westColor():isPriuk?'#b32873':isLoop?'#126ebc':'#b22c37';c.beginPath();c.arc(78,71,51,0,Math.PI*2);c.fill();
    c.fillStyle='#fff';c.font='bold 42px Arial';c.textAlign='center';c.fillText(stop.code,78,86);
    c.fillStyle='#162f56';c.font='bold 84px Arial';
    c.fillText(stop.name.replace('Universitas','Univ.'),472,100,640);
    for(let k=0;k<3;k++){
      c.fillStyle='#233e5e';c.beginPath();c.moveTo(801+29*k,138);c.lineTo(894,46+29*k);
      c.lineTo(894,60+29*k);c.lineTo(815+29*k,138);c.closePath();c.fill();
    }
    c.fillStyle='#fff';c.font='32px Arial';c.textAlign='left';
    c.fillText(stop.code===gambir.code?'KAI   •   Gambir':i>0?'← '+stops[i-1].name:lineName(),22,184,398);
    c.textAlign='right';c.fillText(stop.code===gambir.code?'Kereta antarkota':stop.name==='Citayam'?'Bojong Gede / Pondok Rajeg →':stops[i+1]?stops[i+1].name+' →':'Stasiun akhir',874,184,399);
  });
}
// Pose each long-distance coach as a rigid body on the siding. Only the
// batched commuter rake is bent with the platform geometry below.
function parkedCoaches(m:Model,x:number,front:number,count:number,ng:boolean){
  const shift=new T.Matrix4().makeTranslation(x-trainX,0,0);
  for(let i=0;i<count;i++){
    const car=coach(ng,i===count-1);
    car.matrixAutoUpdate=false;
    pose(front-(i+.5)*coachPitch,car.matrix).multiply(shift);
    car.matrixWorldNeedsUpdate=true;
    m.root.add(car);
  }
}

function standingCars(m:Model,x:number,front:number,count:number){
  const logo=plaque('KAI Commuter','#a81d2b','white');
  for(let c=0;c<count;c++){
    const center=front-10-20*c;
    for(let j=0;j<7;j++){
      const z=center+(j-3)*2.81;
      m.box(soot,[x,.035,z],[2.53,.328,2.825],2);
      m.box(rail,[x,1.507,z],[2.837,2.73,2.825]);
      m.box(grey,[x,2.92,z],[2.64,.179,2.825],2);
      m.box(rail,[x,3.061,z],[2.196,.136,2.825],2);
      const entry=j%2===0;
      for(const s of [-1,1]){
        const side=x+1.43*s;
        m.box(red,[side,1.059,z],[.036,.314,2.824],2);
        m.box(red,[side,2.619,z],[.036,.071,2.824],2);
        if(entry){
          m.box(soot,[side+s*.027,1.328,z],[.051,2.135,1.257],2);
          for(const dir of [-1,1]){
            m.box(rail,[side+s*.065,1.322,z+dir*.312],[.037,2.062,.581],2);
            m.box(glass,[side+s*.084,1.773,z+dir*.312],[.042,.777,.387],2);
          }
        }
        for(const d of [-1,1]){
          const off=entry?1.005:.707;
          m.box(soot,[side+s*.017,1.802,z+d*off],[.05,.954,entry ? 0.596:1.383],2);
          m.box(glass,[side+s*.05,1.802,z+d*off],[.027,.87,entry ? 0.518:1.274],2);
          if((c+j)%3===0)m.box(sill,[side+s*.068,2.107,z+d*off],[.019,.21,entry ? 0.49:1.25],2);
        }
        if(j===3)m.sign(logo,[side+s*.067,1.061,z],[.738,.205],s*Math.PI/2,true);
      }
    }
    m.box(steel,[x,3.231,center],[1.95,.281,4.04],2);
    for(const s of [-1,1]){
      const z=center+s*7.05;
      m.box(soot,[x,-.213,z],[2.38,.395,3.226],2);
      for(const d of [-1,1])m.cylinder(steel,[x,-.245,z+d*1.026],.659,2.421,[0,0,Math.PI/2],2);
    }
    m.box(soot,[x,1.28,center-9.924],[1.184,2.28,.35],2);
  }
  for(const s of [-1,1]){
    const z=s>0?front+.162:front-count*20-.162;
    m.box(soot,[x,1.95,z],[2.78,1.737,.177],2);
    for(const d of [-1,1]){
      m.box(glass,[x+d*.651,1.937,z+s*.107],[1.257,1.159,.053],2);
      m.cylinder(red,[x+d*1.03,1.23,z+s*.138],.146,.134,[Math.PI/2,0,0]);
    }
    m.box(red,[x,.771,z],[2.83,.548,.222],2);
    m.sign(logo,[x,.77,z+s*.122],[.913,.248],s>0?0:Math.PI,true);
    for(const d of [-1,1]){
      m.box(red,[x+d*.834,.213,z+s*.094],[.99,.536,.215],2);
      m.box(soot,[x+d*.834,.248,z+s*.204],[.703,.078,.087],2);
      m.beam(soot,[x+d*.875,1.432,z+s*.148],[x+d*.486,1.959,z+s*.149],.042);
    }
    m.box(soot,[x,.151,z+s*.255],[.355,.244,.465],2);
  }
}

export function finishPlatforms(env:Environment){
  stationFinishes(env,[cement,bone,navy,yellow,grey,red,sill,steel,rail]);
}
export function stationEnd(m:Model,stop:Stop,props:Model,compact:boolean,env?:Environment){
  const facilities=concourse(props,stop,compact);
  const end=stop.z,code=stop.code,n=isRegional?0:Number(code.slice(1));
  const kota=n===1,gmr=n===6, elevated=n>=2&&n<=8;
  const accent=paint(colors[code]??stop.color);
  if(env)weatherSurface(accent,env.aggregate);
  const deck=stoneFloor(n,env);
  const name=stationBoard(stop);
  const vertical=canvasTexture(100,620,c=>{
    c.fillStyle='#143360';c.fillRect(0,0,100,620);c.fillStyle='#fff';
    if(kota){
      c.textAlign='center';c.font='bold 49px Arial';
      for(const [word,px] of [['JAKARTA',27],['KOTA',73]] as const){
        for(let i=0;i<word.length;i++)c.fillText(word[i],px,76+i*68,42);
      }
      for(const [px,tag,fill] of [[26,'B','#af3442'],[74,'TP','#b64b8b']] as const){
        c.fillStyle=fill;c.beginPath();c.arc(px,535,22,0,2*Math.PI);c.fill();
        c.font='bold 23px Arial';c.fillStyle='white';c.fillText(tag,px,543,36);
      }
      return;
    }
    const s=stop.name.toUpperCase().replace(' ','').replace('UNIVERSITAS','UNIV.');
    c.font='bold 51px Arial';c.textAlign='center';
    for(let i=0;i<s.length;i++)c.fillText(s[i],50,(i+.93)*571/s.length,86);
  });
  const airport=code==='C11',sudirman=code==='C12';
  const post=['C14','C13','C10','C09','C05','C04','C26','C12','C11'].includes(code)?bone:isLoop||west?accent:kota||n===12||n===16||n===18?bone:elevated?accent:[11,15,17,20,21].includes(n)?steel:rail;
  const {lo,hi}=platformBounds(stop);
  // Long architectural elements are segmented to follow the platform curve.
  function run(mat:T.Material,x:number,y:number,w:number,h:number,a=lo,b=hi,tilt=0){
    const total=Math.ceil((b-a)/3),step=(b-a)/total;
    for(let j=0;j<total;j++)m.box(mat,[x,y,end+a+(j+.5)*step],[w,h,step+.006],tilt?3:2,[0,0,tilt]);
  }
  if(!isRegional)yardTracks(m,stop);
  const {rails,numbers}=layout(stop);
  if(isLoop&&!['C15','C10','C07'].includes(code)&&rails.length>=6){
    // Platform 1 and coach storage are on opposite sides of Bekasi.
    const siding=code==='C21'?rails[numbers.indexOf(1)]:rails.at(-1)!;
    if(['C21','C04','C26'].includes(code))parkedCoaches(m,siding,end+22,7,code!=='C21');
    else standingCars(m,siding,end+22,7);
    if(code==='C21')standingCars(m,rails[numbers.indexOf(8)],end+28,8);
  }
  if(isPriuk&&rails.length>=8)standingCars(m,rails[0],end+22,8);
  if(kota)parkedCoaches(m,rails[5],end+42,9,false);
  if(n===14)standingCars(m,rails[3],end+4,8);
  if(stop.name==='Bogor'){
    standingCars(m,rails[3],end+41,9);
    standingCars(m,rails[6],end+36,8);
  }
  if(n===21)standingCars(m,rails[1],end+28,8);
  const access=plaque(n===11?'LRT Cikoko  ↗':n===19?'↓   Depok · Nambo · Bogor':
    n===20?'2   KA Bandara   ✈':n===15?'↗   Pintu keluar':kota?'↓   Depok · Bogor':'Keluar   ↗');
  const information=(north:boolean)=>canvasTexture(512,164,c=>{
    c.fillStyle='#151b20';c.fillRect(0,0,512,164);
    c.font='bold 36px monospace';
    c.fillStyle='#ffc650';c.fillText(gmr?'KEBERANGKATAN':lineName().toUpperCase(),18,53,472);
    c.fillStyle='#ec9654';c.fillText(west?(stop===stops.at(-1)||north&&stop!==stops[0]?stops[0]:stops.at(-1)!).name.toUpperCase():isPriuk?(north||stop===stops.at(-1)?'JAKARTA KOTA':'TANJUNG PRIUK'):isLoop?loopDestination(stop,!north).toUpperCase():gmr?'KA ANTARKOTA':north||stop===stops.at(-1)?'JAKARTA KOTA':n<=22?'BOGOR  •  NAMBO':stops.at(-1)!.name.toUpperCase(),18,119,474);
    c.fillStyle='#85e2a6';c.fillText(gmr?'KAI':'KRL',418,56);
  });
  const southBoard=information(false),northBoard=information(true);
  const branch=code==='C10'?['LIN RANGKASBITUNG','SERPONG  •  RANGKASBITUNG']:
    code==='C09'?['LIN TANGERANG','BATUCEPER  •  TANGERANG']:null;
  const interchange=branch&&canvasTexture(512,164,c=>{
    c.fillStyle='#12233b';c.fillRect(0,0,512,164);
    c.font='bold 34px Bahnschrift, Arial';c.fillStyle='#ffbd56';
    c.fillText(branch[0],18,54,474);
    c.fillStyle='#fff';c.fillText(branch[1],18,119,474);
  });
  for(const {x,side:outerSide,island,label} of platforms(stop)){
    const side=island?Math.sign(trainX-x):outerSide;
    const num=destination(stop,side,label);
    const reverseNum=island?destination(stop,side,label.split(/\s*\|\s*/).reverse().join('   |   ')):num;
    const y=airport?5.86:sudirman?4.04:code==='C14'?4.39:isRegional?(rails.length>=6?5.24:rails.length>=4?4.71:4.14):stop.name==='Bogor'?5.17:stop.name==='Citayam'?4.68:kota?4.32:elevated?6.32:n===15?5.38:n===13?3.77:n===20?4.67:n===12?4.42:4.16;
    const wing=code==='C14'?3.24:kota?3.58:n===13?2.626:n===17?2.856:n===15?3.476:3.13;
    const edges=island?[-1,1]:[side];
    const inset=code==='C14'?.175:0;
    run(cement,x,-.672,5.31-2*inset,1.203);
    run(deck,x,-.052,5.35-2*inset,.101);
    // A short stair and a waist-high rail close the outer end of each platform.
    const endSteps=kota||n===20||n===21||gmr;
    if(endSteps){
      const rim=end+hi-.27;
      for(const s of [-1,1]){
        for(const p of [1.1,2.36])m.box(steel,[x+s*p,.528,rim],[.069,1.082,.071],2);
        for(const y of [.41,.721,1.06])m.box(n===21?red:steel,[x+s*1.73,y,rim],[1.348,.055,.064],2);
        m.beam(rail,[x+s*1.105,1.05,rim],[x+s*1.105,.151,rim+1.921],.061,.073,2);
        m.box(steel,[x+s*1.105,-.392,rim+1.921],[.066,1.122,.065],2);
      }
      for(let i=0;i<5;i++){
        m.box(cement,[x,-.256-.177*i,rim+.43+.352*i],[2.19,.187,.377],2);
        m.box(yellow,[x,-.161-.177*i,rim+.581+.352*i],[2.19,.015,.059],2);
      }
    }

    for(const s of edges){
      run(bone,x+s*(2.615-inset),-.081,.152,.189);
      run(tactile,x+s*(2.273-inset),.012,.247,.026);
      facilities.details(x-s*inset,s,lo,hi,island);
      run(sill,x+s*(1.99-inset),.004,.042,.016);
      for(let a=lo;a<hi;a+=3){
        if(n===10||n===16||n>=21){
          for(const h of [.36,.53])m.box(steel,[x+s*2.577,-h,end+a+1.5],[.244,.057,3.01],2);
          m.beam(n===10?red:rail,[x+s*2.694,-.585,end+a],[x+s*2.694,-.216,end+a+1.501],.071);
        }
        if(kota||n===10)m.box(red,[x+s*2.675,-.234,end+a+1.5],[.061,.093,2.96],2);
      }
    }
    // Long modern station roofs extend over the boarding area. Older
    // neighbourhood stops retain exposed ends beyond the last truss.
    const hallRoof=['R01','R02','R09','R11','R20','T01','T09','C10','C15','C21','C26','TP04','TP05','C09'].includes(code);
    const suburban=!!west||['C16','C17','C18','C19','C20','C22','C23','C24','C25'].includes(code);
    const roofStart=sudirman?(side>0?-154:-136):lo+3, roofEnd=sudirman?-1:airport?59:hallRoof?56:suburban?48:code==='C14'?59:kota?33:elevated?45:n===13?6:n===18?21:n===11?49:39;
    // Leave an open bay beneath the concourse for the stair flights.
    const stairway=n===15||n===19;
    const sections=stairway?[[roofStart,-117],[-74,roofEnd]]:[[roofStart,roofEnd]];
    if(!elevated&&!airport)for(const [roofStart,roofEnd] of sections){
      for(const s of [-1,1]){
        if(sudirman||['R02','R08','R12','R18','T01','T09','C21','C23','C24'].includes(code)){
          // Form the full barrel roof here. One shell only, with rolled
          // edge channels and tied ribs, instead of stacked flat roof sheets.
          const rise=sudirman?.56:.73,skin=code==='C23'?accent:sheeting;
          for(let i=0;i<5;i++){
            const a=i/5,b=(i+1)/5,h0=rise*(1-a*a),h1=rise*(1-b*b);
            const tilt=Math.atan2(h1-h0,wing/5);
            run(skin,x+s*wing*(a+b)*.5,y+(h0+h1)*.5,Math.hypot(wing/5,h1-h0)+.024,.109,roofStart,roofEnd,s*tilt);
            run(steel,x+s*wing*b,y+h1-.103,.084,.128,roofStart,roofEnd);
            for(const d of [roofStart,roofEnd]){
              m.beam(accent,[x+s*wing*a,y+h0-.089,end+d],[x+s*wing*b,y+h1-.089,end+d],.129,.17,2);
              if(i>0)m.box(steel,[x+s*wing*a,y+h0*.5-.164,end+d],[.052,h0+.095,.063],2);
            }
          }
          for(const d of [roofStart,roofEnd])m.box(rail,[x+s*wing*.5,y-.217,end+d],[wing,.112,.114],2);
          run(accent,x+s*wing,y-.091,.14,.245,roofStart,roofEnd);
          run(sill,x+s*(wing-.063),y-.223,.19,.081,roofStart,roofEnd);
          continue;
        }
        const pitch=code==='C14'?.058:west&&['T11','T03','R13','R15','R10'].includes(code)?-.174:isRegional?(rails.length>=6?-.145:rails.length>=4?.162:.08):stop.name==='Bogor'?-.141:stop.name==='Cibinong'?-.13:stop.name==='Citayam' ? .17:kota ? 0.186:n===21 ? 0.115:n===12?-.117:n===13?-.161:.065;
        run(sheeting,x+s*wing/2,y+pitch*wing/2,wing+.068,.105,roofStart,roofEnd,pitch*s);
        for(let k=1;k<5;k++)run(kota?sill:steel,x+s*wing*k/4,y+pitch*wing*k/4-.108,.085,.137,roofStart,roofEnd);
        run(isLoop||west?accent:n===16||n===10?red:rail,x+s*wing,y+pitch*wing,.123,.184,roofStart,roofEnd);
        if(n===10||n===16)run(red,x+s*1.277,y-.191,.162,.182,roofStart,roofEnd);

        // Folded fascia, gutters and the soffit reveal give each roof edge
        // real thickness when seen from the cab.
        if(!kota){
          const lip=y+pitch*wing;
          run(rail,x+s*(wing-.084),lip-.129,.16,.114,roofStart,roofEnd);
          run(hallRoof?bone:accent,x+s*wing,lip-.165,.127,hallRoof?.438:.286,roofStart,roofEnd);
          run(steel,x+s*(wing+.081),lip-.27,.086,.06,roofStart,roofEnd);
          for(const d of [roofStart,roofEnd]){
            const p=end+d,material=hallRoof?bone:accent;
            m.beam(material,[x,y-.109,p],[x+s*wing,lip-.109,p],.218,.22,2);
            m.beam(rail,[x,y-.684,p],[x+s*wing,lip-.228,p],.063,.096,2);
            for(let i=1;i<6;i++){
              const u=i/6;
              m.box(steel,[x+s*wing*u,y+pitch*wing*u-.39+.215*u,p],[.058,.576-.437*u,.067],2);
            }
          }
        }
        if(n>=20)run(steel,x+s*.397,y-.289,.179,.263,roofStart,roofEnd);
      }
    }
    if(!island){
      const wx=x-side*2.48;
      if(elevated){
        run(accent,wx,.674,.227,1.349);
        run(bone,wx+side*.134,.849,.093,.165);
        run(accent,wx,5.06,.231,2.634,roofStart,roofEnd);
        for(let d=lo;d<hi;d+=3.51){
          m.box(accent,[wx,2.554,end+d],[.25,2.558,.159],2);
          for(let j=0;j<3;j++)m.box(accent,[wx,1.944+j*.301,end+d+1.73],[.106,.061,3.54],2);
        }
      }else if(!airport&&!sudirman){
        for(const dy of [.31,.92,1.31])run(steel,wx,dy,.064,.058);
        for(let d=lo;d<hi;d+=2.425)m.box(steel,[wx,.688,end+d],[.081,1.41,.082],2);
        if(n===12||n===13||n===16||n===18||n===11){
          for(let a=lo;a<hi;a+=.4)m.box(steel,[wx,1.085,end+a],[.026,2.14,.025],0);
          run(steel,wx,2.104,.041,.044);
        }
      }
    }
    if(sudirman){
      for(const [a,b] of [[lo,-12],[6,hi]]){
        for(const h of [.28,.71,1.14])run(steel,x-side*2.47,h,.065,.068,a,b);
        for(let d=a;d<b;d+=2.28)m.box(steel,[x-side*2.47,.59,end+d],[.089,1.17,.089],2);
      }
    }
    if(isRegional){
      // Headboard on a separate post at the driving end. Keep both
      // the stopping mark and the tactile edge unobstructed.
      const px=x-side*.53,pz=end+(airport||hallRoof||suburban?47.77:43.4);
      m.mark('Papan stasiun',`station-head/${code}/${x}`);
      m.box(steel,[px,1.58,pz],[.1,3.14,.113],2);
      m.box(navy,[px,2.89,pz],[3.59,.84,.11],2);
      for(const d of [-1,1])m.sign(name,[px,2.89,pz+d*.062],[3.55,.804],d<0?Math.PI:0,true);
      m.mark();
      if(west){
        // At the other end, suspend the board clear of the stopping marker.
        const back=end-152.4;
        m.mark('Papan stasiun',`station-rear/${code}/${x}`);
        for(const dx of [-1.24,1.24])m.box(steel,[px+dx,(y+3.06)*.5,back],[.052,y-3.06,.069],2);
        m.box(navy,[px,3.06,back],[3.59,.84,.11],2);
        for(const d of [-1,1])m.sign(name,[px,3.06,back+d*.062],[3.55,.804],d<0?Math.PI:0,true);
        m.mark();
      }
    }
    const pitch=kota?6.25:elevated?8:7.25;
    let index=0;
    for(let d=roofStart;d<Math.min(sudirman?47:roofEnd,50);d+=pitch,index++){
      const z=end+d;
      if(stairway&&d>=-119&&d< -74)continue;
      const underHall=sudirman&&d>=-1;
      if(underHall){
        m.box(post,[x,3.64,z],[.4,7.43,.41]);
        m.box(steel,[x,y,z],[5.32,.19,.28],2);
        m.box(red,[x,.87,z],[.43,.23,.43],2);
      }else if(airport){
        m.box(post,[x,2.97,z],[.41,5.95,.57]);
        m.box(rail,[x,.32,z],[.47,.65,.64],2);
        m.box(accent,[x,2.52,z],[.48,.25,.65],2);
      }else if(elevated){
        m.cylinder(post,[x,y*.5,z],.423,y);
        m.cylinder(sill,[x,.226,z],.711,.452);
        m.cylinder(post,[x,y-.32,z],.626,.265);
      }else{
        m.box(post,[x,y*.5,z],[.227,y,.247]);
        for(const dx of [-.105,.105])m.box(post,[x+dx,y*.5,z],[.04,y,.315],2);
        m.box(n===21?red:cement,[x,.158,z],[.403,.308,.404],2);
        if(n===21||n===10)m.box(red,[x,.61,z],[.276,.62,.321],2);
      }
      if(!airport&&!underHall)for(const s of [-1,1]){
        if(kota){
          // Riveted cantilever brackets and a valley gutter at the post.
          for(let j=0;j<8;j++){
            const pt=(t:number):[number,number,number]=>[x+s*(.122+2.477*(1-Math.cos(t))),y-1.69+1.98*Math.sin(t),z];
            m.beam(sill,pt(j*Math.PI/16),pt((j+1)*Math.PI/16),.187,.159);
            const [px,py]=pt((j+.5)*Math.PI/16);
            m.cylinder(steel,[px,py,z-.096],.034,.049,[Math.PI/2,0,0],0);
          }
        }else m.beam(post,[x,y-1.221,z],[x+s*2.728,y-(isRegional&&rails.length>=6?.57:.162),z],.111);
        if(!elevated)m.beam(post,[x,y-.194,z],[x+s*wing,y+(isRegional?(rails.length>=6?-.58:.06):kota ? 0.51:n===12?-.48:n===13?-.52:.08),z],.143,.172);
        if(elevated)m.beam(post,[x,y-1.61,z],[x+s*2.377,y+.25,z],.125);
      }
      m.box(steel,[x,y-.162,z],[.56,.135,.36],2);
      if(Math.abs(x-trainX)<9){
        if(d+pitch<=Math.min(sudirman?47:roofEnd,48)+1)facilities.dress(x,side,y,z,index,pitch,island);
      }else m.box(light,[x+side*1.243,y-.482,z+1.72],[.136,.066,2.96],0);
      for(const p of [.478,2.86])m.box(steel,[x+side*1.243,y-.251,z+p],[.027,.465,.028],2);
      if(kota||index%2===0){
        const height=kota ? .863 : 1.216;
        m.box(kota?bone:steel,[x,1.82,z],[kota ? .267 : .332,height+.047,.346],2);
        for(const s of [-1,1]){
          m.sign(vertical,[x,1.82,z+s*.182],[.248,height],s>0?0:Math.PI,true);
          if(kota){
            m.sign(vertical,[x+s*.142,1.82,z],[.248,height],s*Math.PI/2,true);
            if(d>-47)for(let h=.426;h<2.797;h+=.159){
              m.cylinder(sill,[x+s*.085,h,z],.028,.341,[Math.PI/2,0,0],2);
            }
          }
        }
      }
      if(index%6===2&&Math.abs(x-trainX)>=9){
        const px=x-side*.132;
        const z0=z+2.911;
        m.box(soot,[px,.477,z0],[.711,.924,.461],2);
        for(const s of [-1,1]){
          m.box(s===1?steel:navy,[px+s*.167,.487,z0-.238],[.303,.716,.025],2);
          m.box(sill,[px+s*.167,.844,z0-.253],[.306,.045,.073],2);
        }
        m.box(steel,[px,.963,z0],[.761,.112,.516],2);
      }
      if(index%6===1){
        const z0=z+3.141;
        const board=interchange&&x>rails.at(-1)!-5?interchange:
          kota||n===19||n===20||n===15||n===11?access:side<0&&!(n===21&&label.includes('4'))?northBoard:southBoard;
        m.mark('Papan informasi',`platform-info/${code}/${x}/${index}`);
        for(const d of [-.806,.806])m.box(grey,[x+d,(y+3.2)/2,z0],[.04,y-3.2,.048],2);
        m.box(soot,[x,3.121,z0],[2.469,.714,.148],2);
        for(const f of [-1,1])m.sign(board,[x,3.121,z0+f*.081],[2.351,.653],f>0?0:Math.PI,true);
        m.mark();
      }
      if(index%3===1&&Math.abs(x-trainX)>=9){
        const px=x-side*.282;
        for(let i=0;i<4;i++){
          m.box(n===18?red:rail,[px,.499,z+1.08+i*.492],[.542,.084,.472],2);
          m.box(steel,[px-.224*side,.723,z+1.08+i*.492],[.056,.436,.467],2,[0,0,side*.124]);
        }
        for(const p of [1.194,2.47])m.box(steel,[px,.229,z+p],[.34,.485,.098],2);
      }
      if((hallRoof||suburban)&&index%2===1){
        // Continuous pale beams below long span station canopies.
        for(const d of [-1,1]){
          m.box(accent,[x+d*.103,1.2,z],[.233,2.26,.37],2);
          m.box(sill,[x+d*.111,1.9,z],[.241,.146,.398],2);
        }
      }
      if(isRegional&&d>38||west&&d< -140)continue; // the end board occupies this bay
      if(index%4===2||index===0){
        const px=x+side*.386,pz=z-1.16,h=kota?3.026:3.165;
        m.mark('Papan stasiun',`platform-name/${code}/${x}/${index}`);
        for(const dx of [-1.14,1.14])m.box(steel,[px+dx,(h+y)/2,pz],[.036,y-h,.047],2);
        m.box(navy,[px,h,pz],[3.451,.825,.099],2);
        for(const f of [-1,1])m.sign(name,[px,h,pz+f*.055],[3.396,.788],f>0?0:Math.PI,true);
        m.mark();
      }else if(index%4===0||index%4===3){
        const px=x+side*.664;
        m.mark('Papan jalur',`platform-number/${code}/${x}/${index}`);
        m.box(navy,[px,3.09,z+.48],[2.636,.675,.179],2);
        m.box(steel,[px,(3.09+y)*.5,z+.48],[.056,y-3.09,.067],2);
        for(const f of [-1,1])m.sign(f>0?reverseNum:num,[px,3.09,z+.48+f*.097],[2.579,.621],f>0?0:Math.PI,true);
        m.mark();
      }
    }
  }
  facilities.finish();
  stationLife(props,stop,accent,lo,hi,compact);
  if(west)westArchitecture(m,props,stop,accent,compact);
  else if(isRegional)loopArchitecture(m,props,stop,accent);
  else {
    stationDistrict(props,stop,accent,compact);
    precinct(props,stop,accent,compact);
  }
  const mid=trainX+2.125;
  if(elevated){
    // Open trussed shed over the elevated line with roof lights along the ridge.
    const span=gmr?14:10.32;
    for(const s of [-1,1]){
      const gradient=gmr ? 0.356:n===7 ? 0.216:n===5 ? 0.328:.278;
      const ridge=6.55+span*gradient;
      run(gmr?terracotta:sheeting,mid+s*(span+1.227)/2,(ridge+6.55)/2-.613*gradient,
        Math.hypot(span-1.227,(span-1.227)*gradient)+.1,.143,-162,44,-s*Math.atan(gradient));
      if(n===7||n===8){
        for(let j=0;j<4;j++){
          const theta=(j+.5)*Math.PI/8;
          run(translucent,mid+s*1.226*Math.sin(theta),ridge-1.226*gradient+1.226*Math.cos(theta),
            .508,.083,-162,44,-s*theta);
        }
      }else run(translucent,mid+s*.62,ridge-.62*gradient,1.34,.086,-162,44,-s*Math.atan(gradient));
      for(let i=1;i<=9;i++){
        const offset=i*span/9;
        run(accent,mid+s*offset,ridge-.184-offset*gradient,.114,.144,-162,44);
      }
      for(let d=-162;d<=44;d+=5.1){
        const z=end+d;
        m.beam(accent,[mid,7.298,z],[mid+s*span,6.049,z],.14);
        m.beam(steel,[mid,ridge-.175,z],[mid+s*span,6.355,z],.13);
        for(let i=0;i<11;i++){
          const a=i*span/11, b=(i+1)*span/11;
          const point=(offset:number,top:boolean):[number,number,number]=>[mid+s*offset,top?ridge-.159-offset*gradient:7.298-offset*1.249/span,z];
          m.beam(accent,point(a,i%2===0),point(b,i%2!==0),.079);
        }
      }
    }
  }
  // Station-specific access and surroundings along the ground-level section.
  if([10,11,15,19,20].includes(n)){
    const deep=n===15||n===19;
    const z=end+(n===11?-141:n===20?-61:-83);
    const w=n===20?32:22,center=n===20?14:mid;
    const length=deep?47:9;
    bridgeDetails(props,z,center,w,length);
    for(let d=-length/2;d<length/2;d+=3){
      m.box(steel,[center,7.948,z+d],[w,.864,3.06],2);
      m.box(sill,[center,11.978,z+d],[w+.442,.441,3.06],2);
    }
    for(const s of [-1,1]){
      m.box(bone,[center,8.903,z+s*length*.5],[w,1.368,.201],2);
      m.box(glass,[center,10.586,z+s*length*.5],[w,2.174,.146],2);
      for(let j=-w/2;j<=w/2;j+=1.513)m.box(bone,[center+j,10.452,z+s*(length*.5+.114)],[.117,2.648,.148],2);
      for(let d=0;d<length;d+=7)m.box(cement,[center+s*(w/2-.56),4,z+d-length*.5],[.87,8.413,.764],2);
    }
    if(deep){
      for(const s of [-1,1]){
        const sx=mid+s*7.71;
        const start=z-length*.5-9.41;
        for(let i=0;i<38;i++)m.box(cement,[sx,.105+i*.205,start+i*.346],[1.977,.217,.372],2);
        for(const side of [-1,1]){
          const px=sx+side*.965;
          m.beam(steel,[px,.557,start],[px,8.298,start+12.81],.169,.962);
          m.beam(soot,[px,1.049,start],[px,8.79,start+12.81],.102,.122);
        }
      }
    }
    if(n===11||n===19||n===20){
      const text=plaque(n===11?'LRT Cikoko  ↗':n===19?'↑  Keluar     Peron 2':'Depok Baru');
      m.sign(text,[mid,8.952,z-length*.5-.121],[4.03,.836],Math.PI,true);
    }
  }
  if(n===11){
    // Cikoko and the parallel road crossing to the north of Cawang.
    for(const off of [-213,-198]){
      m.box(cement,[mid,7.927,end+off],[129,1.038,11.739],2);
      for(const x of [-31,-9,24,48])m.box(cement,[x,2.58,end+off],[1.512,10.49,5.08],2);
      for(const s of [-1,1])m.box(rail,[mid,8.788,end+off+s*5.703],[129,.789,.158],2);
    }
  }
  if(n===19){
    // Residential blocks on the eastern side of Pondok Cina.
    for(const d of [-127,-66,9]){
      const z=end+d;
      m.box(sill,[43,21,z],[23,49,33],2);
      for(let j=0;j<14;j++){
        m.box(glass,[31.372,3+j*3.02,z],[.299,1.785,31],2);
        m.box(bone,[31.192,1.96+j*3.02,z],[.701,.284,32.4],2);
      }
      for(let j=-14;j<=14;j+=3.5)m.box(bone,[31.146,22.57,z+j],[.435,44,1.213],2);
    }
  }
  if(n===10||n===16||n===17){
    for(const x of (n===16?[.49]:n===17?[14.87]:[.49,14.87])){
      m.box(bone,[x,1.458,end-69],[3.033,2.879,17.29],2);
      m.box(n===10?red:accent,[x,2.984,end-69],[3.517,.168,17.408],2);
      for(let i=-3;i<=3;i++)m.box(glass,[x+(x<7?1.54:-1.54),1.69,end-69+i*2.246],[.087,1.333,1.711],2);
    }
  }
  if(gmr){
    const x=-86,z=end+12;
    m.box(bone,[x,1,z],[16,11,15],2);
    m.box(cement,[x,7,z],[21,2,19],2);
    m.box(bone,[x,29,z],[3.18,44,3.14],2);
    m.box(bone,[x,51,z],[6.8,2.51,6.8],2);
    m.cylinder(yellow,[x,54,z],2.11,3.94);
    for(const side of [-1,1])for(let d=-134;d<=38;d+=3.2){
      const bx=mid+side*14.04;
      m.box(sill,[bx,.416,end+d],[.23,.49,3.213],2);
      m.box(steel,[bx,.86,end+d],[.063,.076,3.212],2);
      m.box(steel,[bx,.71,end+d],[.058,.486,.092],2);
    }
    return;
  }
  const marker=canvasTexture(192,192,c=>{c.fillStyle='#f2efd7';c.fillRect(0,0,192,192);c.fillStyle='#101715';c.font='bold 156px Arial';c.fillText('8',53,149)});
  for(const dir of [1,-1]){
    const z=stopMarker(stop,dir),cx=dir>0?trainX:parallelX(z);
    const side=platformSide(stop,dir)*dir;
    const px=cx+side*1.96;
    m.mark('Rambu',`marker/${stop.code}/${dir}`);
    m.box(steel,[px,1.25,z],[.075,2.529,.09]);
    m.box(bone,[px,2.257,z],[.416,.435,.06]);
    m.sign(marker,[px,2.253,z-dir*.036],[.396,.396],dir===1?Math.PI:0,true);
    m.mark();
    m.box(yellow,[cx,-.574,z],[2.59,.026,.282],2);
  }
}

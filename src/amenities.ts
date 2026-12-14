import * as T from 'three';
import { Model, paint, canvasTexture, random } from './model';
import { weatherSurface, type Environment } from './surfaces';

type Register = (x:number,z:number,width:number,length:number) => void;
const inox = paint(0xaaa89f,.42,.43), rim = paint(0x60645e,.5,.35);
const navy = paint(0x22343c), black = paint(0x181c1c), enamel = paint(0xe1dccb);
const warm = new T.MeshStandardMaterial({color:0xffeed7,emissive:0xffddb0,emissiveIntensity:3.7});
const colors = [0x2c7655,0xdf9e29,0x366083].map(c=>paint(c,.48,.25));

export function binLabels() {
  return ['Organik','Plastik','Kertas'].map((name,i)=>canvasTexture(288,280,c=>{
    c.fillStyle=['#195942','#af6e14','#244865'][i];
    c.fillRect(0,0,288,280);
    c.strokeStyle='#fff5dc'; c.fillStyle='#fff5dc';
    c.lineWidth=7;
    c.strokeRect(7,7,274,266);
    c.textAlign='center';
    c.font='bold 42px Arial'; c.fillText(name,144,229);
    c.translate(144,93);
    if(!i){
      c.beginPath(); c.moveTo(-39,48); c.quadraticCurveTo(-85,-18,57,-58);
      c.quadraticCurveTo(79,68,-39,48); c.stroke();
      c.beginPath(); c.moveTo(-53,63); c.lineTo(26,-20); c.stroke();
    } else if (i===1) {
      c.rotate(.27); c.strokeRect(-15,-63,30,14);
      c.beginPath();c.moveTo(-13,-44);c.lineTo(-30,-17);c.lineTo(-30,58);
      c.lineTo(30,58);c.lineTo(30,-17);c.lineTo(13,-44);c.closePath();c.stroke();
      c.fillRect(-30,-6,60,35);
    } else {
      c.strokeRect(-36,-55,88,103);c.fillRect(-18,-34,51,20);
      for(let j=0;j<3;j++) c.fillRect(-18,j*13,51,6);
      c.beginPath();c.moveTo(-56,-38);c.lineTo(-56,67);c.lineTo(36,67);c.stroke();
    }
  }));
}

// One atlas for the illuminated fridge. The shelves sit in front of the artwork.
export function drinks() {
  return canvasTexture(768,1024,c=>{
    const roll = random(73);
    c.fillStyle='#292e31'; c.fillRect(0,0,768,1024);
    const inks=['#c43e31','#317968','#17507e','#df8a24','#e5d29b','#6a432a'];
    for(let row=0;row<4;row++) {
      const base=row*256;
      const fade=c.createLinearGradient(0,base,0,base+224);
      fade.addColorStop(0,'#887d69');fade.addColorStop(.35,'#f4efce');fade.addColorStop(1,'#c4b29b');
      c.fillStyle=fade;c.fillRect(0,base,768,224);
      for(let j=0;j<9;j++){
        const i=(Math.floor(j/3)+row*2)%6;
        c.save();c.translate(43+j*85,base+217);c.scale(.92,.88+roll()*.12);
        const plastic=c.createLinearGradient(-34,0,34,0);
        plastic.addColorStop(0,'#766c59');plastic.addColorStop(.23,'#fffdf3');
        plastic.addColorStop(.65,i===2?'#a4d9df':'#e2b45f');plastic.addColorStop(1,'#71645b');
        c.fillStyle=plastic;c.beginPath();c.roundRect(-34,-154,68,153,14);c.fill();
        if(i!==0&&i!==5){c.fillRect(-18,-186,36,38);c.fillStyle=inks[i];c.fillRect(-19,-196,38,16)}
        c.fillStyle=inks[i]; c.fillRect(-34,-127,68,94);
        c.fillStyle=i===4?'#674427':'#fff5ce';c.textAlign='center';c.font='italic bold 23px Arial';
        c.fillText(['Sari','Teh','Tirta','Jeruk','Susu','Kopi'][i],0,-80,60);
        c.fillRect(-19,-67,38,3);c.fillStyle='#ffffff47';c.fillRect(-24,-137,8,128);c.restore();
        c.fillStyle='#fff5da'; c.fillRect(14+j*85,base+226,58,25);
        c.fillStyle='#2b2b2a'; c.font='bold 16px Arial'; c.fillText(i===2?'5.000':'8.000',21+j*85,base+244);
      }
    }
    for(let n=0;n<3;n++){
      c.fillStyle='#ffffff21';c.beginPath();c.moveTo(n*135,0);c.lineTo(n*135+69,0);
      c.lineTo(n*135+470,1024);c.lineTo(n*135+401,1024);c.fill();
    }
  });
}

export function amenities(m:Model, block:Register, env:Environment) {
  for(const mat of [inox,rim,enamel,navy,...colors]) weatherSurface(mat,env.aggregate);
  const labels=binLabels(), product=drinks();
  const ad=canvasTexture(462,820,c=>{
    c.fillStyle='#116765';c.fillRect(0,0,462,820);
    c.fillStyle='#f9ca65'; c.beginPath();c.arc(353,475,247,0,Math.PI*2);c.fill();
    c.fillStyle='#fffadc';c.font='italic 900 106px Georgia';c.fillText('Tirta',38,143);
    c.font='bold 32px Arial';c.fillText('SEGAR DI JALAN',40,214);
    for(let i=0;i<3;i++){
      c.fillStyle=['#e38145','#287371','#153e4a'][i];c.beginPath();c.moveTo(0,820);
      for(let x=0;x<=484;x+=20)c.lineTo(x,474+i*91+Math.sin(x*.013+i)*57);
      c.lineTo(462,820);c.fill();
    }
    c.fillStyle='#ffedce';c.font='32px Arial';c.fillText('Air mineral',39,747);
  });
  const ambient = canvasTexture(128,128,c=>{
    const g=c.createRadialGradient(64,64,4,64,64,64);
    g.addColorStop(0,'#130d09bd');g.addColorStop(.56,'#130d0956');g.addColorStop(1,'#130d0900');
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const shade=new T.MeshBasicMaterial({map:ambient,transparent:true,depthWrite:false});
  const plane=new T.PlaneGeometry();
  function contact(x:number,z:number,w:number,l:number) {
    const patch=new T.Mesh(plane,shade);
    patch.rotation.x=-Math.PI/2;patch.position.set(x,.006,z);patch.scale.set(w,l,1);
    m.root.add(patch);
  }
  for(const [x,z] of [[.052,19.24],[-.24,-10.21],[-.16,-36.72]]) {
    block(x,z,1.41,.53);
    contact(x,z,2.66,1.13);
    m.box(black,[x,.067,z],[1.39,.119,.458]);
    for(let i=0;i<3;i++){
      const dx=x+(i-1)*.467;
      m.box(rim,[dx,.49,z],[.456,.77,.437]);
      m.box(inox,[dx,.48,z+.224],[.425,.685,.023],2);
      m.box(colors[i],[dx,.921,z],[.457,.244,.488]);
      m.box(black,[dx,.925,z+.249],[.352,.129,.019],2);
      m.box(inox,[dx,.992,z+.268],[.377,.018,.064],2);
      m.box(inox,[dx,1.044,z],[.465,.04,.5]);
      m.sign(labels[i],[dx,.543,z+.239],[.285,.277]);
      for(let k=0;k<3;k++)m.box(rim,[dx,.226+.023*k,z+.237],[.18,.008,.008],2);
      for(const side of [-1,1])m.box(black,[dx+side*.167,.136,z+.247],[.039,.046,.024],2);
    }
  }
  for(const [x,z] of [[1.026,15.22],[-.35,-16.9],[.61,-56.62]]) {
    block(x,z,1.23,.91);
    contact(x,z,2.49,1.91);
    m.box(black,[x,.081,z],[1.108,.156,.739]);
    m.box(enamel,[x,1.139,z],[1.214,2.012,.837]);
    m.box(navy,[x,1.15,z+.433],[1.147,1.919,.064]);
    m.box(rim,[x-.105,1.436,z+.478],[.893,1.19,.041]);
    m.sign(product,[x-.105,1.436,z+.501],[.847,1.13],0,true);
    for(let i=0;i<=4;i++){
      m.box(inox,[x-.105,.869+i*.2825,z+.515],[.87,.022,.063],2);
      m.box(warm,[x-.105,.886+i*.2825,z+.519],[.854,.008,.019],0);
    }
    m.box(black,[x+.442,1.43,z+.491],[.182,.56,.072]);
    m.box(warm,[x+.441,1.572,z+.528],[.115,.068,.012],0);
    for(let i=0;i<3;i++) for(let j=0;j<4;j++)
      m.box(inox,[x+.402+i*.04,1.466-j*.04,z+.531],[.031,.028,.021],2);
    m.box(black,[x-.06,.535,z+.487],[.848,.286,.07]);
    m.box(rim,[x-.06,.551,z+.512],[.745,.162,.025],2);
    m.box(inox,[x-.06,.611,z+.536],[.734,.028,.038],2);
    for(let i=0;i<6;i++)m.box(black,[x+.607,.265+i*.027,z],[.011,.012,.56],2);
    m.sign(ad,[x+.609,1.24,z],[.781,1.387],Math.PI/2);
    m.sign(ad,[x,1.18,z-.423],[.985,1.75],Math.PI);
    m.box(warm,[x,2.088,z+.458],[1.087,.034,.021],0);
  }
  for(let z=32.5;z>=-61;z-=7) for(const side of [-1,1]){
    const px=.9*side;
    contact(px,z,1.28,1.12);
    m.box(rim,[px,.062,z],[.51,.106,.514]);
    m.box(inox,[px,.675,z],[.51,.038,.504]);
    for(const y of [.15,.592])for(const dx of [-.165,.165])m.box(inox,[px+dx,y,z+.244],[.032,.031,.014],2);
    for(const dx of [-.146,.146])m.box(enamel,[px+dx,1.599,z+.195],[.018,1.654,.019],2);
    m.box(navy,[px+side*.28,4.064,z],[.191,.287,.312]);
    for(let j=0;j<6;j++)m.box(black,[px+side*.381,3.97+j*.039,z],[.03,.017,.252],2);
    const lateral=side*2.35;
    m.box(rim,[lateral,5.15,z],[3.14,.075,.066]);
    m.beam(inox,[px,4.53,z],[lateral,5.15,z],.057);
    for(const dy of [0,.16])m.box(inox,[side*3.86,5.64+dy,z],[.077,.064,7]);
    m.box(rim,[side*3.86,5.857,z],[.105,.58,.091]);
  }
  const slip=random(764);
  for(let j=0;j<131;j++){
    const x=slip()*6.45-3.22,z=slip()*95-61;
    if(Math.abs(x)<1.55 && z < -20)continue;
    const w=.009+slip()**6*.056;
    m.box(j%4===0?enamel:rim,[x,.003,z],[w,.002,w*.54],2,[0,slip()*3,0]);
  }
}

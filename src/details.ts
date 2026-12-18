import {occupiedByOther} from './clearance';
import {currentLine} from './line';
import * as T from 'three';
import { Model, canvasTexture, paint, random } from './model';

const iron = paint(0x51565a, .54, .46);
const brushed = paint(0x9a9990, .49, .35);
const pale = paint(0xe4ddcf, .58, .23);
const red = paint(0xae2e32);
const enamel = paint(0x252f39);
const rubber = paint(0x272823);
const bronze = paint(0x78624a, .53, .4);
const ceramic = paint(0xdfd5b9);
const gold = paint(0xf4b83a);
const light = new T.MeshStandardMaterial({color: 0xfff7d8, emissive: 0xfff6de, emissiveIntensity: 8});
const pi = Math.PI;

function namePanel() {
  return canvasTexture(1024, 256, ctx => {
    ctx.fillStyle = '#f5f3e8';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#b72336';
    ctx.fillRect(0, 148, 1024, 23);
    ctx.fillRect(40, 35, 112, 79);
    ctx.fillStyle = '#fffefa';
    ctx.font = 'bold 43px Arial';
    ctx.fillText('B09', 54, 90);
    ctx.fillStyle = '#17222d';
    ctx.font = 'bold 96px Arial';
    ctx.fillText('Manggarai', 193, 107);
    ctx.fillStyle = '#253646';
    ctx.font = 'bold 21px Arial';
    ctx.textAlign = 'right';
    ctx.fillText('JAKARTA',985,62);
    ctx.font = '19px Arial';
    ctx.fillText('SELATAN',985,89);
    ctx.textAlign='left';
    ctx.font = 'bold 37px Arial';
    ctx.fillText('Cikini', 42, 226);
    ctx.textAlign = 'right';
    ctx.fillText('Tebet', 980, 226);
    ctx.fillStyle = '#b72336';
    ctx.beginPath();
    ctx.moveTo(948, 135);
    ctx.lineTo(1008, 159);
    ctx.lineTo(948, 181);
    ctx.fill();
  });
}

function lineMap() {
  return canvasTexture(640, 800, ctx => {
    ctx.fillStyle = '#eff0e9';
    ctx.fillRect(0, 0, 640, 800);
    ctx.fillStyle = '#122835';
    ctx.fillRect(0, 0, 640, 86);
    ctx.fillRect(0, 708, 640, 92);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px Arial';
    ctx.fillText('Peta perjalanan', 32, 56);
    ctx.font = '22px Arial';
    ctx.fillText('Commuter Line  /  Jabodetabek', 32, 763);
    const stops = [
      'Jakarta Kota', 'Jayakarta', 'Mangga Besar', 'Sawah Besar', 'Juanda', 'Gondangdia', 'Cikini',
      'Manggarai', 'Tebet', 'Cawang', 'Duren Kalibata', 'Pasar Minggu Baru', 'Pasar Minggu'
    ];
    ctx.fillStyle = '#bd2c34';
    ctx.fillRect(134, 115, 11, 570);
    ctx.fillStyle = '#2f76b5';
    ctx.fillRect(24, 440, 523, 8);
    ctx.fillRect(537, 285, 10, 160);
    ctx.fillStyle = '#347871';
    ctx.fillRect(499, 122, 8, 321);
    stops.forEach((name, i) => {
      const y = 136 + i * 44;
      ctx.fillStyle = i === 7 ? '#f8b446' : '#242d33';
      ctx.beginPath();
      ctx.arc(139, y, i === 7 ? 17 : 9, 0, pi * 2);
      ctx.fill();
      ctx.fillStyle = '#f9faef';
      ctx.fillRect(169, y-18, 262, 36);
      ctx.fillStyle = '#17252b';
      ctx.font = i === 7 ? 'bold 29px Arial' : '24px Arial';
      ctx.fillText(name, 179, y + 9);
    });
    ctx.fillStyle = '#334856';
    ctx.font = 'bold 20px Arial';
    ctx.fillText('Bandara', 453, 118);
    ctx.fillText('Cikarang', 515, 275);
    ctx.fillText('Bogor', 106, 700);
    ctx.fillStyle = '#b12736';ctx.fillRect(480,488,126,45);
    ctx.textAlign='center';ctx.fillStyle='#ffffff';ctx.font='bold 22px Arial';
    ctx.fillText('B09',543,518);
    ctx.fillStyle='#263340';ctx.font='bold 17px Arial';ctx.fillText('ANDA DI SINI',543,563);
    ctx.fillStyle='#ffa535';ctx.fillRect(92,439,30,8);
    ctx.fillStyle='#213545';ctx.font='bold 15px Arial';
    for(const [i,n] of [1,2,3,4,5,7,8,9,10,11,12,13,14].entries())ctx.fillText('B'+String(n).padStart(2,'0'),74,141+i*44);
  });
}

function departureBoard() {
  return canvasTexture(1200, 256, ctx => {
    ctx.fillStyle = '#111a19';
    ctx.fillRect(0, 0, 1200, 256);
    ctx.fillStyle = '#f0f1ed';
    ctx.font = 'bold 31px Arial';
    ctx.fillText('Jalur', 40, 46);
    ctx.fillText('Tujuan akhir', 195, 46);
    ctx.fillText('Keberangkatan', 637, 46);
    for (const [i, target] of ['BOGOR', 'NAMBO'].entries()) {
      ctx.fillStyle = '#ffc859';
      ctx.font = 'bold 69px monospace';
      ctx.fillText(String(12 - i), 42, 130 + i * 89);
      ctx.fillText(target, 190, 130 + i * 89);
      ctx.fillText(i === 0 ? '17.24' : '17.33', 651, 130 + i * 89);
      ctx.fillStyle = '#9bf898';
      ctx.font = 'bold 40px monospace';
      ctx.fillText(i === 0 ? '8 KERETA' : '12 KERETA', 928, 124 + i * 89);
    }
    ctx.fillStyle = '#0d1c2548';
    for (let y = 54; y < 256; y += 5) ctx.fillRect(0, y, 1200, 1);
  });
}

export function platformDetails(m: Model) {
  const map = lineMap(), name = namePanel(), boards = departureBoard();
  const tape = canvasTexture(512, 80, ctx => {
    ctx.fillStyle = '#f3ead8';
    ctx.fillRect(0, 0, 512, 80);
    ctx.strokeStyle = '#c82c29';
    ctx.lineWidth = 27;
    for (let x = -60; x < 550; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 80);
      ctx.lineTo(x + 58, 0);
      ctx.stroke();
    }
  });
  for (let z = 32.5; z >= -61; z -= 7) {
    for (const side of [-1, 1]) {
      const px = side * (Math.abs(z+26.4)<5||Math.abs(z+47.8)<5?1.67:.9);
      for (const y of [.72, 2.54, 3.12, 4.17, 5.76]) {
        m.box(iron, [px, y, z], [.375, .046, .375]);
      }
      for (const dx of [-.127, .127]) {
        m.box(brushed, [px + dx, 2.42, z + .17], [.021, 3.35, .016]);
        for (const y of [.82, 2.47, 3.19]) m.box(iron, [px + dx, y, z + .187], [.032, .032, .016], 0);
      }
      m.box(pale, [px, 2.81, z], [.352, .49, .352]);
      m.sign(tape, [px, 2.985, z + .178], [.355, .115]);
      m.sign(tape, [px, 2.985, z - .178], [.355, .115], pi);
      const lx = side * 2.91;
      for (const dz of [0, -3.5]) {
        const lampZ = z + dz + 1.78;
        for (const end of [-1, 1]) {
          m.box(iron, [lx, 5.27, lampZ + end * 1.29], [.027, 1.57, .027], 0);
          m.box(brushed, [lx, 4.48, lampZ + end * 1.45], [.25, .13, .071]);
          m.box(light, [lx + end * .055, 4.456, lampZ], [.046, .05, 2.86], 0);
        }
        m.box(pale, [lx, 4.545, lampZ], [.234, .09, 2.93], 2);
      }
      m.box(brushed, [px + side*.186, 1.73, z], [.032, 2.0, .036], 0);
      m.box(iron, [px + side*.189, 1.18, z], [.051, .24, .11]);
      m.beam(iron, [px, 5.71, z], [px, 4.29, z-2.1], .065, .075);
    }
  }
  for (const side of [-1, 1]) {
    for (const dx of [-.18, .18]) {
      m.box(iron, [side * 1.69 + dx, 4.8, -11.3], [.039, .115, 96]);
    }
    for (let z = -59; z < 36; z += .38) m.box(brushed, [side * 1.69, 4.76, z], [.38, .038, .04], 2);
    for (const dx of [-.105, 0, .108]) m.box(rubber, [side * 1.69 + dx, 4.84, -11.3], [.056, .071, 96], 0);
    for (let z = -58; z < 36; z += 3.5) {
      m.box(iron, [side*1.69, 5.52, z], [.032, 1.35, .034]);
      m.box(iron, [side*1.69, 4.73, z], [.49, .024, .058]);
    }
  }
  for (const z of [18.5, -9.5, -37.5]) {
    m.box(iron, [0, 2.92, z+.21], [2.34, .65, .104]);
    m.sign(name, [0, 2.92, z+.267], [2.29, .58],0,true);
    m.sign(name, [0, 2.92, z-.267], [2.29, .58], pi,true);
    m.box(iron, [0, 2.92, z-.21], [2.34, .65, .104]);
    m.box(brushed, [.08, 1.62, z], [1.25, 1.55, .152]);
    m.sign(map, [.08, 1.62, z+.08], [1.175, 1.46]);
    m.sign(map, [.08, 1.62, z-.08], [1.175, 1.46], pi);
    m.box(iron, [0, .81, z], [1.64, .086, .18]);
    m.box(iron, [0, 2.425, z], [1.64, .086, .18]);
    m.box(red, [.898, 1.42, z+.239], [.222, .294, .137]);
    m.box(pale, [.898, 1.43, z+.31], [.156, .197, .016]);
    m.box(red, [.898, 1.43, z+.333], [.086, .086, .035]);
    for (const dx of [-.132, .132]) {
      m.box(rubber, [.9 + dx, 1.76, z+.184], [.017, 1.5, .021], 0);
    }
  }
  const label = canvasTexture(256, 512, ctx => {
    ctx.fillStyle = '#f7ecda';
    ctx.fillRect(0,0,256,512);
    ctx.fillStyle = '#ad2830';
    ctx.fillRect(7,7,242,177);
    ctx.fillStyle = '#fef8e4';
    ctx.font = 'bold 52px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('ANTRE',128,80);
    ctx.fillText('DI SINI',128,146);
    ctx.fillStyle = '#413936';
    ctx.beginPath();
    ctx.moveTo(130,225);
    ctx.lineTo(216,363);
    ctx.lineTo(158,363);
    ctx.lineTo(158,465);
    ctx.lineTo(96,465);
    ctx.lineTo(96,363);
    ctx.lineTo(44,363);
    ctx.fill();
  });
  const sticker = new T.MeshStandardMaterial({map:label, roughness:.8});
  for (let z=-80; z<60; z+=4.8) {
    for (const side of [-1,1]) {
      const decal = new T.Mesh(new T.PlaneGeometry(.22,.44), sticker);
      decal.position.set(side*2.73, .032, z-.34);
      decal.rotation.set(-pi/2, 0, -side*pi/2);
      decal.receiveShadow = true;
      m.root.add(decal);
    }
  }
  for (const z of [5.66, -31.3, -53.5]) {
    m.box(enamel, [2.37, 3.18, z], [3.02, .7, .162]);
    m.sign(boards, [2.37, 3.18, z+.086], [2.93, .62], 0, true);
    m.sign(boards, [2.37, 3.18, z-.086], [2.93, .62], pi, true);
    for (const x of [1.31, 3.42]) m.box(iron, [x, 4.7, z], [.05, 2.43, .053]);
  }
  const warning = canvasTexture(768, 112, ctx => {
    ctx.fillStyle = '#f2bf38';
    ctx.fillRect(0, 0, 768, 112);
    ctx.fillStyle = '#202520';
    ctx.font = 'bold 51px Arial';
    ctx.fillText('Hati-hati celah peron', 62, 72);
  });
  for (const z of [-6, -41]) {
    m.box(gold, [1.95, 2.92, z - .6], [2.4, .34, .077]);
    m.sign(warning, [1.95, 2.92, z-.558], [2.33, .32]);
    for (const x of [1.04, 2.86]) m.box(iron, [x, 3.82, z-.6], [.03, 1.5, .03]);
  }
}

export function catenary(m: Model, z: number, left: number, right: number, nextLeft=left, nextRight=right,deck=[left,right]) {
  const line = currentLine();
  const clearPost = (x: number) => !occupiedByOther(line, z, x, 1.45, 1.45, -1.2, 7.6);
  let L = left, R = right;
  if (!clearPost(L)) {
    const shifted = [1.8, 3.6, 5.4].map(d => left - d).find(clearPost);
    if (shifted === undefined) return;
    L = shifted;
  }
  if (!clearPost(R)) {
    const shifted = [1.8, 3.6, 5.4].map(d => right + d).find(clearPost);
    if (shifted === undefined) return;
    R = shifted;
  }
  const center = (L + R) / 2;
  const width = R - L;
  if (occupiedByOther(line, z, center, width / 2, .7, 6.8, 8)) return;
  for (const x of [L, R]) {
    const side = x === L ? 1 : -1;
    // Anchor even displaced portals back into the actual slab, below the ballast.
    const anchor=side===1?deck[0]+.65:deck[1]-.65;
    if((anchor-x)*side>.35){
      m.box(brushed,[(anchor+x)/2,-1.44,z],[Math.abs(anchor-x)+.78,.55,1.12],2);
      m.box(brushed,[x,-.94,z],[.72,.72,.79],2);
      m.beam(iron,[anchor,-1.92,z],[x,-1.54,z],.25);
    }
    m.box(iron, [x, 3.09, z], [.233, 8.97, .247]);
    m.box(brushed, [x, -.35, z], [.42, 1.42, .47]);
    m.beam(iron, [x, 5.56, z], [x + side*1.8, 7.18, z], .105);
    m.box(iron, [x, 5.24, z], [.73, .09, .091]);
    m.box(bronze, [x + side*1.2, 6.21, z], [2.55, .052, .052]);
    m.beam(iron, [x, 5.25, z], [x + side*1.43, 6.19, z], .044);
    for (let j = 0; j < 7; j++) m.box(ceramic, [x+side*(.33+j*.053), 6.21, z], [.032, .136, .137], 0);
    for (const y of [4.02, 4.23, 4.72]) {
      m.box(iron, [x, y, z], [.194, .24, .37]);
      const end=x===L?nextLeft+(L-left):nextRight+(R-right);
      m.beam(rubber, [x, y, z], [(x+end)/2, y-.266, z+9], .024, .024, 0);
      m.beam(rubber, [(x+end)/2, y-.266, z+9], [end, y, z+18], .024, .024, 0);
    }
  }
  for (const y of [7.18, 7.69]) m.box(iron, [center, y, z], [width+.28, .103, .141]);
  const cells = Math.ceil(width / .84);
  for (let i=0; i<cells; i++) {
    const start = L + i*width/cells;
    m.beam(brushed, [start, i%2 ? 7.18 : 7.69, z], [start+width/cells, i%2 ? 7.69 : 7.18, z], .051, .054);
  }
}

function foliageMap() {
  return canvasTexture(512, 512, ctx => {
    const scatter = random(122);
    for (let i=0; i<5800; i++) {
      const angle = scatter()*Math.PI*2;
      const radius = Math.sqrt(scatter()) * (204 + Math.sin(7*angle)*18 + Math.cos(11*angle)*15);
      const shade = Math.floor(109+scatter()*146);
      ctx.fillStyle = 'rgb('+shade+','+shade+','+shade+')';
      ctx.beginPath();
      ctx.ellipse(256+radius*Math.cos(angle), 256+radius*Math.sin(angle), 4+scatter()*9, 3+scatter()*6, angle, 0, Math.PI*2);
      ctx.fill();
    }
  });
}

const leaves = foliageMap();
export const foliage = [0x526143, 0x78854b, 0x445235, 0x8a985f, 0x617548].map(color =>
    new T.MeshStandardMaterial({color, map:leaves, alphaTest:.45, side:T.DoubleSide}));

export function trackside(m: Model) {
  const roll = random(358);
  for (let i = 0; i < 32; i++) {
    const z = -106 + i*5.5;
    if (i%3!==1) {
      const treeX = 31.85+roll()*2;
      const treeTop = -6.798 + roll()*1.56;
      m.box(bronze, [treeX, treeTop-4.2, z], [.27, 7.6, .29], 0);
      for (let j = 0; j < 10; j++) {
        const leaves=foliage[Math.floor(roll()*foliage.length)];
        const at:[number,number,number]=[treeX+roll()*3-1.5, treeTop-1.3+roll()*2, z+roll()*4-2];
        const yaw=roll()*Math.PI,tilt=roll()*.98-.49;
        m.plane(leaves,at,[2.7+roll()*2,2.3+roll()*1.8],[tilt,yaw,0]);
      }
    }
  }
}

import * as T from 'three';
import { canvasTexture, Model, paint, random } from './model';
import { skyDome, solarPower, sunDir } from './optics';
import { weatherSurface, type Environment } from './surfaces';
import { waysideLamp } from './night';
import { catenary, platformDetails, trackside } from './details';
import { addNeighborhood } from './surroundings';
import { series205 } from './series205';
import { neighborhood } from './urban';
import { amenities } from './amenities';
import { track, joint, secondX, trackMaterial } from './track';
import {northPlatform} from './platforms';
import { trainX } from './driving';

const colors = {
  concrete: paint(0x77746b),
  darkConcrete: paint(0x575851),
  tile: paint(0x939397, .68),
  tileTrim: paint(0x796f60),
  coping: paint(0xb4aa95),
  yellow: paint(0xb18b33, .83),
  studs: paint(0xcc9f33, .76),
  white: paint(0xc2beb3),
  post: paint(0x777c70, .64, .22),
  steel: paint(0x4c524b, .65, .24),
  stainless: paint(0x9b9c8d, .52, .38),
  dark: paint(0x242b2b),
  roof: paint(0xaba99d, .79, .08),
  lamp: new T.MeshStandardMaterial({ color: 0xf4e3ae, emissive: 0xffdca2, emissiveIntensity: 5.2 }),
  ochre: paint(0xa99c6b),
  seat: paint(0x464e46),
};

type Obstacle = { x: number; z: number; halfWidth: number; halfLength: number };
const obstacles: Obstacle[] = [];
const preventWalkingThrough = (x: number, z: number, width: number, length: number) =>
  obstacles.push({ x, z, halfWidth: width / 2, halfLength: length / 2 });

const platform = { left: -3.86, right: 3.86, near: 64, far: -166 };
const stairwell = { x: .05, width: 2.74, length: 9, centers: [-26.4, -47.8] };

export function canWalk(x: number, z: number) {
  const radius = .29;
  return x >= platform.left + radius && x <= platform.right - radius &&
    z >= platform.far + radius && z <= platform.near - radius &&
    obstacles.every((item) => Math.abs(item.x - x) >= item.halfWidth + radius || Math.abs(item.z - z) >= item.halfLength + radius);
}

function tileDeck(model: Model, x: number) {
  const width = platform.right - platform.left;
  const length = platform.near - platform.far + 2;
  const zMid = (platform.near + platform.far) / 2;
  const tiles = colors.tile;
  function floorPiece(left: number, right: number, far: number, near: number) {
    const w = right - left;
    const l = near - far;
    const px = x + (right + left) / 2;
    const pz = (near + far) / 2;
    const geometry = new T.PlaneGeometry(w, l);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (left + uv.getX(i) * w) / 4.8, (uv.getY(i) * l - near) / 4.8);
    const floor = new T.Mesh(geometry, tiles);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(px, 0, pz);
    floor.receiveShadow = true;
    model.root.add(floor);
    model.box(colors.concrete, [px, -.47, pz], [w, .86, l]);
  }
  const farEnd = zMid - length / 2;
  const nearEnd = zMid + length / 2;
  if (x === 0) {
    const left = stairwell.x - stairwell.width / 2;
    const right = stairwell.x + stairwell.width / 2;
    floorPiece(platform.left, left, farEnd, nearEnd);
    floorPiece(right, platform.right, farEnd, nearEnd);
    let endOfFloor = farEnd;
    for (const z of [...stairwell.centers].sort((a, b) => a - b)) {
      floorPiece(left, right, endOfFloor, z - stairwell.length / 2);
      endOfFloor = z + stairwell.length / 2;
    }
    floorPiece(left, right, endOfFloor, nearEnd);
  } else {
    floorPiece(platform.left, platform.right, farEnd, nearEnd);
  }
  for (const side of [-1, 1]) {
    const edge = x + side * (width / 2 - .11);
    const tactile = edge - side * .32;
    model.box(colors.coping, [edge, .013, zMid], [.22, .067, length], 2);
    model.box(colors.yellow, [tactile, .017, zMid], [.31, .035, length], 2);
    model.box(colors.white, [tactile - side * .26, .012, zMid], [.035, .023, length], 2);
    for (let z = platform.far; z < platform.near; z += .48) {
      model.box(colors.tileTrim, [tactile, .035, z+.059], [.313,.005,.009], 2);
    }
    for (let z = platform.far; z < platform.near; z += .12) {
      for (const offset of [-.093, 0, .093]) {
        model.box(colors.studs, [tactile + offset, .038, z], [.042, .013, .045], 2);
      }
    }
    for (let z = -80; z <= 59; z += 3.7) {
      model.box(colors.white, [tactile - side * .43, .018, z], [.49, .012, .06], 2);
      model.box(colors.white, [tactile - side * .65, .017, z + .19], [.055, .013, .36], 2);
      model.box(colors.white, [tactile - side * .21, .017, z + .19], [.055, .013, .36], 2);
    }
  }
  for (const z of [platform.far, platform.near]) {
    for (let dx = -3.5; dx <= 3.5; dx += .5) model.box(colors.stainless, [x + dx, .62, z], [.042, 1.22, .056]);
    for (const y of [.12, .66, 1.21]) model.box(colors.stainless, [x, y, z], [7.1, .052, .07]);
  }
}


const skylight = new T.MeshStandardMaterial({ color:0xb7c7c8,emissive:0x978f7a,roughness:.42 });
function canopy(model: Model, x: number, main: boolean) {
  const minZ = -162;
  const maxZ = 62;
  const halfSpan = 4.66;
  const eave = 6.0;
  const ridge = 7.38;
  const roofLength = Math.hypot(halfSpan, ridge - eave);
  for (const side of [-1, 1]) {
    const tilt = -side * Math.atan2(ridge - eave, halfSpan);
    const inset=main ? 0.86:.54;
    const height=(off:number)=>ridge-(ridge-eave)*off/halfSpan;
    const center=(halfSpan+inset)/2;
    model.box(colors.roof,[x+side*center,height(center),(minZ+maxZ)/2],[roofLength*(1-inset/halfSpan),.17,maxZ-minZ+2],3,[0,0,tilt]);
    model.box(skylight,[x+side*inset/2,height(inset/2),(minZ+maxZ)/2],[roofLength*inset/halfSpan+.05,.094,maxZ-minZ+2],2,[0,0,tilt]);
    for(let z=minZ;z<maxZ;z+=1.75)model.box(colors.steel,[x+side*inset/2,height(inset/2)-.078,z],[inset+.09,.107,.064],2,[0,0,tilt]);
    model.box(colors.steel, [x + side * halfSpan, eave - .06, (minZ + maxZ) / 2], [.18, .28, maxZ - minZ + 2]);
  }
  for (const offset of [-3.8, -2.55, -1.27, 0, 1.27, 2.55, 3.8]) {
    const height = ridge - Math.abs(offset) / halfSpan * (ridge - eave) - .2;
    model.box(colors.steel, [x + offset, height, (minZ + maxZ) / 2], [.15, .16, maxZ - minZ + 2]);
  }
  for (let z = maxZ - 4.5; z >= minZ; z -= 7) {
    for (const side of [-1, 1]) {
      const px = x + side * .9;
      model.box(colors.darkConcrete, [px, .35, z], [.48, .7, .48]);
      model.box(colors.post, [px, 3.15, z], [.32, 6.25, .32]);
      model.beam(colors.post, [px, 4.2, z], [x + side * 3.73, 6.16, z], .15, .18);
      model.beam(colors.post, [x + side * halfSpan, eave, z], [x, ridge, z], .17, .18);
      if (!main) model.box(colors.lamp, [x + side * 2.45, 4.54, z - 1.65], [.12, .06, 2.71], 0);
      for (let i = 0; i < 4; i++) {
        const offset = i * halfSpan / 4;
        const step = halfSpan / 4;
        model.beam(colors.steel, [x + side * offset, 5.97, z], [x + side * (offset + step), ridge - (offset + step) * (ridge - eave) / halfSpan, z], .085, .11);
      }
      if (main) preventWalkingThrough(px, z, .48, .48);
    }
    model.box(colors.post, [x, 5.98, z], [9.08, .22, .17]);
  }
}

function overheadSign(first: number, second: number, destination: string) {
  return canvasTexture(1280, 254, (ctx) => {
    ctx.fillStyle = '#182734';
    ctx.fillRect(0, 0, 1280, 254);
    ctx.fillStyle = '#f2c94f';
    ctx.fillRect(0, 245, 1280, 9);
    ctx.font = 'bold 89px sans-serif';
    ctx.fillText(String(first), 45, 110);
    ctx.textAlign = 'right';
    ctx.fillText(String(second), 1235, 110);
    ctx.font = '27px sans-serif';
    ctx.fillText('Peron', 1229, 156);
    ctx.textAlign = 'left';
    ctx.fillText('Peron', 51, 156);
    ctx.fillStyle = '#a32834';
    ctx.fillRect(210, 40, 61, 61);
    ctx.fillStyle = '#fff2d6';
    ctx.font = 'bold 43px sans-serif';
    ctx.fillText('B', 225, 86);
    ctx.font = 'bold 55px sans-serif';
    ctx.fillText(destination, 292, 92);
    ctx.fillStyle = '#decb9c';
    ctx.font = '30px sans-serif';
    ctx.fillText('Commuter Line Bogor', 295, 146);
    ctx.fillStyle = '#a7a199';
    ctx.fillRect(190, 25, 2, 170);
    ctx.fillRect(1090, 25, 2, 170);
  });
}

function addSigns(model: Model, x: number, first: number, destination: string) {
  const direction = overheadSign(first, first + 1, destination);
  const reverse = overheadSign(first + 1, first, destination);
  for (const z of [12.5, -23, -53]) {
    const signX = x + (first === 11 ? 2.13 : 0);
    const span = first === 11 ? 3.38 : 5.2;
    model.box(colors.dark, [signX, 3.67, z], [span, span / 5, .15]);
    for (const side of [-1, 1]) model.box(colors.steel, [signX + side * span * .36, 4.99, z], [.055, 2.05, .055]);
    model.sign(direction, [signX, 3.67, z + .082], [span, span / 5]);
    model.sign(reverse, [signX, 3.67, z - .082], [span, span / 5], Math.PI);
  }
  const station = canvasTexture(1024, 256, (ctx) => {
    ctx.fillStyle = '#ede6d2';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.fillStyle = '#9b2931';
    ctx.fillRect(0, 0, 1024, 18);
    ctx.fillRect(48, 57, 69, 66);
    ctx.fillStyle = '#fff6e3';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('B', 65, 107);
    ctx.fillStyle = '#17232b';
    ctx.font = 'bold 90px sans-serif';
    ctx.fillText('Manggarai', 142, 138);
    ctx.font = '29px sans-serif';
    ctx.fillText('Cikini', 56, 211);
    ctx.textAlign = 'right';
    ctx.fillText('Tebet', 968, 211);
    ctx.fillStyle = '#a9303a';
    ctx.fillRect(163, 193, 698, 7);
  });
  for (const z of [28, -42]) {
    const px = x - 1.33;
    model.sign(station, [px, 2.14, z + .075], [2.67, .67]);
    model.sign(station, [px, 2.14, z - .075], [2.67, .67], Math.PI);
    model.box(colors.stainless, [px, 2.14, z], [2.73, .724, .12]);
    for (const side of [-1, 1]) {
      model.box(colors.post, [px + side * .98, .93, z], [.12, 1.88, .13]);
      if (first === 11) preventWalkingThrough(px + side * .98, z, .12, .13);
    }
  }
}

function stairs(model: Model, z: number) {
  const { x, width, length } = stairwell;
  model.box(colors.darkConcrete, [x, -2.94, z - 3.99], [width, .18, 1.02]);
  for (let step = 0; step < 18; step++) {
    const y = -.152 * (step + 1);
    const zz = z + length / 2 - .444 * (step + .5);
    model.box(colors.tileTrim, [x, y - .095, zz], [width, .19, .444]);
    model.box(colors.coping, [x, y + .004, zz + .17], [width - .18, .021, .055]);
  }
  for (const side of [-1, 1]) {
    const railX = x + side * width / 2;
    model.box(colors.concrete, [railX, -1.16, z], [.24, 3.89, length]);
    model.box(colors.stainless, [railX, .94, z], [.12, .075, length + .18]);
    for (let rz = -4.5; rz <= 4.5; rz += .75) model.box(colors.stainless, [railX, .77, z + rz], [.047, .35, .047]);
  }
  model.box(colors.post, [x, .51, z - length / 2], [width, .10, .075]);
  model.box(colors.stainless, [x, .95, z - length / 2], [width, .075, .075]);
  preventWalkingThrough(x, z, width + .22, length + .13);
}

function addClock(model: Model) {
  const distance = -4.15;
  const texture = canvasTexture(384, 384, (ctx) => {
    ctx.beginPath();
    ctx.arc(192, 192, 187, 0, Math.PI * 2);
    ctx.fillStyle = '#273233';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(192, 192, 172, 0, Math.PI * 2);
    ctx.fillStyle = '#e7ddbe';
    ctx.fill();
    ctx.translate(192, 192);
    ctx.strokeStyle = '#273233';
    for (let mark = 0; mark < 60; mark++) {
      ctx.lineWidth = mark % 5 ? 2 : 5;
      ctx.beginPath();
      ctx.moveTo(0, -164);
      ctx.lineTo(0, mark % 5 ? -154 : -144);
      ctx.stroke();
      ctx.rotate(Math.PI / 30);
    }
    for (const [innerX, innerY, length] of [[28, -115, 5], [68, 60, 8], [-97, 21, 2]]) {
      ctx.lineWidth = length;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(innerX, innerY);
      ctx.stroke();
    }
  });
  for (const yaw of [0, Math.PI]) {
    const face = new T.Mesh(new T.CircleGeometry(.42, 40), new T.MeshStandardMaterial({ map: texture, roughness: .8 }));
    face.rotation.y = yaw;
    face.position.set(-1.43, 3.14, distance + Math.cos(yaw) * .089);
    model.root.add(face);
  }
  model.box(colors.steel, [-1.15, 3.14, distance], [.56, .13, .11]);
}

function furniture(model: Model) {
  for (const z of [6.19, -13.02, -39.62, -71]) {
    const x = -.12;
    model.box(colors.steel, [x, .365, z], [2.18, .092, .11]);
    for (const offset of [-.74, 0, .74]) {
      for (let j=0; j<9; j++) {
        model.box(colors.stainless,[x+offset,.47,z-.225+j*.058],[.712,.047,.051],2);
        model.box(colors.stainless,[x+offset,.54+j*.052,z-.232-j*.009],[.712,.044,.049],2);
      }
      for(const dx of [-.32,.32]){
        model.box(colors.steel,[x+offset+dx,.423,z],[.05,.044,.572]);
        model.beam(colors.steel,[x+offset+dx,.39,z-.165],[x+offset+dx,.957,z-.342],.046);
      }
    }
    for (const side of [-1, 1]) {
      model.box(colors.stainless, [x + side * .91, .22, z], [.09, .45, .5]);
      model.box(colors.stainless, [x + side * 1.08, .68, z], [.06, .055, .5]);
    }
    for (const offset of [-.36,.36]) {
      model.box(colors.stainless, [x + offset, .68, z], [.057, .04, .5]);
      model.box(colors.steel, [x+offset,.55,z+.18],[.035,.25,.055]);
    }
    preventWalkingThrough(x, z, 2.25, .61);
  }
  for (const z of [28, 42, 56, -66, -79]) {
    model.box(colors.post, [.2, 2.1, z], [.145, 4.2, .145]);
    model.box(colors.dark, [.2, 4.18, z], [1.42, .16, .23]);
    model.box(colors.lamp, [.2, 4.088, z], [1.32, .038, .17], 0);
    preventWalkingThrough(.2, z, .145, .145);
  }
}

export function createStation(lowPower: boolean, environment: Environment) {
  obstacles.length = 0;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(new T.Color(.65, .556, .46), .0076);
  scene.add(skyDome(environment.panorama));
  scene.environment = environment.panorama;
  scene.environmentIntensity = .16;
  const hemi=new T.HemisphereLight(0xd7e5ff,0xbe9572,.91);
  scene.add(hemi);
  const sun = new T.DirectionalLight(solarPower, 1);
  sun.target.position.set(0, 0, -5);
  sun.position.copy(sunDir).multiplyScalar(130).add(sun.target.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lowPower ? 2048 : 4096, lowPower ? 1024 : 2048);
  sun.shadow.bias = -.000035;
  sun.shadow.normalBias = .013;
  sun.shadow.radius = 1.58;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 24, bottom: -22, near: 2, far: 235 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  colors.tile.map = environment.concrete;
  colors.tile.normalMap = environment.concreteNormal;
  colors.tile.normalScale.setScalar(.57);
  colors.roof.map = environment.metal;
  colors.roof.normalMap = environment.metalNormal;
  trackMaterial(environment);
  weatherSurface(colors.tile, environment.aggregate, true);
  for (const part of [colors.concrete, colors.steel, colors.post, colors.stainless, colors.coping,colors.yellow,colors.studs,colors.darkConcrete]) {
    weatherSurface(part, environment.aggregate);
  }

  const model = new Model();
  model.box(colors.darkConcrete, [-6.5, -4.2, -14], [37.5, 2.2, 260]);
  for (const center of [0, -16.7]) {
    tileDeck(model, center);
    canopy(model, center, center === 0);
  }
  for (const x of [-22.25,-11.15,-5.55,trainX,secondX]) track(model,x,-244,joint);
  // Continuous upper deck below the tracks, including both approaches.
  model.box(colors.concrete,[-3.95,-1.76,-64],[42.81,1.31,360],2);
  for(const x of [-20,-8,5,14])model.box(colors.darkConcrete,[x,-2.74,-64],[1.34,1.67,360],2);
  for(let z=-233;z<112;z+=18)for(const x of [-18,-3,11]){
    model.box(colors.concrete,[x,-7.35,z],[1.97,10.6,2.17]);
    model.box(colors.concrete,[x,-3.28,z],[13.55,1.46,2.41]);
  }
  for (let z = -244; z < joint; z += 18) {
    waysideLamp(model,z+9,z+9);
    catenary(model, z, -25.25, secondX+7.35);
  }
  for (const x of [-25.22, secondX+7.35]) {
    model.box(colors.concrete, [x, -.44, -64], [.24, 1.46, 360]);
    for(const y of [.34,.71])model.box(colors.post, [x, y, -64], [.063,.054,360]);
    for(let z=-244;z<joint;z+=3)model.box(colors.post,[x,.41,z],[.07,.72,.078]);
  }
  addSigns(model, 0, 11, 'Depok · Bogor · Nambo');
  addSigns(model, -16.7, 9, 'Jakarta Kota');
  for (const z of stairwell.centers) stairs(model, z);
  furniture(model);
  addClock(model);
  platformDetails(model);
  amenities(model, preventWalkingThrough, environment);
  trackside(model);
  const east=new Model();
  neighborhood(east,environment);
  const row=east.finish();
  row.position.x=5;
  model.root.add(row,northPlatform(lowPower,environment));
  for (const z of [18.5, -9.5, -37.5]) preventWalkingThrough(0, z, 2.13, .52);
  const {train,place,setDoors,reflect} = series205(environment,lowPower);
  scene.add(train);
  addNeighborhood(model, random(187));
  const precinct=model.finish();
  scene.add(precinct);
  return { scene, sun, hemi, train, place, setDoors, reflect, precinct };
}

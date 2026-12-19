import {occupied,reservedWorld} from './clearance';
import {worldMode} from './graphics';
import * as T from 'three';
import { Model, paint } from './model';

type Roll = () => number;

export function addNeighborhood(model: Model, roll: Roll) {
  const walls = [0x7b7163, 0xb09977, 0x8d836c, 0x9d9583, 0xac8c71, 0x686d62].map((color) => paint(color));
  const roofs = [0x8a5c49, 0x9f6653, 0x7c564a, 0x645f58, 0x976b54].map((color) => paint(color));
  const towers = [0x7f8a83, 0x777d80, 0x879193, 0xa29b8c, 0x81928e].map((color) => paint(color));
  const leaf = [0x3f5641, 0x506044, 0x5a6a43, 0x667453].map((color) => paint(color));
  const pavers = paint(0x7f7868);
  const road = paint(0x545650);
  const window = paint(0x515a57, .45);
  const frames = paint(0xaf9c82);
  const trunk = paint(0x6a5a42);
  const louver = paint(0x625d50);
  const skylineGlass = paint(0x50616b, .51, .23);
  const pick = <V,>(items: V[]) => items[Math.floor(roll() * items.length)];

  if (!worldMode) model.box(pavers, [0, -12.25, -40], [420, .8, 420], 2);
  for (const x of [-75, -46, 29, 62]) {
    // The station container is translated down five metres in the scene.
    for (let z=-136; z<79; z+=13) {
      if (!reservedWorld(x,-15.55,z,2.9,6.5,-.1,.1)) model.box(road,[x,-10.55,z],[5.8,.08,13],2);
    }
  }
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      for (let column = 0; column < 22; column++) {
        const x = side * (42 + row * 13 + roll() * 4);
        const z = -158 + column * 10.1 + roll() * 3.4;
        const width = 4 + roll() * 4;
        const depth = 5.9 + roll() * 3;
        const height = 3.25 + roll() * 5.9;
        // Keep Manggarai East heritage building + forecourt roundabout, West modern wing,
        // and the Balai Yasa Manggarai yard completely clear of generic filler houses.
        if (x > -88 && x < 98 && z > -136 && z < 36) continue;
        if (x < 92 && z > 42) continue;
        if(occupied(x,z,width/2+.55,depth/2+.45))continue;
        const top = -10.17 + height;
        const base = -12.8;
        model.box(pick(walls), [x, (top + base) / 2, z], [width, top - base, depth], 0);
        const roof = pick(roofs);
        const rise = width * .29;
        for (const slope of [-1, 1]) {
          const angle = -slope * Math.atan2(rise, width / 2);
          model.box(roof, [x + slope * width / 4, top + rise / 2, z], [Math.hypot(width / 2, rise) + .43, .22, depth + .55], 0, [0, 0, angle]);
        }
        if (row < 3) {
          for (const dx of [-.25, .25]) model.box(window, [x + dx * width, top - 1.18, z + depth / 2 + .019], [width * .24, .92, .04], 0);
          model.box(frames, [x, top - height * .61, z + depth / 2 + .04], [.9, 1.7, .07], 0);
          if (roll() < .53) {
            const treeX = x + side * 3.5;
            const treeZ = z - 3.25;
            model.box(trunk, [treeX, -8.1, treeZ], [.44, 4.08, .46], 0);
            for (let branch = 0; branch < 5; branch++) {
              const canopy = new T.Mesh(new T.IcosahedronGeometry(1, 0), pick(leaf));
              canopy.position.set(treeX + roll() * 2.5 - 1.25, -6 + roll() * 2, treeZ + roll() * 2 - 1);
              canopy.scale.set(1.4 + roll(), 1.45 + roll(), 1.4 + roll());
              model.root.add(canopy);
            }
          }
        }
      }
    }
  }
  for (let i = 0; i < 35; i++) {
    const rawX = (roll() - .51) * 410;
    const x = Math.sign(rawX || 1)*Math.max(55,Math.abs(rawX));
    const z = -145 - roll() * 130;
    const width = 8 + roll() * 18;
    const height = 10 + Math.pow(roll(), 2.4) * 63;
    const depth = 8 + roll() * 14;
    if (Math.abs(x) < 95 && z > -150) continue;
    if(occupied(x,z,width/2+.25,depth/2+.25))continue;
    const body = pick(towers);
    const tBase = -12.8, tTop = -10 + height;
    model.box(body, [x, (tTop + tBase) / 2, z], [width, tTop - tBase, depth], 0);
    model.box(body, [x - width * .12, height - 9, z], [width * .65, 3.9, depth * .77], 0);
    for (let y = -5; y <= height - 12; y += 3.3) model.box(louver, [x, y, z + depth / 2 + .05], [width * .88, .67, .09], 0);
    for (let y = -5; y <= height - 12; y += 3.3) {
      model.box(skylineGlass, [x, y+.96, z + depth/2 + .06], [width * .92, 1.21, .09], 0);
      for (const side of [-1,1]) model.box(skylineGlass,[x+side*(width/2+.033),y+.96,z],[.065,1.2,depth*.86],0);
    }
    for (let dx = -width * .4; dx < width * .45; dx += 2.66) model.box(body, [x + dx, (height - 20) / 2, z + depth / 2 + .09], [.33, height - 3, .12], 0);
  }
}

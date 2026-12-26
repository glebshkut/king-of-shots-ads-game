import * as T from './vendor/three.module.min.js';
import { Model, palette as p, group, spot, ring, softTexture } from './models.js';
import { helmet } from './village.js';

const cloak = 0xe12c18;
const horse = 0xffe5bb;
const hair = 0x432827;

export function rider(scene) {
  const root = group(scene);
  const mount = group(root);
  spot(root, 0, 0, 2.75, 1.38);
  ring(root, 1.113, 0xffef9e, 0.88, 0.042);
  const m = new Model();
  m.lump(horse, -0.07, 0.955, 0, 0.981, 0.447, 0.423);
  m.lump(horse, 0.6, 1.34, 0, 0.324, 0.692, 0.31, 0, -0.42);
  m.lump(horse, 0.924, 1.784, 0, 0.408, 0.322, 0.32, 0, -0.41);
  m.lump(0xdbaf86, 1.204, 1.574, 0, 0.244, 0.217, 0.244, 0, -0.46);
  m.box(hair, 1.075, 1.696, 0, 0.1, 0.458, 0.51, 0, -0.6);
  m.facet(hair, 0.418, 1.481, 0, 0.234, 0.628, 0.265, 0, -0.42);
  m.facet(hair, -1.023, 0.804, 0, 0.212, 0.596, 0.219, 0, -0.396);
  m.box(0x76392b, -0.053, 1.29, 0, 0.78, 0.178, 0.813);
  for (const s of [-1, 1]) {
    m.lump(0x312329, 0.993, 1.842, s * 0.278, 0.051, 0.059, 0.041);
    m.round(horse, 0.865, 2.076, s * 0.158, 0.108, 0.277, 0.046, 4, 0, -0.148);
    m.box(p.timber, 0.592, 1.657, s * 0.286, 0.967, 0.039, 0.042, 0, 0.161);
    m.box(p.flag, -0.084, 1.131, s * 0.402, 0.829, 0.505, 0.052);
    m.box(p.gold, -0.084, 0.917, s * 0.431, 0.819, 0.06, 0.045);
    m.box(p.iron, 0.003, 1.237, s * 0.436, 0.239, 0.508, 0.201, 0, 0.28);
    m.box(p.oak, 0.142, 1.066, s * 0.456, 0.349, 0.192, 0.204);
  }
  m.round(0x2a4865, -0.026, 1.676, 0, 0.36, 0.74, 0.907, 8);
  m.round(p.gold, -0.026, 1.48, 0, 0.365, 0.105, 0.998, 8);
  m.lump(0x24283b, -0.012, 2.191, 0, 0.386, 0.396, 0.375);
  m.box(0x141d30, 0.244, 2.174, 0, 0.205, 0.245, 0.569);
  for (const s of [-1, 1]) {
    m.box(0xffdc82, 0.353, 2.189, s * 0.132, 0.033, 0.042, 0.083);
    m.lump(0xd69a43, 0.023, 1.889, s * 0.333, 0.229, 0.174, 0.176);
    m.box(p.slate, 0.211, 1.741, s * 0.35, 0.455, 0.166, 0.172, 0, -0.336);
    m.lump(0xa35a2e, 0.449, 1.659, s * 0.352, 0.131, 0.123, 0.11);
    m.box(0xb46e27, 0.602, 1.693 + s * 0.269, -0.512, 0.097, 0.624, 0.106, 0, s * 0.556);
  }
  m.round(p.gold, -0.016, 2.452, 0, 0.422, 0.18, 1.067, 9);
  for (let j = 0; j < 7; j++) {
    const a = (j * 2 * Math.PI) / 7;
    m.round(0xffc52c, Math.cos(a) * 0.365, 2.607, Math.sin(a) * 0.365, 0.141, 0.321, 0.11, 4, -a, -0.192);
  }
  m.lump(0xf33c12, 0.425, 2.48, 0, 0.04, 0.084, 0.073);
  m.mesh(mount);

  const cape = new Model();
  cape.box(cloak, -0.581, -0.235, 0, 1.219, 0.093, 0.769, 0, 0.451);
  cape.box(0xff9a21, -1.06, -0.465, 0, 0.089, 0.103, 0.785, 0, 0.451);
  cape.facet(cloak, -0.191, -0.043, 0, 0.354, 0.168, 0.47);
  const fabric = cape.mesh(mount);
  fabric.position.set(-0.16, 1.99, 0);

  const legs = [];
  for (const x of [-0.57, 0.541]) {
    for (const s of [-1, 1]) {
      const leg = new Model();
      leg.box(horse, 0, -0.316, 0, 0.235, 0.642, 0.186, 0, 0.089);
      leg.box(hair, 0.044, -0.716, 0, 0.224, 0.242, 0.198);
      const part = leg.mesh(mount);
      part.position.set(x, 0.872, s * 0.218);
      legs.push(part);
    }
  }
  const arrow = new Model();
  arrow.round(0xffda56, 0, 0, 0, 0.018, 0.291, 14, 4, Math.PI * 0.25);
  const indicator = arrow.mesh(root, { lit: false });
  const pack = group(mount, -0.966, 1.65, 0.23);
  const leather = new Model();
  leather.box(0x6e351e, 0, 0, 0, 0.72, 0.59, 0.696);
  leather.box(0xbf7133, 0, 0.21, 0, 0.767, 0.174, 0.73);
  for (const s of [-1, 1]) {
    leather.box(p.gold, s * 0.22, 0.03, 0, 0.068, 0.611, 0.766);
    leather.box(0x632d21, s * 0.23, 0.036, 0, 0.109, 0.643, 0.741);
  }
  leather.box(p.gold, 0, 0.09, 0.394, 0.158, 0.145, 0.046);
  leather.mesh(pack);
  const cargo = group(pack, 0, 0.322, 0);
  const purse = group(mount, -0.9, 1.94, -0.474);
  const pouch = new Model();
  pouch.round(0x633522, -0.9, 1.67, -0.46, 0.346, 0.514, 1, 8);
  pouch.round(p.gold, -0.9, 1.89, -0.46, 0.377, 0.094, 1, 8);
  pouch.mesh(mount);
  return {
    root,
    animate(time, pace, total, gold) {
      const stride = time * 16;
      mount.position.y = 0.032 * Math.sin(time * 3) + Math.abs(Math.sin(stride)) * 0.123 * pace;
      legs.forEach((leg, i) => {
        leg.rotation.z = (i === 0 || i === 3 ? 1 : -1) * (0.061 + Math.sin(stride) * pace * 0.624);
      });
      fabric.rotation.z = Math.sin(time * 5) * 0.049 - pace * 0.258;
      indicator.position.y = 3.211 + 0.092 * Math.sin(time * 3);
      cargo.rotation.z = Math.sin(stride) * pace * 0.055 + 0.024 * Math.sin(time * 2.6);
      stack(cargo, Math.min(total, 16), time, 8);
      coins(purse, gold, time);
    },
  };
}

const disk = new Model();
disk.round(0xb76a1b, 0, 0.055, 0, 0.323, 0.119, 1, 10);
disk.round(0xffd632, 0, 0.108, 0, 0.341, 0.095, 1, 10);
disk.box(0xffef82, 0, 0.16, 0, 0.274, 0.018, 0.274, Math.PI / 4);
const coinMesh = disk.mesh(new T.Group());
export function coins(parent, amount, time) {
  const total = Math.min(9, Math.ceil(amount / 5));
  while (parent.children.length > total) parent.children.at(-1).removeFromParent();
  while (parent.children.length < total) {
    const item = coinMesh.clone();
    item.userData.start = time;
    parent.add(item);
  }
  parent.children.forEach((item, i) => {
    const f = Math.min(1, (time - item.userData.start) * 4.8);
    item.position.set(Math.sin(i * 2.5) * 0.033, 0.154 * i + 0.59 * (1 - f) ** 2, 0.052 * Math.cos(i * 13));
    item.rotation.y = i * 0.39;
  });
}

const stackedHelmet = new Model();
helmet(stackedHelmet, 0, 0, 0, 1);
const cargoMesh = stackedHelmet.mesh(new T.Group());

export function stack(parent, total, time, rows) {
  while (parent.children.length > total) parent.children.at(-1).removeFromParent();
  while (parent.children.length < total) {
    const item = cargoMesh.clone();
    item.userData.start = time;
    parent.add(item);
  }
  parent.children.forEach((item, i) => {
    const f = Math.min(1, (time - item.userData.start) * 4.5);
    const column = Math.floor(i / rows);
    item.position.set(column * -0.36, 0.307 * (i % rows) + 0.69 * (1 - f) ** 2, column * 0.46);
    item.rotation.y = i * 0.87 + 0.09 * Math.sin(time * 3 + i);
    item.scale.setScalar(0.89 + Math.sin(f * Math.PI) * 0.25);
  });
}

const unitModels = new Map();
function unitMesh(type) {
  if (unitModels.has(type)) return unitModels.get(type);
  const allied = type.startsWith('ally-');
  const role = type.replace('ally-', '');
  const archer = ['archer','ranger','marksman','fire'].includes(role),
    knight = role === 'brute' || role === 'warlord' || role === 'breaker';
  const blue = allied || role === 'archer';
  const helper = ['collector','trader','courier','miner'].includes(type);
  const buyer = type.startsWith('buyer-');
  const villager = type === 'villager' || helper || buyer;
  const uniform = buyer
    ? [0x267257, 0xad3736, 0x376954, 0xb3463a, 0x933943, 0x567d46][Number(type.slice(-1))]
    : type === 'collector'
      ? 0x1aa68d
      : type === 'trader'
        ? 0x874fc0
        : 0xbc6733;
  const m = new Model();
  const color = role === 'healer' ? 0x55ab83 : blue ? 0x168eb8 : villager ? uniform : 0xe7314a;
  const metal = role === 'warlord' ? 0x452542 : role === 'breaker' ? 0x4a3946 : blue ? 0xc6d6d4 : 0x695f87;
  m.round(color, 0, 0.616, 0, 0.307, 0.61, 0.773, 7);
  m.round(p.oak, 0, 0.521, 0, 0.293, 0.074, 1, 7);
  m.lump(villager ? 0xfcc398 : metal, 0, 1.054, 0, 0.319, 0.317, 0.319);
  if (role === 'healer') {
    m.round(p.oak,0.41,0.86,0.05,0.045,1.62,1,6);
    m.lump(p.gold,0.41,1.7,0.05,0.16,0.18,0.16);
  }
  if (buyer) {
    m.round(uniform, 0, 1.264, 0, 0.36, 0.204, 0.81, 8);
    m.round(p.cream, 0, 1.22, 0, 0.37, 0.072, 0.96, 8);
    m.lump(p.cream, -0.21, 1.382, 0, 0.108, 0.101, 0.102);
    m.box(p.cream, 0.19, 0.796, 0, 0.17, 0.321, 0.28);
    for (const side of [-1, 1]) {
      m.box(p.oak, 0.296, 1.087, side * 0.111, 0.04, 0.066, 0.064);
      m.lump(0xf0b37b, 0.265, 0.708, side * 0.195, 0.131, 0.122, 0.128);
    }
  } else if (villager) {
    m.round(helper ? uniform : 0xe99c33, 0, 1.263, 0, 0.479, 0.12, 0.62, 8);
    m.round(helper ? uniform : 0xe6a937, 0, 1.363, 0, 0.276, 0.174, 0.46);
    if (helper) {
      m.box(p.timber, -0.33, 0.818, 0, 0.415, 0.51, 0.584);
      m.box(p.gold, -0.338, 0.94, 0, 0.463, 0.072, 0.639);
      if (type === 'collector') helmet(m, 0.374, 0.586, 0.238, 0.49);
      else m.round(p.gold, 0.396, 0.671, 0.306, 0.202, 0.07, 1, 8, 0, 0, Math.PI / 2);
    }
  } else {
    m.box(0x1d1b32, 0.235, 1.024, 0, 0.115, 0.156, 0.445);
    m.round(blue ? p.gold : 0xff5c43, 0, 1.167, 0, 0.329, 0.084, 0.986, 8);
    m.facet(blue ? 0x1363b7 : 0xff4654, -0.065, 1.351, 0, 0.246, 0.198, 0.086);
    for (const side of [-1, 1]) {
      m.box(blue ? 0xffc347 : 0xff4b2f, 0.294, 1.048, side * 0.104, 0.056, 0.051, 0.083);
      m.lump(metal, 0, 0.783, 0.284 * side, 0.193, 0.161, 0.137);
      if (archer) m.box(p.plank, 0.467, 0.806 + side * 0.243, -0.187, 0.068, 0.59, 0.081, 0, side * 0.522);
      if (knight) m.round(p.cream, 0, 1.3, side * 0.318, 0.156, 0.51, 0.018, 5, 0, 0, side * 0.837);
    }
    if (!archer) {
      m.round(p.iron, 0.124, 0.653, 0.356, 0.347, 0.124, 1, 7, 0, 0, Math.PI / 2);
      m.round(blue ? 0x249ed0 : 0xe75236, 0.124, 0.653, 0.42, 0.251, 0.037, 1, 7, 0, 0, Math.PI / 2);
      m.box(0xd1b3a2, 0.42, 0.971, -0.368, 0.122, 0.931, 0.094, 0, -0.62);
      m.box(p.plank, 0.279, 0.729, -0.37, 0.336, 0.093, 0.13, 0, -0.62);
    }
  }
  for (const side of [-1, 1])
    m.box(p.oak, side * 0.112, 0.213, side * 0.149, 0.186, 0.411, 0.174, 0, -side * 0.19);
  if (type === 'warlord') {
    for (let n = -2; n <= 2; n++)
      m.round(p.gold, n * 0.112, 1.41, 0.182, 0.094, n % 2 ? 0.25 : 0.45, 0.09, 4);
    m.box(0xa51635, -0.33, 0.711, 0, 0.117, 0.915, 0.701, 0, -0.23);
    m.round(0xe4aa32, 0.458, 1.535, -0.408, 0.211, 0.32, 0.7, 6);
  }
  if (type === 'breaker') {
    m.box(p.iron, 0.51, 0.98, -0.37, 0.15, 1.11, 0.138, 0, -0.46);
    m.box(0x322639, 0.732, 1.455, -0.37, 0.62, 0.363, 0.39, 0, -0.46);
    m.box(0xffac42, 0.732, 1.455, -0.37, 0.118, 0.374, 0.412, 0, -0.46);
    m.box(0xb42d31, 0.36, 0.749, 0.357, 0.154, 0.785, 0.671);
    for (const side of [-1, 1])
      m.box(0xffac42, 0.453, 0.748, 0.357, 0.055, 0.103, 0.696, side * 0.16, 0, side * 0.69);
  }
  const template = m.mesh(new T.Group());
  if (!blue && !villager) {
    const crest = new Model();
    crest.facet(0xff344b, -0.065, 1.362, 0, 0.26, 0.21, 0.105);
    crest.box(0xff674e, 0.314, 1.047, 0, 0.045, 0.048, 0.271);
    crest.mesh(template, { lit: false });
  }
  if (type.endsWith('wing')) {
    for (const s of [-1, 1]) {
      const feathers = new Model();
      const friendly = type.startsWith('ally-');
      for (let j = 0; j < 4; j++) {
        const z = s * (0.59 - j * 0.061);
        feathers.facet(
          friendly ? (j % 2 ? p.cream : 0xb2e7ff) : j % 2 ? 0xb63248 : 0x602445,
          -0.08 - j * 0.158,
          0.095 + j * 0.069,
          z,
          0.205,
          0.125,
          0.71 - j * 0.069,
          0.19 * s
        );
      }
      const wing = feathers.mesh(template);
      wing.position.set(-0.096, 0.823, s * 0.19);
      wing.userData.side = s;
    }
  }
  unitModels.set(type, template);
  return template;
}

// Rings and wings are immutable meshes shared by all spawns of each type.
const unitRings = new Map();
function unitRing(root, type, ...args) {
  if (!unitRings.has(type)) unitRings.set(type, ring(new T.Group(), ...args));
  root.add(unitRings.get(type).clone());
}

export function unit(parent, type) {
  const root = group(parent);
  spot(root, 0, 0, 1.5, 0.914);
  const body = unitMesh(type).clone();
  root.add(body);
  if (type.startsWith('buyer-')) {
    const token = coinMesh.clone();
    token.scale.setScalar(0.67);
    token.rotation.z = -Math.PI / 2;
    token.position.set(0.32, 0.84, 0);
    body.add(token);
    root.userData.offer = token;
    const purchase = cargoMesh.clone();
    purchase.position.set(0.413, 0.688, 0);
    purchase.scale.setScalar(0.71);
    body.add(purchase);
    root.userData.purchase = purchase;
  }
  if (type.startsWith('ally-')) unitRing(root, 'ally', 0.526, 0x74ffff, 0.8, 0.06);
  if (['collector','trader','courier','miner'].includes(type)) {
    root.userData.pack = group(root, -0.578, 1.08, 0);
    root.userData.coins = group(root, -0.57, 1.14, -0.395);
    root.userData.coins.scale.setScalar(0.72);
    root.userData.pack.scale.setScalar(0.66);
    unitRing(root, type, 0.575, type === 'collector' ? 0x79ffe0 : 0xeabbff, 0.87, 0.042);
  }
  if (type === 'brute') root.scale.setScalar(1.51);
  if (type === 'breaker') root.scale.setScalar(1.61);
  if (type === 'warlord') {
    root.scale.setScalar(1.94);
    unitRing(root, type, 0.563, 0xff6139, 0.95, 0.076);
  }
  if (type === 'villager') root.scale.setScalar(0.699);
  return root;
}

export function walk(unit, time, speed) {
  const body = unit.children[1];
  body.position.y = Math.abs(Math.sin(time)) * speed * 0.115;
  body.rotation.x = Math.sin(time) * speed * 0.14;
  for (const part of body.children) {
    if (part.userData.side) part.rotation.x = part.userData.side * (Math.sin(time * 1.27) * 0.6 - 0.17);
  }
}

const halo = new T.SpriteMaterial({
  map: softTexture,
  color: 0xffd348,
  opacity: 0.56,
  depthWrite: false,
  transparent: true,
  blending: T.AdditiveBlending,
});
const dropModel = new Model();
helmet(dropModel, 0, 0, 0, 1.19);
const dropMesh = dropModel.mesh(new T.Group());
export function loot(parent, x, z) {
  const root = group(parent, x, 0, z);
  spot(root, 0, 0, 1.35, 1.03);
  const glow = new T.Sprite(halo);
  glow.scale.setScalar(1.89);
  glow.position.y = 0.46;
  root.add(glow, dropMesh.clone());
  return root;
}

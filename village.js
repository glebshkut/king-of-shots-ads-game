import * as T from './vendor/three.module.min.js';
import { Model, palette as p, group, spot, lantern, randomStream, softTexture } from './models.js';
import { fence } from './valley.js';

const red = 0xe24530;
export const windows = new T.MeshBasicMaterial({ color: 0x593938 });
const torchGlow = new T.SpriteMaterial({
  map: softTexture,
  color: 0xffab40,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: T.AdditiveBlending,
});
const flags = new T.MeshLambertMaterial({ color: red, side: T.DoubleSide });

export function lighting(night) {
  windows.color.set(0x55373a).lerp(new T.Color(0xffca58), night);
  lantern.opacity = night * 0.51;
  torchGlow.opacity = night * 0.69;
}

function pennant(parent, m, x, y, z, scale = 1) {
  m.round(p.oak, x, y + 0.62 * scale, z, 0.04 * scale, 1.34 * scale, 1, 6);
  m.lump(p.gold, x, y + 1.32 * scale, z, 0.09 * scale, 0.12 * scale, 0.09 * scale);
  const shape = new T.PlaneGeometry(1, 0.52, 7, 2);
  const flag = new T.Mesh(shape, flags);
  flag.position.set(x, y + 1.02 * scale, z);
  flag.scale.setScalar(scale);
  flag.rotation.y = -parent.rotation.y + 0.15;
  flag.userData.flag = shape.attributes.position.array.slice();
  flag.castShadow = true;
  parent.add(flag);
}

function fire(parent, m, x, z, height) {
  m.round(p.timber, x, height / 2, z, 0.072, height, 0.86, 6);
  m.round(p.iron, x, height, z, 0.1, 0.21, 1.8, 7);
  m.facet(0xffaa32, x, height + 0.21, z, 0.12, 0.24, 0.12);
  const flame = new T.Sprite(torchGlow);
  flame.position.set(x, height + 0.21, z);
  flame.scale.set(2.6, 2.6, 1);
  parent.add(flame);
  spot(parent, x + 0.1, z + 0.15, 5.7, 5.7, lantern, 0.066);
}

function roof(m, x, y, z, w, d, height, color = p.roof) {
  const half = w * 0.5;
  const length = Math.hypot(half, height);
  for (const sign of [-1, 1]) {
    const slope = -sign * Math.atan2(height, half);
    m.box(color, x + (sign * half) / 2, y + height / 2, z, length + 0.05, 0.12, d, 0, slope);
    m.box(p.slate, x + sign * half, y - 0.028, z, 0.102, 0.154, d + 0.025);
    for (const end of [-1, 1]) {
      m.box(
        p.timber,
        x + (sign * half) / 2,
        y + height / 2 - 0.067,
        z + end * d * 0.48,
        length,
        0.16,
        0.084,
        0,
        slope
      );
    }
  }
  m.box(p.ridge, x, y + height + 0.034, z, 0.145, 0.116, d + 0.075);
  for (const end of [-1, 1]) {
    const dz = z + end * (d * 0.415);
    m.face(p.wall, [x - end * half, y - 0.01, dz], [x + end * half, y - 0.01, dz], [x, y + height, dz]);
    m.box(p.timber, x, y + height * 0.37, dz, 0.095, height * 0.82, 0.1);
  }
}

function house(m, glass, x, z, size, level) {
  const h = (1.13 + level * 0.19) * size;
  const w = 1.86 * size,
    d = 1.57 * size;
  m.box(p.stone, x, 0.18, z, w + 0.14, 0.36, d + 0.14);
  m.box(p.wall, x, h / 2 + 0.13, z, w, h, d);
  const front = z + d / 2;
  for (const sign of [-1, 1]) {
    m.box(p.timber, x + sign * w * 0.47, h / 2 + 0.18, front, 0.12, h, 0.12);
    glass.box(0xffffff, x + sign * w * 0.31, h * 0.66, front, 0.28, 0.38, 0.05);
    glass.box(0xffffff, x + (sign * w) / 2, h * 0.66, z, 0.06, 0.36, 0.29);
  }
  m.box(p.timber, x, h + 0.1, z, w + 0.09, 0.14, d + 0.09);
  m.box(p.timber, x, 0.55, front + 0.04, 0.51, 1, 0.099);
  m.box(p.oak, x, 0.94, front + 0.1, 0.67, 0.11, 0.13);
  m.box(p.stone, x + 0.55 * size, h + 0.66, z - 0.4, 0.27, 1.46, 0.29);
  m.box(p.trim, x + 0.55 * size, h + 1.4, z - 0.4, 0.36, 0.15, 0.34);
  roof(m, x, h + 0.08, z, w + 0.34, d + 0.32, 0.83 * size);
}

function turret(parent, m, glass, x, z, r, h, pointed) {
  m.round(p.trim, x, 0.29, z, r * 1.14, 0.52, 0.92, 8, Math.PI / 8);
  m.round(p.wall, x, h * 0.5 + 0.13, z, r, h, 1, 8, Math.PI / 8);
  m.round(p.stone, x, h - 0.25, z, r * 1.02, 0.15, 1.09, 8, Math.PI / 8);
  m.round(p.wall, x, h - 0.05, z, r * 1.11, 0.29, 1, 8, Math.PI / 8);
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4;
    const dx = Math.sin(a) * r * 0.91,
      dz = Math.cos(a) * r * 0.91;
    if (j % 2 === 0) glass.box(0xffffff, x + dx, h - 0.8, z + dz, 0.135, 0.42, 0.095, a);
    if (!pointed) m.box(p.wall, x + dx, h + 0.235, z + dz, r * 0.49, 0.315, r * 0.36, a);
  }
  if (pointed) {
    m.round(p.slate, x, h + 0.17, z, r * 1.34, 0.19, 0.91, 8, Math.PI / 8);
    m.round(p.roof, x, h + 0.51, z, r * 1.26, 0.65, 0.59, 8, Math.PI / 8);
    m.round(p.roof, x, h + 0.83 + r * 0.54, z, r * 0.75, r * 1.13, 0.045, 8, Math.PI / 8);
    m.facet(p.gold, x, h + 0.88 + r * 1.09, z, 0.11, 0.16, 0.11);
  } else {
    m.round(0x96715a, x, h + 0.11, z, r * 0.8, 0.05);
  }
}

function keep(parent, m, glass, level) {
  const h = 2.53 + level * 0.27;
  m.box(p.trim, 0, 0.22, 0, 3.95, 0.44, 3.47);
  m.box(p.wall, 0, 1.16, 0, 3.7, 2, 3.17);
  m.box(p.stone, 0, 1.87, 0, 3.86, 0.18, 3.29);
  m.box(p.wall, 0, h / 2 + 0.36, -0.35, 2.56, h, 2.28);
  m.box(p.trim, 0, h + 0.14, -0.35, 2.72, 0.17, 2.45);
  for (const sign of [-1, 1]) {
    turret(parent, m, glass, sign * 1.65, 1.36, 0.63, 2.06 + level * 0.14, level >= 3);
    turret(parent, m, glass, sign * 1.5, -1.24, 0.67, h + 0.18, true);
    for (let j = -1; j <= 1; j++) {
      glass.box(0xffffff, j * 0.73, h - 0.34, 0.795, 0.25, 0.57, 0.06);
      glass.box(0xffffff, 1.29 * sign, h - 0.34, -0.33 + j * 0.59, 0.08, 0.53, 0.19);
      m.box(p.wall, 1.78 * sign, 2.27, j * 0.66, 0.22, 0.37, 0.37);
    }
    for (let j = 0; j < 3; j++) m.box(p.wall, sign * (j * 0.41 + 0.22), 2.28, 1.53, 0.24, 0.33, 0.25);
    m.box(red, sign * 0.93, 1.35, 1.614, 0.4, 0.98, 0.04);
    m.box(p.gold, sign * 0.93, 1.46, 1.643, 0.16, 0.16, 0.024, 0, 0.785);
    fire(parent, m, sign * 1.27, 2.03, 1.1);
  }
  const base = h + 0.32;
  m.round(p.slate, 0, base, -0.35, 2.08, 0.16, 0.92, 4, Math.PI * 0.25);
  m.round(p.roof, 0, base + 0.51, -0.35, 1.96, 1.03, 0.46, 4, Math.PI * 0.25);
  m.round(p.ridge, 0, base + 1.05, -0.35, 0.93, 0.12, 0.9, 4, Math.PI * 0.25);
  m.round(p.roof, 0, base + 1.36, -0.35, 0.87, 0.57, 0.16, 4, Math.PI * 0.25);
  pennant(parent, m, 0, base + 1.59, -0.35, 1.31);
  m.box(p.oak, 0, 0.67, 1.61, 1.13, 1.25, 0.165);
  m.round(p.oak, 0, 1.24, 1.61, 0.567, 0.17, 1, 12, 0, 0, Math.PI / 2);
  for (let j = -2; j <= 2; j++) {
    m.box(p.plank, j * 0.18, 0.735, 1.697, 0.161, 1.48 - 0.05 * j * j, 0.045);
  }
  m.box(p.iron, 0, 0.43, 1.739, 1, 0.089, 0.06);
  m.box(p.iron, 0, 1.18, 1.739, 1, 0.089, 0.06);
  if (level >= 2) {
    for (const s of [-1, 1]) {
      m.box(p.wall, s * 2.15, 0.73, -0.21, 0.93, 1.42, 1.57);
      roof(m, s * 2.15, 1.45, -0.21, 1.17, 1.88, 0.7);
    }
  }
  if (level >= 4) pennant(parent, m, 1.53, h + 1.72, -1.24, 0.7);
}

function market(m, root) {
  // The merchant's board lights up when an advertising campaign is running.
  const board = group(root, -1.94, 0, -0.73, -root.rotation.y + 0.19);
  const frame = new Model();
  for (const s of [-1, 1]) {
    frame.box(p.timber, s * 0.54, 0.902, 0, 0.102, 1.82, 0.16);
    frame.facet(p.gold, s * 0.54, 1.85, 0, 0.122, 0.13, 0.115);
  }
  frame.box(p.oak, 0, 1.28, 0, 1.56, 1.02, 0.135);
  frame.box(p.teal, 0, 1.28, 0.08, 1.439, 0.88, 0.04);
  for (const s of [-1, 1]) frame.box(p.gold, 0, 1.28 + s * 0.459, 0.11, 1.49, 0.047, 0.03);
  frame.mesh(board);
  const sign = new Model();
  sign.round(0xffdb6f, 0, 1.3, 0.128, 0.078, 0.692, 3.51, 7, 0, -1.08);
  sign.round(0xfff3bc, 0.325, 1.471, 0.136, 0.302, 0.074, 1, 9, 0, -1.08);
  sign.box(0xffd265, -0.113, 1.127, 0.147, 0.114, 0.354, 0.11, 0, 0.21);
  sign.mesh(board, { lit: false });
  const ad = new Model();
  ad.box(0xd22533, 0, 1.275, 0.114, 1.423, 0.858, 0.034);
  for (let j = 0; j < 5; j++)
    ad.facet(0xffd745, Math.sin(j * 1.53) * 0.74, 1.97 + 0.15 * Math.sin(j * 2.64), 0, 0.089, 0.174, 0.084);
  root.userData.ad = ad.mesh(board, { lit: false });
  m.box(p.timber, 0, 0.15, 0, 2.56, 0.26, 1.76);
  for (const x of [-1.1, 1.1]) {
    for (const z of [-0.64, 0.64]) m.box(p.timber, x, 1.03, z, 0.121, 1.9, 0.12);
    m.box(p.oak, x, 1.96, 0, 0.16, 0.16, 1.82);
  }
  for (let j = -3; j <= 3; j++) {
    const color = j % 2 ? red : p.cream;
    const x = j * 0.4;
    for (const s of [-1, 1]) {
      m.box(color, x, 2.09, s * 0.51, 0.406, 0.097, 1.175, 0, 0, s * 0.5);
      m.box(color, x, 1.705, s * 1.019, 0.4, 0.29, 0.067);
      m.round(color, x, 1.596, s * 1.022, 0.197, 0.07, 1, 8, 0, 0, Math.PI / 2);
    }
  }
  m.box(p.plank, 0, 0.57, 0.66, 2.52, 0.74, 0.51);
  m.box(p.timber, 0, 0.49, 0.91, 2.57, 0.106, 0.092);
  for (let i = 0; i < 5; i++) {
    const h = 0.095 + 0.045 * (i % 3);
    m.round(p.gold, i * 0.18 - 0.28, 1 + h / 2, 0.61, 0.126, h, 1, 9);
  }
  for (const s of [-1, 1]) helmet(m, s * 0.76, 0.967, 0.68, 0.78);
  for (let i = 0; i < 3; i++) {
    const x = -1.49 + i * 0.061,
      z = i * 0.65 - 0.64;
    m.round(p.plank, x, 0.43, z, 0.336, 0.81, 1, 10);
    for (const y of [0.18, 0.67]) m.round(p.iron, x, y, z, 0.348, 0.081, 1, 10);
    m.round(0xe4a340, x, 0.84, z, 0.277, 0.036);
  }
}

function tower(parent, m, glass, level) {
  const h = 1.75 + level * 0.37;
  if (level > 1) turret(parent, m, glass, 0, 0, 0.862, h, false);
  else {
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) m.box(p.timber, s * 0.56, h / 2, t * 0.56, 0.21, h, 0.21);
      m.box(p.plank, 0, h * 0.48, s * 0.58, 0.155, h * 1.03, 0.114, 0, s * 0.55);
    }
    m.box(p.timber, 0, h, 0, 1.87, 0.26, 1.87);
    for (const s of [-1, 1]) {
      m.box(p.plank, 0, h + 0.31, s * 0.85, 1.82, 0.26, 0.105);
      m.box(p.plank, s * 0.85, h + 0.31, 0, 0.105, 0.26, 1.82);
    }
  }
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) m.box(p.timber, s * 0.55, h + 0.6, t * 0.55, 0.12, 1.15, 0.12);
  }
  m.round(p.slate, 0, h + 1.186, 0, 1.46, 0.166, 0.96, 4, Math.PI / 4);
  m.round(p.roof, 0, h + 1.79, 0, 1.41, 1.086, 0.016, 4, Math.PI / 4);
  pennant(parent, m, 0, h + 2.24, 0, 0.76);
  if (level >= 4) {
    m.round(p.gold, 0, h - 0.48, 0, 0.914, 0.105, 1, 8, Math.PI / 8);
    m.round(p.gold, 0, h + 1.316, 0, 1.32, 0.078, 0.94, 4, Math.PI / 4);
  }
  if (level >= 6) {
    for (const s of [-1, 1]) fire(parent, m, s * 0.73, 0.714, 1.41);
  }
  m.box(red, 0, h, 0.936, 0.55, 1, 0.048);
  m.box(p.gold, 0, h + 0.05, 0.97, 0.225, 0.225, 0.024, 0, Math.PI / 4);
}

function windmill(parent, m, glass, level) {
  const h = 2.52 + level * 0.33;
  m.round(p.wall, 0, h / 2, 0, 1.06, h, 0.64, 10);
  m.round(p.stone, 0, 0.24, 0, 1.097, 0.4, 0.96, 10);
  m.round(p.roof, 0, h + 0.48, 0, 0.98, 1, 0.14, 10);
  m.box(p.timber, 0, 0.58, 1, 0.56, 1, 0.12);
  glass.box(0xffffff, 0, 1.6, 0.87, 0.23, 0.37, 0.07);
  const blades = new Model();
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI * 0.5;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    blades.box(p.timber, dx * 0.96, dy * 0.96, 0, 1.99, 0.114, 0.13, 0, a);
    blades.box(p.cream, dx * 1.32 - dy * 0.174, dy * 1.32 + dx * 0.174, -0.042, 1.24, 0.404, 0.091, 0, a);
    blades.box(red, dx * 1.87 - dy * 0.174, dy * 1.87 + dx * 0.174, 0.011, 0.18, 0.404, 0.045, 0, a);
  }
  blades.lump(p.oak, 0, 0, 0.117, 0.227, 0.227, 0.138);
  const fan = blades.mesh(parent);
  fan.position.set(0, h, 1.09);
  fan.userData.fan = true;
}

function camp(m, glass, level) {
  house(m, glass, -0.3, -0.28, 0.9, level);
  for (const x of [-0.74, 0.46, 1.3]) {
    m.box(p.timber, x, 0.46, 1, 0.095, 0.92, 0.09);
    for (let i = 0; i < 3; i++)
      m.round(
        i === 1 ? p.cream : red,
        x,
        0.9,
        1.02 + i * 0.04,
        0.34 - i * 0.118,
        0.072,
        1,
        10,
        0,
        0,
        Math.PI * 0.5
      );
  }
}

function gate(parent, m, level) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = side * (1.53 + i * 0.283);
      const y = 1.08 + level * 0.17 + 0.064 * (i % 2);
      const color = level >= 2 ? p.wall : i % 2 ? p.plank : p.timber;
      m.round(color, 0, y * 0.5, z, 0.205, y, 1, level >= 2 ? 4 : 7, Math.PI * 0.25);
      m.round(color, 0, y + 0.13, z, 0.211, 0.29, 0, 6);
    }
    m.box(p.oak, 0, 1.18, side * 1.33, 0.46, 2.37, 0.44);
    fire(parent, m, -0.25, side * 1.33, 2.44);
  }
  m.box(p.timber, 0, 2.31, 0, 0.49, 0.34, 3);
  m.box(p.roof, 0, 2.58, 0, 0.98, 0.19, 3.53);
  if (level > 1) pennant(parent, m, 0, 2.64, 1.36, 0.7);
  const mesh = new Model();
  for (let i = -4; i <= 4; i++) mesh.box(level >= 2 ? p.wall : p.plank, 0, 0.96, i * 0.249, 0.165, 1.94, 0.232);
  for (const h of [0.33, 1.51]) mesh.box(p.iron, 0, h, 0, 0.2, 0.14, 2.31);
  const door = mesh.mesh(parent);
  door.userData.gate = true;
}

function foundation(m, id) {
  if (id === 'walls') {
    for (const s of [-1, 1]) {
      m.round(p.timber, 0, 0.435, s * 1.53, 0.136, 0.87, 1, 7);
      m.round(p.gold, 0, 0.804, s * 1.53, 0.144, 0.089, 1, 7);
    }
    return;
  }
  const r = id === 'range' || id === 'mill' ? 1.23 : 0.94;
  m.round(0xbc9158, 0, 0.049, 0, r * 1.28, 0.06, 1, 8, Math.PI / 8);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      m.box(p.timber, s * r, 0.257, t * r, 0.141, 0.49, 0.145);
      m.box(p.cream, s * r, 0.444, t * r, 0.143, 0.088, 0.146);
      m.box(0xffdf98, s * r * 0.72, 0.095, t * r, r * 0.55, 0.05, 0.065);
      m.box(0xffdf98, s * r, 0.095, t * r * 0.72, 0.065, 0.05, r * 0.55);
    }
  }
  for (let i = 0; i < 3; i++)
    m.round(p.plank, 0.19, 0.167 + i * 0.128, -r * 0.85, 0.1, 1.35, 1, 7, 0, Math.PI / 2);
}

export function helmet(m, x, y, z, s = 1) {
  m.round(0x495574, x, y + 0.16 * s, z, 0.334 * s, 0.32 * s, 0.95, 9);
  m.lump(0xabbcd4, x, y + 0.306 * s, z, 0.332 * s, 0.245 * s, 0.332 * s);
  m.round(0xffc34a, x, y + 0.306 * s, z, 0.357 * s, 0.09 * s, 0.977, 10);
  m.box(p.slate, x, y + 0.176 * s, z + 0.253 * s, 0.42 * s, 0.174 * s, 0.114 * s);
  m.box(p.gold, x, y + 0.18 * s, z + 0.342 * s, 0.059 * s, 0.243 * s, 0.056 * s);
  m.facet(red, x, y + 0.56 * s, z - 0.042 * s, 0.083 * s, 0.12 * s, 0.237 * s);
}

function store(root, m, treasury) {
  const timber = treasury ? 0x743529 : p.timber;
  const trim = treasury ? 0xffc642 : p.iron;
  m.box(p.stone, 0, 0.073, 0, 2.07, 0.146, 1.47);
  m.box(timber, 0, 0.32, 0, 1.66, 0.54, 0.96);
  m.box(0x48232a, 0, 0.599, 0, 1.59, 0.034, 0.93);
  for (const sign of [-1, 1]) {
    m.box(p.plank, 0, 0.45, sign * 0.464, 1.65, 0.39, 0.084);
    m.box(trim, 0, 0.68, sign * 0.48, 1.76, 0.096, 0.12);
    m.box(trim, sign * 0.66, 0.41, 0, 0.121, 0.66, 1.082);
    m.box(trim, sign * 0.82, 0.68, 0, 0.082, 0.096, 1);
    m.box(timber, sign * 0.816, 0.44, 0, 0.071, 0.37, 1);
  }
  if (treasury) {
    const lid = group(root, 0, 0.7, -0.42);
    lid.rotation.x = 1.24;
    const top = new Model();
    top.box(timber, 0, 0, -0.479, 1.65, 0.16, 0.963);
    for (const sign of [-1, 1]) {
      top.box(trim, sign * 0.66, 0, -0.47, 0.127, 0.23, 1.011);
      top.box(trim, 0, 0, -0.47 + sign * 0.47, 1.74, 0.21, 0.093);
    }
    top.mesh(lid);
    m.box(trim, 0, 0.459, 0.566, 0.32, 0.316, 0.09);
    m.round(p.oak, 0, 0.472, 0.625, 0.072, 0.04, 1, 7, 0, 0, Math.PI / 2);
    m.round(0xffd036, 0, 1.19, -0.46, 0.32, 0.094, 1, 11, 0, 0, Math.PI / 2);
    m.box(0xffefa3, 0, 1.19, -0.397, 0.229, 0.229, 0.044, 0, Math.PI / 4);
  } else {
    for (const sign of [-1, 1]) m.box(p.oak, sign * 0.71, 0.42, 0.528, 0.129, 0.71, 0.087, 0, -sign * 0.81);
    helmet(m, 0, 0.245, 0.632, 0.72);
    m.box(p.oak, -0.78, 0.82, -0.41, 0.092, 1.61, 0.09);
    m.box(p.teal, -0.49, 1.35, -0.41, 0.6, 0.437, 0.071);
    m.box(p.cream, -0.47, 1.36, -0.37, 0.17, 0.17, 0.04, 0, Math.PI / 4);
  }
  const piles = [];
  for (let i = -1; i <= 1; i++) {
    const stack = new Model();
    if (treasury) {
      for (let j = 0; j < 5; j++) {
        stack.round(0xc37a18, 0, j * 0.117 + 0.055, 0, 0.278, 0.119, 1, 10);
        stack.round(0xffda3f, 0, j * 0.117 + 0.096, 0, 0.293, 0.082, 1, 10);
      }
    } else {
      helmet(stack, 0, 0, 0, 0.74);
      helmet(stack, 0, 0.295, 0, 0.74);
    }
    const mesh = stack.mesh(root);
    mesh.position.set(0.497 * i, 0.642, 0.09);
    piles.push(mesh);
  }
  root.userData.piles = piles;
}

function workshop(parent, m, glass) {
  // The lodge has a teal gable, a timber frame and a loaded handcart.
  m.box(p.stone, 0, 0.19, -0.12, 2.36, 0.38, 1.92);
  m.box(p.wall, 0, 0.94, -0.12, 2.22, 1.34, 1.8);
  for (const side of [-1, 1]) {
    for (const x of [-1.06, -0.39, 0.39, 1.06])
      m.box(p.timber, x, 0.95, -0.12 + side * 0.9, 0.113, 1.45, 0.117);
    m.box(p.timber, 0, 1.53, -0.12 + side * 0.9, 2.32, 0.19, 0.14);
    for (const x of [-0.725, 0.725]) {
      glass.box(0xffffff, x, 1, 0.8, 0.37, 0.54, 0.11);
      m.box(p.oak, x, 1, 0.86, 0.045, 0.55, 0.045);
      m.box(p.timber, x, 0.696, 0.85, 0.55, 0.09, 0.17);
    }
    glass.box(0xffffff, side * 1.13, 1.03, -0.29, 0.09, 0.44, 0.52);
    m.box(p.timber, side * 1.13, 1, -0.29, 0.12, 0.06, 0.52);
  }
  m.box(p.oak, 0, 0.67, 0.83, 0.71, 1.2, 0.13);
  for (let j = -1; j <= 1; j++) m.box(p.plank, j * 0.19, 0.67, 0.906, 0.17, 1.11, 0.085);
  m.box(p.stone, 0, 0.123, 0.93, 0.94, 0.24, 0.43);
  roof(m, 0, 1.72, -0.12, 2.79, 2.23, 1.03, p.teal);
  m.box(p.trim, 0.7, 2.26, -0.7, 0.31, 1.55, 0.33);
  m.box(p.wall, 0.7, 3.07, -0.7, 0.39, 0.18, 0.4);
  m.round(p.timber, 0, 1.88, 0.96, 0.46, 0.138, 1, 8, 0, 0, Math.PI / 2);
  m.round(p.teal, 0, 1.88, 1.04, 0.39, 0.06, 1, 8, 0, 0, Math.PI / 2);
  m.box(p.cream, -0.04, 1.85, 1.086, 0.084, 0.49, 0.06, 0, -0.57);
  m.box(p.gold, 0.072, 2.036, 1.094, 0.39, 0.157, 0.093, 0, -0.57);
  for (const x of [-1.45, -0.61]) {
    m.round(p.oak, x, 0.29, 1.21, 0.328, 0.087, 1, 10, 0, Math.PI / 2);
    m.round(p.plank, x, 0.29, 1.21, 0.139, 0.15, 1, 9, 0, Math.PI / 2);
    m.box(p.timber, x + 0.045, 0.45, 1.29, 0.079, 0.075, 1.49);
  }
  m.box(p.plank, -1.03, 0.48, 1.24, 0.76, 0.39, 0.98);
  for (const z of [0.86, 1.19, 1.52]) helmet(m, -1.01, 0.623, z, 0.65);
  fire(parent, m, 1.16, 1.13, 1.18);
}
function barracks(parent, m, glass) {
  // A fortified hall with paired banners and a shield over the gate.
  m.box(p.trim, 0, 0.19, -0.16, 2.92, 0.38, 2);
  m.box(p.stone, 0, 1.08, -0.16, 2.62, 1.76, 1.82);
  m.box(p.slate, 0, 1.89, -0.16, 2.92, 0.25, 2.04);
  m.box(p.roof, 0, 2.1, -0.16, 2.49, 0.33, 1.68);
  roof(m, 0, 2.19, -0.16, 2.64, 1.81, 0.77, 0x345381);
  m.box(p.oak, 0, 0.76, 0.8, 1.18, 1.48, 0.19);
  for (let i = -2; i <= 2; i++) m.box(p.timber, i * 0.194, 0.76, 0.92, 0.167, 1.38, 0.1);
  for (const y of [0.26, 1.12]) m.box(p.iron, 0, y, 0.98, 1, 0.1, 0.11);
  for (const s of [-1, 1]) {
    turret(parent, m, glass, s * 1.18, 0.551, 0.452, 2.04, false);
    pennant(parent, m, s * 1.18, 2.17, 0.551, 0.78);
    m.box(0xb43535, s * 1.17, 1.49, 1.038, 0.46, 0.81, 0.082);
    m.box(p.gold, s * 1.17, 1.411, 1.09, 0.18, 0.18, 0.055, 0, 0.785);
    m.box(p.gold, s * 1.17, 1.088, 1.07, 0.45, 0.078, 0.09);
    m.box(p.timber, s * 1.34, 1.03, -0.43, 0.095, 1.68, 0.14);
    glass.box(0xffffff, s * 1.34, 1.13, -0.74, 0.075, 0.48, 0.2);
  }
  m.round(p.gold, 0, 1.89, 1.012, 0.47, 0.12, 1, 6, 0, 0, Math.PI / 2);
  m.round(p.slate, 0, 1.89, 1.091, 0.375, 0.067, 1, 6, 0, 0, Math.PI / 2);
  m.box(p.cream, 0, 1.89, 1.135, 0.12, 0.51, 0.042);
  m.box(p.cream, 0, 1.965, 1.14, 0.39, 0.1, 0.042);
  for (let j = 0; j < 3; j++) {
    const x = -1.39 + j * 0.26;
    m.round(p.oak, x, 0.724, 1.54, 0.044, 1.46, 1, 6);
    m.facet(0xd4e1e7, x, 1.51, 1.54, 0.089, 0.235, 0.081);
  }
  m.box(p.timber, -1.12, 0.42, 1.54, 0.92, 0.76, 0.29);
  fire(parent, m, 1.37, 1.36, 1.09);
}
function ruins(m) {
  const random = randomStream(74);
  m.round(0x6e5142, 0, 0.065, 0, 1.62, 0.099, 1, 10);
  for (let i = 0; i < 29; i++) {
    const a = random() * Math.PI * 2,
      d = random() * 1.38;
    m.lump(
      [p.iron, p.trim, p.stone, 0x5e4845][i % 4],
      d * Math.sin(a),
      0.19,
      d * Math.cos(a),
      0.18 + random() * 0.24,
      0.16 + random() * 0.37,
      0.28,
      a
    );
  }
  for (const side of [-1, 1]) {
    m.box(p.oak, 0.27 * side, 0.44, 0.23 * side, 2.42, 0.235, 0.241, 0.63 * side, -0.18 * side);
    m.box(0x49352f, side, 0.36, -1, 0.195, 0.83, 0.199, 0, 0.27);
    m.facet(0xff9c38, 0.8 * side, 0.31, 0.61, 0.15, 0.23, 0.11);
  }
}

export function building(parent, site, level) {
  const m = new Model(),
    glass = new Model();
  const root = group(parent, site.x, 0, site.z, site.yaw);
  if (site.workplace && !level) ruins(m);
  else if (site.id === 'crew') workshop(root, m, glass);
  else if (site.id === 'army') barracks(root, m, glass);
  else if (site.id === 'market') market(m, root);
  else if (site.service) { store(root, m, site.id === 'treasury'); if (site.id === 'store-main') root.scale.setScalar(1.35); }
  else if (!level) foundation(m, site.id);
  else if (site.id === 'hall') keep(root, m, glass, level);
  else if (site.id === 'mill') windmill(root, m, glass, level);
  else if (site.id === 'range') camp(m, glass, level);
  else if (site.id === 'walls') gate(root, m, level);
  else if (site.id === 'house') house(m, glass, 0, 0, 0.93, level);
  else tower(root, m, glass, level);
  if (level || site.service) {
    if (site.id !== 'walls') spot(root, 0, 0, site.r * 3.33, site.r * 2.87);
    if (site.id !== 'hall' && (!site.workplace || level)) spot(root, 0, 1.2, 4.7, 4.7, lantern, 0.064);
  }
  m.mesh(root);
  if (glass.vertices.length) glass.mesh(root, { material: windows, shadow: false });
  return root;
}

export function outskirts(parent) {
  const random = randomStream(512);
  const m = new Model();
  for (let i = 0; i < 3; i++) {
    const x = -12.85 + i * 0.55;
    m.box(0xb88635, x, 0.047, 5.59, 0.493, 0.056, 3.82);
    for (let j = 0; j < 22; j++) {
      const z = 3.8 + j * 0.164;
      const h = 0.37 + random() * 0.29;
      m.box(0xe8af2f, x, 0.13, z, 0.39, h, 0.137, 0, 0.1);
      m.box(0xffcc43, x, h - 0.117, z, 0.37, h * 0.53, 0.154, 0, 0.07);
    }
  }
  fence(m, -13.38, 7.74, -11.12, 7.74, 0.66);
  fence(m, -13.38, 7.74, -13.38, 4, 0.66);
  for (const [x, z] of [
    [7.5, -8.19],
    [7.44, 8.35],
    [-2.15, 2.3],
    [-7.87, 1.98],
  ]) {
    fire(parent, m, x, z, 1.236);
  }
  m.mesh(parent);
}

export function animateTown(root, time, closed) {
  root.traverse((item) => {
    const data = item.userData;
    if (data.fan) item.rotation.z = -time * 0.56 + 0.47;
    if (data.gate) item.visible = closed;
    if (!data.flag) return;
    const attr = item.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      const u = data.flag[i * 3] + 0.5;
      const v = data.flag[i * 3 + 1];
      const flow = Math.sin(7.4 * u - time * 4.5);
      attr.setXYZ(i, u * (u === 1 && !v ? 0.79 : 1), v + u * 0.049 * flow - u * 0.075, flow * u * 0.17);
    }
    attr.needsUpdate = true;
  });
}

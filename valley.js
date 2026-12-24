import * as T from './vendor/three.module.min.js';
import { Model, palette as p, randomStream, group, release } from './models.js';

import {
  riverX,
  crossings,
  lanes,
  bridgeHalfWidth,
  keyOf,
  cellX,
  cellWidth,
  cellDepth,
  core,
  hash,
  world,
  cellAt,
} from './map.js';

function pine(m, x, y, z, scale, random) {
  const foliage = random() < 0.45 ? [0x214e4f, 0x27605a, 0x317563] : [0x285855, 0x33715e, 0x4b8661];
  m.round(0x614538, x, y + scale * 0.45, z, scale * 0.104, scale * 0.9, 0.65, 5);
  for (let j = 0; j < 3; j++) {
    m.round(
      foliage[j],
      x,
      y + scale * (0.92 + j * 0.51),
      z,
      scale * (0.79 - j * 0.14),
      scale * (1.33 - j * 0.04),
      0,
      7,
      j * 0.35
    );
  }
}

function broadleaf(m, x, y, z, scale, random) {
  const foliage = random() < 0.5 ? [0xbd501f, 0xe7761d, 0xffad27] : [0xb17822, 0xecab26, 0xffcb3d];
  m.round(p.oak, x, y + scale * 0.65, z, 0.14 * scale, 1.4 * scale, 0.7, 6);
  for (let j = 0; j < 4; j++) {
    const angle = j * 2.1;
    const r = j === 3 ? 0 : 0.46 * scale;
    m.facet(
      foliage[Math.max(0, j - 1)],
      x + Math.sin(angle) * r,
      y + (1.27 + j * 0.21) * scale,
      z + Math.cos(angle) * r,
      scale * 0.82,
      scale * 0.95,
      scale * 0.81,
      angle,
      0.25
    );
  }
}

export function fence(m, x, z, x2, z2, h = 0.85) {
  const length = Math.hypot(x2 - x, z2 - z);
  const count = Math.ceil(length / 1.25);
  const yaw = -Math.atan2(z2 - z, x2 - x);
  for (let i = 0; i <= count; i++) {
    const px = x + ((x2 - x) * i) / count;
    const pz = z + ((z2 - z) * i) / count;
    m.box(p.timber, px, h * 0.51, pz, 0.14, h, 0.14, yaw);
    m.box(p.plank, px, h, pz, 0.156, 0.076, 0.156, yaw);
  }
  for (const y of [0.32, 0.74]) m.box(p.plank, (x + x2) / 2, h * y, (z + z2) / 2, length, 0.11, 0.08, yaw);
}

function bridge(m, z) {
  const x = riverX(z);
  for (let i = -11; i <= 11; i++) {
    m.box(
      [0xb06e42, 0xc18052, 0xba7745][(i + 12) % 3],
      x + i * 0.29,
      0.075,
      z,
      0.28,
      0.21,
      2 * bridgeHalfWidth + 0.18,
      0.006 * Math.sin(i)
    );
  }
  for (const side of [-1, 1]) {
    m.box(p.oak, x, -0.1, z + side * (bridgeHalfWidth - 0.22), 6.7, 0.36, 0.21);
    for (let i = -2; i <= 2; i++) {
      const px = x + i * 1.46;
      m.round(p.timber, px, -0.03, z + side * bridgeHalfWidth, 0.143, 1.7, 1, 7);
      m.round(p.iron, px, 0.63, z + side * bridgeHalfWidth, 0.151, 0.16, 1, 7);
      m.round(0xeab477, px, 0.82, z + side * bridgeHalfWidth, 0.14, 0.05, 1, 7);
    }
    m.box(p.timber, x, 0.56, z + side * bridgeHalfWidth, 5.94, 0.15, 0.14);
  }
}

const paths = [
  ...lanes,
  [
    [-9.47, -13.41],
    [-8.42, -11.84],
    [-4.76, -10.83],
    [-2.15, -8.01],
    [-2.4, -6.99],
  ],
  [
    [-0.03, -4.64],
    [2.19, -6.87],
    [1.17, -10.23],
    [1.36, -12.11],
  ],
  [
    [-7.92, -11.53],
    [-5.26, -11.47],
    [-1.37, -12.15],
    [1.1, -11.9],
    [4.5, -11.55],
  ],
  [
    [-4, -1],
    [-6, 1.3],
    [-9, 1.2],
    [-12, -1.1],
    [-15, -4.7],
  ],
  [
    [-1, 0.7],
    [-2, 3.7],
    [-5, 6.3],
    [-9, 5.3],
    [-10, 2.3],
    [-9, 1],
  ],
  [
    [-9, 5.3],
    [-8, 8.7],
    [-9.5, 11],
    [-13, 14.5],
  ],
  [
    [1, 0.85],
    [1.5, -2],
    [-0.1, -4.5],
    [-3, -7.2],
    [-7, -8],
    [-12, -6],
  ],
  [
    [1.4, -1.6],
    [3.6, -2.4],
    [5.4, -3],
  ],
  [
    [1.5, 0.8],
    [2.7, 3.6],
    [5.5, 5.2],
  ],
  [
    [-2, 3.7],
    [1, 7.3],
    [3.3, 9.7],
  ],
];

function roads(m, random, segments = paths, raised = false) {
  const samples = [];
  segments.forEach((points, index) => {
    const path = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0.014, z)));
    const steps = Math.ceil(path.getLength() / 0.46);
    const radius = raised ? 1.07 : index < 2 ? 1.65 : 0.67;
    let last;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const pt = path.getPoint(t);
      const dir = path.getTangent(t);
      const w = radius + random() * 0.13;
      const side = (offset) => [
        pt.x - dir.z * offset,
        raised ? 0.047 : 0.013 + index * 0.0015,
        pt.z + dir.x * offset,
      ];
      const row = [side(-w - 0.19 * random()), side(-w * 0.8), side(w * 0.8), side(w + 0.22 * random())];
      samples.push([pt.x, pt.z, w]);
      if (last && Math.abs(pt.x - riverX(pt.z)) > 1.47) {
        for (let j = 0; j < 3; j++) {
          m.quad(
            j === 1 ? 0xe3b371 : 0xd3ad60,
            last[j],
            last[j + 1],
            row[j + 1],
            row[j],
            0.97 + random() * 0.05
          );
        }
        for (let n = 0; n < 3; n++) {
          const [x, , z] = side((random() - 0.5) * w * 2.32);
          m.facet(
            n === 0 ? 0xf9cf8b : 0xc88e50,
            x,
            0.034,
            z,
            0.06 + random() * 0.11,
            0.013,
            0.05,
            random() * 3
          );
        }
      }
      last = row;
    }
  });
  return (x, z) => samples.some(([px, pz, w]) => (px - x) ** 2 + (pz - z) ** 2 < (w + 0.07) ** 2);
}

function river(m, land, random, j) {
  let prev;
  for (let k = 0; k <= 25; k++) {
    const z = j * cellDepth + k * 0.4;
    const cx = riverX(z);
    const w = 1.94 + 0.16 * Math.sin(z * 1.5) + random() * 0.14;
    const row = [-1, 1].map((side) => [
      [cx + side * (w + 0.45), 0, z],
      [cx + side * w, -0.055, z],
      [cx + side * (w - 0.18), -0.44, z],
      [cx + side * (w - 0.24), -0.33, z],
      [cx + side * (w - 0.43), -0.335, z],
      [cx + side * (w - 0.89), -0.335, z],
      [cx, -0.335, z],
    ]);
    if (prev) {
      for (let j = 0; j < 2; j++) {
        const colors = [0xc99759, 0x976746, 0x976746, 0x87debe, 0x40cbbd, 0x23aabb];
        for (let s = 0; s < 6; s++) {
          const model = s < 3 ? land : m;
          const vertices = [prev[j][s], row[j][s], row[j][s + 1], prev[j][s + 1]];
          if (j) vertices.reverse();
          model.quad(colors[s], ...vertices, 0.97 + random() * 0.06);
        }
        if (random() < 0.43) {
          const size = 0.12 + random() * 0.44;
          land.lump(
            random() < 0.5 ? 0x898580 : 0xa99e88,
            row[j][1][0],
            -0.21,
            z,
            size,
            size * 0.96,
            size * 1.32,
            random() * 3,
            0.17
          );
        }
      }
    }
    prev = row;
  }
}

// Forest, meadow and river meshes are cached in a window around the rider.
// The same seed regenerates a patch after it leaves and re-enters the view.
function grass(m, x, z, width, depth, random) {
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const a = x + (i * width) / 5,
        b = z + (j * depth) / 5,
        c = x + ((i + 1) * width) / 5,
        d = z + ((j + 1) * depth) / 5;
      const hue = 0.49 + 0.26 * Math.sin(a * 0.52 + b * 0.32) + 0.23 * Math.cos(b * 0.69);
      const color = new T.Color(0x98b544).lerp(new T.Color(0xd4bd4d), hue).getHex();
      const mid = [a + (c - a) * (0.2 + random() * 0.6), 0, b + (d - b) * (0.2 + random() * 0.6)];
      const corners = [
        [a, 0, b],
        [a, 0, d],
        [c, 0, d],
        [c, 0, b],
      ];
      for (let k = 0; k < 4; k++)
        m.face(color, corners[k], corners[(k + 1) % 4], mid, 0.94 + random() * 0.09);
    }
}

function reach(scene, j) {
  const root = group(scene),
    bank = new Model(),
    water = new Model(),
    random = randomStream(hash(953, j, 11));
  river(water, bank, random, j);
  for (let k = 0; k < 25; k++) {
    const z = j * cellDepth + k * 0.4;
    for (const side of [-1, 1]) {
      const edge = (t) => [riverX(t) + side * 2.01, 0, t];
      const outer = side < 0 ? 8.38 : 14.42;
      const quad = [[outer, -0.016, z], [outer, -0.016, z + 0.4], edge(z + 0.4), edge(z)];
      if (side > 0) quad.reverse();
      bank.quad(0xb3ba48, ...quad, 0.986 + random() * 0.026);
    }
  }
  bank.mesh(root, { shadow: false });
  water.mesh(root, { shadow: false });
  return root;
}

function tile(scene, i, j, land, seed, entries) {
  const root = group(scene),
    m = new Model(),
    deco = new Model();
  const random = randomStream(hash(seed, i, j)),
    x = cellX(i),
    z = j * cellDepth;
  const home = core(i, j);
  const opposite = i === 1 && (j === -1 || j === 0);
  grass(m, x, z, cellWidth, cellDepth, random);
  if (!land && !home) {
    const wood = group(root);
    const trees = new Model();
    for (let k = 0; k < 36; k++) {
      const tx = x + 0.1 + random() * 10.8,
        tz = z + 0.1 + random() * 9.8;
      if (opposite && (tx < 17.58 || Math.abs(tz - crossings[j + 1]) < 2.16)) continue;
      if (
        entries.some(
          ({ x, z, di, dj }) =>
            Math.abs((tx - x) * dj + (tz - z) * di) < 1.72 && Math.hypot(tx - x, tz - z) < 4.6
        )
      )
        continue;
      // Shorter saplings on the near rim leave the roadside stores visible.
      const scale = (0.76 + random() * 0.93) * (tz - z < 2.3 ? 0.61 : 1);
      const tree = random() < 0.31 ? broadleaf : pine;
      tree(trees, tx, 0, tz, scale, random);
      if (k % 4 === 0) trees.lump(0x7a8043, tx + 0.42, 0.06, tz, 0.79, 0.4, 0.68, random());
    }
    trees.mesh(wood);
    root.userData.wood = wood;
  } else if (land) {
    const segment = land.path.slice(1);
    if (land.i >= 1 && !land.from) segment.length = 2;
    if (land.raid) segment.unshift(land.path[0]);
    roads(m, random, [segment], true);
    for (let k = 0; k < 56; k++) {
      const tx = x + random() * cellWidth,
        tz = z + random() * cellDepth;
      const col = k % 3 ? 0x96a83f : 0xffebaa;
      deco.facet(col, tx, 0.06, tz, 0.064, 0.093, 0.088, k * 0.7);
    }
    for (const side of [-1, 1]) {
      const xx = land.cx + side * 3.6,
        zz = land.cz + side * 3.99;
      fence(deco, xx - 1, zz, xx + 1.22, zz, 0.58);
      for (let n = 0; n < 6; n++)
        deco.box(0xf0ae3e, xx - 0.8 + 0.34 * n, 0.17, zz - side * 0.49, 0.24, 0.31, 0.73);
    }
  } else {
    if (j === -2) {
      if (i === -1) {
        fence(deco, -12.86, -12.62, -11.18, -12.03, 0.65);
        fence(deco, -9.28, -17.12, -7.14, -17.29, 0.68);
        broadleaf(deco, -12.41, 0, -17.66, 1.11, random);
        broadleaf(deco, -6.92, 0, -18.13, 1.23, random);
      } else {
        broadleaf(deco, -0.22, 0, -15.98, 0.96, random);
        broadleaf(deco, 6.04, 0, -11.52, 1.2, random);
        fence(deco, 4.43, -14.4, 6.54, -14.65, 0.66);
        for (let k = 0; k < 3; k++) {
          const tx = 4.67 + 0.72 * k;
          deco.round(p.oak, tx, 0.41, -13.89, 0.069, 0.8, 1, 6);
          for (let j = 0; j < 3; j++)
            deco.round(
              j % 2 ? p.cream : p.flag,
              tx,
              0.89,
              -13.89 + 0.035 * j,
              0.31 - 0.11 * j,
              0.072,
              1,
              10,
              0,
              0,
              Math.PI / 2
            );
        }
      }
    }
    for (const [tx, tz, sz] of [
      [-8.3, -4.3, 1.19],
      [-2.9, -5.5, 0.93],
      [-8.4, 3.3, 1.02],
      [3.9, -6.1, 1.03],
      [0.1, 9.4, 1.1],
    ]) {
      if (tx >= x && tx < x + 11 && tz >= z && tz < z + 10) broadleaf(deco, tx, 0, tz, sz, random);
    }
  }
  if (entries.length) {
    for (const { x, z, di, dj } of entries) {
      for (const side of [-1, 1]) {
        const px = x + side * 1.6 * dj,
          pz = z + side * 1.6 * di;
        deco.box(p.timber, px, 0.94, pz, 0.15, 1.88, 0.16);
        deco.facet(p.gold, px, 2, pz, 0.119, 0.21, 0.12);
        deco.box(0xbb322d, px + 0.249, 1.56, pz, 0.56, 0.58, 0.091);
        deco.box(p.gold, px + 0.257, 1.54, pz + 0.054, 0.182, 0.18, 0.044, 0, 0.785);
      }
    }
    roads(
      m,
      random,
      entries.map(({ x, z, di, dj }) => [
        [x + di * 3.86, z + dj * 3.86],
        [x, z],
        [x - di * 4.94, z - dj * 4.94],
      ]),
      true
    );
  }
  root.userData.gates = entries.map((e) => e.x + ',' + e.z).join('|');
  m.mesh(root, { shadow: false });
  if (deco.vertices.length) deco.mesh(root);
  return root;
}

function scatter(m, random, onPath) {
  const clumps = [0x728938, 0x879c39, 0xf8cf5d, 0xc2b942];
  for (let i = 0; i < 2700; i++) {
    const x = random() * 42 - 18,
      z = random() * 30 - 15;
    if (onPath(x, z) || Math.abs(x - riverX(z)) < 2.19) continue;
    const color = clumps[i % 4];
    const size = random() * 0.17 + 0.055;
    if (random() < 0.43) {
      m.face(
        color,
        [x - size, 0.022, z],
        [x + size * 0.44, 0.022, z + size * 0.81],
        [x + size, 0.022, z - size * 0.34]
      );
      continue;
    }
    for (let j = 0; j < 3; j++) {
      const tx = x + random() * 0.26,
        tz = z + random() * 0.23;
      m.face(color, [tx - 0.036, 0, tz], [tx + 0.036, 0, tz], [tx + random() * 0.15, size, tz]);
    }
    if (i % 14 === 1) {
      for (let j = 0; j < 4; j++)
        m.facet(
          j === 3 ? 0xff7926 : 0xffefbc,
          x + random() * 0.49,
          0.14,
          z + random() * 0.4,
          0.072,
          0.072,
          0.067,
          j
        );
    }
  }
  for (let i = 0; i < 115; i++) {
    const x = random() * 37 - 16,
      z = random() * 24 - 12;
    if (onPath(x, z) || Math.abs(x - riverX(z)) < 2.2 || (Math.abs(x) < 7 && Math.abs(z) < 6)) continue;
    for (let j = 0; j < 3; j++) {
      const r = random() * 0.42 + 0.13;
      const color = i % 3 ? [0x718832, 0x8da33a, 0xa0b334][j] : 0xb2a58a;
      m.facet(color, x + random() * 0.74, r * 0.28, z + random() * 0.63, r * 1.25, r * 0.86, r, j);
    }
  }
}

export function landscape(scene) {
  const random = randomStream(15102);
  const ground = new Model(),
    trees = new Model();
  crossings.forEach((z) => bridge(trees, z));
  const onPath = roads(ground, random);
  scatter(ground, random, onPath);
  for (const ends of [
    [-13.6, 1.6, -11.8, 2.4],
    [-12.7, -3.9, -10, -2.7],
    [-7.6, -6.7, -5.3, -6.6],
    [2, -6, 3.9, -4.9],
    [3.9, -4.9, 5, -5.1],
    [-6.9, 7, -4.6, 7.7],
    [6, 6.7, 7.7, 7.4],
  ]) {
    fence(trees, ...ends);
  }
  ground.mesh(scene, { shadow: false });
  trees.mesh(scene);

  const ripples = [];
  const glints = group(scene);
  const line = new T.BoxGeometry(1, 1, 1);
  const light = new T.MeshLambertMaterial({ color: 0xacfff3 });
  const surface = new T.InstancedMesh(line, light, 124);
  glints.add(surface);
  const transform = new T.Object3D();
  for (let i = 0; i < surface.count; i++)
    ripples.push({ z: random() * 40 - 20, x: random() * 3.7 - 1.85, phase: random() * 6.28 });
  const tiles = new Map(),
    waterways = new Map(),
    falling = [];
  let windowKey = '',
    villageSeed;
  return (time, state, dt, focus, camera) => {
    if (villageSeed !== state.seed) {
      for (const mesh of tiles.values()) release(mesh);
      for (const obj of falling) release(obj);
      falling.length = 0;
      tiles.clear();
      windowKey = '';
      villageSeed = state.seed;
    }
    const c = cellAt(focus.x, focus.z);
    const padX = Math.ceil(camera.right / cellWidth) + 1;
    const padZ = Math.ceil((camera.top * 1.48 + 4) / cellDepth) + 1;
    const key = [c.i, c.j, padX, padZ, state.land.length].join(',');
    if (key !== windowKey) {
      windowKey = key;
      const map = world(state);
      const keep = new Set(),
        wet = new Set();
      const gates = new Map(),
        seen = new Set();
      for (const {
        spawn: [x, z],
        edge,
      } of map.roads.values()) {
        const name = edge.x + ',' + edge.z;
        if (seen.has(name)) continue;
        seen.add(name);
        const id = cellAt(x, z).key;
        if (!gates.has(id)) gates.set(id, []);
        gates.get(id).push(edge);
      }
      const i0 = c.i - padX,
        i1 = c.i + padX;
      for (let j = c.j - padZ; j <= c.j + padZ; j++) {
        if (i0 <= 1 && i1 >= 0) {
          wet.add(j);
          if (!waterways.has(j)) waterways.set(j, reach(scene, j));
        }
        for (let i = i0; i <= i1; i++) {
          const id = keyOf(i, j),
            plot = map.built.get(id);
          keep.add(id);
          const gatesHere = gates.get(id) || [];
          if (tiles.has(id)) {
            const existing = tiles.get(id),
              wood = existing.userData.wood;
            if (plot && wood) {
              scene.add(wood);
              falling.push(wood);
            } else if (existing.userData.gates === gatesHere.map((e) => e.x + ',' + e.z).join('|')) continue;
            release(existing);
          }
          tiles.set(id, tile(scene, i, j, plot, state.seed, gatesHere));
        }
      }
      for (const [id, mesh] of tiles)
        if (!keep.has(id)) {
          release(mesh);
          tiles.delete(id);
        }
      for (const [id, mesh] of waterways)
        if (!wet.has(id)) {
          release(mesh);
          waterways.delete(id);
        }
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const obj = falling[i];
      obj.scale.y -= dt * 2.35;
      if (obj.scale.y <= 0.04) {
        release(obj);
        falling.splice(i, 1);
      }
    }
    ripples.forEach(({ x, z, phase }, i) => {
      const pz = ((z + 20 + time * 0.73) % 40) - 20;
      transform.position.set(riverX(pz) + x, -0.314, pz);
      transform.scale.set((0.56 + 0.47 * Math.sin(phase + time * 2)) * 0.44, 0.012, 0.041);
      transform.updateMatrix();
      surface.setMatrixAt(i, transform.matrix);
    });
    surface.instanceMatrix.needsUpdate = true;
  };
}

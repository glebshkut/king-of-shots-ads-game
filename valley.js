import * as T from './vendor/three.module.min.js';
import { Model, palette as p, randomStream, group } from './models.js';

import { riverX, crossings, lanes, districts, bridgeHalfWidth } from './map.js';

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

function river(m, land, random) {
  let prev;
  for (let k = -90; k <= 90; k++) {
    const z = k * 0.42;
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

function meadow(m, random) {
  const size = 2.2;
  let previous;
  for (let j = -19; j <= 19; j++) {
    const z = j * size;
    const row = [];
    for (let i = -19; i < 20; i++) {
      const x = i * size;
      const px = x + (random() - 0.5) * 1.25;
      const pz = z + (random() - 0.5) * 1.25;
      row.push([px, 0, pz]);
    }
    // End both grassy banks at the shoreline, leaving the channel open.
    if (previous) {
      for (let i = 0; i < row.length - 1; i++) {
        const a = previous[i],
          b = row[i],
          c = row[i + 1],
          d = previous[i + 1];
        if (a[0] > 6 && a[0] < 16) continue;
        const h = 0.5 + 0.26 * Math.sin(a[0] * 0.52 + a[2] * 0.32) + 0.24 * Math.cos(a[2] * 0.69);
        const color = new T.Color(0x98b544).lerp(new T.Color(0xd4bd4d), h).getHex();
        m.face(color, a, b, c, 0.94 + random() * 0.08);
        m.face(color, c, d, a, 0.95 + random() * 0.08);
      }
    }
    previous = row;
  }
  for (let k = -90; k < 90; k++) {
    const z = k * 0.42;
    for (const side of [-1, 1]) {
      const outer = side < 0 ? 5 : 20;
      const edge = (t) => [riverX(t) + side * 2.01, 0, t];
      const quad = [[outer, -0.018, z], [outer, -0.018, z + 0.42], edge(z + 0.42), edge(z)];
      if (side > 0) quad.reverse();
      m.quad(0xb3ba48, ...quad, 0.986 + random() * 0.026);
    }
  }
}

function forestAt(x, z, margin = 0) {
  if (x < -13 + margin && x > -24 - margin && z > -4.3 - margin && z < 6 + margin) return 'west';
  if (z > 8.85 - margin && z < 19.4 + margin && x > -3.7 - margin && x < 6.1 + margin) return 'grove';
}
function wilderness(m, random, woods) {
  for (let i = 0; i < 470; i++) {
    const x = random() * 74 - 34;
    const z = random() * 68 - 34;
    const d = Math.max(-x - 14, Math.abs(z) - 11, x - 25);
    if (d < 0.2 || Math.abs(x - riverX(z)) < 3) continue;
    const h = Math.min(6, d * 0.54) * (0.7 + random() * 0.46);
    const radius = 1.3 + random() * 2.5;
    if (forestAt(x, z, radius * 0.91)) continue;
    const sides = 5 + Math.floor(random() * 4);
    const angle = random() * 2.1;
    m.round(
      [0x827c80, 0x8c837b, 0x77757e][i % 3],
      x,
      h * 0.46 - 0.44,
      z,
      radius,
      h + 0.8,
      0.81,
      sides,
      angle
    );
    m.round(0x929c46, x, h * 0.96 - 0.06, z, radius * 0.82, 0.24, 0.94, sides, angle);
    for (let j = 0; j < 3; j++) {
      const dx = (random() - 0.5) * radius * 0.94;
      const dz = (random() - 0.5) * radius * 0.94;
      if (random() < 0.19) broadleaf(m, x + dx, h * 0.96, z + dz, 0.7 + random() * 0.65, random);
      else pine(m, x + dx, h * 0.96, z + dz, 0.77 + random() * 1.1, random);
    }
  }
  const groves = [
    [-14, -7, 5],
    [-11, -9.8, 6],
    [-4, -10.5, 7],
    [4.5, -9.9, 6],
    [8, -9, 5],
    [16.4, -10, 8],
    [17.6, -1, 4],
    [20.3, 2, 4],
    [16, 10.8, 7],
    [8, 11.6, 6],
    [2, 12.8, 7],
    [-5, 11, 4],
    [-12, 9.9, 7],
    [-15, 4.8, 6],
    [-15, -0.4, 4],
    [-13, -4, 4],
  ];
  for (const [x, z, count] of groves) {
    for (let j = 0; j < count; j++) {
      const tx = x + random() * 4.8 - 2.4;
      const tz = z + random() * 3 - 1.5;
      if (Math.abs(tx - riverX(tz)) < 2.4 || (tx > 7 && crossings.some((c) => Math.abs(tz - c) < 2.38)))
        continue;
      const grove = woods[forestAt(tx, tz, 0.5)] || m;
      const tree = random() < 0.34 ? broadleaf : pine;
      tree(grove, tx, 0, tz, 0.73 + random() * 0.95, random);
      grove.lump(0x767448, tx + 0.4, 0.04, tz + 0.1, 0.79, 0.4, 0.68, random());
    }
  }
  for (const [x, z, s] of [
    [-8.3, -4.3, 1.21],
    [-2.9, -5.5, 0.96],
    [-8.4, 3.3, 1.02],
    [3.9, -6.1, 1.17],
    [7.9, 8.47, 0.91],
    [0.1, 9.4, 1.1],
    [-13.8, 3.1, 0.97],
  ]) {
    broadleaf(woods[forestAt(x, z)] || m, x, 0, z, s, random);
  }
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
    trees = new Model(),
    water = new Model();
  meadow(ground, random);
  river(water, ground, random);
  crossings.forEach((z) => bridge(trees, z));
  const onPath = roads(ground, random);
  const woods = { west: new Model(), grove: new Model() };
  wilderness(trees, random, woods);
  const plots = districts.map((d) => {
    const forest = woods[d.id],
      road = new Model();
    for (let j = 0; j < 42; j++) {
      const x = d.id === 'west' ? -14 - random() * 8 : random() * 9 - 3.4;
      const z = d.id === 'west' ? random() * 10 - 4.3 : 10 + random() * 9.5;
      const tree = random() < 0.32 ? broadleaf : pine;
      tree(forest, x, 0, z, 0.63 + random() * 1.04, random);
    }
    roads(road, random, [d.road], true);
    return { id: d.id, forest: forest.mesh(scene), road: road.mesh(scene, { shadow: false }) };
  });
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
  water.mesh(scene, { shadow: false });

  const ripples = [];
  const glints = group(scene);
  const line = new T.BoxGeometry(1, 1, 1);
  const light = new T.MeshLambertMaterial({ color: 0xacfff3 });
  const surface = new T.InstancedMesh(line, light, 124);
  glints.add(surface);
  const transform = new T.Object3D();
  for (let i = 0; i < surface.count; i++)
    ripples.push({ z: random() * 40 - 20, x: random() * 3.7 - 1.85, phase: random() * 6.28 });
  let firstFrame = true;
  return (time, levels, dt) => {
    for (const plot of plots) {
      const open = !!levels[plot.id];
      plot.road.visible = open;
      plot.forest.scale.y = open ? Math.max(0.001, plot.forest.scale.y - (firstFrame ? 1 : dt * 2.14)) : 1;
      plot.forest.visible = plot.forest.scale.y > 0.001;
    }
    firstFrame = false;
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

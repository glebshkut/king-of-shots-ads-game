import * as T from './vendor/three.module.min.js';
import { landscape } from './valley.js';
import { Model, group, ring, release, palette as p, randomStream } from './models.js';
import { building, animateTown, outskirts, lighting } from './village.js';
import { homes, sites, visible, depot } from './map.js';
import { rider, unit, loot, walk } from './actors.js';

export const canvas = document.getElementById('view');
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene();
const sky = new T.HemisphereLight(0xfff6f0, 0xe2b3b4, 1.68);
const sun = new T.DirectionalLight(0xffe2a8, 2.36);
sun.position.set(-19, 21, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 79 });
sun.shadow.normalBias = 0.029;
sun.shadow.bias = -0.00022;
sun.shadow.radius = 2;
scene.background = new T.Color(0x668578);
scene.fog = new T.Fog(0xffe4b0, 59, 80);
scene.add(sun, sky);
const camera = new T.OrthographicCamera(-17, 17, 10, -10, 0.1, 120);
const focus = new T.Vector3();
const vector = new T.Vector3();
const ray = new T.Raycaster();
const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
const stream = landscape(scene);
const town = group(scene);
const inhabitants = [];
const terrainItems = new Map();
const motions = [];
const motes = [];
const random = randomStream(7838);
const speck = new T.OctahedronGeometry(1);
const dustMaterial = new T.MeshBasicMaterial({ color: 0xffe594 });
const glimmer = new T.InstancedMesh(speck, dustMaterial, 105);
const mover = new T.Object3D();
for (let j = 0; j < glimmer.count; j++) {
  motes.push([random() * 40 - 20, random() * 3, random() * 23 - 11.5]);
}
scene.add(glimmer);
outskirts(town);
const cart = new Model();
cart.box(p.timber, depot.x, 0.21, depot.z, 1.12, 0.34, 0.71);
for (const side of [-1, 1]) {
  cart.box(p.plank, depot.x, 0.46, depot.z + side * 0.336, 1.172, 0.33, 0.095);
  cart.round(p.oak, depot.x, 0.277, depot.z + side * 0.405, 0.296, 0.103, 1, 9, 0, 0, Math.PI / 2);
  cart.round(p.gold, depot.x, 0.277, depot.z + side * 0.48, 0.087, 0.065, 1, 7, 0, 0, Math.PI / 2);
}
cart.mesh(town);
const hero = rider(scene);
const cursor = ring(scene, 0.488, 0xffffce, 1, 0.063);
cursor.visible = false;
let scale = 1;

export function mark(x, z) {
  cursor.position.set(x, 0.133, z);
  cursor.material.opacity = 1;
  cursor.visible = true;
}

function resize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setSize(w, h, false);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(3600000 / (w * h))));
  const width = Math.min(48, Math.max(15, Math.min(34, (22 * w) / h), (w / h) * 17.6)) * scale;
  camera.right = width / 2;
  camera.left = -width / 2;
  camera.top = (width * h) / w / 2;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
}
resize();
addEventListener('resize', resize);
export function zoom(delta) {
  scale = T.MathUtils.clamp(scale + delta, 0.73, 1.24);
  resize();
}

export function world(x, y) {
  ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera);
  const hit = ray.ray.intersectPlane(ground, vector);
  return { x: hit.x, z: hit.z };
}
export function screen(x, z, h = 0) {
  vector.set(x, h, z).project(camera);
  return {
    x: Math.round((innerWidth * (1 + vector.x)) / 2),
    y: Math.round((innerHeight * (1 - vector.y)) / 2),
  };
}

export function setTown(levels, raised) {
  const dwellings = homes(levels).map(([x, z, yaw]) => ({
    id: 'house',
    key: 'home' + x + ',' + z,
    x,
    z,
    yaw,
    r: 1.1,
  }));
  for (const site of [...sites, ...dwellings]) {
    if (site.clearing || !visible(levels, site)) continue;
    const key = site.key || site.id;
    const level = site.key ? 1 : levels[key] || 0;
    const previous = terrainItems.get(key);
    if (previous?.level === level) continue;
    if (previous) release(previous.root);
    const root = building(town, site, level);
    if (raised && (key === raised || site.key)) {
      root.scale.y = 0.03;
      motions.push({ root, age: 0 });
    }
    terrainItems.set(key, { root, level });
  }
  while (inhabitants.length < dwellings.length + 1) {
    inhabitants.push(unit(scene, 'villager'));
  }
}

export function makeUnit(type) {
  return unit(scene, type);
}
export function makeLoot(x, z) {
  return loot(scene, x, z);
}
const arrow = new Model();
arrow.box(p.oak, 0, 0, 0, 0.811, 0.047, 0.054);
arrow.box(0xffecac, -0.271, 0, 0, 0.234, 0.098, 0.075);
arrow.round(0xffcd56, 0.452, 0, 0, 0.093, 0.234, 0, 5, 0, -Math.PI / 2);
const shaft = arrow.mesh(new T.Group(), { lit: false });
export function projectile() {
  const shot = shaft.clone();
  scene.add(shot);
  return shot;
}

const sparks = [];
const hues = { coin: 0xffdc54, ash: 0xff8b46, dust: 0xffe4ab, blood: 0xf75c3b };
const materials = Object.fromEntries(
  Object.entries(hues).map(([name, color]) => [name, new T.MeshBasicMaterial({ color })])
);
const chip = new T.BoxGeometry(1, 1, 1);
export function burst(x, z, h, type, count = 9) {
  for (let j = 0; j < count; j++) {
    const mesh = new T.Mesh(chip, materials[type]);
    mesh.position.set(x, h, z);
    mesh.rotation.set(random(), random(), random());
    scene.add(mesh);
    sparks.push({
      mesh,
      vx: random() * 5 - 2.5,
      vz: random() * 5 - 2.5,
      vy: random() * 4 + 1,
      life: 0.49 + random() * 0.34,
    });
  }
}

export function pulse(x, z, range) {
  const mesh = ring(scene, range, 0xffc842, 0.91, 0.11);
  mesh.position.set(x, 0.31, z);
  mesh.scale.setScalar(0.05);
  mesh.material.userData.private = true;
  sparks.push({ mesh, life: 0.47, wave: true });
}

const sunColor = new T.Color(0xffe4ab),
  moonColor = new T.Color(0x88acff);
const daySky = new T.Color(0xfffaff),
  nightSky = new T.Color(0x7485d4);
const dayGround = new T.Color(0xe2b3b4),
  nightGround = new T.Color(0x705583);
const amber = new T.Color(0xffcc85),
  haze = new T.Color(0x4c527d);
const villagersPath = new T.CatmullRomCurve3(
  [
    [-9, 1],
    [-6, 1.4],
    [-3, 0.4],
    [-1, 1],
    [-2.5, 4.4],
    [-5.4, 6.6],
    [-8.8, 5.3],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
  true
);
let initialized = false;
export function render(time, dt, player, night, gateClosed, helmets, levels) {
  const follow = T.MathUtils.clamp(1 - camera.right / 25, 0.24, 0.87);
  const margin = Math.max(camera.right - 2.65, 2);
  const bias = Math.max(0, Math.abs(player.x) - 9) * 0.52 * Math.sign(player.x);
  const fx = T.MathUtils.clamp(player.x * follow + bias, player.x - margin, player.x + margin);
  const depth = Math.max(3, camera.top * 1.45 - 4.2);
  const fz = T.MathUtils.clamp(
    player.z * follow + Math.max(0, player.z - 6) * 0.65,
    player.z - depth,
    player.z + depth
  );
  focus.lerp(vector.set(fx, 0, fz), initialized ? 1 - Math.exp(-dt * 5) : 1);
  camera.position.set(focus.x, 35, focus.z + 37);
  camera.lookAt(focus);
  camera.updateMatrixWorld();
  initialized = true;
  hero.root.position.set(player.x, player.y, player.z);
  hero.root.rotation.y = player.angle;
  hero.animate(time, player.pace, helmets);
  sun.color.copy(sunColor).lerp(moonColor, night);
  sun.intensity = 2.44 - night * 0.73;
  sky.color.copy(daySky).lerp(nightSky, night);
  sky.groundColor.copy(dayGround).lerp(nightGround, night);
  scene.fog.color.copy(amber).lerp(haze, night);
  scene.background.copy(scene.fog.color);
  lighting(night);
  animateTown(town, time, gateClosed);
  stream(time, levels, dt);
  for (let i = motions.length - 1; i >= 0; i--) {
    const motion = motions[i];
    motion.age += dt * 1.63;
    const f = Math.min(1, motion.age);
    motion.root.scale.y = 1 - Math.cos(f * 4.75) * (1 - f) ** 2;
    if (f === 1) motions.splice(i, 1);
  }
  inhabitants.forEach((body, i) => {
    const fraction = (time * 0.033 + i * 0.315) % 1;
    body.visible = night < 0.6;
    villagersPath.getPointAt(fraction, body.position);
    villagersPath.getTangentAt(fraction, vector);
    body.rotation.y = Math.atan2(-vector.z, vector.x);
    walk(body, time * 8 + i, 0.81);
  });
  motes.forEach(([x, y, z], i) => {
    mover.position.set(
      x + Math.sin(time * 0.34 + i),
      y + Math.sin(time * 0.61 + i) * 0.285,
      z + Math.sin(time * 0.39 + i * 0.579)
    );
    mover.scale.setScalar((night * 0.018 + 0.038) * Math.max(0.01, Math.sin(time * 1.772 + i)));
    mover.updateMatrix();
    glimmer.setMatrixAt(i, mover.matrix);
  });
  glimmer.instanceMatrix.needsUpdate = true;
  if (cursor.visible) {
    cursor.material.opacity -= dt * 1.5;
    cursor.scale.setScalar(1.5 - cursor.material.opacity * 0.8);
    cursor.visible = cursor.material.opacity > 0;
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const part = sparks[i],
      obj = part.mesh;
    part.life -= dt;
    if (part.life <= 0) {
      if (part.wave) release(obj);
      else obj.removeFromParent();
      sparks.splice(i, 1);
    } else if (part.wave) {
      obj.scale.setScalar(1 - (part.life / 0.47) ** 2);
      obj.material.opacity = part.life * 2;
    } else {
      obj.position.x += part.vx * dt;
      obj.position.z += part.vz * dt;
      obj.position.y = Math.max(0.07, obj.position.y + part.vy * dt);
      part.vy -= 10 * dt;
      obj.rotation.x += 7 * dt;
      obj.scale.setScalar(Math.min(0.145, part.life * 0.41));
    }
  }
  renderer.render(scene, camera);
}

import { quarry } from './stone.js';
import { operational } from './progression.js';
import * as T from './vendor/three.module.min.js';
import { landscape } from './valley.js';
import { Model, group, ring, release, palette as p, randomStream } from './models.js';
import { building, animateTown, outskirts, lighting } from './village.js';
import { world as village, cellAt } from './map.js';
import { capacity } from './economy.js';
import { rider, unit, loot, walk } from './actors.js';

const handheld = matchMedia('(pointer: coarse)').matches;
export const canvas = document.getElementById('view');
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
let shadowDue = 0;
const scene = new T.Scene();
const sky = new T.HemisphereLight(0xfff6f0, 0xe2b3b4, 1.68);
const sun = new T.DirectionalLight(0xffe2a8, 2.36);
sun.position.set(-19, 21, 14);
sun.castShadow = true;
const mapSize = handheld ? 1024 : 2048;
sun.shadow.mapSize.set(mapSize, mapSize);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 79 });
sun.shadow.normalBias = 0.029;
sun.shadow.bias = -0.00022;
sun.shadow.radius = 2;
scene.background = new T.Color(0x668578);
scene.fog = new T.Fog(0xffe4b0, 59, 80);
scene.add(sun, sky, sun.target);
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
const hero = rider(scene);
const stonePack = group(hero.root,-0.55,1.8,0.35);
const carriedRock = new Model();
carriedRock.lump(0xb2bfc0,0,0,0,0.22,0.2,0.2);
const rockPrototype = carriedRock.mesh(new T.Group());
const attackRadius = ring(scene, 6, 0x81efbc, 0.65, 0.07);
const snowPositions = new Float32Array(90 * 3);
for (let i = 0; i < snowPositions.length; i += 3) {
  snowPositions[i] = Math.random() * 40 - 20;
  snowPositions[i+1] = Math.random() * 12;
  snowPositions[i+2] = Math.random() * 36 - 18;
}
const snowGeometry = new T.BufferGeometry();
snowGeometry.setAttribute('position', new T.BufferAttribute(snowPositions,3));
const snow = new T.Points(snowGeometry,new T.PointsMaterial({color:0xfff7e8,size:0.075,transparent:true,opacity:0.8,depthWrite:false}));
scene.add(snow);
const stoneModel = new Model();
for (let i=0;i<5;i++) stoneModel.lump(0x9aaeb2,quarry.x+(i%3)*0.65-0.8,0.3+(i%2)*0.13,quarry.z+Math.floor(i/3)*0.65,0.55,0.6,0.5);
const quarryMesh=stoneModel.mesh(scene);
const cursor = ring(scene, 0.488, 0xffffce, 1, 0.063);
cursor.visible = false;
let scale = 1;

export function mark(x, z) {
  cursor.position.set(x, 0.133, z);
  cursor.material.opacity = 1;
  cursor.visible = true;
}

let w = innerWidth,
  h = innerHeight;
export let revision = 0;
function projection() {
  const width =
    Math.min(54, Math.max(w < 600 ? 16.7 : 18, Math.min(34, (22 * w) / h), (w / h) * 17.6)) * scale;
  camera.right = width / 2;
  camera.left = -width / 2;
  camera.top = (width * h) / w / 2;
  camera.bottom = -camera.top;
  camera.updateProjectionMatrix();
}
function resize() {
  w = canvas.clientWidth || innerWidth;
  h = canvas.clientHeight || innerHeight;
  const ratio = Math.min(
    devicePixelRatio,
    handheld ? 1.55 : 1.75,
    Math.sqrt((handheld ? 1290000 : 3600000) / (w * h))
  );
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  projection();
  revision++;
}
resize();
new ResizeObserver(resize).observe(canvas);
canvas.addEventListener('webglcontextrestored', () => {
  shadowDue = 0;
  revision++;
});
export function zoom(delta) {
  scale = T.MathUtils.clamp(scale + delta, 0.61, 1.47);
  projection();
}
export function resetZoom() {
  scale = 1;
  projection();
}
export function inView(pos, margin = 4) {
  return (
    Math.abs(pos.x - focus.x) <= camera.right + margin &&
    Math.abs(pos.z - focus.z) <= camera.top * 1.47 + margin
  );
}
export function bounds(margin) {
  const dx = camera.right + margin,
    dz = camera.top * 1.47 + margin;
  return { left: focus.x - dx, right: focus.x + dx, top: focus.z - dz, bottom: focus.z + dz };
}
export function world(x, y) {
  ray.setFromCamera({ x: (x / w) * 2 - 1, y: 1 - (y / h) * 2 }, camera);
  const hit = ray.ray.intersectPlane(ground, vector);
  return { x: hit.x, z: hit.z };
}
export function screen(x, z, height = 0) {
  vector.set(x, height, z).project(camera);
  return {
    x: Math.round((w * (1 + vector.x)) / 2),
    y: Math.round((h * (1 - vector.y)) / 2),
  };
}

let townKey = '',
  buildList = [],
  raisedId = '';
export function setTown(state, raised) {
  shadowDue = 0;
  const map = village(state);
  const houses = map.houses.map(([x, z, yaw]) => ({
    id: 'house',
    key: 'home' + x + ',' + z,
    x,
    z,
    yaw,
    r: 1.1,
  }));
  buildList = [...map.buildings, ...houses];
  raisedId = raised;
  townKey = '';
  while (inhabitants.length < Math.min(houses.length + 1, 10)) {
    inhabitants.push(unit(scene, 'villager'));
  }
}

function syncTown(state) {
  const cell = cellAt(focus.x, focus.z);
  const key = [cell.i, cell.j, Math.round(camera.right), Math.round(camera.top)].join('/');
  if (key === townKey) return;
  townKey = key;
  const active = new Set();
  for (const site of buildList) {
    if (!inView(site, 18)) continue;
    const id = site.key || site.id;
    active.add(id);
    const level = site.key
      ? 1
      : site.workplace
        ? Number(operational(state, id))
        : Math.min(state.levels[id] || 0, { hall: 5, range: 5, mill: 3, walls: 5 }[id] || 8);
    const previous = terrainItems.get(id);
    if (
      previous?.level === level &&
      previous.root.position.x === site.x &&
      previous.root.position.z === site.z
    )
      continue;
    if (previous) release(previous.root);
    const root = building(town, site, level);
    if (raisedId && (id === raisedId || site.key)) {
      root.scale.y = 0.03;
      motions.push({ root, age: 0 });
    }
    terrainItems.set(id, { root, level, site });
  }
  for (const [id, entry] of terrainItems)
    if (!active.has(id)) {
      release(entry.root);
      terrainItems.delete(id);
    }
  raisedId = '';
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
  if (!inView({ x, z }, 1)) return;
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
export function render(time, dt, state, night) {
  const { player, helmets } = state;
  const follow = T.MathUtils.clamp(1 - camera.right / 25, 0.24, 0.87);
  const margin = Math.max(camera.right - 3.41, 2);
  const bias = Math.max(0, Math.abs(player.x) - 9) * 0.52 * Math.sign(player.x);
  const fx =
    Math.abs(player.x) > 18
      ? player.x - Math.sign(player.x) * Math.min(2, margin)
      : T.MathUtils.clamp(player.x * follow + bias, player.x - margin, player.x + margin);
  const depth = Math.max(3, camera.top * 1.45 - 4.2);
  const fz = T.MathUtils.clamp(
    player.z * follow + Math.sign(player.z) * Math.max(0, Math.abs(player.z) - 6) * (1 - follow),
    player.z - depth,
    player.z + depth
  );
  focus.lerp(
    vector.set(fx, 0, fz),
    initialized && Math.hypot(focus.x - fx, focus.z - fz) < 25 ? 1 - Math.exp(-dt * 5) : 1
  );
  const target = sun.target.position;
  if (target.distanceTo(focus) > 5) {
    shadowDue = 0;
    target.copy(focus).round();
    sun.position.set(-19, 21, 14).add(target);
  }
  syncTown(state);
  for (const { root, site } of terrainItems.values()) {
    if (root.userData.ad) root.userData.ad.visible = state.market.ads > 0 || state.market.fair > 0;
    const piles = root.userData.piles;
    if (!piles) continue;
    const fraction =
      site.id === 'treasury'
        ? state.treasury / capacity(state, 'vault')
        : state.stores[site.lane] / capacity(state, 'depot');
    piles.forEach((item, i) => {
      item.visible = fraction > i / 3;
      item.scale.y = 0.3 + 0.95 * T.MathUtils.clamp(fraction * 3 - i, 0, 1);
    });
  }
  camera.position.set(focus.x, 35, focus.z + 37);
  camera.lookAt(focus);
  camera.updateMatrixWorld();
  initialized = true;
  quarryMesh.visible = !(state.quarryCooldown>0);
  const mining=state.player.mining || Math.max(0,...state.workers.filter(w=>w.role==='miner').map(w=>w.mining || 0));
  const shake=mining>0 ? Math.sin(time*24)*0.06 : 0;
  quarryMesh.position.x=shake;
  quarryMesh.scale.setScalar(mining>0 ? 1-mining*0.06 : 1);
  snow.position.set(player.x,0,player.z);
  for (let i=1;i<snowPositions.length;i+=3) snowPositions[i]=(snowPositions[i]+12-dt*1.3)%12;
  snowGeometry.attributes.position.needsUpdate=true;
  attackRadius.position.set(player.x,0.22,player.z);
  const ready = !state.emergencyCooldown;
  attackRadius.material.color.setHex(ready ? 0x81efbc : 0x798caf);
  attackRadius.material.opacity = ready ? 0.63+0.15*Math.sin(time*3) : 0.32;
  hero.root.visible = attackRadius.visible = player.hp > 0;
  hero.root.position.set(player.x, player.y, player.z);
  hero.root.rotation.y = player.angle;
  hero.animate(time, player.pace, helmets, player.gold || state.coins);
  const load=player.stoneLoad || 0;
  while(stonePack.children.length>load) stonePack.children.at(-1).removeFromParent();
  while(stonePack.children.length<load) {
    const rock=rockPrototype.clone();
    rock.position.set(0,stonePack.children.length*0.26,0);
    stonePack.add(rock);
  }
  sun.color.copy(sunColor).lerp(moonColor, night);
  sun.intensity = 2.44 - night * 0.73;
  sky.color.copy(daySky).lerp(nightSky, night);
  sky.groundColor.copy(dayGround).lerp(nightGround, night);
  scene.fog.color.copy(amber).lerp(haze, night);
  scene.background.copy(scene.fog.color);
  lighting(night);
  animateTown(town, time, state.gate > 0);
  stream(time, state, dt, focus, camera);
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
  if (time >= shadowDue) {
    renderer.shadowMap.needsUpdate = true;
    shadowDue = time + (handheld ? 1 / 20 : 1 / 40);
  }
  renderer.render(scene, camera);
}

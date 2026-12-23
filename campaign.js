import { routes, districts, sites, towers, limit, visible, riverX, crossings } from './map.js';
import { clamp, distance } from './navigation.js';
import { bagSize } from './economy.js';
import { patrol, engage, reinforce, deploy } from './army.js';

export const cycle = 60;
export const daylight = 36;
export const price = (site, level) => site.cost * (site.id === 'hall' ? level : level + 1);
export const maxHP = (levels) => 100 + 45 * (levels.hall - 1);
export const gateHP = (levels) => levels.walls * 65;
export const towerHP = (level) => (level ? 36 + level * 24 : 0);
export const income = (levels) => 5 * levels.hall + 10 * levels.mill + 15 * (levels.west + levels.grove);
export const openRoads = (levels) => 2 + levels.west + levels.grove;
const key = 'alderwatch-twin-fords-v1';
const oldKey = 'alderwatch-helmet-run';
const keep = sites.find((s) => s.id === 'hall'),
  gate = sites.find((s) => s.id === 'walls');

function fresh() {
  return {
    version: 2,
    coins: 15,
    helmets: 0,
    levels: {
      hall: 1,
      north: 0,
      south: 0,
      range: 0,
      mill: 0,
      walls: 0,
      west: 0,
      grove: 0,
      orchard: 0,
      lookout: 0,
    },
    day: 1,
    clock: 0,
    phase: 'day',
    hp: 100,
    gate: 0,
    cooldown: 0,
    fired: 0,
    player: { x: 0, z: 1, angle: -0.491, pace: 0, y: 0 },
    enemies: [],
    drops: [
      { id: 1, x: 2.08, z: 0.87, value: 1 },
      { id: 2, x: 3.79, z: 1.63, value: 1 },
    ],
    sent: 0,
    bridge: 0,
    next: 1.3,
    ids: 2,
    army: [],
    workers: [],
    training: { collector: 1, trader: 1 },
    stock: 0,
    towerHealth: { north: 0, south: 0, orchard: 0, lookout: 0 },
    best: 1,
    roadTimers: { west: 8, grove: 8 },
  };
}

export function load() {
  const state = fresh();
  try {
    const data = JSON.parse(localStorage.getItem(key)) || JSON.parse(localStorage.getItem(oldKey));
    if (!data?.levels) return state;
    if (data.version === 2) return { ...state, ...data };
    for (const site of sites) {
      if (site.id === 'market') continue;
      state.levels[site.id] = clamp(
        Number(data.levels[site.id]) || 0,
        site.id === 'hall' ? 1 : 0,
        limit(state.levels, site)
      );
    }
    state.coins = Math.max(0, Number(data.coins) || 0) + (data.day ? 0 : 15);
    state.helmets = Math.min(bagSize(state.levels), Number(data.helmets) || 0);
    state.stock = Math.max(0, data.helmets - state.helmets) || 0;
    state.hp = data.hp ?? maxHP(state.levels);
    state.gate = data.gate ?? gateHP(state.levels);
    if (data.player) Object.assign(state.player, data.player);
    state.day = state.best = data.day || 1;
    if (['day', 'night', 'lost'].includes(data.phase)) state.phase = data.phase;
    if (state.phase === 'night') state.clock = daylight;
    state.enemies = (data.enemies || []).map((e) => ({ ...e, type: e.brute ? 'brute' : 'raider' }));
    if (data.drops) state.drops = data.drops.map((d) => ({ ...d, id: ++state.ids, value: d.value || 1 }));
    for (const site of towers) state.towerHealth[site.id] = towerHP(state.levels[site.id]);
  } catch {
    // Browser storage may be disabled.
  }
  return state;
}

export function save(state) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function replay(state) {
  const next = fresh();
  const { coins, helmets, levels, workers, training, stock, best, army } = state;
  for (const site of towers) next.towerHealth[site.id] = towerHP(levels[site.id]);
  Object.assign(state, next, {
    coins,
    helmets,
    levels,
    workers,
    training,
    stock,
    best,
    army,
    hp: maxHP(levels),
    gate: gateHP(levels),
    drops: [],
  });
  reinforce(state);
  for (const worker of workers) {
    worker.path = [];
    worker.targetId = null;
  }
}

export function recruit(units, levels) {
  const timers = new Map(units.map((unit) => [unit.id, unit.timer]));
  units.length = 0;
  for (const site of towers) {
    const id = site.id,
      level = levels[id];
    if (!level || !visible(levels, site)) continue;
    units.push({
      id,
      x: site.x,
      z: site.z,
      height: 2.38 + level * 0.37,
      range: 5.9 + level * 0.23,
      damage: 1 + level,
      cooldown: Math.max(0.53, 1 - level * 0.064),
      timer: timers.get(id) ?? 0.25,
    });
  }
  for (let i = 0; i < levels.range; i++) {
    const side = i % 2 ? -1 : 1;
    units.push({
      id: 'archer',
      x: 3.15 - 0.8 * Math.floor(i / 2),
      z: 0.81 + side * (1.24 + 0.28 * Math.floor(i / 2)),
      range: 6.11,
      damage: 2,
      cooldown: 0.87,
      timer: timers.get('archer') ?? i * 0.11,
      height: 1,
    });
  }
}

function spawn(state, lane) {
  const i = state.sent++;
  const brute = state.day >= 2 && (i + 1) % (state.day >= 5 ? 4 : 6) === 0;
  const elite = state.phase === 'night';
  const flying = !brute && i >= 6 && (i % 5 === 1 || (elite && i % 8 === 2));
  const type = brute ? 'brute' : flying ? 'wing' : i % 7 === 3 ? 'ranger' : 'raider';
  const base = 2 + (state.day - 1) * 2.45 + Math.max(0, state.day - 5) * 1.65;
  const hp = Math.ceil(base * (brute ? 2.1 : flying ? 0.86 : 1) * (elite ? 1.16 : 1));
  const offset = ((i % 3) - 1) * 0.56;
  const [x, z] = routes[lane][0];
  state.enemies.push({
    lane,
    type,
    step: 1,
    x: lane < 2 ? 17.1 : x,
    z: lane < 2 ? routes[lane][1][1] + offset : z,
    offset,
    hp,
    max: hp,
    brute,
    attack: 0.26,
    hit: 0,
    angle: Math.PI,
    speed: Math.min(3.16, 1.49 + state.day * 0.106) * (brute ? 0.75 : flying ? 1.24 : 1),
  });
}

function waves(state, dt) {
  const dark = state.phase === 'night';
  state.next -= dt;
  if (state.next <= 0) {
    spawn(state, state.bridge || 0);
    state.bridge = state.bridge ? 0 : 1;
    state.next = Math.max(0.48, 1.99 - (state.day - 1) * 0.193) * (dark ? 0.63 : 1);
  }
  districts.forEach((district, i) => {
    if (!state.levels[district.id]) return;
    state.roadTimers[district.id] -= dt;
    if (state.roadTimers[district.id] <= 0) {
      spawn(state, i + 2);
      state.roadTimers[district.id] = Math.max(1.69, 5.65 - state.day * 0.32) * (dark ? 0.69 : 1);
    }
  });
}

function march(state, enemy, dt, events) {
  const tower = towers[enemy.lane];
  const fortified = state.towerHealth[tower.id] > 0;
  const flying = enemy.type === 'wing';
  const blocked = !flying && enemy.lane < 2 && state.gate > 0 && enemy.x >= gate.x - 0.23;
  const gateContact = blocked && enemy.x < gate.x + 1.09 && Math.abs(enemy.z - gate.z) < 1.64;
  const towerDist = distance(enemy, tower);
  const attackingTower =
    !flying && fortified && towerDist < 3.6 && (enemy.lane >= 2 || enemy.x >= tower.x - 0.35);
  const target = attackingTower ? tower : gateContact ? gate : keep;
  const attacking = attackingTower ? towerDist < 1.48 : gateContact || distance(enemy, keep) < 2.99;
  enemy.hit = Math.max(0, enemy.hit - dt);
  if (engage(state, enemy, dt, events)) return;
  enemy.moving = !attacking;
  if (attacking) {
    enemy.angle = Math.atan2(enemy.z - target.z, target.x - enemy.x);
    enemy.attack -= dt;
    if (enemy.attack <= 0) {
      const damage = (enemy.brute ? 10 : 4) + Math.floor(state.day * 0.93);
      if (attackingTower) {
        const id = tower.id;
        state.towerHealth[id] = Math.max(0, state.towerHealth[id] - damage);
        if (!state.towerHealth[id]) {
          state.levels[id] = 0;
          events.push({ type: 'destroyed', target: tower });
        }
      } else if (gateContact) {
        state.gate = Math.max(0, state.gate - damage);
        if (!state.gate) events.push({ type: 'breach' });
      } else state.hp = Math.max(0, state.hp - damage);
      enemy.attack = 1.1;
      events.push({ type: 'hit', target, value: damage });
    }
    return;
  }
  const path = routes[enemy.lane];
  const [x, z] = path[enemy.step];
  const dx = (flying ? keep.x : attackingTower ? tower.x : x) - enemy.x;
  const dz = (flying ? keep.z : attackingTower ? tower.z : z + enemy.offset) - enemy.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.12) {
    enemy.step = Math.min(enemy.step + 1, path.length - 1);
    return;
  }
  const step = Math.min(dt * enemy.speed, d);
  enemy.x += (step * dx) / d;
  enemy.z += (step * dz) / d;
  enemy.angle = Math.atan2(-dz, dx);
}

function shoot(state, source, range, damage, events) {
  let d = range,
    target = null;
  for (const enemy of state.enemies) {
    const next = distance(source, enemy);
    if (enemy.hp > 0 && next < d) {
      d = next;
      target = enemy;
    }
  }
  if (!target) return false;
  target.hp -= damage;
  target.hit = 0.134;
  events.push({ type: 'shot', source, target });
  return true;
}

function resolve(state, events) {
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const target = state.enemies[i];
    if (target.hp > 0) continue;
    state.enemies.splice(i, 1);
    const x = clamp(target.x, -20.62, 17);
    let z = Math.min(16.5, target.z);
    if (target.type === 'wing' && Math.abs(x - riverX(z)) < 2.5) {
      z = crossings[target.lane] ?? crossings[0];
    }
    const value = target.brute ? 3 : 1;
    const pile = state.drops.find((d) => Math.hypot(x - d.x, z - d.z) < 0.98);
    if (pile) pile.value += value;
    else state.drops.push({ id: ++state.ids, x, z, value });
    events.push({ type: 'kill', target });
  }
  if (state.hp <= 0) {
    state.phase = 'lost';
    events.push({ type: 'lost' });
  }
}

function tick(state, dt, events) {
  state.clock += dt;
  if (state.clock >= cycle) {
    state.clock -= cycle;
    state.phase = 'day';
    state.day++;
    state.best = Math.max(state.best, state.day);
    reinforce(state);
    state.hp = Math.min(maxHP(state.levels), state.hp + 20);
    state.gate = gateHP(state.levels);
    for (const site of towers) {
      const cap = towerHP(state.levels[site.id]);
      state.towerHealth[site.id] = Math.min(cap, state.towerHealth[site.id] + Math.ceil(cap * 0.4));
    }
    const reward = income(state.levels);
    state.coins += reward;
    events.push({ type: 'dawn', value: reward });
  } else if (state.clock >= daylight && state.phase === 'day') {
    state.phase = 'night';
    events.push({ type: 'dusk' });
  }
}

export function volley(state) {
  if (state.cooldown > 0 || state.phase === 'lost') return [];
  const events = [];
  for (const target of state.enemies) {
    if (distance(state.player, target) > 7.65) continue;
    target.hp -= 8 + state.levels.range * 2;
    target.hit = 0.16;
    events.push({ type: 'shot', source: state.player, target });
  }
  if (events.length) {
    state.cooldown = 8;
    events.push({ type: 'volley' });
    resolve(state, events);
  }
  return events;
}

export function battle(state, units, dt) {
  const events = [];
  if (state.phase === 'lost') return events;
  tick(state, dt, events);
  waves(state, dt);
  patrol(state, dt, events);
  state.cooldown = Math.max(0, state.cooldown - dt);
  state.fired -= dt;
  if (state.fired <= 0 && shoot(state, state.player, 6.8, 2 + state.levels.range, events)) state.fired = 0.49;
  for (const unit of units) {
    if (unit.id !== 'archer' && !state.towerHealth[unit.id]) continue;
    unit.timer -= dt;
    if (unit.timer <= 0 && shoot(state, unit, unit.range, unit.damage, events)) unit.timer = unit.cooldown;
  }
  for (const enemy of state.enemies) {
    if (enemy.hp > 0) march(state, enemy, dt, events);
  }
  resolve(state, events);
  return events;
}

export function build(state, site) {
  const { levels } = state;
  const id = site.id;
  const level = levels[id];
  const amount = price(site, level);
  if (
    !visible(levels, site) ||
    !Number.isFinite(amount) ||
    level >= limit(levels, site) ||
    state.coins < amount
  )
    return false;
  state.coins -= amount;
  levels[id]++;
  if (id === 'hall') state.hp = maxHP(levels);
  if (id === 'walls') state.gate = gateHP(levels);
  if (site.tower) state.towerHealth[id] = towerHP(levels[id]);
  if (site.clearing) deploy(state);
  return true;
}

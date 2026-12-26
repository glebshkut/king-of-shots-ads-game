import { fenceStones, tickStone } from './stone.js';
import { splash } from './combat.js';
import {staffing, teamSlots} from './staffing.js';
import {hire, crewCount} from './economy.js';
import {enlist, companies, companySize} from './army.js';
import { difficulty, arrivalRatio } from './difficulty.js';
import { world, invalidate, sites, limit, riverX, crossings, roadPoint, atSite, rebuildCost } from './map.js';
import { distance, obstacles, unstick } from './navigation.js';
import { bagSize, payIncome, tickMarket, capacity } from './economy.js';
import { gain, priceStep, hallBonus, workplaceHP, buildingHP, operational, siegeDay } from './progression.js';
import { bazaar, shoppers } from './market.js';
import { patrol, engage, reinforce, deploy, removeFallen } from './army.js';

export const cycle = 60;
export const daylight = 36;
export const price = (site, level = 0) =>
  site.clearing ? site.cost : priceStep(site.cost, site.id === 'hall' ? level - 1 : level);
export const maxHP = (levels) => 1000 + Math.round(450 * hallBonus(levels.hall));
export const gateHP = levels => !levels.walls ? 0 : levels.walls === 1 ? 200 : Math.round(400 * 1.5 ** (levels.walls-2));
export const towerHP = (level) => (level ? 36 + Math.round(gain(level) * 24) : 0);
export const income = (state) =>
  Math.round(5 + 5 * hallBonus(state.levels.hall) + 10 * gain(state.levels.mill)) + world(state).rent;
export const openRoads = (state) => world(state).roads.size;
const key = 'alderwatch-twin-fords-v1';
const oldKey = 'alderwatch-helmet-run';
const keep = sites.find((s) => s.id === 'hall'),
  gate = sites.find((s) => s.id === 'walls');

export function fresh() {
  const state = {
    version: 5,
    stoneRefineryVersion: 1,
    smallVillage: true,
    seed: Math.floor(Math.random() * 0x100000000),
    structureHP: { mill: 0, range: 0 },
    facilities: { ...buildingHP },
    repairs: {},
    hires: {},
    casualties: 0,
    breaches: 0,
    relief: 0,
    coins: 15,
    treasury: 0,
    stones: 0,
    helmets: 0,
    ranks: { saddle: 1, vault: 1, pocket: 1, exchange: 1, depot: 1, warehouse: 1, line: 1, shade: 1 },
    market: bazaar(),
    sold: 0,
    marketTime: 0,
    stores: { 0: 0, 1: 0, main: 0 },
    levels: { hall: 1, north: 0, south: 0, range: 0, mill: 0, walls: 0 },
    land: [],
    layout: {},
    day: 1,
    clock: 0,
    phase: 'day',
    hp: 1000,
    difficulty: 'normal',
    enemyRatio: 0.65,
    emergencyCooldown: 0,
    gate: 0,
    fired: 0,
    player: { hp: 100, x: 0, z: 1, angle: -0.491, pace: 0, y: 0, gold: 0 },
    enemies: [],
    drops: [
      { id: 1, x: 2.08, z: 0.87, value: 1, lane: 0 },
      { id: 2, x: 3.79, z: 1.63, value: 1, lane: 0 },
    ],
    sent: 0,
    bridge: 0,
    next: 1.3,
    siegeIn: 23,
    siegeLane: 0,
    ids: 2,
    army: [],
    workers: [],
    training: { collector: 1, trader: 1, courier: 1, miner: 1 },
    towerHealth: { north: 0, south: 0 },
    best: 1,
    roadTimers: {},
    kills: 0,
  };
  return state;
}

function grow(state, plot) {
  const { i, j, di, dj, from, raid, id } = plot;
  const inbound = state.enemies.filter((e) => e.step < 0).map((e) => [e, roadPoint(state, e.lane, e.step)]);
  state.land.push({ i, j, di, dj, from: from ?? null, raid, rent: plot.rent });
  if (raid) {
    state.roadTimers[id] = 9;
    state.stores[id] = 0;
  }
  invalidate(state);
  const tower = world(state).built.get(id).towerId;
  // Reconnect marching groups to their old waypoint, even if the outer
  // entrance changed direction. Never move an existing enemy back to spawn.
  for (const [e, [x, z]] of inbound) {
    const path = world(state).roads.get(e.lane).approach;
    const index = path.findIndex((p) => p[0] === x && p[1] === z);
    if (index !== 0) e.approaching = false;
    e.step = index < 0 ? -1 : index - path.length;
  }
  state.levels[tower] = 0;
  state.towerHealth[tower] = 0;
  deploy(state);
  for (const u of state.army) {
    u.travelling = true;
    u.path = null;
  }
}

function prepareVillage(state) {
  if (state.version < 5) {
    for (const plot of state.land) plot.rent ??= plot.raid ? 15 : 10;
    delete state.cooldown;
  }
  if (!state.stoneRefineryVersion) {
    const oldMaximum=100+Math.round(45*hallBonus(state.levels.hall));
    state.hp=Math.min(maxHP(state.levels),state.hp/oldMaximum*maxHP(state.levels));
    if(state.levels.walls) {
      const oldGate=Math.round(gain(state.levels.walls)*65);
      state.gate=state.gate/oldGate*gateHP(state.levels);
    }
    state.stoneRefineryVersion=1;
  }
  state.version = 5;
  state.training.courier ??= 1;
  state.training.miner ??= 1;
  state.stones ??= 0;
  state.player.hp ??= 100;
  state.difficulty ??= 'normal';
  state.emergencyCooldown ??= 0;
  state.ranks.warehouse ??= 1;
  state.ranks.saddle ??= 1;
  state.stores.main ??= 0;
  state.siegeIn ??= 23;
  state.siegeLane ??= 0;
  state.breaches ??= 0;
  state.relief ??= 0;
  state.casualties ??= 0;
  state.facilities ??= Object.fromEntries(Object.keys(buildingHP).map((id) => [id, workplaceHP(state, id)]));
  state.repairs ??= {};
  state.hires ??= {};
  state.structureHP ??= { mill: towerHP(state.levels.mill), range: towerHP(state.levels.range) };
  for (const unit of state.army)
    state.hires[unit.type] ??= state.army.filter((u) => u.type === unit.type).length;
  removeFallen(state);
  state.best = Math.max(state.best || 1, state.day);
  state.hp = Math.min(state.hp, maxHP(state.levels));
  state.gate = Math.min(state.gate, gateHP(state.levels));
  for (const id of Object.keys(state.towerHealth))
    state.towerHealth[id] = Math.min(state.towerHealth[id], towerHP(state.levels[id]));
  if (state.hp <= 0) state.phase = 'lost';
  // Preserve every coin and helmet if a previous save used larger increments.
  for (const [name, amount] of [
    ['vault', state.treasury + state.player.gold + state.workers.reduce((n, w) => n + w.gold, 0)],
    ['depot', Math.max(...Object.entries(state.stores).filter(([id]) => id !== 'main').map(([,n]) => n))],
    ['pocket', state.coins],
  ]) {
    while (capacity(state, name) < amount) state.ranks[name]++;
  }
  return state;
}

export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(key)) || JSON.parse(localStorage.getItem(oldKey));
    if (!data?.levels) return fresh();
    if (data.version === 4 || data.version === 5) return prepareVillage(data);
    if (data.version === 3) {
      data.version = 4;
      data.ranks.line = data.ranks.shade = 1;
      data.market = bazaar();
      return prepareVillage(data);
    }
    // Old saves used a single wallet and a single helmet pile. Grow the
    // starting stores as needed rather than discarding surplus supplies.
    const state = fresh();
    state.smallVillage = false;
    if (data.version === 2) {
      for (const field of [
        'day',
        'best',
        'clock',
        'hp',
        'gate',
        'training',
        'fired',
        'next',
        'sent',
        'bridge',
        'ids',
        'phase',
      ]) {
        if (data[field] != null) state[field] = data[field];
      }
    } else {
      state.day = state.best = data.day || 1;
      state.phase = ['lost', 'night'].includes(data.phase) ? data.phase : 'day';
      if (state.phase === 'night') state.clock = daylight;
      state.hp = data.hp ?? 100;
      state.gate = data.gate || 0;
    }
    Object.assign(state.player, data.player);
    for (const id of ['west', 'grove']) {
      if (data.levels[id]) grow(state, { ...world(state).frontier.get(id), raid: true, rent: 15 });
    }
    for (const site of world(state).buildings) {
      if (site.service) continue;
      // Earlier villages could already have upgrades beyond the new hall cap.
      // Keep those levels and require the hall to catch up before the next one.
      const level = Math.max(site.id === 'hall' ? 1 : 0, Number(data.levels[site.id]) || 0);
      state.levels[site.id] = level;
      if (site.tower) state.towerHealth[site.id] = data.towerHealth?.[site.id] ?? towerHP(level);
    }
    invalidate(state);
    const money = Math.max(0, Number(data.coins) || 0) + (data.version !== 2 && !data.day ? 15 : 0);
    state.coins = Math.min(40, money);
    state.treasury = money - state.coins;
    state.ranks.vault = Math.max(1, Math.ceil(state.treasury / 100));
    const helmets = Math.max(0, Number(data.helmets) || 0);
    state.helmets = Math.min(bagSize(state.levels), helmets);
    const stock = (Number(data.stock) || 0) + helmets - state.helmets;
    state.stores[0] = Math.ceil(stock / 2);
    state.stores[1] = stock - state.stores[0];
    state.ranks.depot = Math.max(1, Math.ceil(state.stores[0] / 10));
    state.workers = (data.workers || []).map((w) => ({
      ...w,
      path: [],
      targetId: null,
      assignment: null,
      wait: 0,
      gold: 0,
      lane: null,
    }));
    state.army = (data.army || []).map((u) => ({ ...u, lane: null, assignment: null }));
    deploy(state);
    state.enemies = (data.enemies || [])
      .map((e) => {
        const lane = [0, 1, 'west', 'grove'][e.lane] ?? 0;
        return {
          ...e,
          lane,
          step: typeof lane === 'string' ? 1 : e.step || 1,
          type: e.type || (e.brute ? 'brute' : 'raider'),
        };
      })
      .filter((e) => world(state).roads.has(e.lane));
    state.drops = (data.drops || []).map((d) => ({
      ...d,
      id: ++state.ids,
      value: d.value || 1,
      lane: d.z < 0 ? 0 : 1,
    }));
    state.structureHP = { mill: towerHP(state.levels.mill), range: towerHP(state.levels.range) };
    state.facilities = Object.fromEntries(Object.keys(buildingHP).map((id) => [id, workplaceHP(state, id)]));
    const blocks = obstacles(state);
    for (const actor of [state.player, ...state.drops, ...state.workers]) unstick(actor, blocks);
    return prepareVillage(state);
  } catch {
    return fresh();
  }
}

export function save(state) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function recover(state) {
  state.enemies = [];
  state.breaches = (state.breaches || 0) + 1;
  state.relief = Math.max(0, state.day - Math.floor(siegeDay(state) * 0.45));
  state.next = 5;
  state.siegeIn = 26;
  if (state.phase === 'lost') state.phase = state.clock >= daylight ? 'night' : 'day';
  state.hp = maxHP(state.levels);
  state.gate = gateHP(state.levels);
  const roads = Object.keys(state.roadTimers);
  roads.forEach((id, index) => {
    state.roadTimers[id] = 9 + index * (6.1 / roads.length + 0.31);
  });
}

export function rebuild(state, requested) {
  const site = world(state).byId.get(requested?.id);
  if (!site?.workplace || operational(state, site.id) || !atSite(state, site)) return false;
  const cost = rebuildCost(state, site);
  if (state.coins < cost) return false;
  state.coins -= cost;
  state.repairs[site.id] = (state.repairs[site.id] || 0) + 1;
  state.facilities[site.id] = workplaceHP(state, site.id);
  invalidate(state);
  return true;
}

export function newGame(state) {
  const next = fresh();
  next.enemyRatio = arrivalRatio(state);
  next.difficulty = state.difficulty || 'normal';
  next.best = Math.max(state.best || 1, state.day || 1);
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, next);
  invalidate(state);
}

export function recruit(units, state) {
  const { levels } = state;
  const timers = new Map(units.map((unit) => [unit.id, unit.timer]));
  units.length = 0;
  for (const site of world(state).towers) {
    const id = site.id,
      level = levels[id];
    if (!level) continue;
    units.push({
      id,
      x: site.x,
      z: site.z,
      height: 2.38 + Math.min(level, 8) * 0.37,
      range: 5.9 + Math.min(level, 12) * 0.38,
      splash: Math.min(3, 0.5 + (level-1)*0.4),
      damage: 1 + gain(level) + hallBonus(levels.hall) * 0.45,
      cooldown: Math.max(0.53, 1 - level * 0.064),
      timer: timers.get(id) ?? 0.25,
    });
  }
  for (let i = 0; i < Math.min(5, levels.range); i++) {
    const side = i % 2 ? -1 : 1;
    const camp = world(state).byId.get('range');
    units.push({
      id: 'archer',
      x: camp.slot === 'range' ? 3.15 - 0.8 * Math.floor(i / 2) : camp.x + side * 1.5,
      z:
        camp.slot === 'range'
          ? 0.81 + side * (1.24 + 0.28 * Math.floor(i / 2))
          : camp.z + Math.floor(i / 2) - 0.7,
      range: 6.11,
      damage: 2 + hallBonus(levels.hall) * 0.36 + gain(levels.range - 5) * 0.56,
      cooldown: 0.87,
      timer: timers.get('archer') ?? i * 0.11,
      height: 1,
    });
  }
}

function spawn(state, lane, breaker = false) {
  const i = state.sent++;
  const fronts = Math.max(0, openRoads(state) - 2);
  const day = siegeDay(state);
  const siege = day + Math.floor(Math.sqrt(fronts));
  const boss = !breaker && siege >= 3 && (i + 1) % Math.max(12, 30 - siege) === 0;
  const brute = breaker || boss || (siege >= 2 && (i + 1) % (siege >= 6 ? 5 : 7) === 0);
  const elite = state.phase === 'night';
  const flying = !brute && i >= 6 && (i % 5 === 1 || (elite && i % 8 === 2));
  const type = breaker
    ? 'breaker'
    : boss
      ? 'warlord'
      : brute
        ? 'brute'
        : flying
          ? 'wing'
          : i % 7 === 3
            ? 'ranger'
            : 'raider';
  const base = 3 + (day - 1) * 1.38 + Math.max(0, day - 6) * 0.72 + Math.sqrt(fronts) * 0.75;
  const hp = Math.ceil(
    (base * (breaker ? 4.6 : boss ? 4.2 : brute ? 2.1 : flying ? 0.86 : 1) + (breaker ? 3 : 0)) *
      (elite ? 1.15 : 1) * difficulty(state).health
  );
  const offset = ((i % 3) - 1) * 0.56;
  const road = world(state).roads.get(lane);
  const [x, z] = road.spawn;
  state.enemies.push({
    lane,
    type,
    step: -road.approach.length,
    approaching: true,
    x: x + road.edge.dj * offset,
    z: z + road.edge.di * offset,
    offset,
    hp,
    max: hp,
    brute,
    attack: 0.26,
    hit: 0,
    angle: Math.PI,
    speed:
      difficulty(state).speed * Math.min(3.16, 1.57 + day * 0.106) * (breaker ? 0.91 : boss ? 0.66 : brute ? 0.78 : flying ? 1.24 : 1),
  });
}

function waves(state, dt, events) {
  const dark = state.phase === 'night';
  const day = siegeDay(state);
  const development = state.land.length + state.levels.hall - 1 +
    state.army.length * 0.5 + state.workers.length * 0.5 +
    Object.values(state.towerHealth).filter(hp => hp > 0).length;
  const pressure = Math.min(1.35, 0.3 + development * 0.12 + Math.min(0.2, (state.day - 1) * 0.03));
  dt *= pressure * arrivalRatio(state);
  state.next -= dt * difficulty(state).frequency;
  if (state.next <= 0) {
    spawn(state, state.bridge || 0);
    state.bridge = !state.bridge && world(state).roads.has(1) ? 1 : 0;
    state.next = Math.max(0.43, 1.45 - (day - 1) * 0.135) * (dark ? 0.71 : 1);
  }
  // Paired siege parties arrive independently of the regular bridge traffic.
  // Alternate the target so both approaches can come under pressure.
  state.siegeIn = (state.siegeIn ?? 23) - dt * difficulty(state).siege;
  if (state.siegeIn <= 0) {
    const lane = state.siegeLane ?? 0;
    events.push({ type: 'siege', lane });
    spawn(state, lane, true);
    spawn(state, lane);
    state.siegeLane = !lane && world(state).roads.has(1) ? 1 : 0;
    state.siegeIn = Math.max(9, 19 - day * 0.75) * (dark ? 0.76 : 1);
  }
  const extra = Math.max(0, openRoads(state) - 2);
  for (const id of Object.keys(state.roadTimers)) {
    state.roadTimers[id] -= dt * difficulty(state).frequency;
    if (state.roadTimers[id] <= 0) {
      spawn(state, id);
      state.roadTimers[id] = Math.max(2.65, 4.95 - day * 0.23) * (dark ? 0.72 : 1) * (1 + extra * 0.05);
    }
  }
}

// Group nearby raiders around a shared target. The first attacker chooses
// by distance to the structure's outer wall. A small bonus keeps the next
// raiders focused on an already engaged building, even across adjacent lanes.
const cell = (x, z) => Math.floor(x / 10) + ',' + Math.floor(z / 10);
function validTarget(state, site) {
  if (!site) return false;
  if (site.tower) return state.towerHealth[site.id] > 0;
  if (site.workplace) return operational(state, site.id);
  if (site.id === 'walls') return state.gate > 0;
  if (site.id === 'hall') return state.hp > 0;
  return state.structureHP[site.id] > 0;
}
function defenses(state) {
  const map = world(state);
  if (map.battlements) return map.battlements;
  const buckets = new Map();
  for (const site of map.buildings) {
    if (site.service && !site.workplace) continue;
    for (let i = Math.floor((site.x - 8) / 10); i <= Math.floor((site.x + 8) / 10); i++)
      for (let j = Math.floor((site.z - 8) / 10); j <= Math.floor((site.z + 8) / 10); j++) {
        const key = i + ',' + j;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(site);
      }
  }
  map.battlements = buckets;
  return buckets;
}
export function assaultTarget(state, enemy, rally) {
  if (enemy.approaching) return null;
  const map = world(state);
  const fence = map.byId.get('walls');
  if (fence && state.gate > 0) return fence;
  let tower = null;
  let towerDistance = Infinity;
  for (const site of map.towers) {
    if (!(state.towerHealth[site.id] > 0)) continue;
    const next = distance(enemy,site);
    if (next < towerDistance) { tower = site; towerDistance = next; }
  }
  if (tower) return tower;
  const flying = enemy.type === 'wing';
  let closest = null,
    best = Infinity;
  const candidates = defenses(state).get(cell(enemy.x, enemy.z)) || [];
  for (const site of candidates) {
    if (!validTarget(state, site)) continue;
    if (site.id === 'walls' && (flying || enemy.x < gate.x - 0.4 || Math.abs(enemy.z - gate.z) > 2.78))
      continue;
    const d = distance(enemy, site);
    const edge = d - (site.r || 0.45);
    if (edge > 5.05) continue;
    if (!flying && Math.sign(enemy.x - riverX(enemy.z)) !== Math.sign(site.x - riverX(site.z))) continue;
    const score =
      edge - (enemy.targetId === site.id ? 1.14 : 0) - Math.min(2.16, (rally.get(site.id) || 0) * 1.35);
    if (score < best) {
      closest = site;
      best = score;
    }
  }
  return closest;
}

function damageBuilding(state, target, damage, events) {
  const id = target.id;
  if (id === 'hall') {
    state.hp = Math.max(0, state.hp - damage);
    state.hallAlarm = 8;
  }
  else if (id === 'walls') {
    state.gate = Math.max(0, state.gate - damage);
    if (!state.gate) events.push({ type: 'breach' });
  } else {
    const integrity = target.tower
      ? state.towerHealth
      : target.workplace
        ? state.facilities
        : state.structureHP;
    integrity[id] = Math.max(0, integrity[id] - damage);
    if (!integrity[id]) {
      if (target.tower && state.bombs?.[id]) {
        delete state.bombs[id];
        splash(state,target,32 + state.levels[id]*8,5);
        events.push({type:'explosion',target});
      }
      if (!target.workplace) state.levels[id] = 0;
      if (id === 'market') {
        state.market.lost += state.market.queue.length;
        state.market.queue = [];
        state.market.leaving = [];
        state.market.ads = state.market.streak = state.market.fair = 0;
      }
      invalidate(state);
      events.push({ type: 'destroyed', target });
    }
  }
  events.push({ type: 'hit', target, value: damage });
}
function march(state, enemy, dt, events, rally) {
  const flying = enemy.type === 'wing';
  enemy.hit = Math.max(0, enemy.hit - dt);
  const target = assaultTarget(state, enemy, rally);
  enemy.targetId = target?.id || null;
  if (target) rally.set(target.id, (rally.get(target.id) || 0) + 1);
  if (!enemy.approaching && engage(state, enemy, dt, events, target ? Math.max(0,distance(enemy,target)-(target.r || 0)) : Infinity)) return;
  const reach = target ? (target.r || 0.52) + (enemy.type === 'ranger' ? 1.97 : 0.71) : 0;
  if (target && distance(enemy, target) <= reach) {
    enemy.moving = false;
    enemy.angle = Math.atan2(enemy.z - target.z, target.x - enemy.x);
    enemy.attack -= dt;
    if (enemy.attack <= 0) {
      const damage =
        (enemy.type === 'breaker'
          ? target.id === 'hall'
            ? 5
            : 9
          : enemy.type === 'warlord'
            ? 18
            : enemy.brute
              ? 9
              : 3) + Math.floor(siegeDay(state) * 0.86);
      damageBuilding(state, target, Math.max(1, Math.round(damage * difficulty(state).damage)), events);
      enemy.attack = 1.14;
    }
    return;
  }
  enemy.moving = true;
  const [x, z] = roadPoint(state, enemy.lane, enemy.step);
  const goal = target || (flying && !enemy.approaching ? keep : null);
  const edge = world(state).roads.get(enemy.lane).edge;
  const lateral = enemy.step < 0 && edge.dj;
  const dx = (goal ? goal.x : x + (lateral ? edge.dj * enemy.offset : 0)) - enemy.x;
  const dz = (goal ? goal.z : z + (lateral ? 0 : enemy.offset)) - enemy.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.12) {
    enemy.approaching = false;
    enemy.step = enemy.step === -1 ? 1 : enemy.step + 1;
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
  const threats = state.hallAlarm > 0 ? state.enemies.filter(e => e.hp > 0 && e.targetId === 'hall') : [];
  for (const enemy of threats.length ? threats : state.enemies) {
    const next = distance(source, enemy);
    if (!enemy.approaching && enemy.hp > 0 && next < d) {
      d = next;
      target = enemy;
    }
  }
  if (!target) return false;
  if (source.splash) splash(state,target,damage*0.6,source.splash);
  target.hp -= source.splash ? damage*0.4 : damage;
  target.hit = 0.134;
  events.push({ type: 'shot', source, target });
  return true;
}

function resolve(state, events) {
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const target = state.enemies[i];
    if (target.hp > 0) continue;
    state.enemies.splice(i, 1);
    state.kills++;
    const drop = { x: target.x, z: target.z, lane: target.lane };
    if (Math.abs(drop.x - riverX(drop.z)) < 2.5) drop.z = crossings[drop.z < 0 ? 0 : 1];
    const value = target.type === 'warlord' ? 7 : target.brute ? 3 : 1;
    const pile = state.drops.find((d) => d.lane === drop.lane && distance(d, drop) < 1.19);
    if (pile) pile.value += value;
    else {
      unstick(drop, obstaclesFor(state));
      state.drops.push({ ...drop, id: ++state.ids, value });
    }
    events.push({ type: 'kill', target });
  }
  if (state.hp <= 0) {
    state.phase = 'lost';
    events.push({ type: 'defeat' });
  }
}

function tick(state, dt, events) {
  state.clock += dt;
  tickMarket(state, dt);
  shoppers(state, obstaclesFor(state), dt);
  if (state.clock >= cycle) {
    state.clock -= cycle;
    state.phase = 'day';
    state.day++;
    state.best = Math.max(state.best, state.day);
    reinforce(state);
    state.hp = Math.min(maxHP(state.levels), state.hp + 20);
    if ((state.day-1)%5 === 0) state.gate = gateHP(state.levels);
    for (const site of world(state).towers) {
      const cap = towerHP(state.levels[site.id]);
      state.towerHealth[site.id] = Math.min(cap, state.towerHealth[site.id] + Math.ceil(cap * 0.4));
    }
    for (const id of Object.keys(state.facilities)) {
      if (!operational(state, id)) continue;
      const max = workplaceHP(state, id);
      state.facilities[id] = Math.min(max, state.facilities[id] + Math.ceil(max * 0.32));
    }
    for (const id of ['range', 'mill'])
      if (state.levels[id]) {
        const max = towerHP(state.levels[id]);
        state.structureHP[id] = Math.min(max, state.structureHP[id] + Math.ceil(max * 0.4));
      }
    const reward = income(state);
    events.push({ type: 'dawn', value: payIncome(state, reward), reward });
  } else if (state.clock >= daylight && state.phase === 'day') {
    state.phase = 'night';
    events.push({ type: 'dusk' });
  }
}

function startRespawn(player,events) {
  player.respawn = 10 * 1.5 ** (player.deaths || 0);
  player.deaths = (player.deaths || 0) + 1;
  player.hp = 0;
  events.push({type:'riderDown'});
}
export function armBomb(state,site) {
  if (!site?.tower || !atSite(state,site) || !state.towerHealth[site.id] ||
      state.phase === 'lost' || state.player.hp <= 0 || state.coins < 25 || state.bombs?.[site.id]) return false;
  state.bombs ??= {};
  state.bombs[site.id] = true;
  state.coins -= 25;
  return true;
}
export function emergencyAttack(state) {
  if (state.player.hp <= 0) return [];
  if (state.phase === 'lost' || state.emergencyCooldown > 0) return [];
  state.emergencyCooldown = 12;
  const events = [];
  for (const target of state.enemies) {
    if (target.hp <= 0 || distance(state.player, target) > 6) continue;
    target.hp -= 10 + 2 * hallBonus(state.levels.hall);
    target.hit = 0.3;
    events.push({ type: 'shot', source: state.player, target });
  }
  resolve(state, events);
  return events;
}

export function battle(state, units, dt) {
  const events = [];
  if (state.phase === 'lost') return events;
  if (state.hp <= 0) { resolve(state, events); return events; }
  state.emergencyCooldown = Math.max(0, (state.emergencyCooldown || 0) - dt);
  state.hallAlarm = Math.max(0, (state.hallAlarm || 0) - dt);
  const p = state.player;
  if (p.hp <= 0) {
    if (!(p.respawn > 0)) startRespawn(p,events);
    p.respawn = Math.max(0,p.respawn-dt);
    if (!p.respawn) Object.assign(p,{x:keep.door[0],z:keep.door[1],hp:100,pace:0});
  } else p.hp = Math.min(100, (p.hp ?? 100) + dt * (distance(p,keep) < 6 ? 4 : 0.65));
  for (const site of ['crew','army']) {
    const office = staffing(state,site);
    teamSlots(state,site);
    office.time += dt;
    if (!office.enabled || !operational(state,site)) continue;
    for (const [kind,target] of Object.entries(office.targets)) {
      if (site === 'crew') {
        while (crewCount(state,kind)<target && hire(state,kind,false,null,true)) {}
      } else {
        const company = companies.find(c => c.id === kind);
        while (companySize(state,kind)<target && enlist(state,company,null,true)) {}
      }
    }
  }
  tickStone(state,dt);
  tick(state, dt, events);
  waves(state, dt, events);
  patrol(state, dt, events, obstaclesFor(state));
  state.fired -= dt;
  if (
    p.hp > 0 && state.fired <= 0 &&
    shoot(state, state.player, 6.8, 2 + gain(state.levels.range) + hallBonus(state.levels.hall) * 0.8, events)
  )
    state.fired = 0.44;
  for (const unit of units) {
    if (unit.id === 'archer' ? !state.levels.range : !state.towerHealth[unit.id]) continue;
    unit.timer -= dt;
    if (unit.timer <= 0 && shoot(state, unit, unit.range, unit.damage, events)) unit.timer = unit.cooldown;
  }
  const rally = new Map();
  for (const foe of state.enemies) if (foe.targetId && foe.hp > 0) rally.set(foe.targetId, 1);
  for (const enemy of state.enemies) {
    if (enemy.burning > 0) {
      enemy.burning = Math.max(0,enemy.burning-dt);
      enemy.hp -= dt*2;
    }
    if (enemy.hp > 0) march(state, enemy, dt, events, rally);
    if (!state.hp) break;
  }
  if (p.hp <= 0 && !p.respawn) startRespawn(p,events);
  for (const worker of state.workers.filter(w => w.hp === 0)) {
    if (worker.gold) state.treasury += worker.gold;
    if (worker.stoneLoad) { state.refining ??=[]; state.refining.push({amount:worker.stoneLoad,left:10}); }
    if (worker.load) state.drops.push({id:++state.ids,x:worker.x,z:worker.z,lane:worker.lane ?? 0,value:worker.load});
  }
  if (state.workers.some(w => w.hp === 0)) state.workers = state.workers.filter(w => w.hp !== 0);
  removeFallen(state);
  resolve(state, events);
  return events;
}

export function obstaclesFor(state) {
  const map = world(state);
  return (map.blocks ??= obstacles(state));
}
export function build(state, requested) {
  if (state.phase === 'lost' || state.hp <= 0) return false;
  const site = world(state).byId.get(requested?.id);
  if (!site || site.service || !(atSite(state,site) || (site.id==='walls' && atSite(state,world(state).byId.get('refinery'))))) return false;
  const { levels } = state;
  const id = site.id,
    level = levels[id] || 0;
  if (id === 'walls' && !level && state.day < 6) return false;
  const cost = price(site, level);
  if (!Number.isFinite(cost) || level >= limit(levels, site) || state.coins < cost) return false;
  const stoneCost = id === 'walls' ? fenceStones(level) : 0;
  if ((state.stones || 0)<stoneCost) return false;
  state.coins -= cost;
  state.stones = (state.stones || 0)-stoneCost;
  if (site.clearing) {
    grow(state, site);
    return true;
  }
  levels[id] = level + 1;
  if (id === 'hall') {
    state.hp = maxHP(levels);
    for (const code of Object.keys(state.facilities))
      if (operational(state, code)) state.facilities[code] = workplaceHP(state, code);
  }
  if (id === 'mill' || id === 'range') state.structureHP[id] = towerHP(levels[id]);
  if (id === 'walls') state.gate = gateHP(levels);
  if (site.tower) state.towerHealth[id] = towerHP(levels[id]);
  invalidate(state);
  return true;
}

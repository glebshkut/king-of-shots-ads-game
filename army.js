import { splash } from './combat.js';
import { staffing, teamSlots, remaining, pay } from './staffing.js';
import { difficulty } from './difficulty.js';
import { world, onsite, door } from './map.js';
import { priceStep, relativeStrength, hallBonus, recordHire, nextHire, siegeDay } from './progression.js';
import { distance, route } from './navigation.js';

export const companies = [
  {
    id: 'guard',
    name: 'Shield guard',
    targets: 'Ground',
    cost: 15,
    hp: 46,
    damage: 4,
    range: 1.61,
    speed: 2.4,
    delay: 1.15,
    icon: 'guard',
  },
  {
    id: 'ranger',
    name: 'Sky archer',
    targets: 'Air',
    cost: 20,
    hp: 25,
    damage: 8,
    range: 6.2,
    speed: 2.72,
    delay: 0.81,
    icon: 'bow',
  },
  {
    id: 'wing',
    name: 'Winged lancer',
    targets: 'Air & ground',
    cost: 40,
    hp: 30,
    damage: 3,
    range: 2.3,
    speed: 4.12,
    delay: 0.84,
    icon: 'wing',
  },
  { id: 'healer', name: 'Field healer', targets: 'Wounded allies', cost: 30, hp: 32,
    damage: 0, range: 5, speed: 2.65, delay: 1.25, icon: 'sun' },
  {id:'marksman',name:'Longbow guard',targets:'Ground',cost:25,hp:28,damage:6,range:7,speed:2.6,delay:1.1,icon:'bow'},
  {id:'fire',name:'Fire thrower',targets:'Ground',cost:40,hp:30,damage:5,range:6,speed:2.4,delay:1.8,icon:'sun',splash:1.7},
];
const classes = Object.fromEntries(companies.map((c) => [c.id, c]));
export const companySize = (state, id) => state.army.filter((w) => w.type === id).length;
export const troopLimit = (state) =>
  10 + 2 * ((state.doctrine || 1)-1) + state.levels.hall * 2 + Math.min(state.land.length * 2, 4 * state.levels.hall);
export const unitCost = (state, kind) => Math.ceil(kind.cost * (1 + 0.4 * ((state.doctrine || 1)-1)));
export const maxUnitHP = (unit) => Math.ceil(classes[unit.type].hp * strength(unit.tier));
const strength = (tier = 1) => 1 + 0.35 * (tier-1);
export const doctrinePrice = state => 200 * (state.doctrine || 1);
export function upgradeTroops(state) {
  const level = state.doctrine || 1;
  if (!onsite(state,'army') || level >= state.levels.hall+1 || !pay(state,doctrinePrice(state),true)) return false;
  state.doctrine = level+1;
  for (const unit of state.army) {
    const fraction = unit.hp/maxUnitHP(unit);
    unit.tier = state.doctrine;
    unit.hp = Math.min(maxUnitHP(unit),fraction*maxUnitHP(unit));
  }
  return true;
}
export const altitude = (actor) => (actor.type === 'wing' ? 2.27 : 0);

export function deploy(state) {
  const roads = [...world(state).roads.keys()];
  const counts = new Map(),
    positions = new Map();
  for (const u of state.army) {
    if (u.assignment != null && world(state).roads.has(u.assignment)) {
      const key = u.type + '/' + u.assignment;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  for (const u of state.army) {
    const load = (lane) => counts.get(u.type + '/' + lane) || 0;
    let lane = u.assignment;
    if (!world(state).roads.has(lane)) {
      lane = roads.reduce((best, id) => (load(id) < load(best) ? id : best), roads[0]);
      counts.set(u.type + '/' + lane, load(lane) + 1);
    }
    if (lane !== u.lane) {
      u.lane = lane;
      u.forward = false;
      u.travelling = true;
      u.path = null;
    }
    const position = positions.get(lane) || 0;
    positions.set(lane, position + 1);
    u.offset = (((position + 1) % 3) - 1) * 0.57;
  }
}
export function post(state, unit, lane) {
  if (!onsite(state, 'army') || !state.army.includes(unit)) return false;
  if (lane !== null && !world(state).roads.has(lane)) return false;
  unit.assignment = lane;
  deploy(state);
  return true;
}

export function enlist(state, kind, lane = null, automatic = false, expand = false) {
  if (!(automatic ? state.facilities.army > 0 : onsite(state,'army'))) return false;
  const office = staffing(state,'army');
  const slots = teamSlots(state);
  if (lane !== null && !world(state).roads.has(lane)) return false;
  kind = classes[kind?.id];
  if (!kind) return false;
  const occupied = new Set(state.army.map(unit => unit.slot));
  let slot = expand ? -1 : slots.findIndex((entry,index) => entry.kind === kind.id && !occupied.has(index) &&
    (!automatic || remaining(office,index) === 0));
  if (automatic && slot < 0) return false;
  const owned = slots.filter(entry => entry.kind === kind.id).length;
  if (slot < 0 && owned >= troopLimit(state)) return false;
  const cost = unitCost(state, kind);
  if (companySize(state, kind.id) >= troopLimit(state) || !pay(state,cost,automatic)) return false;
  office.targets[kind.id] = owned + (slot < 0 ? 1 : 0);
  if (slot < 0) slot = slots.length;
  if (automatic) lane = slots[slot].lane;
  slots[slot] = {kind: kind.id, hired: office.time, lane};
  recordHire(state, kind.id);
  state.army.push({
    ...door(world(state).byId.get('army')),
    type: kind.id, slot,
    tier: state.doctrine || 1,
    hp: maxUnitHP({type:kind.id,tier:state.doctrine}),
    timer: 0,
    angle: 0,
    hit: 0,
    assignment: lane,
    efficiency: 1,
  });
  deploy(state);
  return true;
}

function approach(actor, target, step) {
  const dx = target.x - actor.x,
    dz = target.z - actor.z;
  const d = Math.hypot(dx, dz);
  actor.angle = Math.atan2(-dz, dx);
  actor.moving = d > 0.03;
  if (d > 0.001) {
    actor.x += dx * Math.min(1, step / d);
    actor.z += dz * Math.min(1, step / d);
  }
}

export function patrol(state, dt, events, blocks) {
  const shelters = world(state).buildings.filter(site =>
    site.tower ? state.towerHealth[site.id] > 0 :
    site.workplace ? state.facilities[site.id] > 0 :
    site.service || state.levels[site.id] > 0);
  for (const u of state.army) {
    if (u.hp <= 0) continue;
    const maximum = maxUnitHP(u);
    if (u.hp < maximum) {
      let nearest, gap = Infinity;
      for (const site of shelters) {
        const d = distance(u,site) - site.r;
        if (d < gap) { nearest = site; gap = d; }
      }
      if (gap <= 3) u.hp = Math.min(maximum,u.hp + maximum * 0.065 * dt);
      if (u.hp < maximum * 0.35) u.retreating = true;
      if (u.retreating && u.hp < maximum * 0.85 && nearest) {
        if (gap > 3) {
          const goal = door(nearest);
          const waypoint = altitude(u) ? goal : route(u,goal,blocks)[0];
          if (waypoint) approach(u,waypoint,classes[u.type].speed*dt);
        } else u.moving = false;
        u.travelling = true; u.path = null;
        continue;
      }
      u.retreating = false;
    }
    const spec = classes[u.type];
    u.timer -= dt;
    u.hit = Math.max(0, u.hit - dt);
    if (u.type === 'healer') {
      const allies = state.army.filter(v => v.hp > 0 && v !== u && v.lane === u.lane);
      const patients = allies.filter(v => distance(u,v) <= spec.range && v.hp < maxUnitHP(v));
      patients.sort((a,b) => a.hp/maxUnitHP(a) - b.hp/maxUnitHP(b));
      if (patients.length && u.timer <= 0) {
        const patient = patients[0];
        patient.hp = Math.min(maxUnitHP(patient), patient.hp + 8*strength(u.tier));
        events.push({type:'heal',target:patient});
        u.timer = spec.delay;
      }
      const hall = world(state).byId.get('hall');
      const front = allies.filter(v=>v.type !== 'healer').sort((a,b)=>distance(b,hall)-distance(a,hall))[0];
      const anchor = front || world(state).roads.get(u.lane).near;
      const length = Math.max(1,distance(anchor,hall));
      const goal = {x:anchor.x + 3*(hall.x-anchor.x)/length,z:anchor.z + 3*(hall.z-anchor.z)/length};
      u.moving = false;
      if (distance(u,goal)>0.7) {
        const waypoint = route(u,goal,blocks)[0];
        if (waypoint) approach(u,waypoint,spec.speed*dt);
      }
      continue;
    }
    let nearest = null;
    let reach = spec.range + 1.91;
    const threats = state.hallAlarm > 0 ? state.enemies.filter(e => e.hp > 0 && e.targetId === 'hall') : [];
    if (threats.length) reach = Infinity;
    for (const foe of threats.length ? threats : state.enemies) {
      if (
        foe.hp <= 0 ||
        foe.approaching ||
        (['guard','marksman','fire'].includes(u.type) && altitude(foe)) ||
        (u.type === 'ranger' && !altitude(foe))
      )
        continue;
      // Foot soldiers intercept enemies on their road. Flyers can change lanes.
      if (!threats.length && !altitude(u) && foe.lane !== u.lane) continue;
      const d = distance(u, foe);
      if (d < reach) {
        reach = d;
        nearest = foe;
      }
    }
    u.moving = false;
    if (nearest && reach <= spec.range) {
      u.angle = Math.atan2(u.z - nearest.z, nearest.x - u.x);
      if (u.timer <= 0) {
        u.timer = spec.delay;
        if (spec.splash) splash(state,nearest,3*strength(u.tier),spec.splash,true);
        nearest.hp -= spec.damage * strength(u.tier) * (1 + 0.18 * hallBonus(state.levels.hall)) * (u.efficiency ?? 1);
        nearest.hit = 0.14;
        events.push({ type: spec.range > 3 ? 'shot' : 'strike', source: u, target: nearest });
      }
      continue;
    }
    const road = world(state).roads.get(u.lane);
    const post = u.forward ? road.far : road.near;
    const vertical = road.plot && road.edge.dj;
    const goal = { x: post.x + (vertical ? u.offset : 0), z: post.z + (vertical ? 0 : u.offset) };
    if (threats.length && nearest) {
      if (altitude(u)) approach(u, nearest, dt * spec.speed);
      else {
        const path = route(u, nearest, blocks);
        if (path.length) approach(u, path[0], dt * spec.speed * 1.45);
      }
      u.moving = true;
      continue;
    }
    if (u.travelling && !altitude(u)) {
      u.path ??= route(u, road.near, blocks);
      if (!u.path.length) u.travelling = false;
      else {
        approach(u, u.path[0], dt * spec.speed * 1.45);
        if (distance(u, u.path[0]) < 0.18) u.path.shift();
        continue;
      }
    }
    if (nearest && (altitude(u) || !altitude(nearest))) {
      approach(u, nearest, spec.speed * dt);
    } else {
      if (distance(u, goal) < 0.17) u.forward = !u.forward;
      approach(u, goal, spec.speed * 0.63 * dt);
    }
  }
}

export function engage(state, enemy, dt, events, buildingDistance = Infinity) {
  let victim;
  const ranged = enemy.type === 'ranger';
  let best = Math.min(buildingDistance, ranged ? 5.36 : 1.48);
  for (const u of state.army) {
    if (u.hp <= 0 || (ranged && !altitude(u)) || (!ranged && !altitude(enemy) && altitude(u))) continue;
    const d = distance(u, enemy);
    if (d < best) {
      victim = u;
      best = d;
    }
  }
  for (const u of [state.player]) {
    const d = distance(u,enemy);
    if ((u.hp ?? 30) > 0 && d < best) { victim = u; best = d; }
  }
  if (!victim && !Number.isFinite(buildingDistance)) {
    for (const worker of state.workers) {
      const d = distance(worker,enemy);
      if ((worker.hp ?? 30) > 0 && d < best) { victim = worker; best = d; }
    }
  }
  if (!victim) return false;
  enemy.moving = false;
  enemy.angle = Math.atan2(enemy.z - victim.z, victim.x - enemy.x);
  enemy.attack -= dt;
  if (enemy.attack <= 0) {
    const damage = (enemy.brute ? 9 : ranged ? 6 : 3) + Math.floor(siegeDay(state) * 0.65);
    victim.hp = Math.max(0, (victim.hp ?? 30) - Math.max(1, Math.round(damage * difficulty(state).damage)));
    victim.hit = 0.171;
    enemy.attack = 1.14;
    events.push({ type: ranged ? 'shot' : 'strike', source: enemy, target: victim });
    if (!victim.hp && victim !== state.player && !victim.role) events.push({ type: 'fallen', target: victim });
  }
  return true;
}

export function removeFallen(state) {
  const survivors = state.army.filter((u) => u.hp > 0);
  if (survivors.length === state.army.length) return;
  state.casualties = (state.casualties || 0) + state.army.length - survivors.length;
  state.army = survivors;
  deploy(state);
}
export function reinforce(state) {
  removeFallen(state);
  for (const unit of state.army) unit.hp = maxUnitHP(unit);
}

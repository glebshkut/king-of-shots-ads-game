import { depot, sites } from './map.js';
import { distance, route } from './navigation.js';

const market = sites.find((site) => site.id === 'market');
const counter = { x: market.door[0], z: market.door[1] };
export const roles = ['collector', 'trader'];
export const maxCrew = 3;
export const maxTraining = 3;
export const bagSize = (levels) => 8 + (levels.hall - 1) * 2;
export const workerCapacity = (role, rank) => (role === 'collector' ? 2 : 4) + rank * 2;
export const crewCount = (state, role) => state.workers.filter((w) => w.role === role).length;
export const hirePrice = (state, role) => (role === 'collector' ? 15 : 20) * (crewCount(state, role) + 1);
export const trainingPrice = (state, role) => 25 * state.training[role];

export function hire(state, role, train = false) {
  if (!roles.includes(role)) return false;
  const count = crewCount(state, role);
  const price = train ? trainingPrice(state, role) : hirePrice(state, role);
  if (state.coins < price) return false;
  if (train) {
    if (!count || state.training[role] >= maxTraining) return false;
    state.training[role]++;
  } else {
    if (count >= maxCrew) return false;
    state.workers.push({
      role,
      x: depot.x + count * 0.5,
      z: depot.z + (role === 'trader' ? 0.67 : 0),
      angle: 0,
      load: 0,
      path: [],
      wait: 0,
      moving: false,
    });
  }
  state.coins -= price;
  return true;
}

export function collect(state) {
  const max = bagSize(state.levels);
  const amount = gather(state, state.player, 1.58, max - state.helmets);
  state.helmets += amount;
  return amount;
}

function gather(state, position, radius, room) {
  let count = 0;
  for (let i = state.drops.length - 1; i >= 0 && count < room; i--) {
    const drop = state.drops[i];
    if (distance(position, drop) > radius) continue;
    const value = drop.value || 1;
    const take = Math.min(room - count, value);
    if (value === take) state.drops.splice(i, 1);
    else drop.value = value - take;
    count += take;
  }
  return count;
}

export function trade(state) {
  const gold = (state.helmets + state.stock) * 5;
  state.coins += gold;
  state.helmets = state.stock = 0;
  return gold;
}

function task(state, worker, blocks) {
  const courier = worker.role === 'trader';
  const cap = workerCapacity(worker.role, state.training[worker.role]);
  let target = worker.load && courier ? counter : depot;
  worker.targetId = null;
  if (!courier && worker.load < cap) {
    let best = worker.load ? 5.5 : Infinity;
    for (const drop of state.drops) {
      const d = distance(worker, drop);
      if (d >= best || state.workers.some((other) => other !== worker && other.targetId === drop.id))
        continue;
      best = d;
      target = drop;
    }
    worker.targetId = target.id;
  }
  if (target === depot && !worker.load && !state.stock && !worker.targetId) {
    const index = state.workers.indexOf(worker);
    target = { x: depot.x + (index % 3) * 0.64, z: depot.z + Math.floor(index / 3) * 0.68 };
  }
  worker.path = distance(worker, target) > 0.21 ? route(worker, target, blocks) : [];
  worker.wait = 0.42;
}

// Collectors reserve a pile while walking. Only real transfers change stock,
// so manual pickup or trading can safely happen while a worker is en route.
export function labor(state, blocks, dt) {
  const events = [];
  for (const w of state.workers) {
    const rank = state.training[w.role];
    const cap = workerCapacity(w.role, rank);
    w.wait -= dt;
    if (w.targetId && !state.drops.some((d) => d.id === w.targetId)) {
      w.path = [];
      w.wait = 0;
    }
    if (!w.path.length && w.wait <= 0) task(state, w, blocks);
    const next = w.path[0];
    w.moving = !!next;
    if (next) {
      const d = distance(w, next);
      const step = Math.min(d, dt * (2.54 + rank * 0.72));
      w.angle = Math.atan2(w.z - next.z, next.x - w.x);
      w.x += ((next.x - w.x) * step) / (d || 1);
      w.z += ((next.z - w.z) * step) / (d || 1);
      if (d <= step + 0.03) w.path.shift();
    }
    if (w.role === 'collector') {
      const taken = gather(state, w, 1.08, cap - w.load);
      w.load += taken;
      if (taken && (w.load === cap || !state.drops.length)) {
        w.path = [];
        w.targetId = null;
        w.wait = 0;
      }
      if (w.load && distance(w, depot) < 0.92) {
        state.stock += w.load;
        events.push({ type: 'deposit', value: w.load, target: w });
        w.load = 0;
      }
    } else if (!w.load && state.stock && distance(w, depot) < 0.94) {
      w.load = Math.min(state.stock, cap);
      state.stock -= w.load;
      w.path = [];
      w.wait = 0;
    } else if (w.load && distance(w, counter) < 0.61) {
      state.coins += w.load * 5;
      events.push({ type: 'sale', value: w.load * 5, target: w });
      w.load = 0;
      w.path = [];
      w.wait = 0.38;
    }
  }
  return events;
}

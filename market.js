import { world, door, hash } from './map.js';
import { distance, valid, route, unstick } from './navigation.js';
import { lineCapacity, waitSeconds, priceStep, operational } from './progression.js';
import { onsite } from './map.js';

export const advertisingCost = (state) => priceStep(10, state.market.promotions || 0);
export const advertisingSeconds = 45;
export const fairGoal = 10;
export const fairSeconds = 20;
export const lineSize = (state) => lineCapacity(state.ranks.line);
export const patience = (state) => waitSeconds(state.ranks.shade);
export const waiting = (state) => state.market.queue.filter((person) => person.arrived).length;
export const buyerPrice = (state) => 4 + Math.min(5, Math.floor(waiting(state) / 2));
export const nextArrival = (state) =>
  Math.max(0.39, 1.84 / (1 + 0.064 * (state.land.length + state.levels.hall - 1))) /
  ((state.market.ads > 0 ? promotionFactor(state) : 1) * (state.market.fair > 0 ? 1.5 : 1));
export const promotionFactor = (state) => 1.5 + 0.5 / Math.sqrt(Math.max(1, state.market.promotions || 0));

export function bazaar() {
  return { queue: [], leaving: [], next: 1.65, serial: 0, ads: 0, fair: 0, served: 0, lost: 0, streak: 0 };
}

export function advertise(state) {
  if (!onsite(state, 'market') || state.market.ads > 0 || state.coins < advertisingCost(state)) return false;
  state.coins -= advertisingCost(state);
  state.market.promotions = (state.market.promotions || 0) + 1;
  state.market.ads = advertisingSeconds;
  state.market.next = Math.min(0.35, state.market.next);
  return true;
}

// Start beneath the striped awning and lay the line along clear ground.
// A straight line bends at houses, water and the edge of the forest.
const layouts = new WeakMap();
function layout(state, blocks) {
  const map = world(state),
    shop = map.byId.get('market');
  const cached = layouts.get(map);
  if (cached && cached.size === lineSize(state)) return cached;
  const points = [];
  const counter = door(shop);
  let heading = Math.PI;
  for (let i = 0; i < lineSize(state) + 3; i++) {
    const from = points.at(-1) || shop;
    let best = null,
      cost = Infinity;
    for (let k = 0; k < 16; k++) {
      const angle = (k * Math.PI) / 8;
      const step = i ? 1.02 : 1.74;
      const p = { x: from.x + step * Math.cos(angle), z: from.z + step * Math.sin(angle) };
      if (!valid(p.x, p.z, blocks) || points.some((q) => distance(p, q) < 0.94)) continue;
      if (i && !valid((p.x + from.x) / 2, (p.z + from.z) / 2, blocks)) continue;
      const turn = i ? heading : Math.PI / 2 - shop.yaw;
      const penalty =
        4 * (1 - Math.cos(angle - turn)) +
        Math.max(0, 1.34 - distance(p, counter)) * 4 +
        (i ? Math.max(0, distance(p, shop) - 5) * 1.35 : 0) +
        (i && p.z < shop.z ? 1.35 : 0);
      if (penalty < cost) {
        cost = penalty;
        best = { p, angle };
      }
    }
    // Dense blocks can leave a dead end. Find another reachable waiting spot.
    if (!best) {
      for (let n = 0; n < 240; n++) {
        const angle = n * 2.4,
          r = 1.68 + 0.037 * n;
        const p = { x: from.x + Math.cos(angle) * r, z: from.z + Math.sin(angle) * r };
        if (valid(p.x, p.z, blocks) && points.every((q) => distance(p, q) > 0.94)) {
          best = { p, angle };
          break;
        }
      }
    }
    points.push(best?.p || counter);
    if (i) heading = best?.angle ?? heading;
  }
  const result = { points, shop, size: lineSize(state) };
  layouts.set(map, result);
  return result;
}

function arrive(state, positions, ready = false) {
  const market = state.market,
    id = ++market.serial;
  const slot = market.queue.length;
  const start = positions.points[slot + (ready ? 0 : 3)];
  const person = { id, ...start, angle: 0, arrived: ready, wait: 0, walking: !ready, path: [] };
  market.queue.push(person);
  return person;
}

export function openMarket(state, blocks) {
  if (!operational(state, 'market')) return;
  const { market } = state;
  const positions = layout(state, blocks);
  if (!market.serial) {
    for (let i = 0; i < 3; i++) arrive(state, positions, true).wait = 2 - i;
    arrive(state, positions);
  }
  const { x, z } = positions.shop;
  if (market.x !== x || market.z !== z) {
    const moved = market.x != null;
    market.x = x;
    market.z = z;
    for (const p of market.queue) {
      unstick(p, blocks);
      p.path = [];
      p.destination = null;
      // A customer walking to the relocated counter cannot buy remotely.
      // Preserve time already spent waiting and resume it upon arrival.
      if (moved) p.arrived = false;
    }
  }
}

// Match the visible quote for a whole handoff. Only customers who reached
// their place in line can pay. The front of the queue is always served first.
export function demand(state) {
  if (!operational(state, 'market')) return 0;
  let n = 0;
  for (const p of state.market.queue) {
    if (!p.arrived) break;
    n++;
  }
  return n;
}
function leave(state, person, paid) {
  const market = state.market;
  if (paid) {
    market.served++;
    if (!market.fair && ++market.streak >= fairGoal) {
      market.streak = 0;
      market.fair = fairSeconds;
    }
  } else {
    market.lost++;
    market.streak = 0;
  }
  person.paid = paid;
  person.exit = 0;
  person.walking = true;
  person.angle = paid ? -0.92 + ((person.id % 5) - 2) * 0.35 : Math.PI * 0.92;
  person.path = [];
  market.leaving.push(person);
}
export function serve(state, amount) {
  const buyers = state.market.queue.splice(0, amount);
  for (const p of buyers) leave(state, p, true);
}

// Follow the same route as a worker. Rechecking a single step against
// a curved riverbank can strand a queue at the edge of a bridge forever.
function move(person, target, dt) {
  const d = distance(person, target);
  person.walking = d > 0.045;
  if (!person.walking) return;
  person.angle = Math.atan2(person.z - target.z, target.x - person.x);
  const step = Math.min(d, dt * 3.14);
  person.x += ((target.x - person.x) * step) / d;
  person.z += ((target.z - person.z) * step) / d;
}
export function shoppers(state, blocks, dt) {
  const market = state.market;
  if (!operational(state, 'market')) return;
  const positions = layout(state, blocks);
  if (market.x !== positions.shop.x || market.z !== positions.shop.z || !market.serial)
    openMarket(state, blocks);
  market.ads = Math.max(0, market.ads - dt);
  market.fair = Math.max(0, market.fair - dt);
  market.next = Math.max(0, market.next - dt);
  if (!market.next && market.queue.length < positions.size) {
    const person = arrive(state, positions);
    market.next = nextArrival(state) * (0.88 + (hash(state.seed, person.id, 21) % 24) * 0.01);
  }
  for (let i = market.queue.length - 1; i >= 0; i--) {
    const person = market.queue[i];
    if (person.arrived) person.wait += dt;
    if (person.wait >= patience(state)) {
      market.queue.splice(i, 1);
      leave(state, person, false);
    }
  }
  for (let i = 0; i < market.queue.length; i++) {
    const person = market.queue[i];
    const position = positions.points[i];
    if (person.destination !== i) {
      person.destination = i;
      person.path = route(person, position, blocks);
    }
    if (person.path.length) {
      const node = person.path[0];
      move(person, node, dt);
      if (distance(person, node) < 0.06) person.path.shift();
    }
    if (!person.path.length) {
      if (distance(person, position) < 0.18) {
        person.arrived = true;
        person.walking = false;
        person.angle = Math.atan2(person.z - positions.shop.z, positions.shop.x - person.x);
      } else person.destination = null;
    }
  }
  for (let n = market.leaving.length - 1; n >= 0; n--) {
    const person = market.leaving[n];
    person.exit += dt;
    const x = person.x + Math.cos(person.angle) * dt * 2.13,
      z = person.z - Math.sin(person.angle) * dt * 2.13;
    if (valid(x, z, blocks)) {
      person.x = x;
      person.z = z;
    } else person.angle += dt * 4.9;
    if (person.exit > 1.43) market.leaving.splice(n, 1);
  }
}

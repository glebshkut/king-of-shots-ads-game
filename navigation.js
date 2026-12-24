import { world, riverX, crossings, bridgeHalfWidth, cellAt, core } from './map.js';

export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const bucketKey = (x, z) => Math.floor(x / 5) + ',' + Math.floor(z / 5);

export function obstacles(state) {
  const map = world(state);
  const houses = map.houses.map(([x, z]) => ({ x, z, r: 1.14 }));
  const structures = map.buildings.filter((s) => s.r && (s.service || state.levels[s.id]));
  const buckets = new Map();
  for (const b of [...houses, ...structures]) {
    for (const x of [b.x - b.r, b.x + b.r])
      for (const z of [b.z - b.r, b.z + b.r]) {
        const k = bucketKey(x, z);
        if (!buckets.has(k)) buckets.set(k, new Set());
        buckets.get(k).add(b);
      }
  }
  return { buckets, map };
}

function blocker(x, z, blocks) {
  const around = blocks.buckets.get(bucketKey(x, z));
  if (around) for (const b of around) if ((x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return b;
}

function nearestBridge(z) {
  return z < 0.15 ? crossings[0] : crossings[1];
}

export function onBridge(x, z) {
  const center = nearestBridge(z);
  return Math.abs(z - center) < bridgeHalfWidth - 0.2 && Math.abs(x - riverX(center)) <= 3.59;
}

export function onLand(x, z, map) {
  if (Math.abs(x - riverX(z)) < 2.19) return onBridge(x, z);
  if (x >= -13.6 && x <= 17.78 && z >= -10 && z <= 9.99) return true;
  const { i, j, key } = cellAt(x, z);
  return (core(i, j) || map.built.has(key)) && (x <= 8.4 || x >= 14.4);
}
export const valid = (x, z, blocks) => onLand(x, z, blocks.map) && !blocker(x, z, blocks);

// A newly built or moved structure might cover the rider or a worker.
export function unstick(actor, blocks) {
  if (valid(actor.x, actor.z, blocks)) return;
  for (let ring = 1; ring <= 25; ring++)
    for (let n = 0; n < 16; n++) {
      const x = actor.x + ring * 0.32 * Math.cos((n * Math.PI) / 8),
        z = actor.z + ring * 0.32 * Math.sin((n * Math.PI) / 8);
      if (valid(x, z, blocks)) {
        actor.x = x;
        actor.z = z;
        return;
      }
    }
  Object.assign(actor, { x: 0, z: 1 });
}

function clearPath(from, to, blocks) {
  const steps = Math.ceil(distance(from, to) / 0.18);
  for (let j = 1; j < steps; j++) {
    const x = from.x + ((to.x - from.x) * j) / steps;
    const z = from.z + ((to.z - from.z) * j) / steps;
    if (!valid(x, z, blocks)) return false;
  }
  return true;
}

// A tap on a bridge rail or the adjacent water aims at its walkable deck.
export function destination(point) {
  const center = nearestBridge(point.z);
  if (Math.abs(point.x - riverX(center)) < 3.75 && Math.abs(point.z - center) < 3.05) {
    return { x: point.x, z: clamp(point.z, center - 1.28, center + 1.28) };
  }
  if (Math.abs(point.z - center) < 8 && Math.abs(point.x - riverX(point.z)) < 2.25)
    return { x: point.x, z: center };
  return point;
}

// Steer along the bank when holding a single direction. Once on the deck,
// diagonal input slides along the rail instead of catching the rider on it.
export function steer(p, dx, dz, travel, blocks) {
  const center = nearestBridge(p.z);
  const bridgeX = riverX(center);
  const across = (bridgeX - p.x) * dx > 0;
  const nearWater = Math.abs(p.z - center) < 6.2 && Math.abs(p.x - riverX(p.z)) < 3.45;
  const alongBank = Math.abs(dx) > 0.48 && across && nearWater && !onBridge(p.x, p.z);
  if (alongBank && Math.abs(dz) < 0.47) {
    dz = clamp((center - p.z) * 0.76, -0.87, 0.87);
    dx = Math.sign(dx) * Math.sqrt(1 - dz * dz);
  }
  // Small steps prevent tunneling through the narrow edge of a building.
  const steps = Math.ceil(travel / 0.14);
  const step = travel / steps;
  for (let j = 0; j < steps; j++) {
    const x = p.x + dx * step,
      z = p.z + dz * step;
    if (valid(x, z, blocks)) {
      p.x = x;
      p.z = z;
      continue;
    }
    if (Math.abs(dx) > 0.4 && onBridge(p.x, p.z) && valid(x, p.z, blocks)) {
      p.x = x;
      continue;
    }
    const circle = blocker(x, z, blocks);
    if (circle) {
      const nx = (p.x - circle.x) / circle.r;
      const nz = (p.z - circle.z) / circle.r;
      const side = Math.sign(nx * dz - nz * dx) || (p.z > 0 ? 1 : -1);
      const tx = p.x + (-nz * side + nx * 0.12) * step;
      const tz = p.z + (nx * side + nz * 0.12) * step;
      if (valid(tx, tz, blocks)) {
        p.x = tx;
        p.z = tz;
        continue;
      }
    }
    if (Math.abs(dz) > 0.01 && valid(p.x, z, blocks)) p.z = z;
    else if (Math.abs(dx) > 0.01 && valid(x, p.z, blocks)) p.x = x;
    else if (nearWater && across) {
      const nextZ = p.z + Math.sign(center - p.z) * step;
      const nextX = p.x + riverX(nextZ) - riverX(p.z);
      if (valid(nextX, nextZ, blocks)) {
        p.x = nextX;
        p.z = nextZ;
      }
    }
  }
}

// A* uses signed coordinate pairs instead of a fixed board width. A small
// tie-break toward the destination keeps long, open roads inexpensive.
function push(queue, item) {
  let i = queue.length;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (queue[parent].score <= item.score) break;
    queue[i] = queue[parent];
    i = parent;
  }
  queue[i] = item;
}
function pop(queue) {
  const root = queue[0],
    last = queue.pop();
  if (queue.length) {
    let i = 0;
    while (i * 2 + 1 < queue.length) {
      let j = i * 2 + 1;
      if (j + 1 < queue.length && queue[j + 1].score < queue[j].score) j++;
      if (last.score <= queue[j].score) break;
      queue[i] = queue[j];
      i = j;
    }
    queue[i] = last;
  }
  return root;
}

export function route(player, to, blocks) {
  if (!to) return [];
  const exact = valid(to.x, to.z, blocks);
  if (exact && clearPath(player, to, blocks)) return [{ x: to.x, z: to.z }];
  const step = 0.5;
  const origin = { x: player.x, z: player.z, i: 0, j: 0, cost: 0, score: 0 };
  const queue = [origin],
    visited = new Map([['0,0', 0]]),
    closed = new Set();
  let best = origin,
    bestD = distance(origin, to);
  // Each traversable square is expanded once. Exact building destinations
  // may need a long detour, especially from a narrow branch of the village.
  const budget = exact ? Infinity : 380 + 18 * bestD;
  while (queue.length && closed.size < budget) {
    const prev = pop(queue),
      key = prev.i + ',' + prev.j;
    if (closed.has(key)) continue;
    closed.add(key);
    const d = distance(prev, to);
    if (d < bestD) {
      best = prev;
      bestD = d;
    }
    if (d < step * 0.77 || (d < 1.45 && exact && clearPath(prev, to, blocks))) {
      best = prev;
      break;
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = prev.i + di,
          j = prev.j + dj;
        const key = i + ',' + j;
        const cost = prev.cost + (di && dj ? Math.SQRT2 : 1) * step;
        if (closed.has(key) || visited.get(key) <= cost) continue;
        const x = origin.x + i * step,
          z = origin.z + j * step;
        if (!valid(x, z, blocks) || !valid((x + prev.x) / 2, (z + prev.z) / 2, blocks)) continue;
        visited.set(key, cost);
        push(queue, { x, z, i, j, prev, cost, score: cost + 1.09 * Math.hypot(to.x - x, to.z - z) });
      }
  }
  const result = [];
  if (exact && distance(best, to) < 1.5 && clearPath(best, to, blocks)) result.push({ x: to.x, z: to.z });
  while (best.prev) {
    result.push({ x: best.x, z: best.z });
    const i = best.i - best.prev.i,
      j = best.j - best.prev.j;
    best = best.prev;
    while (best.prev && best.i - best.prev.i === i && best.j - best.prev.j === j) best = best.prev;
  }
  const points = [];
  let from = player;
  while (result.length) {
    let i = Math.max(0, result.length - 22);
    while (i < result.length - 1 && !clearPath(from, result[i], blocks)) i++;
    from = result[i];
    result.length = i;
    points.push(from);
  }
  return points;
}

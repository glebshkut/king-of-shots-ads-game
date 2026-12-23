import { homes, sites, riverX, crossings, bridgeHalfWidth, visible } from './map.js';

export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
export function obstacles(levels) {
  const houses = homes(levels).map(([x, z]) => ({ x, z, r: 1.14 }));
  const structures = sites.filter((s) => s.r && visible(levels, s) && (s.id === 'market' || levels[s.id]));
  return { circles: [...houses, ...structures], west: levels.west, south: levels.grove };
}

function nearestBridge(z) {
  return z < 0.15 ? crossings[0] : crossings[1];
}

export function onBridge(x, z) {
  const center = nearestBridge(z);
  return Math.abs(z - center) < bridgeHalfWidth - 0.2 && Math.abs(x - riverX(center)) <= 3.59;
}

export function valid(x, z, blocks) {
  if (x > 17.6 || z < -9 || x < -21 || z > 16.9) return false;
  if (x < -13.3 && !(blocks.west && z >= -4 && z <= 5.75)) return false;
  if (z > 9.2 && !(blocks.south && x >= -3.6 && x <= 6.05)) return false;
  if (Math.abs(x - riverX(z)) < 2.25 && !onBridge(x, z)) return false;
  return !blocks.circles.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < b.r ** 2);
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
  if (Math.abs(point.x - riverX(point.z)) < 2.25) return { x: point.x, z: center };
  return point;
}

// Steer along the bank when holding a single direction. Once on the deck,
// diagonal input slides along the rail instead of catching the rider on it.
export function steer(p, dx, dz, travel, blocks) {
  const center = nearestBridge(p.z);
  const bridgeX = riverX(center);
  const across = (bridgeX - p.x) * dx > 0;
  const nearWater = Math.abs(p.x - riverX(p.z)) < 3.45;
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
    const circle = blocks.circles.find((b) => Math.hypot(x - b.x, z - b.z) < b.r);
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

// Breadth-first search finds a reachable point even if the goal is obstructed.
// A straight-line pass removes unnecessary grid turns.
export function route(player, to, blocks) {
  if (valid(to.x, to.z, blocks) && clearPath(player, to, blocks)) return [{ x: to.x, z: to.z }];
  const step = 0.4,
    cols = 104;
  const queue = [{ x: player.x, z: player.z, i: 0, j: 0 }];
  const visited = new Set([0]);
  let best = queue[0],
    bestD = distance(player, to);
  for (let n = 0; n < queue.length && bestD > step * 0.77; n++) {
    const prev = queue[n];
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const i = prev.i + di,
          j = prev.j + dj;
        const key = i + j * cols;
        if (visited.has(key)) continue;
        const x = player.x + i * step,
          z = player.z + j * step;
        if (!valid(x, z, blocks)) continue;
        if (di && dj && !valid((x + prev.x) / 2, (z + prev.z) / 2, blocks)) continue;
        visited.add(key);
        const pos = { x, z, i, j, prev };
        queue.push(pos);
        const d = distance(pos, to);
        if (d < bestD) {
          bestD = d;
          best = pos;
        }
      }
    }
  }
  const result = [];
  if (valid(to.x, to.z, blocks) && bestD < step && clearPath(best, to, blocks))
    result.push({ x: to.x, z: to.z });
  while (best.prev) {
    result.push({ x: best.x, z: best.z });
    const i = best.i - best.prev.i,
      j = best.j - best.prev.j;
    best = best.prev;
    while (best.prev && best.i - best.prev.i === i && best.j - best.prev.j === j) best = best.prev;
  }
  const waypoints = [];
  let from = player;
  while (result.length) {
    let i = 0;
    while (i < result.length - 1 && !clearPath(from, result[i], blocks)) i++;
    from = result[i];
    waypoints.push(from);
    result.length = i;
  }
  return waypoints;
}

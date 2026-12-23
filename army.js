import { crossings, riverX, districts, towers } from './map.js';
import { distance } from './navigation.js';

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
    cost: 35,
    hp: 30,
    damage: 3,
    range: 2.3,
    speed: 4.12,
    delay: 0.84,
    icon: 'wing',
  },
];
const classes = Object.fromEntries(companies.map((c) => [c.id, c]));
export const companySize = (state, id) => state.army.filter((w) => w.type === id).length;
export const troopLimit = 8;
export const unitCost = (state, kind) => kind.cost + 5 * Math.floor(companySize(state, kind.id) / 2);
export const altitude = (actor) => (actor.type === 'wing' ? 2.27 : 0);

function roads(levels) {
  return [0, 1, ...districts.flatMap((d, j) => (levels[d.id] ? [j + 2] : []))];
}

function patrolPoint(lane, forward, offset) {
  if (lane < 2) {
    const z = crossings[lane];
    return { x: riverX(z) + (forward ? 2.7 : -2.7), z: z + offset };
  }
  return lane === 2
    ? { x: forward ? -19 : -12, z: 1.36 + offset }
    : { x: 1.64 + offset, z: forward ? 15 : 8.7 };
}

export function deploy(state) {
  const active = roads(state.levels);
  const counts = { guard: 0, ranger: 0, wing: 0 };
  for (const u of state.army) {
    const i = counts[u.type]++;
    const shift = u.type === 'wing' ? 2 : 0;
    const lane = active[(i + shift) % active.length];
    if (lane !== u.lane) {
      u.lane = lane;
      u.forward = false;
      u.travelling = true;
    }
    u.offset = (((Math.floor(i / active.length) + (u.type === 'guard' ? 0 : 1)) % 3) - 1) * 0.69;
  }
}

export function enlist(state, kind) {
  const cost = unitCost(state, kind);
  if (state.coins < cost || companySize(state, kind.id) >= troopLimit) return false;
  state.coins -= cost;
  state.army.push({ x: 1.3, z: -2.04, type: kind.id, hp: kind.hp, timer: 0, angle: 0, hit: 0 });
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

export function patrol(state, dt, events) {
  for (const u of state.army) {
    if (u.hp <= 0) continue;
    const spec = classes[u.type];
    u.timer -= dt;
    u.hit = Math.max(0, u.hit - dt);
    let nearest = null;
    let reach = spec.range + 1.91;
    for (const foe of state.enemies) {
      if (foe.hp <= 0 || (u.type === 'guard' && altitude(foe)) || (u.type === 'ranger' && !altitude(foe)))
        continue;
      // Foot soldiers intercept enemies on their road. Flyers can change lanes.
      if (!altitude(u) && foe.lane !== u.lane) continue;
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
        nearest.hp -= spec.damage;
        nearest.hit = 0.14;
        events.push({ type: u.type === 'ranger' ? 'shot' : 'strike', source: u, target: nearest });
      }
      continue;
    }
    const goal = patrolPoint(u.lane, u.forward, u.offset);
    if (u.travelling && !altitude(u)) {
      // Take the village road to the near end before crossing a bridge.
      const staging =
        u.lane < 2 ? { x: 6.78, z: goal.z } : u.lane === 2 ? { x: -9, z: 1.22 } : { x: 1.42, z: 7.95 };
      if (distance(u, staging) < 0.29) u.travelling = false;
      else {
        approach(u, staging, dt * spec.speed);
        continue;
      }
    }
    if (nearest && u.type !== 'ranger' && (altitude(u) || !altitude(nearest))) {
      approach(u, nearest, spec.speed * dt);
    } else {
      if (distance(u, goal) < 0.17) u.forward = !u.forward;
      approach(u, goal, spec.speed * 0.63 * dt);
    }
  }
}

export function engage(state, enemy, dt, events) {
  let victim;
  const ranged = enemy.type === 'ranger';
  let best = ranged ? 5.36 : 1.48;
  for (const u of state.army) {
    if (u.hp <= 0 || (ranged && !altitude(u)) || (!ranged && !altitude(enemy) && altitude(u))) continue;
    const d = distance(u, enemy);
    if (d < best) {
      victim = u;
      best = d;
    }
  }
  if (!victim) return false;
  enemy.moving = false;
  enemy.angle = Math.atan2(enemy.z - victim.z, victim.x - enemy.x);
  enemy.attack -= dt;
  if (enemy.attack <= 0) {
    const damage = (enemy.brute ? 10 : ranged ? 7 : 4) + Math.floor(state.day * 0.75);
    victim.hp = Math.max(0, victim.hp - damage);
    victim.hit = 0.171;
    enemy.attack = 1.14;
    events.push({ type: ranged ? 'shot' : 'strike', source: enemy, target: victim });
    if (!victim.hp) events.push({ type: 'fallen', target: victim });
  }
  return true;
}

export function reinforce(state) {
  for (const unit of state.army) {
    if (!unit.hp) {
      const post = towers[unit.lane];
      unit.x = post.door[0];
      unit.z = post.door[1];
      unit.travelling = true;
    }
    unit.hp = classes[unit.type].hp;
  }
}

import { quarry } from './stone.js';
import { staffing, teamSlots, remaining, pay } from './staffing.js';
import { world, door, improvementLimit, onsite } from './map.js';
import {
  rankSize,
  lineCapacity,
  waitSeconds,
  priceStep,
  operational,
  gain,
  relativeStrength,
} from './progression.js';
import { buyerPrice, demand, serve } from './market.js';
import { distance, route } from './navigation.js';

export const roles = ['collector', 'trader', 'courier', 'miner'];
export const maxCrew = (state) => 2 + state.levels.hall + Math.min(state.land.length, 2 * state.levels.hall);
export const maxTraining = (state) => improvementLimit(state.levels);
export const bagSize = (levels, rank = 1) => rankSize(8, 2, levels.hall) + rankSize(0, 5, rank);
export const workerCapacity = (role, rank) => rankSize(role === 'collector' ? 4 : 6, 2, rank);
export const crewCount = (state, role) => state.workers.filter((w) => w.role === role).length;
export const hirePrice = (state, role) => priceStep(role === 'collector' ? 15 : 20, crewCount(state, role));
export const trainingPrice = (state, role) => priceStep(25, state.training[role] - 1);
export const marketPeriod = 10;
export const upgrades = {
  saddle: {name:'Rider saddlebags',symbol:'helmet',capacity:n=>rankSize(0,5,n),base:20,unit:'extra helmets'},
  pocket: { name: 'Pocket', symbol: 'coin', capacity: (n) => rankSize(40, 40, n), base: 25, unit: 'gold' },
  vault: {
    name: 'Treasury',
    symbol: 'chest',
    capacity: (n) => rankSize(100, 100, n),
    base: 20,
    unit: 'gold',
  },
  line: {
    name: 'Queue length',
    symbol: 'crew',
    capacity: lineCapacity,
    base: 15,
    unit: 'buyers',
    market: true,
  },
  shade: {
    name: 'Waiting time',
    symbol: 'sun',
    capacity: waitSeconds,
    base: 15,
    unit: 'seconds',
    market: true,
  },
  exchange: {
    name: 'Counter',
    symbol: 'exchange',
    capacity: (n) => rankSize(5, 5, n),
    base: 20,
    unit: 'per 10s',
    market: true,
  },
  warehouse: { name: 'Main helmet warehouse', symbol: 'crate', capacity: n => rankSize(60, 40, n), base: 25, unit: 'helmets', market: true },
  depot: {
    name: 'Each store',
    symbol: 'crate',
    capacity: (n) => rankSize(10, 10, n),
    base: 15,
    unit: 'helmets',
  },
};
export const storeCapacity = (state, lane) => capacity(state, lane === 'main' ? 'warehouse' : 'depot');
export const capacity = (state, name) => upgrades[name].capacity(state.ranks[name]);
export const costOf = (state, name) => priceStep(upgrades[name].base, state.ranks[name] - 1);
export const storedHelmets = (state) => Object.values(state.stores).reduce((a, b) => a + b, 0);
export const withdrawable = (state) => Math.min(state.treasury, capacity(state, 'pocket') - state.coins);
export const marketLeft = (state) => Math.max(0, capacity(state, 'exchange') - state.sold);
export const transit = (state) => state.player.gold + state.workers.reduce((v, w) => v + w.gold, 0);
export const vaultRoom = (state) => capacity(state, 'vault') - state.treasury - transit(state);
export const pocketRoom = state => Math.max(0, capacity(state, "pocket") - state.coins);
export const saleLimit = (state, rider = true) =>
  Math.max(0, Math.min(demand(state), marketLeft(state), Math.floor((rider ? pocketRoom(state) + vaultRoom(state) : vaultRoom(state)) / buyerPrice(state))));
export const resetIn = (state) => (state.marketTime > 0 ? Math.ceil(state.marketTime) : 0);

export function upgrade(state, name) {
  if (!Object.hasOwn(upgrades, name) || state.ranks[name] >= improvementLimit(state.levels)) return false;
  if (!onsite(state, upgrades[name].market ? 'market' : 'treasury')) return false;
  const cost = costOf(state, name);
  if (cost > state.coins) return false;
  state.coins -= cost;
  state.ranks[name]++;
  return true;
}
export function withdraw(state) {
  if (!onsite(state, 'treasury')) return 0;
  const n = withdrawable(state);
  if (n <= 0) return 0;
  state.coins += n;
  state.treasury -= n;
  return n;
}
export function payIncome(state, amount) {
  const paid = Math.max(0, Math.min(vaultRoom(state), amount));
  state.treasury += paid;
  return paid;
}
export function tickMarket(state, dt) {
  if (!state.sold) return;
  state.marketTime = Math.max(0, state.marketTime - dt);
  if (!state.marketTime) state.sold = 0;
}

// A trade reserves actual vault space. The carrier must still walk the gold
// to the chest. Dawn and simultaneous sales cannot take the reserved space.
export function trade(state, carrier = state.player, prioritizeRider = false) {
  if (carrier.gold) return 0;
  const rider = carrier === state.player;
  if (!operational(state, 'market') || distance(carrier, door(world(state).byId.get('market'))) > 1.38)
    return 0;
  const reserved = !rider && prioritizeRider && !state.player.gold ? state.helmets : 0;
  const taken = Math.min(saleLimit(state, rider) - reserved, rider ? state.helmets : carrier.load);
  if (taken <= 0) return 0;
  if (rider) state.helmets -= taken;
  else carrier.load -= taken;
  if (!state.sold) state.marketTime = marketPeriod;
  state.sold += taken;
  const proceeds = taken * buyerPrice(state);
  if (rider) {
    const pocket = Math.min(proceeds, pocketRoom(state));
    state.coins += pocket;
    state.treasury += proceeds - pocket;
  }
  else carrier.gold = proceeds;
  serve(state, taken);
  return proceeds;
}
export function deliver(state, carrier = state.player) {
  if (distance(carrier, door(world(state).byId.get('treasury'))) > 1.38) return 0;
  const amount = carrier.gold;
  if (!amount) return 0;
  state.treasury += amount;
  carrier.gold = 0;
  return amount;
}
export function takeHelmets(state, lane, carrier = state.player) {
  if ((lane !== 'main' && !world(state).roads.has(lane)) || distance(carrier, door(world(state).byId.get('store-' + lane))) > 1.38)
    return 0;
  const rider = carrier === state.player;
  const before = rider ? state.helmets : carrier.load;
  const room = (rider ? bagSize(state.levels,state.ranks.saddle) : workerCapacity('trader', state.training.trader)) - before;
  const amount = Math.max(0, Math.min(room, state.stores[lane] || 0));
  if (amount > 0) {
    state.stores[lane] -= amount;
    if (rider) state.helmets += amount;
    else carrier.load += amount;
  }
  return amount;
}

export function nearestStore(state, forDeposit = true) {
  let chosen = null,
    best = Infinity;
  for (const store of world(state).stores) {
    const stock = state.stores[store.lane];
    if (forDeposit ? stock >= storeCapacity(state, store.lane) : !stock) continue;
    const d = store.lane === 'main' ? -1 : distance(state.player, door(store));
    if (d < best) {
      best = d;
      chosen = store;
    }
  }
  return chosen;
}
export function storeHelmets(state, lane) {
  if ((lane !== 'main' && !world(state).roads.has(lane)) || !onsite(state, 'store-' + lane)) return 0;
  const count = Math.max(0, Math.min(state.helmets, storeCapacity(state, lane) - state.stores[lane]));
  state.stores[lane] += count;
  state.helmets -= count;
  return count;
}

// A full store must never trap cargo on the rider. The pile is available
// to collectors immediately and to the rider after leaving and riding back.
export function setDown(state) {
  const count = state.helmets;
  if (!count) return 0;
  const { x, z } = state.player;
  const stores = world(state).stores.filter(s => s.lane !== 'main');
  const lane = stores.reduce((best, site) =>
    distance(site, state.player) < distance(best, state.player) ? site : best
  ).lane;
  const existing = state.drops.find((d) => d.lane === lane && distance(d, state.player) < 0.55);
  if (existing) {
    existing.value += count;
    existing.setAside = true;
  } else state.drops.push({ x, z, lane, value: count, id: ++state.ids, setAside: true });
  state.helmets = 0;
  return count;
}

export function assign(state, worker, lane) {
  if (!worker || !onsite(state, 'crew')) return false;
  if (lane !== null && !world(state).roads.has(lane)) return false;
  worker.assignment = lane;
  worker.lane = lane;
  worker.path = [];
  worker.wait = 0;
  worker.targetId = null;
  worker.task = '';
  return true;
}

export function hire(state, role, train = false, lane = null, automatic = false) {
  if (!roles.includes(role) || !(automatic ? operational(state, 'crew') : onsite(state, 'crew'))) return false;
  const office = staffing(state,'crew');
  const count = crewCount(state, role);
  const price = train ? trainingPrice(state, role) : hirePrice(state, role);
  if (state.coins + (automatic ? state.treasury : 0) < price) return false;
  if (train) {
    if (!count || state.training[role] >= maxTraining(state)) return false;
    state.training[role]++;
  } else {
    if (count >= maxCrew(state)) return false;
    const slots = teamSlots(state,'crew');
    const occupied = new Set(state.workers.map(worker => worker.slot));
    let slot = slots.findIndex((entry,i) => entry.kind === role && !occupied.has(i) && (!automatic || !remaining(office,i)));
    if (automatic && slot < 0) return false;
    if (slot < 0) slot = slots.length;
    if (automatic) lane = slots[slot].lane;
    const worker = { slot,
      role,
      ...door(world(state).byId.get('crew')),
      angle: 0,
      load: 0,
      gold: 0,
      moving: false,
      efficiency: relativeStrength(count),
    };
    if (lane !== null && !world(state).roads.has(lane)) return false;
    Object.assign(worker, { assignment: lane, lane, path: [], wait: 0, task: '', hp: 30 });
    office.targets[role] = Math.max(office.targets[role] || 0, count + 1);
    slots[slot] = {kind:role, lane, hired:office.time};
    state.workers.push(worker);
  }
  return pay(state, price, automatic);
}

export function collect(state) {
  for (const drop of state.drops)
    if (drop.setAside && distance(state.player, drop) > 2.1) delete drop.setAside;
  const amount = gather(state, state.player, 1.58, bagSize(state.levels,state.ranks.saddle) - state.helmets);
  state.helmets += amount;
  return amount;
}

function gather(state, position, radius, room, lane) {
  let count = 0;
  for (let i = state.drops.length - 1; i >= 0 && count < room; i--) {
    const drop = state.drops[i];
    if (drop.setAside && position === state.player) continue;
    if ((lane !== undefined && drop.lane !== lane) || distance(position, drop) > radius) continue;
    const take = Math.min(room - count, drop.value);
    if (drop.value === take) state.drops.splice(i, 1);
    else drop.value -= take;
    count += take;
  }
  return count;
}

function chooseRoad(state, w) {
  if (w.assignment !== null) return w.assignment;
  const posts = [...world(state).roads.keys()];
  const start = (posts.indexOf(w.lastStop) + 1) % posts.length;
  const loads = new Map(),
    coverage = new Map();
  if (w.role === 'collector') {
    for (const drop of state.drops) loads.set(drop.lane, (loads.get(drop.lane) || 0) + drop.value);
  }
  for (const other of state.workers)
    if (other !== w && other.role === w.role) coverage.set(other.lane, (coverage.get(other.lane) || 0) + 1);
  let best = null,
    score = -Infinity;
  // After delivery, break ties in the order of the next unvisited road.
  for (let n = 0; n < posts.length; n++) {
    const id = posts[(start + n) % posts.length];
    const available = w.role === 'collector' ? loads.get(id) || 0 : state.stores[id];
    const blocked = w.role === 'collector' && state.stores[id] >= capacity(state, 'depot');
    const others = coverage.get(id) || 0;
    const weight =
      (blocked ? -10 : available ? 5 + Math.min(3, available / 3) : 0) -
      others * 3.5 +
      (w.lastStop === id ? -0.65 : 0);
    if (weight > score) {
      best = id;
      score = weight;
    }
  }
  return best;
}

function plan(state, w, blocks) {
  if (w.role === 'miner') {
    const target = w.stoneLoad ? door(world(state).byId.get('treasury')) : quarry;
    w.task = w.stoneLoad ? 'Delivering stone' : 'To south quarry';
    w.path = distance(w,target)>0.7 ? route(w,target,blocks) : [];
    w.wait=0.3;
    return;
  }
  if (w.role === 'courier') {
    const target = w.gold ? state.player : door(world(state).byId.get('treasury'));
    w.task = w.gold ? 'Bringing pocket coins' : 'Collecting treasury coins';
    w.path = distance(w,target) > 0.7 ? route(w,target,blocks) : [];
    w.wait = 0.3;
    return;
  }
  const trader = w.role === 'trader';
  if (
    (!w.load && !w.gold) ||
    (!trader && w.assignment === null && state.stores.main >= capacity(state, 'warehouse'))
  )
    w.lane = chooseRoad(state, w);
  if (!world(state).roads.has(w.lane)) w.lane = chooseRoad(state, w);
  const store = world(state).byId.get('store-main');
  const room = capacity(state, 'warehouse') - state.stores.main;
  const cap = workerCapacity(w.role, state.training[w.role]);
  let target = door(store);
  w.task = trader ? 'Loading' : 'Unloading';
  w.targetId = null;
  if (w.gold) {
    target = door(world(state).byId.get('treasury'));
    w.task = 'To treasury';
  } else if (trader && w.load && w.hauling) {
    w.task = 'To warehouse';
  } else if (trader && w.load) {
    target = door(world(state).byId.get('market'));
    w.task = 'To market';
  } else if (trader && !state.stores.main && state.stores[w.lane] && room > 0) {
    target = door(world(state).byId.get('store-' + w.lane));
    w.task = 'Loading forward store';
  } else if (!trader && w.load < Math.min(room, cap)) {
    let reach = w.load ? 4.6 : Infinity;
    for (const drop of state.drops) {
      if (drop.lane !== w.lane) continue;
      const d = distance(w, drop);
      if (d >= reach || state.workers.some((other) => other !== w && other.targetId === drop.id)) continue;
      reach = d;
      target = drop;
      w.targetId = drop.id;
      w.task = 'Collecting';
    }
  }
  if (!w.load && !w.gold && !w.targetId && (!trader || !state.stores.main)) {
    w.task = room || trader ? 'On watch' : 'Store full';
    if (w.role === 'collector') {
      const road = world(state).roads.get(w.lane);
      const tower = world(state).byId.get(road.tower);
      if (tower && state.towerHealth[tower.id]>0) {
        target = door(tower);
        w.task = 'Watching near tower';
      } else {
        target = {...road.near};
        w.task = 'Watching approach';
      }
    }
    const index = state.workers.indexOf(w);
    const angle = index * 2.4;
    target.x += 0.66 * Math.cos(angle);
    target.z += 0.66 * Math.sin(angle);
  }
  w.path = distance(w, target) > 0.22 ? route(w, target, blocks) : [];
  w.wait = 0.47;
}

export function labor(state, blocks, dt, prioritizeRider = false) {
  const events = [];
  for (const w of state.workers) {
    const rank = state.training[w.role],
      cap = workerCapacity(w.role, rank);
    w.hp ??= 30;
    if (w.hp <= 0) continue;
    if (w.hp < 30) {
      let shelter, gap = Infinity;
      for (const site of world(state).buildings) {
        if (!(site.tower ? state.towerHealth[site.id] > 0 : site.workplace ? operational(state,site.id) : site.service || state.levels[site.id] > 0)) continue;
        const d = distance(w,site) - site.r;
        if (d < gap) { gap = d; shelter = site; }
      }
      if (gap <= 3) w.hp = Math.min(30,w.hp + 1.95*dt);
      if (w.hp < 10.5) w.retreating = true;
      if (w.retreating && w.hp < 25.5 && shelter) {
        w.task = gap <= 3 ? 'Healing' : 'Seeking shelter';
        const next = gap > 3 && route(w,door(shelter),blocks)[0];
        w.moving = !!next;
        if (next) {
          const fraction = Math.min(1,3.31*dt / (distance(w,next) || 1));
          w.x += (next.x-w.x)*fraction; w.z += (next.z-w.z)*fraction;
        }
        w.path=[]; w.wait=0; continue;
      }
      w.retreating=false;
    }
    w.wait -= dt;
    if (w.targetId && !state.drops.some((d) => d.id === w.targetId)) {
      w.path = [];
      w.targetId = null;
      w.wait = 0;
    }
    if (!w.path.length && w.wait <= 0) plan(state, w, blocks);
    const next = w.path[0];
    w.moving = !!next;
    if (next) {
      const d = distance(w, next);
      const step = Math.min(d, dt * (3.31 + gain(rank) * 0.63) * (w.efficiency ?? 1));
      w.angle = Math.atan2(w.z - next.z, next.x - w.x);
      w.x += ((next.x - w.x) * step) / (d || 1);
      w.z += ((next.z - w.z) * step) / (d || 1);
      if (d <= step + 0.03) w.path.shift();
    }
    if (w.role === 'miner') {
      if (w.stoneLoad && distance(w,door(world(state).byId.get('treasury')))<1.38) {
        state.stones=(state.stones || 0)+w.stoneLoad;
        w.stoneLoad=0;
      } else if (!w.stoneLoad && distance(w,quarry)<1.8) {
        w.mining=(w.mining || 0)+dt;
        w.task='Mining stone';
        if(w.mining>=4) { w.stoneLoad=cap; w.mining=0; w.path=[]; w.wait=0; }
      }
      continue;
    }
    if (w.role === 'courier') {
      if (w.gold && distance(w,state.player) < 1.5) {
        const amount = Math.min(w.gold, pocketRoom(state));
        state.coins += amount;
        w.gold -= amount;
      } else if (!w.gold && distance(w,door(world(state).byId.get('treasury'))) < 1.38) {
        const amount = Math.min(state.treasury, cap, pocketRoom(state));
        state.treasury -= amount;
        w.gold = amount;
      }
      continue;
    }
    if (w.lane === null) continue;
    const near = (id) => distance(w, door(world(state).byId.get(id))) < 0.68;
    let type,
      value = 0;
    if (w.role === 'collector') {
      const room = capacity(state, 'warehouse') - state.stores.main;
      const taken = gather(state, w, 1.24, Math.min(cap, room) - w.load, w.lane);
      w.load += taken;
      if (taken && w.load >= Math.min(room, cap)) {
        w.path = [];
        w.targetId = null;
        w.wait = 0;
      }
      if (w.load && near('store-main')) {
        value = Math.min(w.load, room);
        state.stores.main += value;
        w.load -= value;
        type = 'deposit';
        if (w.load) w.task = 'Store full';
      }
    } else if (w.hauling && w.load) {
      if (near('store-main')) {
        value = Math.min(w.load, capacity(state, 'warehouse') - state.stores.main);
        state.stores.main += value;
        w.load -= value;
        if (!w.load) w.hauling = false;
        type = 'deposit';
      }
    } else if (w.gold) {
      if (near('treasury')) {
        value = deliver(state, w);
        type = 'delivery';
      }
    } else if (w.load) {
      if (near('market')) {
        value = trade(state, w, prioritizeRider);
        type = 'sale';
        if (!value)
          w.task = !operational(state, 'market')
            ? 'Market ruined'
            : vaultRoom(state) < buyerPrice(state)
              ? 'Treasury full'
              : !demand(state)
                ? 'Awaiting buyers'
                : prioritizeRider && marketLeft(state)
                  ? 'Rider first'
                  : 'Market busy';
      }
    } else if (state.stores[w.lane] && !state.stores.main && near('store-' + w.lane)) {
      value = takeHelmets(state, w.lane, w);
      w.hauling = value > 0;
      type = 'load';
    } else if (near('store-main')) {
      value = takeHelmets(state, 'main', w);
      type = 'load';
    }
    if (value) {
      if (type === 'deposit' || type === 'delivery') w.lastStop = w.lane;
      events.push({ type, value, target: w });
      w.task =
        type === 'sale'
          ? 'To treasury'
          : type === 'load' || (type === 'delivery' && w.load)
            ? 'To market'
            : w.load
              ? 'Store full'
              : 'Ready';
      w.path = [];
      w.wait = 0.12;
      w.targetId = null;
      w.moving = false;
    }
  }
  return events;
}

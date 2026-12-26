import { priceStep, operational, relativeStrength } from './progression.js';

export function riverX(z) {
  return 11.5 + Math.sin(0.36 * z + 0.4) * 1.15 + Math.cos(z * 0.58) * 0.38;
}

export const crossings = [-5.8, 6.1];
export const lanes = crossings.map((z, i) => {
  const sign = i ? 1 : -1;
  return [
    [23, z + sign * 2],
    [17, z],
    [riverX(z) + 2, z],
    [riverX(z) - 2.5, z],
    [7, sign * 2 + 0.8],
    [5, 0.8],
    [1, 0.8],
    [-2, 0.4],
    [-4, -1],
  ];
});

export const bridgeHalfWidth = 2.17;
export const sites = [
  {
    id: 'hall',
    name: 'Town Hall',
    x: -5.35,
    z: -2.4,
    door: [-3.65, 0.1],
    yaw: 0.53,
    r: 2.18,
    cost: 30,
    max: Infinity,
    icon: 'castle',
    effect: 'Restore the keep and unlock another tier of every improvement.',
  },
  {
    id: 'market',
    name: 'Helmet market',
    x: -5.4,
    z: 4.76,
    door: [-3.54, 5.5],
    yaw: 0.59,
    r: 1.32,
    icon: 'exchange',
    workplace: true,
    cost: 15,
    service: 'market',
    effect: 'Each buyer pays for one helmet. Bring the proceeds to the treasury.',
  },
  {
    id: 'crew',
    service: 'crew',
    workplace: true,
    cost: 15,
    name: 'Workers’ lodge',
    icon: 'crew',
    x: -10.37,
    z: -14.66,
    door: [-9.05, -13.24],
    yaw: 0.38,
    r: 1.35,
    effect: 'Hire, train and assign collectors and traders here.',
  },
  {
    id: 'army',
    service: 'army',
    workplace: true,
    cost: 20,
    name: 'Barracks',
    icon: 'guard',
    x: 1.84,
    z: -13.59,
    door: [1.11, -11.91],
    yaw: -0.33,
    r: 1.45,
    effect: 'Recruit and assign warriors here.',
  },
  {id:'refinery',name:'Stone Refinery',service:'refinery',icon:'crate',x:-4.3,z:-14,door:[-4.3,-12.3],r:1.15,yaw:0,effect:'Raw stone becomes usable after 10 seconds.'},
  { id: 'store-main', lane: 'main', name: 'Main helmet warehouse', service: 'store', icon: 'crate', x: -8.6, z: 1.1, door: [-7.1, 2.2], yaw: 0.28, r: 1.15, effect: 'Central helmet supply. Upgrade capacity at the nearby market.' },
  {
    id: 'treasury',
    name: 'Treasury',
    x: -0.85,
    z: 5.69,
    door: [-1.94, 4.5],
    yaw: -0.34,
    r: 0.91,
    icon: 'chest',
    service: 'treasury',
    effect: 'Deliver market gold. Withdraw coins to spend from your pocket.',
  },
  {
    id: 'north',
    name: 'North tower',
    x: 5.14,
    z: -3.12,
    door: [4.26, -1.94],
    yaw: 0.35,
    r: 0.84,
    cost: 10,
    tower: true,
    icon: 'tower',
    effect: 'Fires arrows at raiders on the north road.',
  },
  {
    id: 'south',
    name: 'South tower',
    x: 5.22,
    z: 4.87,
    door: [4.12, 3.92],
    yaw: 0.32,
    r: 0.84,
    cost: 10,
    tower: true,
    icon: 'tower',
    effect: 'Fires arrows at raiders on the south road.',
  },
  {
    id: 'range',
    name: 'Archery camp',
    x: 0.36,
    z: -5.88,
    door: [0.55, -4.1],
    yaw: -0.42,
    r: 1.36,
    cost: 20,
    icon: 'bow',
    effect: 'Strengthen your bow and the village archers.',
  },
  {
    id: 'mill',
    name: 'Windmill',
    x: -10.68,
    z: 4.33,
    door: [-9.07, 4.85],
    yaw: 0.23,
    r: 1.3,
    cost: 15,
    icon: 'mill',
    effect: 'Earn extra gold at every dawn.',
  },
  {
    id: 'walls',
    name: 'Village fence',
    x: 5.23,
    z: 0.78,
    door: [4.22, 0.8],
    yaw: 0,
    r: 0,
    cost: 20,
    icon: 'gate',
    effect: 'Build after five survived nights, from day 6. Costs 20 coins. Restores every five days.',
  },
];

export const improvementLimit = (levels) => levels.hall + 1;
export const limit = (levels, site) =>
  site.tower ? 3 + levels.hall : (site.max ?? improvementLimit(levels));
export const hallNeeded = (rank, tower = false) => rank - (tower ? 2 : 0);
export const center = (site) => ({ x: site.x, z: site.z });
export const door = (site) => ({ x: site.door[0], z: site.door[1] });
export const homesteads = [
  [-10.6, -1.16, 0.51],
  [-9, -5.62, -0.36],
  [-2.12, 7.75, 0.71],
  [-12.64, -5.9, 0.25],
  [-6.82, -8.18, -0.26],
  [-7.14, 8.92, -0.5],
];

// Three rows of already settled land sit beside the starting bridges. Every
// face exposed by a purchase becomes a new choice, including across the river.
export const cellWidth = 11;
export const cellDepth = 10;
export const keyOf = (i, j) =>
  i === -2 && j === 0 ? 'west' : i === 0 && j === 1 ? 'grove' : 'land.' + i + '.' + j;
export const core = (i, j) => (i === -1 || i === 0) && j >= -2 && j <= 0;
export const cellX = (i) => (i < 1 ? -2.6 + i * cellWidth : 14.4 + (i - 1) * cellWidth);
export function cellAt(x, z) {
  const i = x >= 14.4 ? 1 + Math.floor((x - 14.4) / cellWidth) : Math.floor((x + 2.6) / cellWidth);
  const j = Math.floor(z / cellDepth);
  return { i, j, key: keyOf(i, j) };
}

const directions = [
  [-1, 0, 'West'],
  [0, -1, 'North'],
  [0, 1, 'South'],
  [1, 0, 'East'],
];
const names = [
  'Ashwood',
  'Foxglove',
  'Elderbank',
  'Highmoor',
  'Pinewatch',
  'Goldfield',
  'Redwood',
  'Fernhill',
  'Oakmere',
  'Rowan',
  'Stonefield',
  'Hazel',
];
export function hash(seed, i, j) {
  let x = seed ^ Math.imul(i, 0x1f1f1f1f) ^ Math.imul(j, 0x6c8e9cf5);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

function describe(state, i, j, di, dj, from, depth, bought) {
  const x = cellX(i) + cellWidth / 2,
    z = j * cellDepth + cellDepth / 2;
  const id = keyOf(i, j);
  const roll = hash(state.seed, i, j);
  // Offer both kinds on the opening map, with a different orientation per village.
  const raid =
    bought?.raid ?? (i === -2 && (j === -1 || j === 0) ? (state.seed & 1) === -j : roll % 100 < 39);
  const direction = directions.find(([a, b]) => a === di && b === dj)[2];
  const name =
    id === 'west'
      ? 'West orchard'
      : id === 'grove'
        ? 'South grove'
        : names[roll % names.length] + ' ' + (i < 0 ? -i + 'W' : i + 'E') + (j < 0 ? -j + 'N' : j + 1 + 'S');
  const bx = x - (di * cellWidth) / 2,
    bz = z - (dj * cellDepth) / 2;
  const bridge = i === 1 && di === 1;
  const sx = bridge ? 17.94 : bx,
    sz = bridge ? crossings[j + 1] : bz;
  const entry =
    id === 'land.-1.1'
      ? [-9.28, 8.65]
      : id === 'land.-2.-1'
        ? [-12.27, -3.69]
        : [sx - di * 1.33, sz - dj * 1.33];
  const cost = 35 + 5 * state.land.length;
  const rent = bought?.rent ?? Math.round((raid ? 15 : 10) * relativeStrength(state.land.length));
  return {
    id,
    i,
    j,
    di,
    dj,
    from,
    depth,
    raid,
    name,
    direction,
    cost,
    rent,
    cx: x,
    cz: z,
    x: sx + di * 0.88,
    z: sz + dj * 0.88,
    door: entry,
    icon: 'axe',
    clearing: true,
    r: 0,
    max: 1,
    effect:
      (raid ? 'Opens a raider road and helmet store. ' : 'No new raider road. ') +
      'Two homes, a tower site, room for more workers and +' +
      rent +
      ' gold at dawn.',
  };
}

const bridgePosts = ['North bridge', 'South bridge'];
const asStore = (lane, name, x, z, dx, dz) => ({
  lane,
  id: 'store-' + lane,
  name: name + ' store',
  service: 'store',
  icon: 'crate',
  x,
  z,
  door: [x + dx, z + dz],
  yaw: 0.28,
  r: 0.76,
  effect: 'Load helmets here, then take them to the striped market.',
});
const bridgeStores = [
  asStore(0, bridgePosts[0], 6.62, -7.79, -1.22, 0.73),
  asStore(1, bridgePosts[1], 6.66, 7.98, -1.37, -0.61),
];
const moves = [
  [-10.45, 8.36, 1.5, -0.94],
  [-4.35, -7.41, 1.77, 0.33],
  [2.25, 7.61, -1.15, -1.24],
  [3.81, -7.01, -1.5, 0.85],
  [-8.74, 1.6, 1.68, 0.4],
];
function basePath(plot) {
  if (plot.i >= 1) {
    const lane = plot.j < 0 ? 0 : 1;
    return lanes[lane].slice(1);
  }
  if (plot.i === -2) {
    return [
      [-13.59, plot.cz],
      [-11.92, 1.5],
      [-8, 1.06],
      [-5.2, 0.4],
      [-5.35, -2.4],
    ];
  }
  if (plot.j === 1) {
    return [
      [plot.cx, 10],
      [plot.cx < 0 ? -8.26 : 1, 6.14],
      [-2, 3.6],
      [-3.1, 0.65],
      [-5.35, -2.4],
    ];
  }
  return [
    [plot.cx, -20],
    [plot.cx < 0 ? -7.6 : 4.9, -13.6],
    [plot.cx < 0 ? -8.1 : 2.5, -6.7],
    [-4.5, -2.5],
    [-5.35, -2.4],
  ];
}

const worlds = new WeakMap();
export function invalidate(state) {
  worlds.delete(state);
}
export function world(state) {
  const known = worlds.get(state);
  if (known) return known;
  const built = new Map(),
    frontier = new Map(),
    roads = new Map(),
    slots = new Map();
  // Earlier local saves could buy the two fields now used by the lodge
  // and barracks. Leave their routes, homes and upgrades in place.
  const north = new Set(state.land.filter((p) => p.j === -2 && core(p.i, p.j)).map((p) => p.i));
  const starter = state.smallVillage && state.land.length === 0;
  const southOpen = !state.smallVillage || state.land.some(plot => plot.raid);
  const buildings = [...sites, ...bridgeStores].filter(site => {
    if (!southOpen && ['south', 'store-1'].includes(site.id)) return false;
    if (starter && ['range', 'mill'].includes(site.id)) return false;
    return true;
  }).map((site) => {
    if (site.id === 'refinery' && north.size) return {...site,z:-10,door:[-4.3,-8.3]};
    const column = site.id === 'crew' ? -1 : site.id === 'army' ? 0 : null;
    if (!north.has(column)) return site;
    const x = cellX(column) + cellWidth / 2;
    return { ...site, x, z: -15, door: [x, -13.27] };
  });
  const houses = homesteads.slice(0, starter ? 1 : Math.min(homesteads.length, state.levels.hall + 1));
  const vacant = moves.map((m, n) => ['pad' + n, ...m]);
  if (!north.has(-1)) vacant.push(['court-a', -5.18, -13.74, 1.7, 0.18]);
  if (!north.has(0)) vacant.push(['court-b', -2, -17.82, 0.3, 1.8], ['court-c', 5.95, -17.46, -1.47, 1]);
  let rent = 0;
  lanes.slice(0, southOpen ? 2 : 1).forEach((lane, index) =>
    roads.set(index, {
      id: index,
      name: bridgePosts[index],
      path: lane,
      store: 'store-' + index,
      tower: index ? 'south' : 'north',
      near: { x: riverX(crossings[index]) - 2.7, z: crossings[index] },
      far: { x: riverX(crossings[index]) + 2.7, z: crossings[index] },
    })
  );

  for (const data of state.land) {
    const parent = built.get(data.from);
    const plot = describe(state, data.i, data.j, data.di, data.dj, data.from, (parent?.depth || 0) + 1, data);
    const { id, cx: x, cz: z, di, dj, raid, name } = plot;
    rent += data.rent ?? (raid ? 15 : 10);
    const tower = id === 'west' ? 'orchard' : id === 'grove' ? 'lookout' : 'tower-' + id;
    plot.towerId = tower;
    plot.path = [
      [x + di * 4.42, z + dj * 3.99],
      [x, z],
      ...(parent ? [[parent.cx, parent.cz]] : basePath(plot)),
    ];
    built.set(id, plot);
    if (raid) {
      roads.set(id, {
        id,
        name,
        tower,
        store: 'store-' + id,
        plot,
        near: { x: x - di * 2.96, z: z - dj * 2.96 },
        far: { x: x + di * 3.55, z: z + dj * 3.55 },
      });
      buildings.push(asStore(id, name, x - 2.34, z + 2.17, 1.28, -0.47));
    } else vacant.push([id + '-store', x - 2.34, z + 2.17, 1.55, -0.6]);
    houses.push([x - 3.39, z - 2.73, 0.32], [x + 3.36, z + 2.64, -0.27]);
    buildings.push({
      id: tower,
      name: name + ' tower',
      x: x + 2.37,
      z: z - 2.29,
      door: [x + 1.39, z - 0.78],
      yaw: 0.41,
      r: 0.84,
      cost: 10,
      tower: true,
      icon: 'tower',
      effect: 'Defend this district against nearby raiders.',
    });
    vacant.push([id + '-west', x - 4.12, z + 3.95, 0, -1.77], [id + '-east', x + 4.12, z - 3.94, 0, 1.77]);
  }
  function neighbors(i, j, parent) {
    for (const [di, dj] of directions) {
      const a = i + di,
        b = j + dj,
        key = keyOf(a, b);
      if (core(a, b) || built.has(key) || frontier.has(key)) continue;
      // Only the two bridges connect the banks.
      if (di && Math.min(i, a) === 0 && (j < -1 || j > 0)) continue;
      frontier.set(key, describe(state, a, b, di, dj, parent?.id, (parent?.depth || 0) + 1));
    }
  }
  for (const i of [-1, 0]) for (const j of [0, -1, -2]) neighbors(i, j);
  for (const district of built.values()) neighbors(district.i, district.j, district);

  for (const [id, x, z, dx, dz] of vacant) slots.set(id, { id, x, z, door: [x + dx, z + dz] });
  for (const site of buildings) {
    if (site.id === 'hall' || site.id === 'walls') continue;
    slots.set(site.id, { id: site.id, x: site.x, z: site.z, door: site.door });
  }
  const occupied = new Set();
  const places = buildings.map((site) => {
    const slot = slots.get(state.layout[site.id] || site.id);
    if (!slot) return site;
    occupied.add(slot.id);
    return { ...site, x: slot.x, z: slot.z, door: slot.door, slot: slot.id };
  });
  const all = [...places, ...frontier.values()];
  const info = {
    sites: all,
    buildings: places,
    byId: new Map(all.map((s) => [s.id, s])),
    built,
    frontier,
    roads,
    rent,
    houses,
    towers: places.filter((s) => s.tower),
    stores: places.filter((s) => s.service === 'store'),
    free: [...slots.values()].filter((s) => !occupied.has(s.id)),
    slots,
  };
  worlds.set(state, info);
  connectRoads(info);
  return info;
}

export const atSite = (state, site) =>
  !!site && Math.hypot(state.player.x - site.door[0], state.player.z - site.door[1]) <= 1.38;
export const onsite = (state, id) => operational(state, id) && atSite(state, world(state).byId.get(id));
export const rebuildCost = (state, site) => site.id === 'market' ? 0 : priceStep(site.cost, state.repairs?.[site.id] || 0);

// Walk each entrance outward as the frontier advances. A row or column
// extreme faces the outside, even when the player builds a ring around a gap.
function connectRoads(map) {
  const edges = new Map();
  const occupied = new Map(map.built);
  for (const i of [-1, 0])
    for (const j of [-2, -1, 0]) {
      const id = keyOf(i, j);
      if (!occupied.has(id))
        occupied.set(id, { id, i, j, cx: cellX(i) + cellWidth / 2, cz: j * cellDepth + cellDepth / 2 });
    }
  const edgeKey = (i, j, a, b) => (i < 1 ? 'W' : 'E') + (a ? a + 'x' + j : b + 'z' + i);
  for (const plot of occupied.values()) {
    for (const [di, dj] of directions) {
      if (di && Math.min(plot.i, plot.i + di) === 0) continue;
      const key = edgeKey(plot.i, plot.j, di, dj);
      const pos = plot.i * di + plot.j * dj;
      edges.set(key, Math.max(edges.get(key) ?? -Infinity, pos));
    }
  }
  const entrances = new Set();
  function entrance(origin, di, dj) {
    const seen = new Set([origin.id]);
    const first = { p: origin, via: null };
    const order = [[di, dj], ...directions.filter(([a, b]) => !(a === di && b === dj))];
    const available = (node, a, b) => {
      const p = node.p;
      if (a && Math.min(p.i, p.i + a) === 0) return false;
      // The permanent bridge approaches on the east bank remain walkable.
      if (a === -1 && p.i === 2 && (p.j === 0 || p.j === -1)) return false;
      return p.i * a + p.j * b === edges.get(edgeKey(p.i, p.j, a, b));
    };
    const key = (node, a, b) => node.p.id + '/' + a + '/' + b;
    let node = first;
    // Continue a straight invasion road through every purchased field until
    // it reaches open forest. Enclosed gaps must never become spawn points.
    while (!(di && Math.min(node.p.i, node.p.i + di) === 0)) {
      const next = occupied.get(keyOf(node.p.i + di, node.p.j + dj));
      if (!next) break;
      node = { p: next, via: node };
    }
    if (available(node, di, dj) && !entrances.has(key(node, di, dj))) {
      entrances.add(key(node, di, dj));
      return { node, a: di, b: dj };
    }
    const queue = [first];
    let fallback;
    for (let n = 0; n < queue.length; n++) {
      const node = queue[n],
        p = node.p;
      for (const [a, b] of order) {
        if (a && Math.min(p.i, p.i + a) === 0) continue;
        const next = occupied.get(keyOf(p.i + a, p.j + b));
        if (!next) {
          if (!available(node, a, b)) continue;
          if (entrances.has(key(node, a, b))) {
            fallback ??= { node, a, b };
            continue;
          }
          entrances.add(key(node, a, b));
          return { node, a, b };
        }
        if (!seen.has(next.id)) {
          seen.add(next.id);
          queue.push({ p: next, via: node });
        }
      }
    }
    return fallback;
  }
  for (const road of map.roads.values()) {
    const plot = road.plot ?? map.built.get(keyOf(1, road.id - 1));
    road.approach = [];
    if (!plot) {
      const z = crossings[road.id];
      road.edge = { x: 17.78, z, di: 1, dj: 0 };
      road.spawn = [20.75, z];
      road.approach.push([17.78, z]);
      continue;
    }
    const { node, a, b } = entrance(plot, road.plot ? plot.di : 1, road.plot ? plot.dj : 0);
    const x = node.p.cx + (a * cellWidth) / 2,
      z = node.p.cz + (b * cellDepth) / 2;
    road.edge = { x, z, di: a, dj: b };
    road.spawn = [x + a * 2.75, z + b * 2.75];
    road.approach.push([x, z]);
    for (let cur = node; cur; cur = cur.via) road.approach.push([cur.p.cx, cur.p.cz]);
    if (road.plot) {
      road.near = { x: x - a * 5.8, z: z - b * 5.8 };
      road.far = { x: x - a * 0.86, z: z - b * 0.86 };
    }
  }
}

// Store the link to the parent instead of copying all the ancestors into
// every save. Long routes are traced one district at a time as raiders march.
export function roadPoint(state, lane, index) {
  const w = world(state),
    road = w.roads.get(lane);
  if (index === 0) return road.spawn;
  if (index < 0) return road.approach.at(Math.max(index, -road.approach.length));
  if (road.path) return road.path[Math.min(index, road.path.length - 1)];
  let plot = road.plot;
  while (plot.from && index > 1) {
    plot = w.built.get(plot.from);
    index--;
  }
  return plot.path[Math.min(index, plot.path.length - 1)];
}

export function availableSlots(state, site) {
  const map = world(state);
  if (!site.slot || !map.byId.has(site.id)) return [];
  const radius = Math.max(site.r, 0.88);
  return map.free.filter((p) => {
    if (Math.hypot(p.x - p.door[0], p.z - p.door[1]) < site.r + 0.08) return false;
    const clear = (x, z, r) =>
      Math.hypot(x - p.x, z - p.z) > r + radius + 0.44 && Math.hypot(x - p.door[0], z - p.door[1]) > r + 0.12;
    if (![...homesteads, ...map.houses].every(([x, z]) => clear(x, z, 1.13))) return false;
    if (
      !map.buildings.every(
        (b) =>
          b.id === site.id ||
          (clear(b.x, b.z, b.r) && Math.hypot(b.door[0] - p.x, b.door[1] - p.z) > radius + 0.12)
      )
    )
      return false;
    if ([...map.frontier.values()].some((b) => Math.hypot(b.door[0] - p.x, b.door[1] - p.z) < radius + 0.19))
      return false;
    return true;
  });
}
export function relocate(state, id, destination) {
  const site = world(state).byId.get(id);
  if (!site || !atSite(state, site) || !availableSlots(state, site).some((p) => p.id === destination))
    return false;
  state.layout[id] = destination;
  invalidate(state);
  return true;
}

import {
  build,
  relocate,
  hire,
  assign,
  advertise,
  trade,
  takeHelmets,
  deliver,
  upgrade,
  withdraw,
} from './visits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, load, save, battle, income, obstaclesFor, recover } from '../campaign.js';
import { world, availableSlots, door } from '../map.js';
import { distance, valid } from '../navigation.js';
import {
  buyerPrice,
  demand,
  fairGoal,
  lineSize,
  openMarket,
  patience,
  shoppers,
  waiting,
} from '../market.js';
import {
  capacity,
  collect,
  labor,
  marketLeft,
  payIncome,
  saleLimit,
  storedHelmets,
  tickMarket,
  transit,
  vaultRoom,
} from '../economy.js';

function village() {
  const s = fresh();
  s.smallVillage = false; // Established village with both bridge routes.
  s.seed = 100;
  openMarket(s, obstaclesFor(s));
  return s;
}
function run(s, seconds, withLabor = false) {
  const events = [];
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    shoppers(s, obstaclesFor(s), 1 / 30);
    tickMarket(s, 1 / 30);
    if (withLabor)
      for (const event of labor(s, obstaclesFor(s), 1 / 30)) {
        events.push({ ...event, target: { ...event.target }, time: i / 30 });
      }
  }
  return events;
}
function saved(t, fixture) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const files = new Map();
  if (fixture) files.set('alderwatch-twin-fords-v1', JSON.stringify(fixture));
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => files.get(key) ?? null,
      setItem: (key, value) => files.set(key, value),
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  });
}

test('personal sales pay directly into pocket coins', () => {
  const s = village();
  s.stores[0] = 4;
  s.stores[1] = 2;
  assert.equal(takeHelmets(s, 0), 4);
  const before = s.coins,
    rate = buyerPrice(s);
  assert.equal(demand(s), 3);
  assert.equal(trade(s), 3 * rate);
  assert.equal(s.helmets, 1);
  assert.equal(s.market.served, 3);
  assert.equal(s.market.leaving.filter((p) => p.paid).length, 3);
  assert.equal(storedHelmets(s), 2);
  assert.equal(s.treasury, 0);
  assert.equal(s.coins, before + 3 * rate);
  assert.equal(withdraw(s), 0);
  assert.equal(trade(s), 0);
  assert.equal(deliver(s), 0);
  assert.equal(deliver(s), 0);
  assert.equal(trade(s), 0);
  assert.equal(s.coins, before + 3 * rate);
  assert.equal(withdraw(s), 0);
  assert.equal(s.coins, 30);
  assert.equal(s.treasury, 0);
});

test('simultaneous traders and dawn respect reserved space, whole helmets and the shared market limit', () => {
  const s = village();
  s.coins = 40;
  hire(s, 'trader');
  const worker = s.workers[0];
  worker.load = 4;
  s.helmets = 8;
  s.treasury = 93;
  const unit = buyerPrice(s);
  assert.equal(trade(s, worker), unit);
  assert.equal(worker.load, 3);
  assert.equal(transit(s), unit);
  s.coins = 40;
  assert.equal(trade(s), 0);
  assert.equal(s.helmets, 8);
  s.coins = 20;
  assert.equal(vaultRoom(s), 7 - unit);
  s.clock = 59.99;
  s.phase = 'night';
  const dawn = battle(s, [], 0.02).find((e) => e.type === 'dawn');
  assert.equal(dawn.value, 7 - unit);
  assert.equal(s.coins, 20);
  assert.equal(s.treasury + transit(s), 100);
  assert.equal(deliver(s, worker), unit);
  assert.equal(s.treasury, 100);
  assert.equal(payIncome(s, 50), 0);
  assert.equal(withdraw(s), 20);
  assert.equal(withdraw(s), 0);
  assert.equal(s.coins, 40);
  assert.equal(s.treasury, 80);
  assert.equal(build(s, { id: 'north' }), true);
  assert.equal(s.treasury, 80);
  s.treasury = 0;
  run(s, 8);
  assert.equal(marketLeft(s), 4);
  s.coins = 0;
  assert.equal(saleLimit(s), 4);
  trade(s);
  assert.equal(marketLeft(s), 0);
  assert.equal(trade(s, worker), 0);
  tickMarket(s, 2.1);
  assert.equal(marketLeft(s), 5);
  assert.ok(trade(s, worker) > 0);
});

test('buyers fill the line, walk away, affect the price and respond to paid promotions', () => {
  const s = village(),
    ad = village();
  assert.equal(buyerPrice(s), 5);
  assert.equal(advertise(ad), true);
  assert.equal(ad.coins, 5);
  assert.equal(advertise(ad), false);
  run(ad, 2.5);
  run(s, 2.5);
  assert.ok(waiting(ad) > waiting(s));
  run(s, 9);
  assert.equal(s.market.queue.length, lineSize(s));
  assert.equal(demand(s), 6);
  assert.equal(buyerPrice(s), 7);
  const first = s.market.queue[0].id;
  run(s, 7);
  assert.ok(s.market.lost > 0);
  assert.ok(!s.market.queue.some((p) => p.id === first));
  assert.ok(s.market.leaving.some((p) => !p.paid));
  assert.equal(s.treasury, 0);
  assert.equal(s.coins, 15);
  run(ad, 44);
  assert.equal(ad.market.ads, 0);
  assert.equal(advertise(ad), false);
});

test('queue, patience, trade volume, depots, pocket and treasury have separate paid upgrades', () => {
  const s = village();
  for (const [name, amount] of Object.entries({
    line: 8,
    shade: 24,
    exchange: 10,
    depot: 20,
    vault: 200,
    pocket: 80,
  })) {
    s.coins = 40;
    const old = { ...s.ranks };
    assert.equal(upgrade(s, name), true);
    assert.ok(s.coins < 40);
    assert.deepEqual(s.ranks, { ...old, [name]: 2 });
    assert.equal(capacity(s, name), amount);
  }
  assert.equal(patience(s), 24);
  assert.equal(lineSize(s), 8);
  run(s, 19);
  assert.equal(s.market.lost, 0);
  assert.equal(demand(s), 8);
  assert.equal(buyerPrice(s), 8);
  s.coins = 0;
  assert.equal(upgrade(s, 'line'), false);
  assert.equal(upgrade(s, 'invalid'), false);
  assert.equal(s.ranks.line, 2);
});

test('selling out in a rush starts a fair and timeouts break a streak', () => {
  const s = village();
  s.ranks.exchange = 3;
  s.ranks.pocket = 5;
  s.ranks.vault = 3;
  advertise(s);
  run(s, 6);
  s.helmets = 6;
  assert.equal(trade(s), 42);
  deliver(s);
  assert.equal(s.market.streak, 6);
  run(s, 6);
  s.helmets = 4;
  assert.ok(trade(s) > 0);
  assert.equal(s.market.served, fairGoal);
  assert.ok(s.market.fair > 0);
  run(s, 22);
  assert.equal(s.market.fair, 0);
  deliver(s);
  s.helmets = 1;
  assert.ok(trade(s) > 0);
  assert.equal(s.market.streak, 1);
  run(s, 20);
  assert.equal(s.market.streak, 0);
});

test('workers carry every load through a forward store, the moved stall and the moved treasury', () => {
  const s = village();
  s.coins = 40;
  s.drops = [
    { x: 14.9, z: -5.8, lane: 0, value: 4, id: 16 },
    { x: 14, z: 6, lane: 1, value: 3, id: 17 },
  ];
  assert.ok(hire(s, 'collector', false, 0));
  assert.ok(hire(s, 'trader', false, 0));
  const shop = world(s).byId.get('market');
  const newSlot = availableSlots(s, shop)[0].id;
  assert.ok(relocate(s, 'market', newSlot));
  assert.ok(relocate(s, 'treasury', 'market'));
  const e = run(s, 27, true);
  assert.deepEqual(
    e.map((event) => event.type),
    ['deposit', 'load', 'sale', 'delivery']
  );
  assert.equal(s.drops.length, 1);
  assert.equal(s.drops[0].lane, 1);
  assert.equal(s.market.served, 4);
  assert.equal(s.treasury, e[3].value);
  assert.equal(s.coins, 5);
  assert.equal(s.workers[0].load + s.workers[1].load + storedHelmets(s), 0);
  for (const [i, id] of ['store-main', 'store-main', 'market', 'treasury'].entries()) {
    assert.ok(distance(e[i].target, door(world(s).byId.get(id))) < 0.68, id);
    if (i > 1) assert.ok(e[i].time > e[i - 1].time);
  }
  assert.ok(assign(s, s.workers[0], 1));
  assert.ok(assign(s, s.workers[1], 1));
  const ev = run(s, 33, true);
  assert.equal(s.drops.length, 0);
  assert.equal(s.market.served, 7);
  assert.ok(ev.some((e) => e.type === 'delivery'));
});

test('a full helmet store keeps excess on the field and never erases the rider’s existing load', () => {
  const s = village();
  s.stores.main = 59;
  s.drops = [{ x: 6.1, z: -6.3, value: 15, id: 17, lane: 0 }];
  assert.ok(hire(s, 'collector', false, 0));
  run(s, 11, true);
  assert.equal(s.stores.main, 60);
  assert.equal(s.drops[0].value, 14);
  s.helmets = 7;
  assert.equal(takeHelmets(s, 'main'), 1);
  assert.equal(takeHelmets(s, 'main'), 0);
  assert.equal(s.stores.main, 59);
  Object.assign(s.player, s.drops[0]);
  assert.equal(collect(s), 0);
  assert.equal(s.drops[0].value, 14);
});

test('large pre-treasury saves keep all coins, the old stockpile, patrols and unlocked roads', (t) => {
  saved(t, {
    version: 2,
    coins: 895,
    stock: 119,
    helmets: 14,
    hp: 89,
    day: 7,
    levels: { hall: 4, north: 5, west: 1, grove: 1, orchard: 3 },
    workers: [{ role: 'trader', load: 2, x: 0, z: 1 }],
    army: [{ type: 'guard', x: 3, z: 1, hp: 44 }],
  });
  const s = load();
  assert.equal(s.coins + s.treasury, 895);
  assert.ok(s.coins <= capacity(s, 'pocket'));
  assert.ok(s.treasury <= capacity(s, 'vault'));
  assert.equal(s.helmets + storedHelmets(s), 133);
  assert.equal(s.workers[0].load, 2);
  assert.equal(s.levels.orchard, 3);
  assert.equal(s.levels.north, 5);
  assert.equal(world(s).roads.size, 4);
  assert.equal(s.army.length, 1);
  assert.equal(s.hp, 89);
  assert.ok(save(s));
  assert.deepEqual(load(), s);
});

test('reload and loss preserve cash in transit, queue state, store limits and district ownership', (t) => {
  saved(t);
  const s = village();
  s.coins = 40;
  assert.ok(build(s, { id: 'west' }));
  s.helmets = 3;
  trade(s);
  s.stores.west = 4;
  const gold = transit(s);
  assert.ok(save(s));
  const copy = load();
  assert.equal(transit(copy), gold);
  assert.equal(copy.market.served, 3);
  assert.equal(income(copy), 20);
  copy.phase = 'lost';
  copy.hp = 0;
  recover(copy);
  assert.equal(copy.land.length, 1);
  assert.equal(copy.stores.west, 4);
  assert.equal(copy.day, 1);
  assert.equal(copy.hp, 1000);
  assert.equal(copy.player.gold, gold);
  deliver(copy);
  assert.equal(copy.treasury, gold);
});

test('moving a busy market suspends sales until buyers walk to the new stall', () => {
  const s = village();
  s.coins = 200;
  s.helmets = 6;
  assert.ok(build(s, { id: 'land.1.-1' }));
  run(s, 5);
  const shop = world(s).byId.get('market');
  const slot = availableSlots(s, shop).find((p) => p.x >= 17);
  const first = s.market.queue[0];
  const waited = first.wait;
  assert.ok(relocate(s, 'market', slot.id));
  openMarket(s, obstaclesFor(s));
  assert.equal(demand(s), 0);
  assert.equal(trade(s), 0);
  run(s, 3);
  assert.equal(demand(s), 0);
  assert.equal(first.wait, waited);
  run(s, 11);
  assert.equal(demand(s), 6);
  assert.ok(distance(first, world(s).byId.get('market')) < 2);
  s.coins = 0;
  assert.equal(trade(s), 35);
});

test('a trader at a full vault waits with their cargo and resumes automatically after withdrawal', () => {
  const s = village();
  s.coins = 20;
  s.treasury = 100;
  s.stores.main = 4;
  assert.ok(hire(s, 'trader', false, 1));
  run(s, 12, true);
  const worker = s.workers[0];
  assert.equal(worker.task, 'Treasury full');
  assert.equal(worker.load, 4);
  assert.equal(worker.gold, 0);
  assert.equal(s.market.served, 0);
  assert.equal(withdraw(s), 40);
  const transfer = run(s, 4, true);
  assert.deepEqual(
    transfer.map((e) => e.type),
    ['sale', 'delivery']
  );
  assert.equal(s.market.served, 4);
  assert.equal(s.coins, 40);
  assert.equal(s.treasury, 60 + transfer[0].value);
  assert.equal(worker.gold, 0);
  assert.equal(worker.load, 0);
});

test('long-running trade never charges twice or erases held stock when capacity runs out', () => {
  const s = village();
  s.ranks.exchange = 3;
  s.ranks.line = 7;
  s.ranks.shade = 3;
  const total = 800;
  s.stores.main = total;
  s.ranks.depot = 125;
  assert.ok(hire(s, 'collector', false, 1));
  s.drops = [];
  s.coins = 60;
  s.ranks.pocket = 2;
  assert.ok(hire(s, 'trader', false, 0));
  assert.ok(hire(s, 'trader', false, 0));
  let earned = 0,
    spent = 0;
  const initial = s.coins;
  for (let elapsed = 0; elapsed < 1100; elapsed++) {
    const events = run(s, 1, true);
    for (const e of events) if (e.type === 'sale') earned += e.value;
    if (elapsed >= 290 && elapsed % 14 === 0) {
      withdraw(s);
      spent += s.coins;
      s.coins = 0;
    }
    assert.ok(s.market.queue.length <= lineSize(s));
    assert.ok(s.market.leaving.length < lineSize(s) * 2);
    assert.equal(s.market.served + storedHelmets(s) + s.workers.reduce((sum, w) => sum + w.load, 0), total);
    assert.equal(initial + earned, s.coins + s.treasury + transit(s) + spent);
    assert.ok(vaultRoom(s) >= 0);
  }
  assert.ok(s.market.served > 400);
  assert.ok(s.market.lost > 100, String(s.market.lost));
});

test('saves with older northern plots keep their two roads, stores and accessible workplaces', (t) => {
  const old = village();
  old.version = 4;
  delete old.facilities;
  delete old.repairs;
  delete old.structureHP;
  for (const i of [-1, 0]) {
    const id = 'land.' + i + '.-2';
    old.land.push({ i, j: -2, di: 0, dj: -1, from: null, raid: true });
    old.roadTimers[id] = 12;
    old.stores[id] = 8;
    old.levels['tower-' + id] = 1;
    old.towerHealth['tower-' + id] = 36;
  }
  saved(t, old);
  const s = load(),
    m = world(s),
    blocks = obstaclesFor(s);
  assert.equal(s.version, 5);
  assert.equal(m.roads.size, 4);
  assert.equal(storedHelmets(s), 16);
  assert.equal(income(s), 35);
  for (const b of m.buildings) {
    const pos = door(b);
    assert.ok(valid(pos.x, pos.z, blocks), b.id);
  }
});


test('warehouse capacity upgrades cost pocket coins and require a higher Town Hall after the cap', () => {
  const s = village();
  s.coins = 10000;
  assert.equal(capacity(s, 'warehouse'), 60);
  const before = s.coins;
  assert.equal(upgrade(s, 'warehouse'), true);
  assert.ok(capacity(s, 'warehouse') > 60);
  assert.ok(s.coins < before);
  while (upgrade(s, 'warehouse')) {}
  assert.equal(upgrade(s, 'warehouse'), false);
  const rank = s.ranks.warehouse;
  s.levels.hall++;
  assert.equal(upgrade(s, 'warehouse'), true);
  assert.equal(s.ranks.warehouse, rank + 1);
});

test('traders carry forward store stock through the warehouse before selling', () => {
  const s = village();
  s.coins = 100;
  s.stores[0] = 4;
  assert.ok(hire(s, 'trader', false, 0));
  const events = run(s, 70, true);
  const deposit = events.findIndex(e => e.type === 'deposit');
  const sale = events.findIndex(e => e.type === 'sale');
  assert.ok(deposit >= 0 && sale > deposit);
  assert.ok(distance(events[deposit].target, door(world(s).byId.get('store-main'))) < 0.68);
  assert.equal(s.stores[0], 0);
  assert.equal(s.market.served, 4);
});

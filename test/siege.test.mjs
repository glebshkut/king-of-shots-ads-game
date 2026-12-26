import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../campaign.js';
import {
  world,
  door,
  relocate,
  availableSlots,
  atSite,
  rebuildCost,
  roadPoint,
  improvementLimit,
} from '../map.js';
import { onLand, distance, route } from '../navigation.js';
import { companies, enlist, post, unitCost } from '../army.js';
import * as economy from '../economy.js';
import { advertise, advertisingCost, openMarket, promotionFactor, shoppers, buyerPrice } from '../market.js';
import { operational, workplaceHP, priceStep, gain } from '../progression.js';
import { arrive, build, hire } from './visits.mjs';

function sandbox() {
  const s = game.fresh();
  s.smallVillage = false; // Established village with both bridge routes.
  s.coins = 1e6;
  s.stones = 10000;
  s.seed = 100;
  s.next = s.siegeIn = 1e6;
  openMarket(s, game.obstaclesFor(s));
  return s;
}
function raider(site, attrs = {}) {
  return {
    x: site.x + 1.2,
    z: site.z,
    step: 4,
    lane: 0,
    type: 'raider',
    hp: 99,
    max: 99,
    hit: 0,
    attack: 0,
    speed: 2,
    offset: 0,
    ...attrs,
  };
}
function advance(s, seconds, units = []) {
  const events = [];
  for (let i = 0; i < seconds * 30; i++) {
    const news = game.battle(s, units, 1 / 30);
    if (news.some((e) => e.type === 'destroyed')) game.recruit(units, s);
    events.push(...news);
  }
  return events;
}

test('building, recruiting, upgrades, assignments, moving and trading require a visit', () => {
  const s = sandbox(),
    m = world(s);
  const initial = s.coins;
  s.helmets = 4;
  s.stores[0] = 5;
  s.treasury = 18;
  assert.equal(game.build(s, m.byId.get('north')), false);
  assert.equal(game.build(s, m.frontier.get('west')), false);
  assert.equal(economy.hire(s, 'collector'), false);
  assert.equal(enlist(s, companies[0]), false);
  assert.equal(advertise(s), false);
  assert.equal(economy.trade(s), 0);
  assert.equal(economy.takeHelmets(s, 0), 0);
  assert.equal(economy.storeHelmets(s, 0), 0);
  for (const id of Object.keys(economy.upgrades)) assert.equal(economy.upgrade(s, id), false);
  const choices = availableSlots(s, m.byId.get('market'));
  assert.equal(relocate(s, 'market', choices[0].id), false);
  assert.equal(s.coins, initial);
  s.coins = 0;
  assert.equal(economy.withdraw(s), 0);
  s.coins = 100;
  assert.ok(hire(s, 'collector'));
  arrive(s, 'army');
  assert.equal(economy.assign(s, s.workers[0], 0), false);
  assert.ok(enlist(s, companies[0]));
  arrive(s, 'market');
  assert.equal(post(s, s.army[0], 1), false);
  s.coins = 0;
  assert.equal(economy.trade(s), 15);
  assert.equal(economy.deliver(s), 0);
  assert.equal(s.player.gold, 0);
  assert.equal(s.coins, 15);
  assert.equal(s.treasury, 18);
});

test('a nearby group concentrates on a shared target and switches when it falls', () => {
  const s = sandbox();
  build(s, { id: 'north' });
  build(s, { id: 'range' });
  const m = world(s),
    north = m.byId.get('north');
  const first = raider(north),
    second = raider(north, { x: 2.86, z: -4.54 });
  assert.equal(game.assaultTarget(s, first, new Map()).id, 'north');
  assert.equal(game.assaultTarget(s, second, new Map()).id, 'north');
  s.enemies = [first, second];
  game.battle(s, [], 0.02);
  assert.equal(first.targetId, 'north');
  assert.equal(second.targetId, 'north');
  s.towerHealth.north = 1;
  first.attack = 0;
  const news = game.battle(s, [], 0.02);
  assert.ok(news.some((e) => e.type === 'destroyed' && e.target.id === 'north'));
  assert.equal(second.targetId, 'range');
  assert.equal(s.levels.north, 0);
});

test('an undefended starter tower takes real damage from siege groups and can be destroyed', () => {
  const s = game.fresh(),
    units = [];
  assert.ok(build(s, { id: 'north' }));
  Object.assign(s.player, { x: 0, z: 1 });
  game.recruit(units, s);
  s.enemyRatio=1;
  const events = advance(s, 135, units);
  assert.ok(s.sent >= 40);
  assert.ok(events.some((e) => e.type === 'hit' && e.target.id === 'north'));
  assert.ok(events.some((e) => e.type === 'destroyed' && e.target.id === 'north'));
  assert.equal(s.towerHealth.north, 0);
  assert.equal(units.length, 0);
});

test('ruined workplaces stop local business until paid reconstruction, including after a breach', () => {
  const s = sandbox(),
    m = world(s);
  s.helmets = 5;
  for (const id of ['army', 'crew', 'market']) {
    const site = m.byId.get(id);
    s.facilities[id] = 1;
    s.enemies.push(raider(site));
  }
  const hits = advance(s, 0.1);
  assert.equal(hits.filter((e) => e.type === 'destroyed').length, 3);
  game.recover(s);
  for (const id of ['army', 'crew', 'market']) {
    const site = m.byId.get(id),
      cost = rebuildCost(s, site);
    assert.equal(operational(s, id), false);
    assert.equal(game.rebuild(s, site), false);
    arrive(s, id);
    s.coins = 100;
    if (id === 'army') assert.equal(enlist(s, companies[0]), false);
    if (id === 'crew') assert.equal(economy.hire(s, 'trader'), false);
    if (id === 'market') {
      shoppers(s, game.obstaclesFor(s), 100);
      assert.equal(s.market.queue.length, 0);
      assert.equal(economy.trade(s), 0);
      assert.equal(s.helmets, 5);
      assert.equal(advertise(s), false);
    }
    s.coins = cost - 1;
    assert.equal(game.rebuild(s, site), false);
    s.coins = cost;
    assert.ok(game.rebuild(s, { id, cost: 0 }));
    assert.equal(s.coins, 0);
    assert.equal(s.facilities[id], workplaceHP(s, id));
    assert.equal(game.rebuild(s, site), false);
    assert.ok(site.id === 'market' ? rebuildCost(s,site) === 0 : rebuildCost(s, site) > cost);
  }
  advance(s, 6);
  assert.ok(economy.trade(s) > 0);
});

test('fallen soldiers leave the roster permanently and replacement uses the starting price', () => {
  const s = sandbox(),
    kind = companies[0];
  arrive(s, 'army');
  const first = unitCost(s, kind);
  assert.ok(enlist(s, kind, 0));
  const guard = s.army[0];
  guard.hp = 1;
  Object.assign(guard,{x:0,z:2});
  s.enemies = [raider(guard, { attack: 0, hp: 99 })];
  const news = game.battle(s, [], 0.03);
  assert.ok(news.some((e) => e.type === 'fallen' && e.target === guard));
  assert.equal(s.casualties, 1);
  assert.equal(s.army.length, 0);
  s.clock = 59.99;
  s.phase = 'night';
  game.battle(s, [], 0.02);
  assert.equal(s.army.length, 0);
  assert.equal(post(s, guard, 0), false);
  assert.equal(unitCost(s, kind), first);

  assert.ok(enlist(s, kind, 1));
  assert.equal(s.army[0].lane, 1);
  assert.equal(s.army[0].hp, kind.hp);
});

test('an explicit rider order reserves actual buyers and counter space ahead of automation', () => {
  const s = sandbox();
  s.helmets = 2;
  hire(s, 'trader');
  const worker = s.workers[0];
  worker.load = 5;
  arrive(s, 'market', worker);
  s.coins = 0;
  const quote = buyerPrice(s);
  assert.equal(economy.trade(s, worker, true), quote);
  assert.equal(worker.load, 4);
  arrive(s, 'treasury', worker);
  economy.deliver(s, worker);
  arrive(s, 'market', worker);
  assert.equal(economy.trade(s, worker, true), 0);
  arrive(s, 'market');
  assert.ok(economy.trade(s) > 0);
  assert.equal(s.market.served, 3);
  assert.equal(s.helmets, 0);
  assert.equal(economy.marketLeft(s), 2);
});

test('putting down a partial load leaves a retrievable pile even with all stores full', () => {
  const s = sandbox();
  s.helmets = 8;
  s.stores[0] = 10;
  s.stores[1] = 8;
  s.stores.main = 60;
  assert.equal(economy.nearestStore(s).id, 'store-1');
  arrive(s, 'store-1');
  assert.equal(economy.storeHelmets(s, 1), 2);
  assert.equal(s.helmets, 6);
  assert.equal(economy.nearestStore(s), null);
  assert.equal(economy.setDown(s), 6);
  assert.equal(s.helmets, 0);
  assert.equal(economy.collect(s), 0);
  arrive(s, 'army');
  economy.collect(s);
  arrive(s, 'store-1');
  assert.equal(economy.collect(s), 6);
  assert.equal(economy.storedHelmets(s), 80);
});

test('prices keep rising, gains taper and all upgrade tiers follow Town Hall', () => {
  const s = sandbox();
  assert.deepEqual(
    [0, 1, 2, 3].map((n) => priceStep(40, n)),
    [40, 50, 80, 100]
  );
  assert.ok(gain(2) - gain(1) < gain(1));
  for (let i = 1; i <= 200; i++) {
    for (const base of [10, 15, 20, 25, 30, 40]) assert.ok(priceStep(base, i) > priceStep(base, i - 1));
    const room = economy.upgrades.pocket.capacity(i);
    assert.ok(room >= priceStep(30, i - 1) && room >= priceStep(25, i - 1));
  }
  const marketCosts = [];
  for (let i = 0; i < 3; i++) {
    arrive(s, 'market');
    marketCosts.push(advertisingCost(s));
    const prev = promotionFactor(s);
    assert.ok(advertise(s));
    assert.ok(promotionFactor(s) <= prev);
    s.market.ads = 0;
    assert.equal(improvementLimit(s.levels), i + 2);
    for (const [key, item] of Object.entries(economy.upgrades)) {
      arrive(s, item.market ? 'market' : 'treasury');
      assert.ok(economy.upgrade(s, key));
      const balance = s.coins;
      assert.equal(economy.upgrade(s, key), false);
      assert.equal(s.coins, balance);
    }
    for (const role of economy.roles) {
      if (i === 0) assert.ok(hire(s, role));
      assert.ok(hire(s, role, true));
      assert.equal(hire(s, role, true), false);
    }
    s.day = 6;
    for (const id of ['walls', 'range', 'mill', 'north']) {
      const cap = id === 'north' ? i + 4 : i + 2;
      while (s.levels[id] < cap) assert.ok(build(s, { id }));
      assert.equal(build(s, { id }), false);
    }
    assert.ok(build(s, { id: 'hall' }));
  }
  assert.deepEqual(marketCosts, [10, 15, 30]);
});

test('entrances follow the frontier and protect arriving raiders until they enter', () => {
  const s = sandbox();
  const origin = roadPoint(s, 0, 0);
  s.next = 0;
  const [x, z] = origin;
  Object.assign(s.player, { x, z });
  game.battle(s, [], 0.05);
  const enemy = s.enemies[0];
  assert.equal(enemy.approaching, true);
  assert.equal(enemy.hp, enemy.max);
  const xy = [enemy.x, enemy.z];
  for (let i = 1; i <= 5; i++) {
    assert.ok(build(s, { id: 'land.' + i + '.-1' }));
    const m = world(s);
    const spawn = roadPoint(s, 0, 0);
    assert.ok(spawn[0] > origin[0]);
    for (const r of m.roads.values()) assert.equal(onLand(...r.spawn, m), false, r.name);
    assert.deepEqual([enemy.x, enemy.z], xy);
  }
  assert.equal(enemy.approaching, false);
  assert.equal(roadPoint(s, 0, 0)[0], 72.15);
  s.next = 0;
  s.bridge = 0;
  game.battle(s, [], 0.05);
  const newcomer = s.enemies.at(-1);
  assert.ok(newcomer.x > 70);
  assert.equal(newcomer.hp, newcomer.max);
});

test('long branches have reachable sites around corners, and no attackers spawn in enclosed gaps', () => {
  const s = sandbox();
  for (let n = 0; n < 14; n++) {
    const next = [...world(s).frontier.values()].find((p) => p.direction === 'West' && p.j === 0);
    assert.ok(build(s, next));
  }
  for (const id of ['land.-2.-2', 'land.-1.-3']) {
    const site = world(s).byId.get(id),
      goal = door(site);
    const waypoints = route(s.player, goal, game.obstaclesFor(s));
    assert.ok(distance(waypoints.at(-1), goal) < 0.2);
  }
  for (const id of ['land.-3.-1', 'land.-3.-2', 'land.-2.-2']) assert.ok(build(s, { id }));
  const m = world(s);
  assert.ok(m.frontier.has('land.-2.-1'));
  assert.ok(atSite(s, m.byId.get('land.-2.-1')) === false);
  for (const r of m.roads.values()) {
    assert.equal(onLand(...r.spawn, m), false);
    const [x, z] = r.spawn;
    assert.ok(!(x >= -24.6 && x < -13.6 && z >= -10 && z < 0));
  }
});

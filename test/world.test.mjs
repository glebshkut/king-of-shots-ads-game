import { arrive, build, relocate, hire, assign, enlist, post } from './visits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fresh,
  cycle,
  battle,
  obstaclesFor,
  price,
  daylight,
  income,
  recruit,
  gateHP,
  towerHP,
  newGame,
} from '../campaign.js';
import { world, limit, door, availableSlots, roadPoint } from '../map.js';
import { distance, valid, steer, route, onBridge } from '../navigation.js';
import { labor, maxCrew, maxTraining } from '../economy.js';
import { companies, patrol, engage, troopLimit } from '../army.js';

function funded() {
  const s = fresh();
  s.smallVillage = false; // Established village with both bridge routes.
  s.seed = 100;
  s.coins = 1e7;
  return s;
}
function settle(s, n) {
  for (let k = 0; k < n; k++) {
    const choices = [...world(s).frontier.values()];
    const plot = choices[(k * 719) % choices.length];
    const money = s.coins;
    assert.ok(build(s, plot));
    assert.equal(s.coins, money - plot.cost);
    assert.equal(build(s, plot), false);
  }
}
function bridgeTest(s) {
  const blocks = obstaclesFor(s);
  for (const x of [0, 17.35])
    for (let j = -37; j <= 38; j++) {
      const p = { x, z: j * 0.25 };
      if (!valid(x, p.z, blocks)) continue;
      let crossed = false;
      const dir = x === 0 ? 1 : -1;
      for (let n = 0; n < 270; n++) {
        steer(p, dir, 0, 6.62 / 60, blocks);
        if (onBridge(p.x, p.z)) crossed = true;
        if (crossed && (dir === 1 ? p.x >= 16 : p.x <= 6.6)) break;
      }
      assert.ok(crossed && (dir === 1 ? p.x >= 16 : p.x <= 6.6), 'blocked at ' + x + ', ' + j * 0.25);
    }
}

test('holding a single direction reaches both decks from either shore, even after building', () => {
  const s = funded();
  bridgeTest(s);
  s.day=6;
  for (const b of world(s).buildings) if (!b.service) assert.ok(build(s, b));
  for (let n = 0; n < 3; n++) build(s, { id: 'hall' });
  bridgeTest(s);
});

test('all doorways stay reachable after growth and relocation', () => {
  const s = funded();
  settle(s, 28);
  for (let n = 0; n < 32; n++) {
    const m = world(s);
    const site = m.buildings[(n * 1911) % m.buildings.length];
    const choices = availableSlots(s, site);
    if (choices.length) assert.ok(relocate(s, site.id, choices[(n * 71817) % choices.length].id));
  }
  const blocks = obstaclesFor(s);
  for (const site of world(s).sites) {
    const goal = door(site),
      path = route(s.player, goal, blocks);
    assert.ok(valid(goal.x, goal.z, blocks), 'invalid ' + site.id);
    assert.ok(distance(path.at(-1) || s.player, goal) < 0.8, 'unreachable ' + site.id);
  }
});

test('forest choices remain stable on reload and new terrain continues in all directions', () => {
  const s = funded();
  const first = world(s);
  assert.equal(first.frontier.size, 9);
  assert.equal(
    [...first.frontier.values()].some((p) => !p.raid),
    true
  );
  assert.equal(
    [...first.frontier.values()].some((p) => p.raid),
    true
  );
  const nextDay = funded();
  nextDay.seed = 101;
  assert.notEqual(first.frontier.get('west').raid, world(nextDay).frontier.get('west').raid);
  settle(s, 128);
  const m = world(s);
  assert.equal(m.built.size, 128);
  assert.deepEqual(
    new Set([...m.frontier.values()].map((p) => p.direction)),
    new Set(['North', 'East', 'South', 'West'])
  );
  assert.equal(m.houses.length, 2 + 128 * 2);
  assert.equal(m.roads.size, 2 + s.land.filter((p) => p.raid).length);
  assert.equal(m.stores.length, m.roads.size + 1);
  assert.equal(m.towers.length, 130);
  assert.equal(maxCrew(s), 5);
  assert.equal(troopLimit(s), 16);
  assert.equal(maxTraining(s), 2);
  assert.deepEqual([...world(JSON.parse(JSON.stringify(s))).frontier.values()], [...m.frontier.values()]);
  assert.ok(JSON.stringify(s).length < 50000);
  for (const { id, plot } of m.roads.values()) {
    if (!plot) continue;
    const [x, z] = roadPoint(s, id, plot.depth + 11);
    assert.ok(distance({ x, z }, m.byId.get('hall')) < 3, 'disconnected ' + id);
    assert.ok(m.byId.has('store-' + id));
  }
});

test('quiet districts raise income without extra raids. Risky districts open staffed roads', () => {
  const s = funded(),
    control = funded();
  assert.ok(build(s, { id: 'land.-2.-1' }));
  assert.equal(income(s), income(control) + 10);
  assert.equal(world(s).roads.size, 2);
  for (let i = 0; i < 150; i++) {
    battle(s, [], 0.05);
    battle(control, [], 0.05);
  }
  assert.ok(s.sent >= control.sent);
  assert.ok(build(s, { id: 'west' }));
  assert.equal(income(s), 29);
  assert.equal(world(s).roads.size, 3);
  for (let i = 0; i < 800; i++) battle(s, [], 0.05);
  assert.ok(s.enemies.some((e) => e.lane === 'west'));
  assert.ok(hire(s, 'collector', false, 'west'));
  assert.ok(hire(s, 'trader', false, 'west'));
  assert.ok(!assign(s, s.workers[0], 'imaginary'));
  assert.ok(enlist(s, companies[2], 'west'));
  assert.equal(s.army[0].lane, 'west');
});

test('Town Hall unlocks the next tower tier. Moving it keeps damage and it can fall on a new road', () => {
  const s = funded();
  const site = world(s).byId.get('north');
  for (let i = 0; i < 4; i++) assert.ok(build(s, site));
  const coins = s.coins;
  assert.equal(limit(s.levels, site), 4);
  assert.equal(build(s, site), false);
  assert.equal(s.coins, coins);
  assert.ok(build(s, { id: 'hall' }));
  assert.equal(limit(s.levels, site), 5);
  assert.equal(price(site, 4), 50);
  assert.ok(build(s, site));
  assert.equal(s.towerHealth.north, towerHP(5));
  s.towerHealth.north = 3;
  assert.equal(relocate(s, 'hall', 'pad0'), false);
  assert.equal(relocate(s, 'north', 'south'), false);
  assert.equal(relocate(s, 'north', 'pad0'), true);
  assert.equal(s.towerHealth.north, 3);
  assert.equal(s.levels.north, 5);
  const tower = world(s).byId.get('north');
  s.enemies.push({
    type: 'raider',
    lane: 1,
    step: 2,
    x: tower.x + 1.1,
    z: tower.z,
    hp: 25,
    attack: 0,
    hit: 0,
    speed: 2,
    offset: 0,
  });
  const events = battle(s, [], 0.05);
  assert.ok(events.some((e) => e.type === 'destroyed' && e.target.id === 'north'));
  assert.equal(s.levels.north, 0);
  assert.equal(s.towerHealth.north, 0);
  assert.ok(build(s, tower));
  assert.equal(s.levels.north, 1);
});

test('patrol and enemy classes respect air and ground targets', () => {
  const s = funded();
  const target = (type) => ({ type, x: 1.52, z: -2, lane: 0, hp: 50, attack: 0, hit: 0 });
  for (const kind of companies.filter(k=>k.damage>0)) {
    if(s.staffing?.army) s.staffing.army.wait=0;
    assert.ok(enlist(s, kind, 0));
    const unit = s.army.at(-1);
    s.army = [unit];
    Object.assign(unit, { x: 1.5, z: -2 });
    for (const type of ['wing', 'raider']) {
      const foe = target(type);
      s.enemies = [foe];
      unit.timer = 0;
      patrol(s, 0.01, [], obstaclesFor(s));
      const canHit = kind.id === 'wing' || (['guard','marksman','fire'].includes(kind.id)) === (type === 'raider');
      assert.equal(foe.hp < 50, canHit, kind.id + ' vs ' + type);
    }
    for (const type of ['ranger', 'raider', 'wing']) {
      const foe = target(type);
      const canHit = type === 'wing' || (type === 'ranger') === (kind.id === 'wing');
      assert.equal(engage(s, foe, 0.01, []), canHit, type + ' vs ' + kind.id);
    }
    assert.ok(post(s, unit, 1));
    assert.equal(unit.lane, 1);
    assert.equal(post(s, unit, 'not-open'), false);
  }
});

test('automatic patrols and workers split up when every road needs help', () => {
  const s = funded();
  build(s, { id: 'west' });
  const roads = world(s).roads;
  s.drops = [];
  for (const road of roads.values()) {
    s.stores[road.id] = 2;
    s.drops.push({ ...road.far, id: ++s.ids, lane: road.id, value: 3 });
    hire(s, 'collector');
    hire(s, 'trader');
    if(s.staffing?.army) s.staffing.army.wait=0;
    enlist(s, companies[0]);
  }
  labor(s, obstaclesFor(s), 0.033);
  for (const team of [
    s.army,
    s.workers.filter((w) => w.role === 'collector'),
    s.workers.filter((w) => w.role === 'trader'),
  ]) {
    assert.deepEqual(new Set(team.map((w) => w.lane)), new Set(roads.keys()));
  }
});

test('attacks continue on both sides of dusk. Dawn pays, repairs and heals survivors', () => {
  const s = funded();
  build(s, { id: 'north' });
  s.day = 6;
  build(s, { id: 'walls' });
  enlist(s, companies[0]);
  const units = [];
  recruit(units, s);
  assert.equal(units.length, 1);
  s.next = 0;
  battle(s, units, 0.1);
  const first = s.enemies[0].max;
  s.clock = daylight - 0.03;
  s.next = 0;
  const dusk = battle(s, units, 0.05);
  assert.equal(s.phase, 'night');
  assert.ok(dusk.some((e) => e.type === 'dusk'));
  assert.equal(s.enemies.length, 2);
  assert.ok(s.enemies[1].max > first);
  s.hp = 40;
  s.gate = 10;
  s.army[0].hp = 1;
  s.towerHealth.north = 5;
  s.clock = cycle - 0.03;
  s.next = 0;
  const dawn = battle(s, units, 0.05);
  assert.ok(dawn.some((e) => e.type === 'dawn'));
  assert.equal(s.phase, 'day');
  assert.equal(s.day, 7);
  assert.equal(s.hp, 60);
  assert.equal(s.gate, gateHP(s.levels));
  assert.equal(s.towerHealth.north, 5 + Math.ceil(towerHP(1) * 0.4));
  assert.equal(s.army[0].hp, companies[0].hp);
  assert.equal(s.treasury, income(s));
  assert.ok(s.enemies.at(-1).max > first);
});

test('late raids add fliers, brutes and warlords, which drop more helmets', () => {
  const s = funded();
  s.day = 30;
  for (let i = 0; i < 20; i++) {
    s.next = 0;
    battle(s, [], 0.03);
  }
  const types = new Set(s.enemies.map((e) => e.type));
  assert.deepEqual(types, new Set(['wing', 'warlord', 'brute', 'ranger', 'raider']));
  const boss = s.enemies.find((e) => e.type === 'warlord');
  boss.hp = 1;
  boss.approaching = false;
  s.player.x = boss.x;
  s.player.z = boss.z;
  s.fired = 0;
  assert.ok(battle(s, [], 0.03).some((e) => e.type === 'kill' && e.target === boss));
  assert.ok(s.drops.some((d) => d.value === 7));
});

test('Town Hall destruction ends play and freezes the simulation', () => {
  const s = funded();
  s.hp = 0;
  battle(s, [], 0.05);
  assert.equal(s.phase, 'lost');
  assert.equal(s.hp, 0);
  const clock = s.clock;
  battle(s, [], 1);
  assert.equal(s.clock, clock);
  newGame(s);
  assert.equal(s.day, 1);
  assert.ok(s.hp > 0);
});

test('new villages start with one defense site and unlock facilities as land is cleared', () => {
  const s = fresh();
  s.seed = 100;
  assert.equal(world(s).roads.size, 1);
  assert.equal(world(s).towers.length, 1);
  assert.equal(world(s).houses.length, 1);
  assert.ok(!world(s).byId.has('range'));
  s.coins = 1000;
  const quiet = [...world(s).frontier.values()].find(plot => !plot.raid && plot.id !== 'west');
  assert.ok(build(s, quiet));
  assert.equal(world(s).roads.size, 1);
  assert.ok(world(s).byId.has('range'));
  assert.ok(world(s).towers.length > 1);
  assert.ok(build(s, [...world(s).frontier.values()].find(plot => plot.raid)));
  assert.ok(world(s).roads.size > 1);
});

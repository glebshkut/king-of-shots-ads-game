import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, battle, emergencyAttack, newGame } from '../campaign.js';
import { setDifficulty } from '../difficulty.js';

test('difficulty adjusts existing enemies proportionately and survives a new game', () => {
  const s = fresh();
  s.enemies = [{ hp: 5, max: 10, speed: 2 }];
  assert.equal(setDifficulty(s, 'hard'), true);
  assert.equal(s.enemies[0].hp / s.enemies[0].max, 0.5);
  assert.ok(s.enemies[0].speed > 2);
  assert.equal(setDifficulty(s, 'invalid'), false);
  setDifficulty(s, 'normal');
  assert.equal(s.enemies[0].hp, 5);
  setDifficulty(s, 'easy');
  newGame(s);
  assert.equal(s.difficulty, 'easy');
});

test('hard difficulty spawns more and stronger enemies than easy', () => {
  const run = name => {
    const s = fresh();
    s.enemyRatio=1;
    setDifficulty(s, name);
    for (let i = 0; i < 150; i++) battle(s, [], 0.05);
    return s;
  };
  const easy = run('easy'), hard = run('hard');
  assert.ok(hard.sent > easy.sent);
  assert.ok(hard.enemies[0].max > easy.enemies[0].max);
});

test('emergency attack hits nearby ground and flying enemies, respects range and cooldown', () => {
  const s = fresh();
  s.enemies = [0, 2, 20].map((dx, i) => ({ id: i, hp: 100, max: 100, x: s.player.x + dx, z: s.player.z, type: i === 1 ? 'wing' : 'raider' }));
  assert.equal(emergencyAttack(s).length, 2);
  assert.ok(s.enemies[0].hp < 100);
  assert.ok(s.enemies[1].hp < 100);
  assert.equal(s.enemies[2].hp, 100);
  assert.equal(emergencyAttack(s).length, 0);
  s.emergencyCooldown = 0;
  assert.equal(emergencyAttack(s).length, 2);
  s.phase = 'lost';
  s.emergencyCooldown = 0;
  assert.equal(emergencyAttack(s).length, 0);
});

test('a destroyed Town Hall cannot recover at dawn', () => {
  const s = fresh();
  s.hp = 0;
  s.clock = 59.99;
  const day = s.day;
  assert.ok(battle(s, [], 0.05).some(e => e.type === 'defeat'));
  assert.equal(s.hp, 0);
  assert.equal(s.day, day);
  assert.equal(s.phase, 'lost');
});

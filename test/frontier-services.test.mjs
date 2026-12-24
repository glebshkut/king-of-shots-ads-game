import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, battle, obstaclesFor } from '../campaign.js';
import { labor } from '../economy.js';
import { companies } from '../army.js';
import { openMarket } from '../market.js';
import { hire, enlist, trade, arrive } from './visits.mjs';
test('personal sale splits proceeds and respects both storage limits',()=>{
  const s=fresh();openMarket(s,obstaclesFor(s));s.coins=39;s.treasury=94;s.helmets=3;
  assert.equal(trade(s),5);assert.equal(s.coins,40);assert.equal(s.treasury,98);assert.equal(s.helmets,2);
  assert.equal(trade(s),0);
});
test('barracks replaces a lost guard only after cooldown, spending treasury first',()=>{
  const s=fresh();assert.ok(enlist(s,companies[0]));s.army=[];s.treasury=15;s.staffing.army.enabled=true;
  battle(s,[],0.1);assert.equal(s.army.length,0);
  s.staffing.army.time=60;battle(s,[],0.1);assert.equal(s.army.length,1);assert.equal(s.treasury,0);
  assert.equal(s.staffing.army.slots[0].hired,s.staffing.army.time);
  s.army=[];s.treasury=15;s.staffing.army.enabled=false;s.staffing.army.wait=0;
  battle(s,[],0.1);assert.equal(s.army.length,0);
});
test('courier physically delivers treasury gold to rider',()=>{
  const s=fresh();s.coins=20;assert.ok(hire(s,'courier'));s.treasury=18;arrive(s,'hall');
  for(let i=0;i<1800;i++)labor(s,obstaclesFor(s),0.05);
  assert.equal(s.coins,18);assert.equal(s.treasury,0);assert.equal(s.workers[0].gold,0);
});

test('manual recruits at 0 and 30 seconds become eligible separately at 60 and 90',()=>{
  const s=fresh();s.coins=200;s.treasury=100;
  assert.ok(enlist(s,companies[0]));const office=s.staffing.army;
  office.time=30;assert.ok(enlist(s,companies[0]));s.army=[];office.enabled=true;
  office.time=59;battle(s,[],0.1);assert.equal(s.army.length,0);
  office.time=60;battle(s,[],0.1);assert.equal(s.army.length,1);
  office.time=89;battle(s,[],0.1);assert.equal(s.army.length,1);
  office.time=90;battle(s,[],0.1);assert.equal(s.army.length,2);
});
test('village runs through escalating rider respawn timers',()=>{
  const s=fresh();s.player.hp=0;battle(s,[],0.1);
  assert.equal(s.player.hp,0);assert.equal(s.player.respawn,9.9);
  const clock=s.clock;
  for(let i=0;i<101;i++)battle(s,[],0.1);
  assert.ok(s.clock>clock+10);assert.equal(s.player.hp,100);
  s.player.hp=0;battle(s,[],0.1);assert.equal(s.player.respawn,14.9);
});
test('a wounded guard heals inside the barracks zone',()=>{
  const s=fresh();assert.ok(enlist(s,companies[0]));
  const guard=s.army[0];guard.hp=4;
  battle(s,[],0.1);
  assert.ok(guard.hp>4);assert.equal(guard.retreating,true);
});

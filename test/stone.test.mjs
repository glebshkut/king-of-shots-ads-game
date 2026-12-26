import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,obstaclesFor} from '../campaign.js';
import {mine,quarry} from '../stone.js';
import {labor} from '../economy.js';
import {build,hire,arrive} from './visits.mjs';
test('fence upgrade requires stone and a miner delivers stone physically',()=>{
  const s=fresh();s.coins=500;s.day=6;
  assert.ok(build(s,{id:'walls'}));
  const coins=s.coins;assert.equal(build(s,{id:'walls'}),false);assert.equal(s.coins,coins);
  assert.ok(hire(s,'miner'));
  for(let i=0;i<3000;i++)labor(s,obstaclesFor(s),0.05);
  assert.ok(s.stones>=10);const stone=s.stones;
  assert.ok(build(s,{id:'walls'}));assert.equal(s.stones,stone-10);
});
test('rider mines stone only at the south quarry while alive',()=>{
  const s=fresh();mine(s,3);assert.equal(s.stones,0);
  Object.assign(s.player,quarry);mine(s,2);assert.equal(s.stones,1);
  s.player.hp=0;mine(s,4);assert.equal(s.stones,1);
});

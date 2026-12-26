import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,obstaclesFor} from '../campaign.js';
import {mine,quarry,tickStone,depositStone,fenceStones} from '../stone.js';
import {labor} from '../economy.js';
import {build,hire,arrive} from './visits.mjs';

test('fence health, upgrade stone cost and refining delay',()=>{
 const s=fresh();s.coins=1000;s.day=6;
 assert.ok(build(s,{id:'walls'}));assert.equal(s.gate,200);
 assert.equal(build(s,{id:'walls'}),false);
 s.player.stoneLoad=100;arrive(s,'refinery');depositStone(s,s.player);
 assert.equal(s.stones,0);tickStone(s,9.9);assert.equal(s.stones,0);
 tickStone(s,0.2);assert.equal(s.stones,100);
 assert.ok(build(s,{id:'walls'}));assert.equal(s.gate,400);assert.equal(s.stones,0);
 s.levels.hall=2; s.stones=120;assert.ok(build(s,{id:'walls'}));assert.equal(s.gate,600);
 assert.equal(fenceStones(3),140);
});
test('quarry yields one to five raw stone and regrows after five seconds',()=>{
 const s=fresh();Object.assign(s.player,quarry);
 mine(s,2);assert.ok(s.player.stoneLoad>=1&&s.player.stoneLoad<=5);
 assert.equal(s.stones,0);s.player.stoneLoad=0;mine(s,2);assert.equal(s.player.stoneLoad,0);
 tickStone(s,5);mine(s,2);assert.ok(s.player.stoneLoad>0);
});
test('miner delivers to refinery rather than usable stock',()=>{
 const s=fresh();s.coins=100;hire(s,'miner');
 for(let i=0;i<2400;i++){labor(s,obstaclesFor(s),0.05);tickStone(s,0.05);}
 assert.ok(s.stones>0);
});

 test("later fence upgrades add fifty percent HP",async()=>{
 const {gateHP}=await import("../campaign.js");
 assert.deepEqual([1,2,3,4,5].map(walls=>gateHP({walls})),[200,400,600,900,1350]);
});
test('fence restores only every fifth dawn and keeps its level',async()=>{
 const {battle}=await import('../campaign.js');
 const s=fresh();s.levels.walls=3;s.gate=0;s.day=9;s.clock=59.99;
 battle(s,[],0.02);assert.equal(s.day,10);assert.equal(s.gate,0);
 s.clock=59.99;battle(s,[],0.02);assert.equal(s.day,11);
 assert.equal(s.levels.walls,3);assert.equal(s.gate,600);
});
test('destroyed market can be rebuilt free on site',async()=>{
 const {rebuild}=await import('../campaign.js');
 const s=fresh();s.facilities.market=0;s.coins=0;arrive(s,'market');
 assert.equal(rebuild(s,{id:'market'}),true);assert.equal(s.coins,0);assert.ok(s.facilities.market>0);
});

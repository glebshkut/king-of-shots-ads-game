import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,battle,obstaclesFor,recruit,armBomb} from '../campaign.js';
import {build,arrive,hire,enlist} from './visits.mjs';
import {world,door} from '../map.js';
import {companies,patrol} from '../army.js';
import {labor} from '../economy.js';
test('arrival ratio reduces spawns without changing enemy health',()=>{
  function run(ratio){const s=fresh();s.enemyRatio=ratio;s.player.x=-20;s.player.z=-20;for(let i=0;i<700;i++)battle(s,[],0.05);return s;}
  const low=run(0.25),high=run(1);assert.ok(high.sent>low.sent);assert.equal(high.enemies[0].max,low.enemies[0].max);
});
test('fire thrower damages a nearby cluster and leaves distant enemies untouched',()=>{
  const s=fresh();s.coins=100;enlist(s,companies.find(k=>k.id==='fire'),0);
  const unit=s.army[0];Object.assign(unit,{x:0,z:0,timer:0});
  s.enemies=[1,1.5,12].map(x=>({x,z:0,lane:0,type:'raider',hp:100}));
  patrol(s,0.01,[],obstaclesFor(s));assert.ok(s.enemies[0].hp<100);assert.ok(s.enemies[1].hp<100);
  assert.equal(s.enemies[2].hp,100);assert.ok(s.enemies[1].burning>0);
});
test('tower levels increase attack and splash radii and bombs are consumed once',()=>{
  const s=fresh();s.coins=1000;build(s,{id:'north'});const units=[];recruit(units,s);const first=units[0];
  build(s,{id:'north'});recruit(units,s);assert.ok(units[0].range>first.range);assert.ok(units[0].splash>first.splash);
  const tower=world(s).byId.get('north');arrive(s,'north');assert.ok(armBomb(s,tower));assert.equal(armBomb(s,tower),false);
  s.towerHealth.north=1;s.player.x=-12;s.player.z=0;
  s.enemies=[{x:tower.x+0.5,z:tower.z,lane:0,hp:100,max:100,type:'breaker',brute:true,attack:0,step:2,speed:1,offset:0}];
  const events=battle(s,[],0.05);assert.ok(events.some(e=>e.type==='explosion'));assert.equal(s.bombs.north,undefined);
});
test('collector waits at a built tower and auto-hire retries after funds arrive',()=>{
  const s=fresh();s.coins=100;build(s,{id:'north'});hire(s,'collector',false,0);s.drops=[];
  labor(s,obstaclesFor(s),0.1);assert.equal(s.workers[0].task,'Watching near tower');
  s.workers=[];s.staffing.crew.enabled=true;s.staffing.crew.time=100;s.coins=s.treasury=0;
  for(let i=0;i<10;i++)battle(s,[],0.1);assert.equal(s.workers.length,0);
  s.treasury=15;battle(s,[],0.1);assert.equal(s.workers.length,1);
});
test('level-one village fence unlocks after five completed nights',()=>{
  const s=fresh();s.coins=100;assert.ok(world(s).byId.has('walls'));
  s.day=5;assert.equal(build(s,{id:'walls'}),false);assert.equal(s.coins,100);
  s.day=6;assert.equal(build(s,{id:'walls'}),true);assert.equal(s.levels.hall,1);
  assert.equal(s.coins,80);assert.ok(s.gate>0);
});
test('raiders and flyers choose the fence before a closer tower, then switch after breach',async()=>{
 const {assaultTarget}=await import('../campaign.js');
 const s=fresh();s.day=6;s.coins=100;
 build(s,{id:'north'});build(s,{id:'walls'});
 const tower=world(s).byId.get('north');
 for(const type of ['raider','wing','breaker']) {
  const foe={x:tower.x,z:tower.z,type};
  assert.equal(assaultTarget(s,foe,new Map()).id,'walls');
  s.gate=0;assert.equal(assaultTarget(s,foe,new Map()).id,'north');
  s.gate=200;
 }
});

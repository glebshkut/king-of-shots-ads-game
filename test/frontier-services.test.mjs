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

for (const site of ['army','crew']) for (const [bank,pocket,success] of [[15,0,true],[0,15,true],[6,9,true],[6,8,false]]) {
  test(site+' replacement funding '+bank+' treasury + '+pocket+' pocket',()=>{
    const s=fresh(), team=site==='army'?s.army:s.workers;
    assert.ok(site==='army'?enlist(s,companies[0]):hire(s,'collector'));
    team.length=0;
    const office=s.staffing[site];office.enabled=true;s.treasury=bank;s.coins=pocket;
    battle(s,[],0.1);assert.equal(team.length,0);
    office.time=60;battle(s,[],0.1);
    assert.equal(team.length,Number(success));
    assert.equal(s.treasury,success?0:bank);assert.equal(s.coins,success?0:pocket);
  });
}
test('manually expanding a vacant barracks roster preserves its two earlier slots',()=>{
  const s=fresh();s.coins=500;const k=companies[0];
  enlist(s,k);enlist(s,k);s.army=[];
  const before=s.coins;assert.ok(enlist(s,k,null,false,true));
  assert.equal(s.army[0].slot,2);assert.equal(before-s.coins,k.cost);
  const office=s.staffing.army;s.army=[];office.enabled=true;office.time=60;battle(s,[],0.1);
  assert.equal(s.army.length,2);office.time=75;battle(s,[],0.1);assert.equal(s.army.length,3);
});
test('wounded workers heal and interrupt hauling at a shelter',()=>{
  const s=fresh();hire(s,'collector');const w=s.workers[0];w.hp=4;
  labor(s,obstaclesFor(s),0.1);assert.ok(w.hp>4);assert.equal(w.task,'Healing');
});
test('raiders attack workers only when no military, rider or building target takes priority',async()=>{
  const {engage}=await import('../army.js');
  const s=fresh();s.player.x=30;s.player.z=30;
  const worker={hp:30,x:0.1,z:0}, guard={hp:46,type:'guard',x:1,z:0};
  s.workers=[worker];s.army=[guard];
  const enemy={x:0,z:0,type:'raider',attack:0};
  engage(s,enemy,0.1,[]);assert.ok(guard.hp<46);assert.equal(worker.hp,30);
  s.army=[];enemy.attack=0;assert.equal(engage(s,enemy,0.1,[],1),false);
  engage(s,enemy,0.1,[]);assert.ok(worker.hp<30);
});

test('troop training upgrades existing troops, flat recruitment price and healer potency', async()=>{
  const {upgradeTroops,unitCost,maxUnitHP,patrol}=await import('../army.js');
  const s=fresh(),guard=companies[0],healer=companies.find(k=>k.id==='healer');
  s.coins=100;s.treasury=200;
  assert.ok(enlist(s,guard,0));assert.equal(unitCost(s,guard),15);
  assert.ok(enlist(s,healer,0));const u=s.army[0];u.hp=23;
  assert.ok(upgradeTroops(s));assert.equal(s.treasury,0);
  assert.equal(u.hp,maxUnitHP(u)/2);assert.equal(unitCost(s,guard),21);
  const before=u.hp;patrol(s,0.03,[],obstaclesFor(s));assert.ok(u.hp>=before+10);
  assert.ok(enlist(s,guard,0));assert.equal(s.army.at(-1).hp,maxUnitHP(u));
});
test('paid saddle upgrade adds room independently of the Town Hall',async()=>{
  const {bagSize,upgrade}=await import('../economy.js');
  const s=fresh();s.coins=40;arrive(s,'treasury');
  assert.ok(upgrade(s,'saddle'));assert.equal(bagSize(s.levels,s.ranks.saddle),13);
  assert.equal(s.coins,20);
});

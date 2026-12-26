import { world, door } from './map.js';
import { distance } from './navigation.js';
export const quarry = {x:14,z:9};
export const fenceStones = level => level > 0 ? 100 + (level-1)*20 : 0;
export function depositStone(state, carrier) {
  if (!carrier.stoneLoad || distance(carrier,door(world(state).byId.get('refinery')))>1.38) return;
  state.refining ??= [];
  state.refining.push({amount:carrier.stoneLoad,left:10});
  carrier.stoneLoad=0;
}
export function tickStone(state,dt) {
  state.quarryCooldown=Math.max(0,(state.quarryCooldown || 0)-dt);
  state.refining ??= [];
  for(const batch of state.refining) {
    batch.left-=dt;
    if(batch.left<=0) state.stones=(state.stones || 0)+batch.amount;
  }
  state.refining=state.refining.filter(batch=>batch.left>0);
}
export function extractStone(state,carrier,dt) {
  if ((carrier.hp ?? 30)<=0 || carrier.stoneLoad || distance(carrier,quarry)>1.8 || state.quarryCooldown>0) {
    carrier.mining=0;
    return 0;
  }
  carrier.mining=(carrier.mining || 0)+dt;
  if(carrier.mining<2) return 0;
  const amount=1+Math.floor(Math.random()*5);
  carrier.stoneLoad=amount;
  carrier.mining=0;
  state.quarryCooldown=5;
  state.quarryHarvest={amount,x:carrier.x,z:carrier.z};
  return amount;
}
export function mine(state,dt) {
  const amount=extractStone(state,state.player,dt);
  depositStone(state,state.player);
  return amount;
}

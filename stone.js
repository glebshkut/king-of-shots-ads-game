import { world, door } from './map.js';
import { distance } from './navigation.js';
export const quarry = {x:14,z:9};
export const fenceStones = level => level > 0 ? 10 * level : 0;
export function mine(state, dt) {
  if (state.player.hp <= 0 || distance(state.player,quarry)>1.8) {
    state.mining = 0;
    return;
  }
  state.mining = (state.mining || 0) + dt;
  if (state.mining >= 2) {
    state.stones = (state.stones || 0) + 1;
    state.mining -= 2;
  }
}

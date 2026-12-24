import { distance } from './navigation.js';
export function splash(state, source, damage, radius, fire = false) {
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || distance(source,enemy) > radius) continue;
    enemy.hp -= damage;
    enemy.hit = 0.2;
    if (fire) enemy.burning = Math.max(enemy.burning || 0,3);
  }
}

export const difficulties = {
  easy: { name: 'Easy', health: 0.75, damage: 0.65, speed: 0.85, frequency: 0.72, siege: 0.65 },
  normal: { name: 'Normal', health: 1, damage: 1, speed: 1, frequency: 1, siege: 1 },
  hard: { name: 'Hard', health: 1.35, damage: 1.3, speed: 1.12, frequency: 1.3, siege: 1.4 },
};
export const difficulty = state => difficulties[state.difficulty] || difficulties.normal;
export function setDifficulty(state, name) {
  if (!Object.hasOwn(difficulties, name)) return false;
  const before = difficulty(state), after = difficulties[name];
  for (const e of state.enemies) {
    e.hp = e.hp / before.health * after.health;
    e.max = e.max / before.health * after.health;
    e.speed = e.speed / before.speed * after.speed;
  }
  state.difficulty = name;
  return true;
}

export const arrivalRatio = state => Math.min(2, Math.max(0.1, Number(state.enemyRatio) || 0.65));

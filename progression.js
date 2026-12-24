// Costs rise in steps. The first four 40-gold purchases cost 40, 50, 80, 100.
// Smaller purchases also go up by at least five gold every time.
export function priceStep(base, previous) {
  const extra = previous + 4 * Math.floor(previous / 2) + 2 * Math.floor(previous / 3);
  return base + 5 * (previous + Math.round((base / 40) * extra));
}

// A new tier keeps a useful base gain, with a diminishing early bonus.
export function gain(n) {
  return n <= 0 ? 0 : 0.6 * n + 0.4 * Math.sqrt(n);
}
export const rankSize = (first, add, level) => first + Math.round(add * gain(Math.max(0, level - 1)));
export const lineCapacity = (rank) => rankSize(6, 2, rank);
export const waitSeconds = (rank) => rankSize(18, 6, rank);
export const relativeStrength = (n) => 0.75 + 0.25 / Math.sqrt(1 + n);
export const hallBonus = (level) => gain(level - 1);
export const buildingHP = { market: 80, crew: 85, army: 105 };
export function workplaceHP(state, id) {
  return buildingHP[id] + Math.round(14 * hallBonus(state.levels.hall));
}
export const operational = (s, id) => !Object.hasOwn(buildingHP, id) || s.facilities?.[id] > 0;
export const nextHire = (s, id) => s.hires?.[id] || 0;
export function recordHire(s, id) {
  s.hires ??= {};
  s.hires[id] = nextHire(s, id) + 1;
}
export const siegeDay = (s) => Math.max(1, s.day - (s.relief || 0));

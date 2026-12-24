// Each workplace remembers the largest team the player has actually hired.
export function staffing(state, site) {
  state.staffing ??= {};
  if (!state.staffing[site]) {
    const targets = {};
    for (const unit of site === 'army' ? state.army : state.workers) {
      const kind = unit.type || unit.role;
      targets[kind] = (targets[kind] || 0) + 1;
    }
    state.staffing[site] = { enabled: false, tier: 1, wait: 0, targets };
  }
  return state.staffing[site];
}
export const interval = office => Math.max(5, Math.ceil(60 / office.tier));
export function pay(state, amount, automatic) {
  if (state.coins + (automatic ? state.treasury : 0) < amount) return false;
  const bank = automatic ? Math.min(amount, state.treasury) : 0;
  state.treasury -= bank;
  state.coins -= amount - bank;
  return true;
}

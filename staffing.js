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

// A slot follows one purchased soldier across deaths and replacements.
// Reconstruct slots once for saves from the shared-timer version.
export function teamSlots(state, site = 'army') {
  const office = staffing(state, site);
  if (!office.slots) {
    office.time = 0;
    office.slots = [];
    for (const [kind, target] of Object.entries(office.targets)) {
      const team = site === 'army' ? state.army : state.workers;
      const survivors = team.filter(unit => (unit.type || unit.role) === kind);
      for (let i = 0; i < Math.max(target, survivors.length); i++) {
        const index = office.slots.push({kind, hired: (office.wait || 0) - interval(office), lane: survivors[i]?.assignment ?? null}) - 1;
        if (survivors[i]) survivors[i].slot = index;
      }
    }
  }
  return office.slots;
}

export function reloadSeconds(office, index) {
  return Math.ceil(interval(office) * (1 + 0.25 * Math.max(0,index - 1)));
}
export function remaining(office, index) {
  return Math.max(0, Math.ceil(office.slots[index].hired + reloadSeconds(office,index) - office.time));
}

import { world, door, relocate as moveBuilding } from '../map.js';
import { build as construct } from '../campaign.js';
import { enlist as recruit, post as assignPatrol } from '../army.js';
import * as economy from '../economy.js';
import { advertise as promote } from '../market.js';

export function arrive(s, id, carrier = s.player) {
  const site = world(s).byId.get(id);
  if (site) Object.assign(carrier, door(site));
  return site;
}
export const build = (s, request) => construct(s, arrive(s, request.id));
export const relocate = (s, id, slot) => {
  arrive(s, id);
  return moveBuilding(s, id, slot);
};
export const hire = (s, ...args) => {
  arrive(s, 'crew');
  return economy.hire(s, ...args);
};
export const assign = (s, ...args) => {
  arrive(s, 'crew');
  return economy.assign(s, ...args);
};
export const post = (s, ...args) => {
  arrive(s, 'army');
  return assignPatrol(s, ...args);
};
export const enlist = (s, ...args) => {
  arrive(s, 'army');
  return recruit(s, ...args);
};
export const trade = (s, carrier = s.player) => {
  arrive(s, 'market', carrier);
  return economy.trade(s, carrier);
};
export const takeHelmets = (s, lane) => {
  arrive(s, 'store-' + lane);
  return economy.takeHelmets(s, lane);
};
export const deliver = (s, carrier = s.player) => {
  arrive(s, 'treasury', carrier);
  return economy.deliver(s, carrier);
};
export const advertise = (s) => {
  arrive(s, 'market');
  return promote(s);
};
export const upgrade = (s, id) => {
  arrive(s, economy.upgrades[id]?.market ? 'market' : 'treasury');
  return economy.upgrade(s, id);
};
export const withdraw = (s) => {
  arrive(s, 'treasury');
  return economy.withdraw(s);
};

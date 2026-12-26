import { quarry, mine, fenceStones } from './stone.js';
import { teamSlots, staffing, remaining } from './staffing.js';
import { setDifficulty, arrivalRatio } from './difficulty.js';
import * as view from './scene.js';
import * as game from './campaign.js';
import * as audio from './sound.js';
import { world, door, limit, atSite, rebuildCost, relocate } from './map.js';
import { walk, stack, coins } from './actors.js';
import { distance, onBridge, steer, route, destination, unstick } from './navigation.js';
import {
  bagSize,
  trade,
  collect,
  labor,
  capacity,
  deliver,
  takeHelmets,
  saleLimit,
  pocketRoom,
  vaultRoom,
  marketLeft,
  resetIn,
  withdrawable,
  withdraw,
  storeHelmets,
  storeCapacity,
  nearestStore,
  setDown,
} from './economy.js';
import { operational, workplaceHP } from './progression.js';
import { altitude, maxUnitHP, companies } from './army.js';
import { buyerPrice, patience, demand, openMarket, waiting } from './market.js';
import { atlas } from './atlas.js';
import { management, icon, gold } from './management.js';

const get = (id) => document.getElementById(id);
const state = game.load();
const place = (id) => world(state).byId.get(id);
let regionKey = '',
  regionSites = [];
const localSites = () => regionSites.filter((s) => view.inView(s, 3));
const keys = new Set();
const actors = new Map(),
  helmets = new Map(),
  markers = new Map();
const arrows = [],
  defenses = [],
  enemyBars = [];
const menu = get('menu');
const directionKeys = new Set(['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);
let blocks,
  hover,
  order,
  orderIntent,
  waitingToSell = false,
  gesture,
  movement = [],
  selected;
let time = 0,
  previous = 0,
  saveTimer = 0,
  noticeTimer = 0,
  message = '';
let night = state.phase === 'night' ? 1 : 0,
  lastHUD = '',
  lastContext = '';
let dustTimer = 0;
let underAttackUntil = 0;
let homeState = '';
let ridingHome = false;

const allyBars = [],
  routeLabels = new Map();
const crewBodies = new Map(),
  soldiers = new Map(),
  towerBars = new Map();
const canInteract = (site) =>
  !!site && (site.clearing || site.service || repairInfo(site) || state.levels[site.id] < limit(state.levels, site));
let lastPhase = '',
  lastClock = -1;
let wasFair = state.market.fair > 0;
const buyers = new Map(),
  stressBars = [];
let nextTrade = 0;
const map = atlas(state, {
  dismiss: () => {
    panel.show('');
    closeCargo();
    cancelOrders();
  },
  shortfall: (cost) => panel.shortfall(cost),
  funds: () => panel.show('treasury'),
  visit,
  ride,
  post: (lane) => visit(place('army'), { kind: 'manage', lane }),
});
const panel = management(state, {
  dismiss: () => {
    map.close();
    closeCargo();
    cancelOrders();
  },
  visit: (id) => visit(place(id), 'manage'),
  store: unload,
  setDown: dropCargo,
  save: persist,
  deliver: () => visit(place('treasury'), 'deliver'),
  visitMarket: () => { closeOverlays(); if (state.helmets) visit(place('market'), 'sell'); else sell(true); },
  paid: (text, transfer) => {
    audio.play(transfer ? 'sale' : 'build');
    view.burst(state.player.x, state.player.z, 1, 'coin', 8);
    floatText(state.player, text, 3.5);
    persist();
  },
});
const overlay = () => !get('refinery-menu').hidden || map.active() || panel.active() || !get('cargo-menu').hidden;
function closeCargo() {
  get('cargo-menu').hidden = true;
  get('cargo').setAttribute('aria-expanded', 'false');
}
function closeOverlays() {
  map.close();
  panel.show('');
  closeCargo();
  get('refinery-menu').hidden=true;
}
function cancelOrders() {
  order = null;
  orderIntent = null;
  movement = [];
  ridingHome = false;
  waitingToSell = false;
}

function show(text, seconds = 2.5) {
  message = text;
  get('toast').textContent = text;
  get('toast').classList.add('visible');
  noticeTimer = seconds;
}

function floatText(point, text, height = 2) {
  if (!view.inView(point, 1)) return;
  const label = document.createElement('div');
  const { x, y } = view.screen(point.x, point.z, height);
  label.className = 'float';
  label.style.left = x + 'px';
  label.style.top = y + 'px';
  label.textContent = text;
  get('effects').append(label);
  label.addEventListener('animationend', () => label.remove(), { once: true });
}

let storageFailed = false;
function persist() {
  if (!game.save(state) && !storageFailed) {
    storageFailed = true;
    show('Browser storage is unavailable. Progress lasts for this session.', 5);
  }
  saveTimer = 0;
}

function town(raised) {
  for (const unit of defenses) unit.body?.removeFromParent();
  view.setTown(state, raised);
  lastHUD = lastContext = '';
  hover = selected = null;
  regionKey = '';
  refreshMarkers();
  blocks = game.obstaclesFor(state);
  openMarket(state, blocks);
  for (const actor of [state.player, ...state.workers, ...state.drops, ...state.army, ...state.market.queue])
    unstick(actor, blocks);
  for (const p of state.market.queue) p.destination = null;
  for (const u of state.army) {
    u.path = null;
    u.travelling = true;
  }
  if (movement.length) {
    const end = movement.at(-1);
    order = place(order?.id);
    movement = route(state.player, order ? door(order) : end, blocks);
  }
  for (const worker of state.workers) {
    worker.path = [];
    worker.wait = 0;
  }
  game.recruit(defenses, state);
  for (const unit of defenses) {
    if (unit.id !== 'archer') continue;
    unit.body = view.makeUnit('archer');
    unit.body.position.set(unit.x, 0, unit.z);
    unit.body.scale.setScalar(0.88);
  }
}

function sell(ordered = false) {
  if (state.player.gold) {
    visit(place('treasury'), 'deliver');
    return;
  }
  if (!state.helmets) {
    waitingToSell = false;
    const source = nearestStore(state, false);
    if (source) {
      show('Collecting helmets from ' + source.name + '.');
      visit(source, 'load');
    } else {
      const pile = state.drops
        .filter((d) => !d.setAside)
        .sort((a, b) => distance(state.player, a) - distance(state.player, b))[0];
      if (pile) {
        show('Riding to the closest helmet pile.');
        ride(pile);
      } else show('Ride over fallen helmets or load them at a roadside store.');
    }
    return;
  }
  if (!operational(state, 'market')) {
    waitingToSell = false;
    show('Rebuild the market first, or store your helmets.');
    return;
  }
  const before = state.coins;
  const sold = trade(state);
  if (!sold) {
    const full = pocketRoom(state) + vaultRoom(state) < buyerPrice(state);
    if (ordered || full) {
      if (full) show('Pocket and treasury full · Spend coins to make room.', 3.5);
      else if (!demand(state)) show('You’re first in line for the next buyer.');
      else show('Your turn in ' + resetIn(state) + 's · Helmets reserved.');
    }
    waitingToSell = !full;
    return;
  }
  waitingToSell = false;
  state.personalSale = true;
  audio.play('sale');
  view.burst(state.player.x, state.player.z, 1.72, 'coin', 16);
  floatText(state.player, (state.coins-before) + ' pocket · ' + (sold-state.coins+before) + ' treasury', 3.53);
  if (state.helmets) show(state.helmets + ' helmets left · Tap Cargo to store them.');
  persist();
}
function unload() {
  closeOverlays();
  const store = nearestStore(state);
  if (!state.helmets) return;
  if (store) visit(store, 'stow');
  else show('All stores full · Cargo → Set down here leaves a pile for collectors.', 4);
}
function dropCargo() {
  closeOverlays();
  cancelOrders();
  const count = setDown(state);
  if (!count) return;
  floatText(state.player, count + ' set down', 2.75);
  show('Helmet pile left for collectors · Ride away and back to pick it up.', 3.7);
  persist();
}
function deposit() {
  const n = deliver(state);
  if (n) {
    audio.play('sale');
    const site = place('treasury');
    view.burst(site.x, site.z, 1.32, 'coin', 20);
    floatText(site, '+' + n + ' treasury', 2.9);
    show('Gold delivered · Tap Treasury to withdraw.', 3);

    persist();
  }
}
function purchase(site, intent) {
  if (!site || !atSite(state, site)) return false;
  if (site.id === 'refinery') { closeOverlays(); get('refinery-menu').hidden=false; return true; }
  if (intent?.kind === 'move') {
    if (!relocate(state, site.id, intent.slot)) {
      show('That position is no longer free. Choose another on the map.');
      return false;
    }
    town(site.id);
    const moved = place(site.id);
    view.burst(moved.x, moved.z, 1, 'dust', 16);
    audio.play('build');
    persist();
    show(site.name + ' moved · See its new location on the map.');
    map.open('places', site.id);
    return true;
  }
  if (!canInteract(site)) return false;
  if (site.workplace && !operational(state, site.id)) {
    if (intent !== 'rebuild') {
      show(site.name + ' destroyed · Rebuild here for ' + rebuildCost(state, site) + ' gold.');
      return false;
    }
    if (!game.rebuild(state, site)) {
      show(panel.shortfall(rebuildCost(state, site)));
      return false;
    }
    town(site.id);
    view.burst(site.x, site.z, 1, 'dust', 20);
    audio.play('build');
    persist();
    show(site.name + ' rebuilt.');
    panel.show(site.id);
    return true;
  }
  if (site.service === 'treasury') {
    deposit();
    if (intent !== 'deliver') panel.show('treasury');
    return true;
  }
  if (site.workplace) {
    if (site.service === 'market' && intent === 'sell') sell(true);
    else panel.show(site.id, intent?.lane);
    return true;
  }
  if (site.service === 'store') {
    const stowing = intent === 'stow' || (state.helmets && intent !== 'load');
    const n = stowing ? storeHelmets(state, site.lane) : takeHelmets(state, site.lane);
    if (n) {
      audio.play('pickup');
      floatText(state.player, stowing ? n + ' stored' : '+' + n + ' helmets', 3.5);
      show(
        stowing
          ? site.name + ' · ' + state.stores[site.lane] + '/' + storeCapacity(state, site?.lane) + ' helmets'
          : 'Helmets loaded · Tap the helmet counter to trade.'
      );
      persist();
    } else if (!stowing)
      show(
        state.stores[site.lane]
          ? 'Saddle full · Tap the helmet counter to trade.'
          : 'This store is empty. Assign a collector in Workers.'
      );
    if (stowing && state.helmets) {
      if (intent === 'stow' && nearestStore(state)) unload();
      else show('Store full · ' + state.helmets + ' still on your saddle.');
    }
    return !!n;
  }
  const amount = game.price(site, state.levels[site.id]);
  if (!game.build(state, site)) {
    show(panel.shortfall(amount));
    return false;
  }
  const p = state.player;
  if (site.r && distance(p, site) <= site.r + 0.15) Object.assign(p, door(site));
  town(site.id);
  view.burst(site.x, site.z, 0.72, 'dust', 25);
  view.pulse(site.x, site.z, 2.2);
  audio.play('build');
  if (site.clearing)
    show(
      site.name + ' opened · ' + (site.raid ? 'A new road needs defenders!' : 'Quiet land, no new road.'),
      3
    );
  else if (site.id === 'hall') show('Town Hall upgraded · Tower limit ' + (state.levels.hall + 3));
  else show(site.name + ' · Level ' + state.levels[site.id]);
  persist();
  return true;
}

function nearby() {
  let d = 1.65,
    closest = null;
  for (const site of localSites()) {
    if (!canInteract(site)) continue;
    const next = Math.min(
      distance(state.player, door(site)),
      Math.max(0, distance(state.player, site) - site.r) + 0.45
    );
    if (next < d) {
      closest = site;
      d = next;
    }
  }
  return closest;
}

function ride(point, site, intent) {
  cancelOrders();
  orderIntent = intent;
  movement = route(state.player, point, blocks);
  order = site;
  if (!movement.length && site && distance(state.player, point) > 0.97) {
    cancelOrders();
    show('Move closer to ' + site.name.toLowerCase() + '.');
    return;
  }
  const destination = movement.at(-1) || point;
  view.mark(destination.x, destination.z);
}

function goHome() {
  if (menu.open) return;
  closeOverlays();
  resetInput();
  ride(door(place('hall')));
  ridingHome = movement.length > 0;
}

function visit(site, intent) {
  if (menu.open || !site) return;
  closeOverlays();
  cancelOrders();
  if (site.clearing && intent !== 'clear') {
    map.open('grow', site.id);
    return;
  }
  if (atSite(state, site)) purchase(site, intent);
  else ride(door(site), site, intent);
}

function resetInput() {
  cancelOrders();
  keys.clear();
  touches.clear();
  pinch = 0;
  gesture = null;
  get('stick').hidden = true;
  hover = order = null;
  movement = [];
}

function difficultyHelp() {
  get('difficulty-help').textContent = ({ easy: 'Slower, weaker raids with fewer siege parties.', normal: 'Balanced raids and siege parties.', hard: 'Faster, stronger raids with more siege parties.' }[state.difficulty || 'normal']) + ' Changes apply immediately.';
}
function openMenu() {
  difficultyHelp();
  get('enemy-ratio').value = Math.round(arrivalRatio(state)*100);
  get('enemy-ratio-value').textContent = get('enemy-ratio').value + '%';
  get('difficulty').value = state.difficulty || 'normal';
  resetInput();
  persist();
  lastContext = '';
  closeOverlays();
  get('menu-title').textContent = 'The Twin Fords';
  get('result').textContent =
    'Day ' +
    state.day +
    ' · ' +
    state.kills +
    ' raiders defeated · ' +
    state.casualties +
    ' patrol losses · Best day ' +
    state.best;
  confirmRestart(false);
  if (!menu.open) menu.showModal();
  get(state.phase === 'lost' ? 'new-game' : 'resume').focus({ preventScroll: true });
  get('guide').scrollTop = 0;
}
function confirmRestart(confirm) {
  get('restart-prompt').hidden = !confirm;
  get('guide').hidden = get('menu-actions').hidden = get('result').hidden = confirm;
  get('resume').hidden = state.phase === 'lost';
  get('menu-heading').textContent = confirm ? 'Start a new game?' : state.phase === 'lost' ? 'Game over · Town Hall destroyed' : 'Game paused';
  if (menu.open) get(confirm ? 'cancel-new' : 'resume').focus();
}
function resume() {
  if (state.phase === 'lost') return;
  menu.close();
  lastContext = '';
  previous = 0;
  get('resume').blur();
}
get('enemy-ratio').oninput = event => {
  state.enemyRatio = Number(event.target.value)/100;
  get('enemy-ratio-value').textContent = event.target.value + '%';
  persist();
};
get('difficulty').onchange = event => { setDifficulty(state, event.target.value); difficultyHelp(); persist(); };
function emergency() {
  if (menu.open || state.phase === 'lost' || overlay() || state.emergencyCooldown > 0) return;
  handle(game.emergencyAttack(state));
  view.pulse(state.player.x,state.player.z,6);
  view.burst(state.player.x, state.player.z, 1, 'coin', 20);
  persist();
}
get('emergency').onclick = emergency;
get('new-game').onclick = () => state.phase === 'lost' ? get('confirm-new').click() : confirmRestart(true);
get('cancel-new').onclick = () => confirmRestart(false);
get('confirm-new').onclick = () => {
  resetInput();
  closeOverlays();
  game.newGame(state);
  for (const arrow of arrows) arrow.shot.removeFromParent();
  arrows.length = 0;
  for (const unit of defenses) unit.body?.removeFromParent();
  defenses.length = 0;
  for (const el of document.querySelectorAll('.float')) el.remove();
  underAttackUntil = night = nextTrade = 0;
  lastClock = -1;
  wasFair = false;
  view.resetZoom();
  town();
  persist();
  resume();

};
get('home').onclick = goHome;
get('pause').onclick = openMenu;
get('resume').onclick = resume;
get('trade').onclick = () => {
  closeOverlays();
  if (state.player.gold) visit(place('treasury'), 'deliver');
  else visit(place('market'), 'manage');
};
get('cargo').onclick = () => {
  const opening = get('cargo-menu').hidden;
  closeOverlays();
  if (!opening) return;
  cancelOrders();
  get('cargo-menu').hidden = false;
  get('cargo').setAttribute('aria-expanded', 'true');
};
get('stow').onclick = unload;
get('drop').onclick = dropCargo;
get('sell').onclick = () => get('trade').click();

get('sound').onclick = () => {
  audio.toggle();
  get('sound').innerHTML = icon(audio.enabled ? 'sound' : 'muted');
  get('sound').setAttribute('aria-label', audio.enabled ? 'Mute sound' : 'Enable sound');
};
get('action').onclick = () => {
  if (!selected) return;
  if (get('action').dataset.funds === 'true') panel.show('treasury');
  else if (get('action').dataset.intent === 'deliver') visit(place('treasury'), 'deliver');
  else if (get('action').dataset.intent === 'stow') unload();
  else visit(selected, get('action').dataset.intent);
};
menu.addEventListener('cancel', (event) => {
  event.preventDefault();
  if (!get('restart-prompt').hidden) confirmRestart(false);
  else resume();
});
window.addEventListener('keydown', (event) => {
  if (state.player.hp <= 0 && state.phase !== 'lost') { event.preventDefault(); return; }
  if (event.metaKey || event.ctrlKey || event.altKey || menu.open) return;
  audio.unlock();
  const key = event.key.toLowerCase();
  if (event.target.tagName === 'SELECT' && key !== 'escape') return;
  if (event.code === 'Space' || event.key === ' ') {
    if (overlay() || event.target.isContentEditable || event.target.matches?.('input, textarea')) return;
    event.preventDefault();
    if (!event.repeat) emergency();
    return;
  }
  if (key === 'm' && !event.repeat) {
    get('map').click();
    return;
  }
  if (key === 'h' && !event.repeat) {
    goHome();
    return;
  }
  if (directionKeys.has(key)) {
    event.preventDefault();
    keys.add(key);
    return;
  }
  if (event.repeat) return;
  if (key === 'escape') {
    event.preventDefault();
    if (overlay()) closeOverlays();
    else openMenu();
  }

  if (key === 'e' && !overlay()) {
    const site = nearby();
    if (site)
      visit(
        site,
        site.workplace && !operational(state, site.id) && atSite(state, site) ? 'rebuild' : undefined
      );
    else show('Ride up to a building site or select its marker.');
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', resetInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist();
    if (!menu.open) openMenu();
  }
  previous = 0;
});
window.addEventListener('pagehide', persist);
document.addEventListener('pointerdown', audio.unlock, { passive: true });
document.addEventListener('click', (event) => {
  if (event.detail && event.target.closest('button')) event.target.closest('button').blur();
});

function buildingAt(x, y) {
  const point = view.world(x, y);
  return localSites().find((site) => {
    if (!canInteract(site)) return false;
    if (distance(point, site) < Math.max(0.96, site.r)) return true;
    if (!state.levels[site.id] && !site.service) return false;
    const center = view.screen(site.x, site.z, site.id === 'hall' ? 2.5 : 1.42);
    const size = Math.abs(center.x - view.screen(site.x + 1, site.z).x);
    return (
      Math.abs(x - center.x) < size * Math.max(0.7, site.r * 0.75) &&
      Math.abs(y - center.y) < size * (site.id === 'hall' ? 1.55 : 1.14)
    );
  });
}

const touches = new Map();
let pinch = 0;
const span = () => {
  const [a, b] = [...touches.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
const groundHit = (target) => target === view.canvas || target.closest?.('.mark');
const pointFrom = (e) => ({ x: e.clientX, y: e.clientY });
function endStick() {
  gesture = null;
  get('stick').hidden = true;
}
get('game').addEventListener('pointerdown', (e) => {
  if (!groundHit(e.target) || e.button !== 0 || menu.open) return;
  const dismissed = overlay();
  if (dismissed) closeOverlays();
  if (!e.isPrimary && !touches.size) return;
  view.canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, pointFrom(e));
  if (touches.size > 1) {
    endStick();
    pinch = span();
    return;
  }
  gesture = {
    id: e.pointerId,
    ...pointFrom(e),
    dx: 0,
    dz: 0,
    drag: false,
    dismissed,
    marker: e.target.closest('.mark')?.dataset.site,
  };
  hover = null;
});
view.canvas.addEventListener('pointermove', (e) => {
  if (touches.has(e.pointerId)) touches.set(e.pointerId, pointFrom(e));
  if (touches.size > 1) {
    const size = span();
    view.zoom((pinch - size) * 0.003);
    pinch = size;
    return;
  }
  if (!gesture) {
    if (e.pointerType === 'mouse' && !overlay()) {
      hover = buildingAt(e.clientX, e.clientY);
      view.canvas.style.cursor = hover ? 'pointer' : 'crosshair';
    }
    return;
  }
  if (gesture.id !== e.pointerId) return;
  const dx = e.clientX - gesture.x,
    dy = e.clientY - gesture.y;
  const len = Math.hypot(dx, dy);
  if (len < 9 && !gesture.drag) return;
  gesture.drag = true;
  const amount = Math.max(35, len);
  gesture.dx = dx / amount;
  gesture.dz = dy / amount;
  const stick = get('stick');
  stick.hidden = false;
  stick.style.left = gesture.x + 'px';
  stick.style.top = gesture.y + 'px';
  stick.firstElementChild.style.transform = 'translate(' + gesture.dx * 31 + 'px,' + gesture.dz * 31 + 'px)';
});
view.canvas.addEventListener('pointerup', (e) => {
  touches.delete(e.pointerId);
  if (!gesture || gesture.id !== e.pointerId) return;
  const tap = gesture;
  endStick();
  if (tap.drag || tap.dismissed || menu.open) return;
  if (tap.marker) {
    const site = place(tap.marker);
    visit(
      site,
      site?.workplace && !operational(state, site.id) && atSite(state, site) ? 'rebuild' : undefined
    );
    return;
  }
  const shop = place('market');
  const board = view.screen(shop.x - 2.02, shop.z + 0.47, 1.3);
  if (
    operational(state, 'market') &&
    Math.hypot(e.clientX - board.x, e.clientY - board.y) <
      Math.max(18, Math.abs(view.screen(shop.x + 1, shop.z).x - view.screen(shop.x, shop.z).x) * 0.85)
  ) {
    panel.show('market');
    return;
  }
  let best = 25,
    drop;
  for (const item of state.drops) {
    const pos = view.screen(item.x, item.z, 0.55);
    const d = Math.hypot(e.clientX - pos.x, e.clientY - pos.y);
    if (d < best) {
      best = d;
      drop = item;
    }
  }
  const site = buildingAt(e.clientX, e.clientY);
  if (drop) ride(drop);
  else if (site) visit(site);
  else ride(destination(view.world(e.clientX, e.clientY)));
});
for (const type of ['pointercancel', 'lostpointercapture'])
  view.canvas.addEventListener(type, (e) => {
    touches.delete(e.pointerId);
    if (gesture?.id === e.pointerId) endStick();
  });
view.canvas.addEventListener(
  'wheel',
  (e) => {
    if (!menu.open) view.zoom(Math.sign(e.deltaY) * 0.055);
  },
  { passive: true }
);
function movementStep(dt) {
  const p = state.player;
  const down = (a, b) => Number(keys.has(a) || keys.has(b));
  let dx = down('d', 'arrowright') - down('a', 'arrowleft');
  let dz = down('s', 'arrowdown') - down('w', 'arrowup');
  if (gesture?.drag) {
    dx = gesture.dx;
    dz = gesture.dz;
  }
  const input = dx || dz || gesture?.drag;
  if (input) {
    if (order || waitingToSell || movement.length) cancelOrders();
    hover = null;
    if (overlay()) closeOverlays();
  } else if (movement.length) {
    dx = movement[0].x - p.x;
    dz = movement[0].z - p.z;
  }
  const len = Math.hypot(dx, dz);
  const prevX = p.x,
    prevZ = p.z;
  if (len > 0.001) {
    // Gallop on long routes. Slow down at the destination so the rider can
    // still steer precisely, including on short trips to the stall.
    const remaining = movement.length ? distance(p, movement.at(-1)) : 0;
    const pace = 6.62 + Math.min(ridingHome ? 18 : 10, Math.max(0, (remaining - 10) * 0.42));
    const step = input ? 6.62 * dt * Math.min(1, len) : Math.min(pace * dt, len);
    if (input) steer(p, dx / len, dz / len, step, blocks);
    else {
      p.x += (dx / len) * step;
      p.z += (dz / len) * step;
    }
    const angle = Math.atan2(prevZ - p.z, p.x - prevX) - p.angle;
    p.angle += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 16));
  }
  if (movement.length && distance(p, movement[0]) < 0.049) movement.shift();
  if (!movement.length) ridingHome = false;
  p.y = onBridge(p.x, p.z) ? 0.191 : 0;
  p.pace = Math.min(1, Math.hypot(p.x - prevX, p.z - prevZ) / Math.max(dt * 5, 0.001));
  dustTimer -= dt;

  if (p.pace > 0.57 && dustTimer <= 0 && p.y === 0) {
    view.burst(p.x - 0.54 * Math.cos(p.angle), p.z + 0.54 * Math.sin(p.angle), 0.1, 'dust', 1);
    dustTimer = 0.128;
  }
  mine(state,dt);
  const collected = collect(state);
  if (collected) {
    audio.play('pickup');
    floatText(p, '+' + collected + (collected > 1 ? ' helmets' : ' helmet'), 3.46);
    if (state.helmets >= bagSize(state.levels,state.ranks.saddle)) show('Saddle full  ·  Tap the helmet counter to sell.');
    else if (!state.market.served && state.helmets === collected)
      show('Tap Helmets to trade at the striped stall.', 3.3);
    persist();
  }
  if (order && !movement.length) {
    const destination = order,
      intent = orderIntent;
    cancelOrders();
    if (atSite(state, destination)) purchase(destination, intent);
    else show('The path to ' + destination.name + ' is blocked.');
  }
  nextTrade -= dt;
  if (nextTrade <= 0) {
    nextTrade = 0.18;
    if (state.player.gold && atSite(state, place('treasury'))) deposit();
    if (atSite(state,place('treasury')) && withdrawable(state)>0) {
      const amount=withdraw(state);
      if (amount) floatText(p,'+'+amount+' pocket coins',2.5);
    }
    if (state.helmets && saleLimit(state)>0 && atSite(state,place('market'))) sell();
  }
}

function fire({ source, target }) {
  const shot = view.projectile();
  const start = {
    x: source.x,
    z: source.z,
    y: source.height || (source === state.player ? 1.9 : 1 + altitude(source)),
  };
  const end = { x: target.x, z: target.z, y: (target.brute ? 1.28 : 0.88) + altitude(target) };
  shot.position.set(start.x, start.y, start.z);
  const d = distance(start, end);
  shot.rotation.order = 'YXZ';
  shot.rotation.y = -Math.atan2(end.z - start.z, end.x - start.x);
  shot.rotation.z = Math.atan2(end.y - start.y, d);
  arrows.push({ start, end, shot, t: 0, speed: 22 / Math.max(0.5, d) });
  if (source === state.player && state.player.pace < 0.12) state.player.angle = shot.rotation.y;
  if (source.body) source.body.rotation.y = shot.rotation.y;
}

function handle(events) {
  let fired = false;
  for (const event of events) {
    const { type, target, value } = event;
    if (type === 'shot') {
      if (!view.inView(target, 8)) continue;
      fire(event);
      if (!fired) audio.play('shot');
      fired = true;
    } else if (type === 'strike' || type === 'fallen') {
      if (type === 'fallen')
        show(
          companies.find((c) => c.id === target.type).name +
            ' lost · ' +
            world(state).roads.get(target.lane).name,
          3
        );
      view.burst(target.x, target.z, altitude(target) + 0.91, 'ash', type === 'fallen' ? 9 : 3);
    } else if (type === 'sale') {
      audio.play('sale');
      floatText(target, value + ' gold in transit', 2.1);
      view.burst(target.x, target.z, 0.84, 'coin', 6);
    } else if (type === 'delivery') {
      view.burst(target.x, target.z, 1, 'coin', 8);
      floatText(target, '+' + value + ' treasury', 2.2);
    } else if (type === 'load') {
      floatText(target, value + ' picked up', 1.87);
    } else if (type === 'deposit') {
      floatText(target, '+' + value + ' stored', 1.84);
    } else if (type === 'destroyed') {
      if (order?.id === target.id || (target.id === 'market' && waitingToSell)) cancelOrders();
      town();
      show(
        target.name +
          ' destroyed  ·  Rebuild for ' +
          (target.workplace ? rebuildCost(state, target) : target.cost) +
          ' gold',
        3.4
      );
      view.burst(target.x, target.z, 1, 'ash', 29);
    } else if (type === 'kill') {
      view.burst(target.x, target.z, 0.87 + altitude(target), 'ash', 7);
    } else if (type === 'hit') {
      if (target.id === 'hall' && underAttackUntil <= time) {
        if (distance(state.player, target) > 9)
          show('Keep under attack · Tap the health bar to ride home.', 3);
        underAttackUntil = time + 5;
      }
      audio.play('hit');
      floatText(target, '−' + value, 2.85);
      view.burst(target.x + 1, target.z + 0.87, 1, 'blood', 5);
    } else if (type === 'explosion') {
      view.pulse(target.x,target.z,5);
      view.burst(target.x,target.z,1,'coin',25);
    } else if (type === 'heal') {
      view.burst(target.x,target.z,1,'coin',3);
    } else if (type === 'riderDown') {
      cancelOrders();
      movement = [];
      resetInput(); closeOverlays(); persist();
    } else if (type === 'breach') {
      show('Gate breached! Protect the keep.');
    } else if (type === 'siege') {
      const road = world(state).roads.get(event.lane);
      if (road && !overlay() && noticeTimer <= 0) show('Siege party approaching · ' + road.name, 3);
    } else if (type === 'dusk') {
      show('Nightfall  ·  Raids intensify');
      audio.play('start');
    } else if (type === 'dawn') {
      show(
        'Dawn · ' +
          (value ? '+' + value + ' treasury · ' : '') +
          (value < event.reward ? 'Storage full' : 'Defenses repaired'),
        3
      );
      audio.play('dawn');
    } else if (type === 'defeat') {
      persist();
      openMenu();
      get('menu-heading').textContent = 'Game over · Town Hall destroyed';
      get('resume').hidden = true;
    } else if (type === 'recover') {
      underAttackUntil = 0;
      show('Keep restored · Raiders regrouping · Your village continues.', 4);
    }
  }
  // High-volume traffic is covered by the regular autosave. Commit changes
  // to the village and the end of a cycle immediately.
  if (events.some((e) => ['recover', 'fallen', 'destroyed', 'dawn', 'breach'].includes(e.type))) persist();
}

function syncObjects(objects, list, create, update) {
  const active = new Set(list);
  for (const [key, obj] of objects) {
    if (!active.has(key)) {
      obj.removeFromParent();
      objects.delete(key);
    }
  }
  list.forEach((item, i) => {
    if (!objects.has(item)) objects.set(item, create(item));
    update(objects.get(item), item, i);
  });
}

function updateBuyers() {
  const line = state.market;
  const visible = [...line.queue, ...line.leaving].filter((p) => view.inView(p));
  syncObjects(
    buyers,
    visible,
    (p) => view.makeUnit('buyer-' + (p.id % 6)),
    (body, p) => {
      body.visible = true;
      const going = p.exit !== undefined;
      const stress = p.wait / patience(state);
      body.scale.setScalar(0.87 * (going ? Math.min(1, Math.max(0, (1.43 - p.exit) * 2.7)) : 1));
      body.position.set(p.x, onBridge(p.x, p.z) ? 0.191 : 0, p.z);
      body.rotation.y = p.angle;
      body.userData.offer.visible = !going;
      body.userData.purchase.visible = !!p.paid;
      walk(
        body,
        time * (p.walking ? 10 : stress > 0.74 ? 8 : 3),
        p.walking ? 1 : stress > 0.74 ? 0.52 : 0.15
      );
    }
  );
  let used = 0;
  for (const p of line.queue) {
    if (!p.arrived || !view.inView(p, 1)) continue;
    const left = 1 - p.wait / patience(state);
    const { x, y } = view.screen(p.x, p.z, 1.53);
    if (y < 75 || y > innerHeight - 56) continue;
    if (!stressBars[used]) {
      const bar = document.createElement('div');
      bar.className = 'patience';
      bar.append(document.createElement('i'));
      get('effects').append(bar);
      stressBars.push(bar);
    }
    const bar = stressBars[used++];
    bar.hidden = false;
    bar.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    bar.firstChild.style.transform = 'scaleX(' + left + ')';
    bar.firstChild.style.background = left > 0.55 ? '#8be9a9' : left > 0.25 ? '#ffc965' : '#ff795f';
    bar.classList.toggle('stressed', left < 0.25);
  }
  for (let i = used; i < stressBars.length; i++) stressBars[i].hidden = true;
}
function updateUnits(dt) {
  updateBuyers();
  syncObjects(
    actors,
    state.enemies.filter((pos) => view.inView(pos)),
    (e) => view.makeUnit(e.type || (e.brute ? 'brute' : 'raider')),
    (obj, e, i) => {
      const y = altitude(e) || (onBridge(e.x, e.z) ? 0.19 : 0);
      obj.position.set(e.x, y + (e.hit > 0 ? 0.118 : 0), e.z);
      obj.rotation.y = e.angle;
      walk(obj, time * 10 + i, e.moving ? 1 : 0.32);
      obj.children[1].rotation.z = e.hit > 0 ? 0.27 : e.attack < 0.22 ? -0.36 : 0;
    }
  );
  syncObjects(
    crewBodies,
    state.workers.filter((pos) => view.inView(pos)),
    (w) => view.makeUnit(w.role),
    (obj, w, i) => {
      obj.position.set(w.x, onBridge(w.x, w.z) ? 0.19 : 0, w.z);
      obj.rotation.y = w.angle;
      walk(obj, time * 9 + i, w.moving ? 1 : 0.05);
      stack(obj.userData.pack, Math.min(w.load, 10), time, 5);
      coins(obj.userData.coins, w.gold, time);
    }
  );
  syncObjects(
    soldiers,
    state.army.filter((pos) => view.inView(pos)),
    (u) => view.makeUnit('ally-' + u.type),
    (obj, u, i) => {
      obj.visible = u.hp > 0;
      obj.position.set(u.x, altitude(u) || (onBridge(u.x, u.z) ? 0.19 : 0), u.z);
      obj.rotation.y = u.angle;
      walk(obj, time * 9 + i, u.moving ? 1 : 0.12);
      obj.children[1].rotation.z = u.hit > 0 ? 0.29 : u.timer > 0.75 ? -0.26 : 0;
    }
  );
  syncObjects(
    helmets,
    state.drops.filter((pos) => view.inView(pos)),
    (d) => view.makeLoot(d.x, d.z),
    (obj, d, i) => {
      obj.position.set(d.x, onBridge(d.x, d.z) ? 0.194 : 0.021, d.z);
      const mesh = obj.children[2];
      mesh.scale.setScalar(1 + Math.min(0.39, 0.064 * (d.value - 1)));
      mesh.rotation.y = 0.52 * Math.sin(time * 1.79 + i);
      mesh.position.y = 0.161 + 0.091 * Math.sin(time * 3.48 + i);
    }
  );
  for (let i = arrows.length - 1; i >= 0; i--) {
    const arrow = arrows[i];
    arrow.t += dt * arrow.speed;
    const { shot, t, start, end } = arrow;
    if (t >= 1) {
      shot.removeFromParent();
      arrows.splice(i, 1);
    } else {
      shot.position.set(
        start.x + (end.x - start.x) * t,
        start.y + (end.y - start.y) * t + 0.4 * Math.sin(t * Math.PI),
        start.z + (end.z - start.z) * t
      );
    }
  }
}

function refreshMarkers() {
  const current = world(state);
  const { left, right, top, bottom } = view.bounds(6);
  const cell = (v) => Math.floor(v / 16);
  const key = [cell(left), cell(right), cell(top), cell(bottom)].join('/');
  if (key === regionKey) return;
  regionKey = key;
  // Only build interactive markers in the camera's neighborhood. Selecting a
  // remote building on the village map still works even without a DOM marker.
  regionSites = current.sites.filter(
    (s) =>
      cell(s.x) >= cell(left) &&
      cell(s.x) <= cell(right) &&
      cell(s.z) >= cell(top) &&
      cell(s.z) <= cell(bottom)
  );
  const ids = new Set(regionSites.map((s) => s.id));
  for (const [id, marker] of markers)
    if (!ids.has(id)) {
      marker.remove();
      markers.delete(id);
      towerBars.get(id)?.remove();
      towerBars.delete(id);
      if (hover?.id === id) hover = null;
    }
  for (const site of regionSites) {
    const id = site.id;
    if (markers.has(id)) continue;
    const marker = document.createElement('button');
    marker.className = 'mark';
    marker.id = 'site-' + id;
    marker.dataset.site = id;
    marker.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && !overlay()) hover = place(id);
    });
    marker.addEventListener('pointerleave', () => {
      if (hover?.id === id) hover = null;
    });
    marker.addEventListener('focus', () => {
      if (marker.matches(':focus-visible')) hover = place(id);
    });
    marker.addEventListener('blur', () => {
      if (hover?.id === id) hover = null;
    });
    marker.onclick = (e) => {
      if (!e.detail || id === 'refinery') visit(place(id));
    };
    markers.set(id, marker);
    get('markers').append(marker);
  }
  refreshPrices();
}

function refreshPrices() {
  for (const [id, marker] of markers) {
    const site = place(id);
    const level = state.levels[id] || 0;
    const stamp = site.service
      ? [
          state.treasury,
          state.player.gold,
          state.coins,
          state.helmets,
          state.stores[site.lane],
          waiting(state),
          saleLimit(state),
          state.ranks.pocket,
          operational(state, id),
          state.repairs[id],
          state.army.length,
          state.workers.length,
          storeCapacity(state, site?.lane),
        ].join(',')
      : [level, site.cost, limit(state.levels, site), state.coins < game.price(site, level)].join(',');
    if (marker.dataset.stamp === stamp) continue;
    marker.dataset.stamp = stamp;
    if (!canInteract(site)) {
      marker.hidden = true;
      marker.removeAttribute('aria-label');
      marker.replaceChildren();
      continue;
    }
    if (site.workplace && !operational(state, id)) {
      marker.innerHTML = icon('axe') + gold(rebuildCost(state, site));
      marker.setAttribute(
        'aria-label',
        site.name + ' ruins · Rebuild for ' + rebuildCost(state, site) + ' gold'
      );
      marker.className = 'mark ruined';
      continue;
    }
    if (id === 'refinery') {
      marker.innerHTML=icon('crate')+'<span class="work-title">Stone Refinery</span>';
      marker.className='mark service refinery';
      continue;
    }
    if (id === 'crew' || id === 'army') {
      const label = id === 'crew' ? 'Workers' : 'Barracks';
      marker.innerHTML = icon(site.icon) + '<span class="work-title">' + label + '</span>';
      marker.className = 'mark service ' + id;
      marker.setAttribute(
        'aria-label',
        'Visit ' + site.name + ' to ' + (id === 'crew' ? 'hire workers' : 'recruit warriors')
      );
      continue;
    }
    if (site.service) {
      const stock = state.stores[site.lane];
      const bank = id === 'treasury',
        store = site.service === 'store';
      const ready = bank
        ? state.player.gold || withdrawable(state)
        : store
          ? state.helmets
            ? stock < storeCapacity(state, site?.lane)
            : stock
          : state.helmets && saleLimit(state);
      marker.innerHTML = bank
        ? icon('chest') + state.treasury
        : store
          ? icon('crate') + stock
          : icon('helmet') + icon('exchange') + gold(buyerPrice(state));
      marker.className = 'mark service ' + site.service + (ready ? ' available' : '');
      marker.setAttribute(
        'aria-label',
        site.name +
          (bank
            ? ' · ' + state.treasury + ' gold'
            : store
              ? ' · ' + stock + ' helmets'
              : ' · ' + waiting(state) + ' waiting · ' + buyerPrice(state) + ' gold each')
      );
      continue;
    }
    const cost = game.price(site, level);
    marker.setAttribute(
      'aria-label',
      (site.clearing ? 'Explore ' : level ? 'Upgrade ' : 'Build ') +
        site.name +
        ' for ' +
        cost +
        ' gold' +
        (site.clearing && site.raid ? ' · New road' : '')
    );
    marker.className =
      'mark' +
      (site.clearing ? ' forest' + (site.raid ? ' risky' : '') : '') +
      (level ? ' built' : '') +
      (state.coins < cost ? ' unaffordable' : '');
    marker.innerHTML = level ? icon(site.icon) : icon(site.icon) + gold(cost);
  }
}
const compact = matchMedia('(max-width: 740px), (max-height: 560px)');
function projectSites() {
  const small = compact.matches;
  const high = innerHeight < 520,
    portrait = innerWidth < 640;
  const placements = [];
  const sorted = localSites()
    .filter(canInteract)
    .sort(
      (a, b) =>
        Number(!!a.clearing) - Number(!!b.clearing) || distance(a, state.player) - distance(b, state.player)
    );
  const shown = new Set();
  for (const site of sorted) {
    const marker = markers.get(site.id);
    const level = state.levels[site.id];
    const heights = { refinery: 2, market: 2.63, treasury: 1.64, store: 1.63, crew: 3.19, army: 3.42 };
    let h = site.clearing ? 1.25 : 0.34;
    if (site.service) h = operational(state, site.id) ? heights[site.service] : 1.16;
    else if (site.id === 'hall') h = 1.29;
    else if (level) h = { walls: 1.09, range: 2.88, mill: 4.71 }[site.id] || 2.55 + Math.min(level, 8) * 0.37;
    const point = site.id === 'hall' || (site.id === 'walls' && level) ? door(site) : site;
    const { x, y } = view.screen(point.x + (site.tower && level ? 1.27 : 0), point.z, h);
    const half = level
      ? 16
      : site.service
        ? site.workplace
          ? small
            ? 44
            : 55
          : small
            ? 25
            : 35
        : small
          ? 31
          : 44;
    const edge = high ? 73 : portrait ? 137 : small ? 95 : 116;
    if (y < edge || y > innerHeight - 12 || x < half + 2 || x > innerWidth - half - 2) continue;
    if (
      y > innerHeight - (high ? 63 : 86) &&
      (x < 108 || x > innerWidth - 88 || Math.abs(x - innerWidth / 2) < (small ? 110 : 168))
    )
      continue;
    if (
      placements.some((p) => Math.abs(x - p.x) < p.half + half + 3 && Math.abs(p.y - y) < (small ? 30 : 38))
    )
      continue;
    placements.push({ x, y, half });
    shown.add(site.id);
    marker.hidden = false;
    marker.classList.toggle('near', site === selected);
    marker.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-100%)';
  }
  for (const [id, el] of markers) if (!shown.has(id)) el.hidden = true;
  projectRoads(placements);
}

function mapView(id) {
  if (!menu.open) map.open('routes', id);
}
function projectRoads(placements) {
  const active = new Set();
  const map = world(state);
  const candidates = [];
  for (const road of map.roads.values()) {
    if (road.path)
      candidates.push({
        id: 'bridge-' + road.id,
        road,
        x: (road.near.x + road.far.x) * 0.5,
        z: road.near.z - 2.65,
        bridge: true,
      });
    if (road.plot || road.approach.length > 1)
      candidates.push({ id: road.id, road, x: road.edge.x, z: road.edge.z - 1.5 });
  }
  for (const point of candidates) {
    const { id, road } = point;
    const compactView = compact.matches,
      portrait = innerWidth < 640 && innerHeight > innerWidth;
    if (!view.inView(point, portrait && point.bridge ? 8 : 1)) continue;
    const projected = view.screen(point.x, point.z, point.bridge ? 0.32 : 0.64);
    const edge = portrait ? 142 : innerHeight < 520 ? 74 : innerWidth <= 1020 ? 82 : 103;
    const half = compactView ? (point.bridge ? 58 : 68) : point.bridge ? 70 : 81;
    const offscreen = projected.x > innerWidth - half - 4 || projected.x < half + 4;
    const hint = point.bridge && portrait && offscreen;
    if (offscreen && !hint) continue;
    const x = hint ? Math.min(innerWidth - half - 5, Math.max(half + 5, projected.x)) : projected.x;
    const below = view.screen(point.x, point.z + 5.08, 0.08).y + 15;
    const choices = point.bridge
      ? road.id === 1
        ? [below, projected.y]
        : [projected.y, below]
      : [projected.y, view.screen(point.x, point.z + 2.96, 0.06).y];
    if (hint) {
      const side = road.id === 1 ? 1 : -1;
      const outer = side === 1 ? below : projected.y;
      choices.splice(0, 2, outer, outer + side * 31, outer + side * 59, outer + side * 86);
    }
    const y = choices.find(
      (y) =>
        y >= edge &&
        y <= innerHeight - 90 &&
        !placements.some((p) => Math.abs(x - p.x) < p.half + half - 6 && Math.abs(y - p.y + 13) < 26)
    );
    if (y === undefined) continue;
    active.add(id);
    placements.push({ x, y: y + 12, half });
    if (!routeLabels.has(id)) {
      const el = document.createElement('button');
      el.className = 'road-label';
      el.onclick = () => mapView(road.id);
      el.title = 'View defenders and approaching raiders';
      get('effects').append(el);
      routeLabels.set(id, el);
    }
    const label = routeLabels.get(id);
    const count = state.army.filter((u) => u.lane === road.id).length;
    const siege = state.enemies.some((u) => u.lane === road.id && u.type === 'breaker');
    const title = road.name + (point.bridge ? '' : road.path ? ' entry' : '');
    const arrow = hint ? (projected.x > x ? '→' : '←') : '';
    const stamp = title + count + siege + arrow;
    if (label.dataset.stamp !== stamp) {
      label.dataset.stamp = stamp;
      label.classList.toggle('siege', siege);
      label.textContent = title;
      const el = document.createElement('span');
      el.className = 'count';
      el.innerHTML = icon('guard') + count;
      label.append(el);
      if (arrow) label.append(arrow);
      label.setAttribute(
        'aria-label',
        title + ' · ' + count + ' defenders' + (siege ? ' · Siege party' : '') + ' · Show road'
      );
    }
    label.style.left = x + 'px';
    label.style.top = y + 'px';
  }
  for (const [key, el] of routeLabels)
    if (!active.has(key)) {
      el.remove();
      routeLabels.delete(key);
    }
}
function repairInfo(site) {
  if (!site) return null;
  const {id} = site;
  const pool = id === 'hall' || id === 'walls' ? state : site.workplace ? state.facilities : site.tower ? state.towerHealth : state.structureHP;
  const key = id === 'hall' ? 'hp' : id === 'walls' ? 'gate' : id;
  const hp = pool[key];
  if (!(hp > 0)) return null;
  const max = id === 'hall' ? game.maxHP(state.levels) : id === 'walls' ? game.gateHP(state.levels) : site.workplace ? workplaceHP(state,id) : game.towerHP(state.levels[id]);
  return hp < max ? {pool,key,max,cost:Math.ceil((max-hp)/4)} : null;
}
get('tower-bomb').onclick = () => {
  if(game.armBomb(state,selected)) { persist(); show('Tower bomb armed.',2); }
};
get('quick-sale').onclick = () => sell(true);
get('repair').onclick = () => {
  const r = repairInfo(selected);
  if (!r || !atSite(state,selected) || state.coins < r.cost || state.phase === 'lost') return;
  state.coins -= r.cost;
  r.pool[r.key] = r.max;
  persist();
  show(selected.name + ' fully repaired.');
};
function context() {
  selected = [order, hover, nearby()].find(canInteract);
  if (overlay() || menu.open || (state.player.pace > 0.5 && !order && !hover) || gesture?.drag)
    selected = null;
  const site = selected,
    id = site?.id || '',
    level = state.levels[id] || 0;
  get('quick-sale').hidden = site?.id !== 'market' || !operational(state,'market') || !atSite(state,site);
  get('quick-sale').disabled = !state.helmets || pocketRoom(state)+vaultRoom(state)<buyerPrice(state);
  const bomb = get('tower-bomb');
  bomb.hidden = !site?.tower || !state.towerHealth[id] || !atSite(state,site);
  bomb.disabled = state.coins < 25 || !!state.bombs?.[id];
  const armed = !!state.bombs?.[id];
  const stamp = armed ? 'armed' : 'available';
  if (bomb.dataset.state !== stamp) {
    bomb.dataset.state = stamp;
    bomb.innerHTML = armed ? 'Bomb armed' : 'Arm bomb ' + gold(25);
  }
  bomb.title = armed ? 'This tower already has a bomb' : state.coins < 25 ? 'Needs 25 pocket coins' : 'Explodes when this tower is destroyed';
  const repair = repairInfo(site);
  get('repair').hidden = !repair || !atSite(state,site);
  if (repair) {
    get('repair').disabled = state.coins < repair.cost;
    get('repair-cost').textContent = repair.cost;
    get('repair').setAttribute('aria-label', 'Repair to full for ' + repair.cost + ' coins');
  }
  const signature = [
    state.stones,
    (state.refining || []).map(batch=>Math.ceil(batch.left)).join(','),
    id,
    level,
    order?.id,
    orderIntent?.kind || orderIntent,
    waitingToSell,
    state.facilities[id],
    state.towerHealth[id],
    state.repairs[id],
    state.coins,
    state.helmets,
    state.treasury,
    state.player.gold,
    state.stores[site?.lane],
    state.levels.hall,
    state.day,
    marketLeft(state),
    resetIn(state),
    vaultRoom(state),
    state.ranks.pocket,
    waiting(state),
    demand(state),
  ].join('/');
  if (signature === lastContext) return;
  lastContext = signature;
  const box = get('context'),
    action = get('action');
  box.hidden = !site || menu.open;
  action.replaceChildren();
  if (!site) return;
  const limitText = site.id === 'hall' ? '' : ' / ' + limit(state.levels, site);
  get('site-title').textContent = site.name + (level ? ' · Lv. ' + level + limitText : '');
  let info = site.effect,
    funds = false,
    intent = '';
  if (id === 'hall')
    info =
      'Restore the keep · Towers to ' +
      (level + 4) +
      ' · Other upgrades to ' +
      (level + 2) +
      ' · Saddle ' +
      bagSize({ hall: level + 1 },state.ranks.saddle);
  if (site.tower && level) info = state.towerHealth[id] + '/' + game.towerHP(level) + ' HP · ' + info;
  if (order) {
    action.textContent = 'Riding…';
    if (order.service === 'treasury' && state.player.gold)
      info = 'Delivering ' + state.player.gold + ' gold to storage.';
    if (orderIntent === 'stow') info = 'Taking helmets to storage.';
    if (orderIntent === 'sell' && operational(state, 'market'))
      info = 'You have priority over traders at the stall.';
    if (orderIntent?.kind === 'move') info = 'Moving this building on arrival.';
  } else if (site.workplace && !operational(state, id)) {
    info = 'Destroyed · Rebuild here to reopen.';
    const cost = rebuildCost(state, site);
    intent = 'rebuild';
    funds = state.coins < cost;
    action.innerHTML = funds ? panel.shortfall(cost) : 'Rebuild ' + gold(cost);
  } else if (id === 'crew' || id === 'army') {
    info = state.facilities[id] + '/' + workplaceHP(state, id) + ' HP · ' + info;
    action.textContent = id === 'crew' ? 'Hire workers' : 'Recruit warriors';
    intent = 'manage';
  } else if (site.service === 'market') {
    info =
      waiting(state) +
      ' buyers · ' +
      buyerPrice(state) +
      ' gold each · ' +
      marketLeft(state) +
      ' trades left' +
      (resetIn(state) ? ' · ' + resetIn(state) + 's' : '');
    action.textContent = 'Open market';
    intent = 'manage';
  } else if (site.service === 'store') {
    const stock = state.stores[site.lane];
    info = stock + '/' + storeCapacity(state, site?.lane) + ' helmets stored';
    if (state.helmets) {
      action.textContent = stock < storeCapacity(state, site?.lane) ? 'Store helmets' : 'Find another store';
      intent = stock < storeCapacity(state, site?.lane) ? 'deposit' : 'stow';
    } else if (stock) action.textContent = 'Load helmets';
    else info += ' · Assign a collector in Workers';
  } else if (site.service === 'refinery') {
    info = (state.stones || 0)+' usable · '+(state.refining || []).reduce((n,b)=>n+b.amount,0)+' refining · '+((state.refining || []).length ? Math.ceil(Math.min(...state.refining.map(b=>b.left)))+'s until next batch' : 'Ready for raw stone');
    action.textContent = 'Open Stone Refinery';
    intent = 'quarry';
  } else if (site.service === 'treasury') {
    info =
      state.treasury +
      '/' +
      capacity(state, 'vault') +
      ' stored · ' +
      state.coins +
      '/' +
      capacity(state, 'pocket') +
      ' in pocket';
    action.textContent = state.player.gold ? 'Deliver gold' : 'Open treasury';
  } else if (site.clearing) action.innerHTML = 'View on map ' + gold(site.cost);
  else {
    const cost = game.price(site, level);
    funds = state.coins < cost;
    if (funds) action.textContent = panel.shortfall(cost);
    else action.innerHTML = (level ? 'Upgrade' : 'Build') + ' ' + gold(cost);
  }
  if (id === 'walls' && level > 0 && !order) {
    const needed=fenceStones(level);
    info += ' · '+needed+' stone needed · '+(state.stones || 0)+' stored';
    if ((state.stones || 0)<needed) action.textContent='Need '+(needed-(state.stones || 0))+' stone';
    else if (!funds) action.innerHTML='Upgrade '+gold(game.price(site,level))+' + '+needed+' stone';
  }
  get('site-info').textContent = info;
  action.dataset.funds = String(funds);
  action.dataset.intent = intent;
  const fenceLocked = id === 'walls' && !level && state.day < 6;
  if (fenceLocked) {
    get('site-info').textContent = 'Survive five nights to unlock this fence. Opens on day 6.';
    action.textContent = 'Day 6 · '+(6-state.day)+' nights to go';
  }
  action.disabled = !!order || fenceLocked || (id==='walls' && level>0 && (state.stones || 0)<fenceStones(level));
  action.hidden = !action.textContent;
}
get('refinery-close').onclick = () => get('refinery-menu').hidden=true;
get('refinery-upgrade').onclick = () => {
  if (!atSite(state,place('refinery'))) return;
  if(game.build(state,place('walls'))) {town('walls');persist();view.pulse(place('walls').x,place('walls').z,4);}
};
function refineryMenu() {
  const level=state.levels.walls;
  const cost=game.price(place('walls'),level), stone=fenceStones(level);
  const locked = !level && state.day<6;
  get('refinery-info').textContent = 'Fence Lv. '+level+' · '+Math.ceil(state.gate)+'/'+game.gateHP(state.levels)+' HP · '+(state.stones || 0)+' usable stone · '+(state.player.stoneLoad || 0)+' raw on rider · '+(state.refining || []).reduce((n,b)=>n+b.amount,0)+' refining';
  const button=get('refinery-upgrade');
  const maxed=level>=limit(state.levels,place('walls'));
  button.textContent=locked ? 'Available on day 6' : maxed ? 'Upgrade Town Hall first' : (level?'Upgrade fence':'Build fence')+' · '+cost+' coins + '+stone+' stone';
  button.disabled=locked || maxed || state.coins<cost || (state.stones || 0)<stone || !atSite(state,place('refinery'));
}
function healthBars() {
  for (const site of regionSites) {
    if (site.id !== 'walls' && !site.tower && !site.workplace && !Object.hasOwn(state.structureHP, site.id)) continue;
    const max = site.id==='walls' ? game.gateHP(state.levels) : site.workplace ? workplaceHP(state, site.id) : game.towerHP(state.levels[site.id]);
    const hp = site.id==='walls' ? state.gate : (site.workplace ? state.facilities : site.tower ? state.towerHealth : state.structureHP)[
      site.id
    ];
    if (!hp || (site.id!=='walls' && !site.tower && hp >= max) || !view.inView(site)) {
      const previous = towerBars.get(site.id);
      if (previous) previous.hidden = true;
      continue;
    }
    if (!towerBars.has(site.id)) {
      const el = document.createElement('div');
      el.className = 'tower-health';
      el.append(document.createElement('i'), document.createElement('b'));
      get('effects').append(el);
      towerBars.set(site.id, el);
    }
    const bar = towerBars.get(site.id);
    const height = site.tower ? 4.78 + Math.min(8, state.levels[site.id]) * 0.37 : 1.42;
    let { x, y } = view.screen(site.x, site.z + (site.tower ? 0 : site.r * 0.66), height);
    const minY =
      innerWidth < 640 && innerHeight > innerWidth
        ? 139
        : innerHeight < 520
          ? 76
          : innerWidth <= 1020
            ? 86
            : 98;
    if (site.tower && y < minY) ({ x, y } = view.screen(site.x, site.z + 0.67, 0.99));
    bar.hidden = y < minY;
    const value = hp + '/' + max;
    if (bar.lastChild.textContent !== value) {
      bar.lastChild.textContent = value;
      bar.setAttribute('aria-label', site.name + ' · ' + value + ' health');
    }
    if (bar.hidden) continue;
    bar.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    bar.firstElementChild.style.width = (hp / max) * 100 + '%';
    bar.firstElementChild.style.background = hp / max < 0.35 ? '#ff884d' : '#64e2ce';
  }
  const allies = state.army.filter((pos) => view.inView(pos));
  allies.forEach((u, index) => {
    if (!allyBars[index]) {
      const bar = document.createElement('div');
      bar.className = 'tower-health ally-health';
      bar.append(document.createElement('i'));
      get('effects').append(bar);
      allyBars.push(bar);
    }
    const bar = allyBars[index];
    const { x, y } = view.screen(u.x, u.z, 2.11 + altitude(u));
    bar.hidden = y < 88;
    bar.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    bar.firstChild.style.width = (u.hp / maxUnitHP(u)) * 100 + '%';
    bar.firstChild.style.background = u.hp / maxUnitHP(u) < 0.3 ? '#ffaf60' : '#71d1ff';
  });
  for (let i = allies.length; i < allyBars.length; i++) allyBars[i].hidden = true;
  const enemies = state.enemies.filter((pos) => view.inView(pos));
  enemies.forEach((enemy, index) => {
    if (!enemyBars[index]) {
      const bar = document.createElement('div');
      bar.className = 'enemy-health';
      bar.append(document.createElement('i'));
      get('effects').append(bar);
      enemyBars.push(bar);
    }
    const bar = enemyBars[index];
    const { x, y } = view.screen(enemy.x, enemy.z, (enemy.brute ? 2.97 : 2.17) + altitude(enemy));
    bar.hidden = y < 88;
    bar.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    bar.firstElementChild.style.width = (enemy.hp / enemy.max) * 100 + '%';
  });
  for (let i = enemies.length; i < enemyBars.length; i++) enemyBars[i].hidden = true;
}

const lessons = [
  ['collect','Ride to your first fallen helmet', () => state.helmets > 0 || state.personalSale],
  ['market','Sell helmets for pocket coins', () => state.personalSale],
  ['tower','Build your first North bridge tower', () => state.levels.north > 0],
  ['crew','Hire a collector and trader to earn gold', () => ['collector','trader'].every(role => state.workers.some(w => w.role === role))],
  ['army','Recruit a guard to defend a bridge', () => state.army.length > 0],
  ['grow','Open the map to clear your first forest plot', () => state.land.length > 0],
];
let learned = [];
try { learned = JSON.parse(localStorage.getItem('alderwatch-lessons')) || []; } catch {}
function updateGuide() {
  for (const [id,,done] of lessons) if (!learned.includes(id) && done()) {
    learned.push(id);
    try { localStorage.setItem('alderwatch-lessons', JSON.stringify(learned)); } catch {}
  }
  const next = lessons.find(([id]) => !learned.includes(id));
  const hint = get('lesson');
  hint.hidden = !next || overlay() || menu.open;
  if (next && hint.dataset.site !== next[0]) {
    hint.dataset.site = next[0];
    hint.querySelector('.lesson-long').textContent = next[1];
    hint.querySelector('.lesson-short').textContent = { collect: 'Find helmet', market: 'Sell helmets', tower: 'Build tower', grow: 'Expand village', crew: 'Hire workers', army: 'Recruit guard' }[next[0]];
    hint.setAttribute('aria-label', next[1]);
    hint.title = next[1];
  }
}
get('lesson').onclick = () => {
  const id = get('lesson').dataset.site;
  if (id === 'collect') sell(true);
  else if (id === 'grow') map.open('grow');
  else if (id === 'tower') visit(place('north'));
  else visit(place(id), 'manage');
};
const board = get('team-board');
function toggleRoster(open) {
  board.hidden = !open;
  get('team-status').setAttribute('aria-expanded',String(open));
}
get('team-status').onclick = () => toggleRoster(board.hidden);
get('team-close').onclick = () => toggleRoster(false);
function updateRoster() {
  if (menu.open || overlay() || state.player.hp <= 0) toggleRoster(false);
  if (board.hidden) return;
  const lines = [];
  for (const site of ['army','crew']) {
    const office = staffing(state,site);
    const slots = teamSlots(state,site);
    const team = site === 'army' ? state.army : state.workers;
    lines.push((site === 'army' ? 'Barracks' : 'Workers') + ' · Auto-hire ' + (office.enabled ? 'on' : 'off'));
    if (!slots.length) lines.push('No hires yet');
    slots.forEach((entry,index) => {
      const member = team.find(unit=>unit.slot===index);
      const seconds = remaining(office,index);
      const status = member ? Math.ceil(member.hp ?? 30)+' HP' : 'Vacant';
      lines.push((index+1)+'. '+entry.kind+' · '+status+' · '+(seconds ? seconds+'s' : 'Ready'));
    });
  }
  const text = lines.join('\n');
  if (get('team-lines').textContent !== text) get('team-lines').textContent = text;
}
let lastHarvest;
get('stone-stock').onclick = () => { closeOverlays(); ride(state.player.stoneLoad ? door(place('refinery')) : quarry); show('South quarry · Stand by the rocks to mine stone. Hire miners at Workers.',4); };
function hud() {
  get('stone-count').textContent = String(state.stones || 0);
  get('stone-stock').title = (state.player.stoneLoad || 0)+' raw on rider · '+(state.refining || []).reduce((n,b)=>n+b.amount,0)+' refining';
  if(state.quarryHarvest && state.quarryHarvest !== lastHarvest) {
    lastHarvest=state.quarryHarvest;
    view.burst(quarry.x,quarry.z,0.5,'dust',14);
    floatText(state.quarryHarvest,'+'+state.quarryHarvest.amount+' raw stone',2.8);
  }
  updateRoster();
  refineryMenu();
  updateGuide();
  get('rider-health').value = Math.ceil(state.player.hp);
  get('hero-vitals').textContent = 'Rider HP ' + Math.ceil(state.player.hp) + '/100';
  const riderHP = get('rider-label');
  const healthText = 'Rider ' + Math.ceil(state.player.hp) + '/100';
  if (riderHP.textContent !== healthText) riderHP.textContent = healthText;
  refreshMarkers();
  const away = distance(state.player, place('hall')) > 17;
  const alert = underAttackUntil > time;
  const homeText = ridingHome ? 'Riding home' : alert ? 'Keep hit!' : away ? 'Ride home' : 'Alderwatch';
  if (homeState !== homeText) {
    homeState = homeText;
    get('home-label').textContent = homeText;
    get('home').classList.toggle('away', away && !ridingHome);
  }
  get('home').classList.toggle('alert', alert);
  const { phase, hp, day, coins, helmets, gate, levels } = state;
  const fighting = phase === 'night';
  const seconds = Math.ceil((fighting ? game.cycle : game.daylight) - state.clock);
  if (lastClock !== seconds || lastPhase !== phase) {
    get('next').textContent = (fighting ? 'Dawn' : 'Dusk') + ' in ' + seconds + 's';
    lastClock = seconds;
    lastPhase = phase;
  }
  const progress = fighting
    ? (state.clock - game.daylight) / (game.cycle - game.daylight)
    : state.clock / game.daylight;
  get('clock').style.transform = 'scaleX(' + (1 - progress) + ')';
  const signature = [
    phase,
    hp,
    day,
    coins,
    helmets,
    gate,
    state.treasury,
    state.player.gold,
    ...Object.values(state.ranks),
    state.enemies.length,
    state.army.length,
    state.workers.length,
    ...Object.values(state.facilities),
    ...Object.values(state.stores),
    saleLimit(state),
    waiting(state),
    state.market.ads > 0,
    state.market.fair > 0,
  ].join('/');
  if (signature !== lastHUD) {
    lastHUD = signature;
    get('gold').textContent = coins + '/' + capacity(state, 'pocket');
    get('bank').textContent = state.treasury + '/' + capacity(state, 'vault');
    get('treasury').classList.toggle('ready', withdrawable(state) > 0);
    get('treasury').classList.toggle('full', vaultRoom(state) < buyerPrice(state));
    get('queue-dot').hidden = state.market.ads <= 0 && state.market.fair <= 0;
    if (state.market.fair > 0 && !wasFair) {
      show('Market fair · Extra visitors for 20 seconds!', 3.3);
      audio.play('dawn');
    }
    wasFair = state.market.fair > 0;
    get('trade').classList.toggle('full', helmets >= bagSize(levels,state.ranks.saddle) || !!state.player.gold);
    get('cargo-label').textContent = state.player.gold ? 'Deliver' : 'Helmets';
    get('trade').setAttribute(
      'aria-label',
      state.player.gold ? 'Deliver gold to treasury' : helmets ? 'Sell helmets at market' : 'Collect helmets'
    );
    get('helmets').textContent = state.player.gold
      ? state.player.gold + ' G'
      : helmets + '/' + bagSize(levels,state.ranks.saddle);
    get('trade')
      .querySelector('use')
      .setAttribute('href', state.player.gold ? '#i-coin' : '#i-helmet');
    get('hp').textContent = hp + ' / ' + game.maxHP(levels);
    get('hp-bar').style.width = (hp / game.maxHP(levels)) * 100 + '%';
    get('hp-bar').style.filter = hp < game.maxHP(levels) * 0.35 ? 'hue-rotate(-86deg)' : '';
    get('phase').textContent = (fighting ? 'Night ' : 'Day ') + day;
    get('phase-icon').setAttribute('href', fighting ? '#i-moon' : '#i-sun');
    const n = state.enemies.length;
    get('threat').textContent =
      game.openRoads(state) +
      ' roads · ' +
      n +
      ' raider' +
      (n === 1 ? '' : 's') +
      (gate ? ' · Gate\u00a0' + gate : '');
    for (const id of ['crew', 'army', 'market']) {
      const down = !operational(state, id);
      get(id).classList.toggle('ruined', down);
      get(id).title =
        'Ride to ' +
        place(id).name +
        (down ? ' ruins · Rebuild for ' + rebuildCost(state, place(id)) + ' gold' : '');
    }
    get('cargo').hidden = !helmets;
    if (!helmets) closeCargo();
    get('cargo-count').textContent = helmets;
    get('stow').disabled = !nearestStore(state);
    get('stow').textContent = get('stow').disabled ? 'Stores full' : 'Store helmets';
    get('sell').textContent = state.player.gold
      ? 'Deliver gold'
      : operational(state, 'market')
        ? 'Sell at market'
        : 'Market ruined';
    get('sell').disabled = !state.player.gold && !operational(state, 'market');
    refreshPrices();
  }
  panel.refresh();
  map.update(time);
  context();
  projectSites();
  healthBars();
}

let pausedRevision = -1;
function frame(timestamp) {
  requestAnimationFrame(frame);
  if (document.hidden || (menu.open && pausedRevision === view.revision)) return;
  if (previous && timestamp - previous < 1000 / 60 - 0.6) return;
  const dt = previous ? Math.min(0.25, (timestamp - previous) / 1000) : 0;
  previous = timestamp;
  const down = state.player.hp <= 0 && state.phase !== 'lost';
  get('game').inert = down;
  get('respawn-status').hidden = !down;
  if (down) get('respawn-status').textContent = 'Rider fallen · Respawn in ' + Math.ceil(state.player.respawn || 0) + 's';
  const remaining = Math.ceil(state.emergencyCooldown || 0);
  const attack = get('emergency');
  const countdown = get('attack-countdown');
  const label = remaining ? remaining + 's' : '';
  if (countdown.textContent !== label) countdown.textContent = label;
  countdown.hidden = !remaining;
  attack.disabled = remaining > 0 || state.phase === 'lost';
  attack.hidden = overlay();
  const paused = menu.open || state.phase === 'lost';
  pausedRevision = paused ? view.revision : -1;
  if (!paused) {
    time += dt;
    saveTimer += dt;
    noticeTimer -= dt;
    if (noticeTimer <= 0 && message) {
      get('toast').classList.remove('visible');
      message = '';
    }
    // Keep riding, patrols and contact damage consistent on slower devices.
    const steps = Math.max(1, Math.ceil(dt * 30));
    for (let i = 0; i < steps && !menu.open; i++) {
      const elapsed = dt / steps;
      if (state.player.hp > 0) movementStep(elapsed);
      handle(labor(state, blocks, elapsed, waitingToSell || orderIntent === 'sell'));
      handle(game.battle(state, defenses, elapsed));
    }
    night += ((state.phase === 'night' ? 1 : 0) - night) * (1 - Math.exp(-dt * 1.7));
    if (saveTimer > 1.3) persist();
  }
  updateUnits(paused ? 0 : dt);
  view.render(time, paused ? 0 : dt, state, night);
  hud();
}

town();
if (state.phase === 'lost' || state.hp <= 0) { state.phase = 'lost'; openMenu(); }

frame(0);
get('loading').hidden = true;

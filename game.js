import * as view from './scene.js';
import * as game from './campaign.js';
import * as audio from './sound.js';
import { sites, towers, depot, limit, visible } from './map.js';
import { walk, stack } from './actors.js';
import { distance, onBridge, obstacles, steer, route, destination } from './navigation.js';
import {
  roles,
  hire,
  crewCount,
  trainingPrice,
  hirePrice,
  workerCapacity,
  maxTraining,
  maxCrew,
  bagSize,
  trade,
  collect,
  labor,
} from './economy.js';
import { companies, companySize, enlist, altitude, unitCost, troopLimit } from './army.js';

const get = (id) => document.getElementById(id);
const icon = (id) => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>';
const gold = (amount) => '<span class="cost">' + icon('coin') + amount + '</span>';
const state = game.load();
const market = sites.find((site) => site.id === 'market');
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

const isOver = () => state.phase === 'lost';
const crewBodies = new Map(),
  soldiers = new Map(),
  towerBars = new Map();
const canInteract = (site) =>
  visible(state.levels, site) && (site === market || state.levels[site.id] < limit(state.levels, site));
let sheet = '',
  lastSheet = '',
  lastPhase = '',
  lastClock = -1;
const door = (site) => ({ x: site.door[0], z: site.door[1] });

function show(text, seconds = 2.5) {
  message = text;
  get('toast').textContent = text;
  get('toast').classList.add('visible');
  noticeTimer = seconds;
}

function floatText(point, text, height = 2) {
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
  view.setTown(state.levels, raised);
  blocks = obstacles(state.levels);
  for (const worker of state.workers) {
    worker.path = [];
    worker.wait = 0;
  }
  game.recruit(defenses, state.levels);
  for (const unit of defenses) {
    if (unit.id !== 'archer') continue;
    unit.body = view.makeUnit('archer');
    unit.body.position.set(unit.x, 0, unit.z);
    unit.body.scale.setScalar(0.88);
  }
}

function sell() {
  if (!state.helmets && !state.stock) return;
  const value = trade(state);
  audio.play('sale');
  view.burst(market.x + 1, market.z + 1, 1.72, 'coin', 25);
  floatText(state.player, '+' + value + ' gold', 3.53);
  persist();
}

function purchase(site) {
  const level = state.levels[site.id];
  if (site === market) {
    if (state.helmets || state.stock) sell();
    else if (!state.workers.some((w) => w.role === 'trader' && w.load))
      show('Collect helmets from fallen raiders to trade here.');
    return;
  }
  if (!canInteract(site)) return;
  if (!game.build(state, site)) {
    const missing = game.price(site, level) - state.coins;
    show('Need ' + missing + ' more gold' + (state.helmets ? ' · Visit the helmet market.' : '.'));
    return;
  }
  const p = state.player;
  if (site.r && distance(p, site) <= site.r + 0.15) Object.assign(p, door(site));
  town(site.id);
  view.burst(site.x, site.z, 0.72, 'dust', 25);
  view.pulse(site.x, site.z, 2.2);
  audio.play('build');
  if (!canInteract(site)) {
    hover = null;
    selected = null;
    lastContext = '';
  }
  if (site.clearing) show(site.name + ' opened  ·  A new road needs defenders!', 4);
  else if (site.id === 'hall')
    show('Town Hall upgraded  ·  Towers can reach level ' + (state.levels.hall + 3));
  else show(site.name + '  ·  Level ' + state.levels[site.id]);
  persist();
}

function nearby() {
  let d = 1.65,
    closest = null;
  for (const site of sites) {
    if (!canInteract(site)) continue;
    const next = Math.min(
      distance(state.player, door(site)),
      Math.max(0, distance(state.player, site) - site.r)
    );
    if (next < d) {
      closest = site;
      d = next;
    }
  }
  return closest;
}

function ride(point, site) {
  movement = route(state.player, point, blocks);
  order = site;
  if (!movement.length && site && distance(state.player, point) > 0.97) {
    order = null;
    show('Move closer to ' + site.name.toLowerCase() + '.');
    return;
  }
  const destination = movement.at(-1) || point;
  view.mark(destination.x, destination.z);
}

function visit(site) {
  if (menu.open || isOver()) return;
  if (distance(state.player, door(site)) < 1.11 || nearby() === site) {
    movement = [];
    order = null;
    purchase(site);
  } else ride(door(site), site);
}

function special() {
  if (menu.open || isOver()) return;

  if (state.cooldown > 0) return;
  const events = game.volley(state);
  if (!events.length) show('Ride closer to the raiders to fire a volley.');
  handle(events);
}

function resetInput() {
  keys.clear();
  gesture = null;
  get('stick').hidden = true;
  hover = order = null;
  movement = [];
}

function openMenu() {
  resetInput();
  lastContext = '';
  setSheet('');
  const ended = isOver();
  get('menu-title').textContent = 'The Twin Fords';
  get('menu-heading').textContent = ended ? 'The keep has fallen' : 'Game paused';
  get('guide').hidden = ended;
  get('result').hidden = !ended;
  get('result').textContent =
    'You reached day ' +
    state.day +
    '. Best day ' +
    state.best +
    '. Your surviving buildings, crew, patrols and supplies carry over.';
  get('resume').textContent = ended ? 'New campaign' : 'Resume';
  if (!menu.open) menu.showModal();
}

function resume() {
  if (isOver()) {
    game.replay(state);
    town();
    persist();
    night = 0;
  }
  menu.close();
  lastContext = '';
  previous = 0;
  get('resume').blur();
}

get('volley').onclick = special;
get('pause').onclick = openMenu;
get('resume').onclick = resume;
get('trade').onclick = () => visit(market);
get('sound').onclick = () => {
  audio.toggle();
  get('sound').innerHTML = icon(audio.enabled ? 'sound' : 'muted');
  get('sound').setAttribute('aria-label', audio.enabled ? 'Mute sound' : 'Enable sound');
};
get('action').onclick = () => {
  if (selected) visit(selected);
};
menu.addEventListener('cancel', (event) => {
  event.preventDefault();
  if (!isOver()) resume();
});
window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || menu.open) return;
  audio.unlock();
  const key = event.key.toLowerCase();
  if (directionKeys.has(key)) {
    event.preventDefault();
    keys.add(key);
    return;
  }
  if (event.repeat) return;
  if (key === 'escape') {
    event.preventDefault();
    if (sheet) setSheet('');
    else openMenu();
  }

  if (key === 'e') {
    const site = nearby();
    if (site) visit(site);
    else show('Ride up to a building site or select its marker.');
  }
  if (key === ' ' && document.activeElement?.tagName !== 'BUTTON') {
    event.preventDefault();
    special();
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
  return sites.find((site) => {
    if (!canInteract(site)) return false;
    if (distance(point, site) < Math.max(0.99, site.r)) return true;
    if (!state.levels[site.id] && site !== market) return false;
    const center = view.screen(site.x, site.z, site.id === 'hall' ? 2.5 : 1.42);
    const size = Math.abs(center.x - view.screen(site.x + 1, site.z).x);
    return (
      Math.abs(x - center.x) < size * Math.max(0.7, site.r * 0.75) &&
      Math.abs(y - center.y) < size * (site.id === 'hall' ? 1.55 : 1.14)
    );
  });
}

view.canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || menu.open) return;
  if (sheet) setSheet('');
  view.canvas.setPointerCapture(e.pointerId);
  gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dz: 0, drag: false };
  hover = null;
});
view.canvas.addEventListener('pointermove', (e) => {
  if (!gesture) {
    if (e.pointerType === 'mouse') {
      hover = buildingAt(e.clientX, e.clientY);
      view.canvas.style.cursor = hover ? 'pointer' : 'crosshair';
    }
    return;
  }
  if (gesture.id !== e.pointerId) return;
  const dx = e.clientX - gesture.x,
    dy = e.clientY - gesture.y;
  const len = Math.hypot(dx, dy);
  if (len < 7 && !gesture.drag) return;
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
  if (!gesture || gesture.id !== e.pointerId) return;
  if (!gesture.drag) {
    const drop = state.drops.find((item) => {
      const pos = view.screen(item.x, item.z, 0.55);
      return Math.hypot(e.clientX - pos.x, e.clientY - pos.y) < 26;
    });
    const site = buildingAt(e.clientX, e.clientY);
    if (drop) ride(drop);
    else if (site) visit(site);
    else ride(destination(view.world(e.clientX, e.clientY)));
  }
  gesture = null;
  get('stick').hidden = true;
});
view.canvas.addEventListener('pointercancel', resetInput);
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
    movement = [];
    order = hover = null;
  } else if (movement.length) {
    dx = movement[0].x - p.x;
    dz = movement[0].z - p.z;
  }
  const len = Math.hypot(dx, dz);
  const prevX = p.x,
    prevZ = p.z;
  if (len > 0.001) {
    const step = input ? 6.62 * dt * Math.min(1, len) : Math.min(6.62 * dt, len);
    if (input) steer(p, dx / len, dz / len, step, blocks);
    else {
      p.x += (dx / len) * step;
      p.z += (dz / len) * step;
    }
    const angle = Math.atan2(prevZ - p.z, p.x - prevX) - p.angle;
    p.angle += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 16));
  }
  if (movement.length && distance(p, movement[0]) < 0.049) movement.shift();
  p.y = onBridge(p.x, p.z) ? 0.191 : 0;
  p.pace = Math.min(1, Math.hypot(p.x - prevX, p.z - prevZ) / Math.max(dt * 5, 0.001));
  dustTimer -= dt;

  if (p.pace > 0.57 && dustTimer <= 0 && p.y === 0) {
    view.burst(p.x - 0.54 * Math.cos(p.angle), p.z + 0.54 * Math.sin(p.angle), 0.1, 'dust', 1);
    dustTimer = 0.128;
  }
  const collected = collect(state);
  if (collected) {
    audio.play('pickup');
    floatText(p, '+' + collected + (collected > 1 ? ' helmets' : ' helmet'), 3.46);
    if (state.helmets >= bagSize(state.levels)) show('Saddle full  ·  Tap the helmet counter to sell.');
    persist();
  }
  if (order && !movement.length) {
    const destination = order;
    order = null;
    if (distance(p, door(destination)) < 0.91) purchase(destination);
  }
  if (
    order !== market &&
    (state.helmets || state.stock) &&
    (distance(p, market) < 2.15 || distance(p, door(market)) < 1.29)
  )
    sell();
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
      fire(event);
      if (!fired) audio.play('shot');
      fired = true;
    } else if (type === 'strike' || type === 'fallen') {
      view.burst(target.x, target.z, altitude(target) + 0.91, 'ash', type === 'fallen' ? 9 : 3);
    } else if (type === 'sale') {
      audio.play('sale');
      floatText(target, '+' + value + ' gold', 2.1);
      view.burst(target.x, target.z, 0.84, 'coin', 6);
    } else if (type === 'deposit') {
      floatText(target, '+' + value + ' stored', 1.84);
    } else if (type === 'destroyed') {
      if (order === target) {
        order = null;
        movement = [];
      }
      town();
      show(target.name + ' destroyed  ·  Rebuild for ' + target.cost + ' gold', 3.4);
      view.burst(target.x, target.z, 1, 'ash', 29);
    } else if (type === 'kill') {
      view.burst(target.x, target.z, 0.87 + altitude(target), 'ash', 7);
    } else if (type === 'hit') {
      audio.play('hit');
      floatText(target, '−' + value, 2.85);
      view.burst(target.x + 1, target.z + 0.87, 1, 'blood', 5);
    } else if (type === 'breach') {
      show('Gate breached! Protect the keep.');
    } else if (type === 'volley') {
      audio.play('volley');
      view.pulse(state.player.x, state.player.z, 7.65);
    } else if (type === 'dusk') {
      show('Nightfall  ·  Raids intensify');
      audio.play('start');
    } else if (type === 'dawn') {
      show('Dawn  ·  +' + value + ' gold  ·  Defenses repaired', 3);
      audio.play('dawn');
    } else if (type === 'lost') {
      audio.play(type);
      openMenu();
    }
  }
  if (events.some((e) => !['strike', 'shot', 'hit'].includes(e.type))) persist();
}

function syncObjects(objects, list, create, update) {
  for (const [key, obj] of objects) {
    if (!list.includes(key)) {
      obj.removeFromParent();
      objects.delete(key);
    }
  }
  list.forEach((item, i) => {
    if (!objects.has(item)) objects.set(item, create(item));
    update(objects.get(item), item, i);
  });
}

function updateUnits(dt) {
  syncObjects(
    actors,
    state.enemies,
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
    state.workers,
    (w) => view.makeUnit(w.role),
    (obj, w, i) => {
      obj.position.set(w.x, onBridge(w.x, w.z) ? 0.19 : 0, w.z);
      obj.rotation.y = w.angle;
      walk(obj, time * 9 + i, w.moving ? 1 : 0.05);
      stack(obj.userData.pack, w.load, time, 5);
    }
  );
  syncObjects(
    soldiers,
    state.army,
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
    state.drops,
    (d) => view.makeLoot(d.x, d.z),
    (obj, d, i) => {
      obj.position.y = onBridge(d.x, d.z) ? 0.194 : 0.021;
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

for (const site of sites) {
  const marker = document.createElement('button');
  marker.className = 'mark';
  marker.id = 'site-' + site.id;
  marker.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') hover = site;
  });
  marker.addEventListener('pointerleave', () => {
    if (hover === site) hover = null;
  });
  marker.addEventListener('focus', () => {
    if (marker.matches(':focus-visible')) hover = site;
  });
  marker.addEventListener('blur', () => {
    if (hover === site) hover = null;
  });
  marker.onclick = () => visit(site);
  markers.set(site, marker);
  get('markers').append(marker);
}

function refreshPrices() {
  for (const [site, marker] of markers) {
    const level = state.levels[site.id];
    if (site === market) {
      marker.innerHTML = icon('helmet') + icon('exchange') + gold(5);
      marker.className = 'mark market' + (state.helmets || state.stock ? ' available' : '');
      marker.setAttribute('aria-label', 'Sell helmets for 5 gold each');
      continue;
    }
    const cost = game.price(site, level);
    const full = !canInteract(site);
    if (full) {
      marker.hidden = true;
      marker.removeAttribute('aria-label');
      marker.replaceChildren();
      continue;
    }
    const label =
      (site.clearing ? 'Clear ' : level ? 'Upgrade ' : 'Build ') + site.name + ' for ' + cost + ' gold';
    marker.setAttribute('aria-label', label);
    marker.className =
      'mark' +
      (site.clearing ? ' forest' : '') +
      (level ? ' built' : '') +
      (state.coins < cost ? ' unaffordable' : '');
    marker.innerHTML = level ? icon(site.icon) : icon(site.icon) + gold(cost);
  }
}

function projectSites() {
  for (const [site, marker] of markers) {
    const level = state.levels[site.id];
    if (!canInteract(site)) {
      marker.hidden = true;
      continue;
    }
    let h = site.clearing ? 1.2 : 0.28;
    if (site === market) h = 2.64;
    else if (site.id === 'hall') h = 1.25;
    else if (level) h = { walls: 1.09, range: 2.88, mill: 4.71 }[site.id] || 2.55 + level * 0.37;
    const point = site.id === 'hall' || (site.id === 'walls' && level) ? door(site) : site;
    const { x, y } = view.screen(point.x + (site.tower && level ? 1.25 : 0), point.z, h);
    const half = level ? 18 : site === market ? 50 : 42;
    const covered = y < 99 || y > innerHeight - 19 || x < half || x > innerWidth - half;
    marker.hidden = covered;
    marker.classList.toggle('near', site === selected);
    marker.style.left = x + 'px';
    marker.style.top = y + 'px';
  }
}

function context() {
  selected = [order, hover, nearby()].find((site) => site && canInteract(site));
  if (sheet || menu.open || (state.player.pace > 0.5 && !order && !hover)) selected = null;
  const site = selected;
  const id = site?.id || '';
  const level = state.levels[id];
  const signature = [
    id,
    level,
    order?.id,
    state.coins,
    state.helmets,
    state.stock,
    state.phase,
    state.levels.hall,
    sheet,
  ].join('/');
  if (signature === lastContext) return;
  lastContext = signature;
  const panel = get('context');
  panel.hidden = !site || menu.open;
  if (!site) {
    get('action').replaceChildren();
    return;
  }
  get('site-title').textContent =
    site.name + (level ? '  ·  Lv. ' + level + ' / ' + limit(state.levels, site) : '');
  get('site-info').textContent =
    site.id === 'hall'
      ? 'Restore the keep, add a house and raise the tower cap to ' +
        (state.levels.hall + 4) +
        ' and saddle capacity to ' +
        (bagSize(state.levels) + 2) +
        '.'
      : site.effect;
  const action = get('action');
  const amount = site === market ? 0 : game.price(site, level);
  if (order) action.textContent = 'Riding to ' + order.name.toLowerCase() + '…';
  else if (site === market)
    action.textContent =
      state.helmets + state.stock ? 'Trade for ' + (state.helmets + state.stock) * 5 + ' gold' : '';
  else
    action.innerHTML =
      (site.clearing ? 'Clear' : level ? 'Upgrade' : 'Build') +
      ' ' +
      gold(amount) +
      (state.coins < amount ? ' · Need ' + (amount - state.coins) + ' more' : '');
  action.hidden = !action.textContent;
  action.disabled = !!order || state.coins < amount;
}

function healthBars() {
  for (const site of towers) {
    const max = game.towerHP(state.levels[site.id]);
    const hp = state.towerHealth[site.id];
    if (!towerBars.has(site)) {
      const el = document.createElement('div');
      el.className = 'tower-health';
      el.append(document.createElement('i'));
      get('effects').append(el);
      towerBars.set(site, el);
    }
    const bar = towerBars.get(site);
    const { x, y } = view.screen(site.x, site.z, 4.78 + state.levels[site.id] * 0.37);
    bar.hidden = !hp || hp >= max || y < 83;
    if (bar.hidden) continue;
    bar.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    bar.firstElementChild.style.width = (hp / max) * 100 + '%';
    bar.firstElementChild.style.background = hp / max < 0.35 ? '#ff884d' : '#64e2ce';
  }
  state.enemies.forEach((enemy, index) => {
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
  for (let i = state.enemies.length; i < enemyBars.length; i++) enemyBars[i].hidden = true;
}

function hud() {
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
    state.stock,
    state.enemies.length,
    Math.ceil(state.cooldown),
    ...Object.values(levels),
  ].join('/');
  if (signature !== lastHUD) {
    lastHUD = signature;
    get('hp').textContent = hp + ' / ' + game.maxHP(levels);
    get('hp-bar').style.width = (hp / game.maxHP(levels)) * 100 + '%';
    get('hp-bar').style.filter = hp < game.maxHP(levels) * 0.35 ? 'hue-rotate(-86deg)' : '';
    get('gold').textContent = coins;
    get('helmets').textContent = helmets + '/' + bagSize(levels);
    get('trade').classList.toggle('full', helmets >= bagSize(levels));
    get('phase').textContent = (fighting ? 'Night ' : 'Day ') + day;
    get('phase-icon').setAttribute('href', fighting ? '#i-moon' : '#i-sun');
    const count = state.enemies.length;
    get('threat').textContent =
      game.openRoads(levels) +
      ' roads  ·  ' +
      count +
      ' raider' +
      (count === 1 ? '' : 's') +
      (gate ? '  ·  Gate ' + gate : '');
    get('volley').disabled = state.cooldown > 0;
    get('cooldown').textContent = state.cooldown > 0 ? Math.ceil(state.cooldown) : '';
    get('stash').hidden = !state.stock;
    if (state.stock) get('stash').innerHTML = icon('helmet') + state.stock;
    refreshPrices();
  }
  if (state.stock) {
    const { x, y } = view.screen(depot.x, depot.z, 1.1);
    get('stash').style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
  }
  if (sheet) sheetContents();
  context();
  projectSites();
  healthBars();
}

function setSheet(id) {
  sheet = id;
  get('management').hidden = !id;
  for (const name of ['crew', 'army']) get(name).setAttribute('aria-expanded', String(name === id));
  if (id) {
    lastSheet = '';
    sheetContents();
  }
}

function optionButton(id, label, amount) {
  return (
    '<button data-buy="' +
    id +
    '" ' +
    (state.coins < amount ? 'disabled' : '') +
    '>' +
    label +
    gold(amount) +
    '</button>'
  );
}

function choice(id, symbol, title, details, actions) {
  return (
    '<div class="choice"><span class="portrait ' +
    id +
    '">' +
    icon(symbol) +
    '</span><div class="details"><b>' +
    title +
    '</b><small>' +
    details +
    '</small></div><div class="hire">' +
    actions +
    '</div></div>'
  );
}

function sheetContents() {
  const key = [
    sheet,
    state.coins,
    state.stock,
    state.workers.length,
    state.army.length,
    state.army.filter((u) => !u.hp).length,
    ...Object.values(state.training),
    game.income(state.levels),
  ].join('/');
  if (key === lastSheet) return;
  lastSheet = key;
  const crew = sheet === 'crew';
  get('sheet-title').textContent = crew ? 'Village workers' : 'Barracks';
  if (crew) {
    get('options').innerHTML = roles
      .map((role) => {
        const count = crewCount(state, role);
        const rank = state.training[role];
        const collector = role === 'collector';
        const title = (collector ? 'Collectors' : 'Traders') + '  ·  ' + count + '/' + maxCrew;
        const details =
          (collector ? 'Field → depot' : 'Depot → market') +
          '<br>Lv. ' +
          rank +
          ' · Carries ' +
          workerCapacity(role, rank);
        const add = count < maxCrew ? optionButton(role, 'Hire', hirePrice(state, role)) : '';
        const train =
          count && rank < maxTraining
            ? optionButton('train-' + role, 'Train', trainingPrice(state, role))
            : '';
        return choice(role, collector ? 'helmet' : 'coin', title, details, add + train);
      })
      .join('');
    get('ledger').textContent =
      state.stock +
      ' helmets stored  ·  +' +
      game.income(state.levels) +
      ' gold at dawn. Training raises speed and carrying capacity for the whole team.';
  } else {
    get('options').innerHTML = companies
      .map((kind) => {
        const count = companySize(state, kind.id);
        const title = kind.name + '  ·  ' + count + '/' + troopLimit;
        const details = 'Targets ' + kind.targets.toLowerCase() + '  ·  ' + kind.hp + ' HP';
        return choice(
          kind.id,
          kind.icon,
          title,
          details,
          count < troopLimit ? optionButton(kind.id, 'Recruit', unitCost(state, kind)) : ''
        );
      })
      .join('');
    const ready = state.army.filter((u) => u.hp).length;
    get('ledger').textContent =
      ready + ' on patrol  ·  ' + game.openRoads(state.levels) + ' roads. Fallen warriors return at dawn.';
  }
}

for (const id of ['crew', 'army']) get(id).onclick = () => setSheet(sheet === id ? '' : id);
get('dismiss').onclick = () => setSheet('');
get('options').addEventListener('click', (e) => {
  const button = e.target.closest('[data-buy]');
  if (!button || menu.open) return;
  const key = button.dataset.buy;
  const kind = companies.find((c) => c.id === key);
  const ok = kind ? enlist(state, kind) : hire(state, key.replace('train-', ''), key.startsWith('train-'));
  if (ok) {
    audio.play('build');
    view.burst(kind ? 1.3 : depot.x, kind ? -2 : depot.z, 0.81, 'coin', 9);
    sheetContents();
    persist();
  }
});

function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = previous ? Math.min(0.25, (timestamp - previous) / 1000) : 0;
  previous = timestamp;
  if (document.hidden) return;
  const paused = menu.open;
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
      movementStep(elapsed);
      handle(labor(state, blocks, elapsed));
      handle(game.battle(state, defenses, elapsed));
    }
    night += ((state.phase === 'night' ? 1 : 0) - night) * (1 - Math.exp(-dt * 1.7));
    if (saveTimer > 1.3) persist();
  }
  updateUnits(paused ? 0 : dt);
  view.render(time, paused ? 0 : dt, state.player, night, state.gate > 0, state.helmets, state.levels);
  hud();
}

town();
if (isOver()) openMenu();
frame(0);
get('loading').hidden = true;

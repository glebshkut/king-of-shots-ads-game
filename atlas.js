import {
  world,
  cellWidth,
  cellDepth,
  cellX,
  door,
  riverX,
  crossings,
  availableSlots,
  limit,
  hallNeeded,
  rebuildCost,
  roadPoint,
} from './map.js';
import { storeCapacity } from './economy.js';
import { buyerPrice, waiting } from './market.js';
import { price, towerHP } from './campaign.js';
import { operational, workplaceHP } from './progression.js';
import { capacity } from './economy.js';
import { clamp } from './navigation.js';

const get = (id) => document.getElementById(id);
const colors = {
  rider: '#ffdb4e',
  enemy: '#ff5d54',
  collector: '#58edb0',
  trader: '#d69bff',
  ally: '#76caff',
  safe: '#56c99c',
  raid: '#eb8661',
};
const tabs = ['grow', 'routes', 'places', 'move'];
const getRoad = (map, id) => map.roads.get(id === '0' || id === '1' ? Number(id) : id);
function routeStats(state, lane) {
  const posts = state.army.filter((u) => u.lane === lane).length;
  const enemy = state.enemies.filter((u) => u.lane === lane);
  const air = enemy.filter((u) => u.type === 'wing').length;
  const workers = state.workers.filter((w) => w.lane === lane).length;
  return { posts, enemies: enemy.length, air, workers };
}
const defaults = () => ({ zoom: 1, dx: 0, dz: 0 });
const label = (site) =>
  (site.name.startsWith(site.direction + ' ') ? '' : site.direction + ' · ') +
  site.name +
  ' · ' +
  (site.raid ? 'New road' : 'Quiet') +
  ' · ' +
  site.cost;
const rounds = (ctx, x, y, r, fill, stroke, width = 1.5) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
};
function options(el, items, format) {
  el.replaceChildren(...items.map((item) => new Option(format(item), item.id)));
}

// The minimap and the interactive atlas share one projection. Risk is shown
// only on exposed forest edges. Undiscovered tiles never reveal units or roads.
function draw(canvas, state, view, selected, slots = [], choice) {
  const mini = canvas.id === 'mini';
  const map = world(state);
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(2, devicePixelRatio);
  const ctx = canvas.getContext('2d');
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let left = -13.6,
    right = 18,
    top = -20,
    bottom = 10;
  for (const plot of (mini ? map.built : map.frontier).values()) {
    left = Math.min(left, plot.cx - 5.5);
    right = Math.max(right, plot.cx + 5.5);
    top = Math.min(top, plot.cz - 5);
    bottom = Math.max(bottom, plot.cz + 5);
  }
  const pad = mini ? 5 : 13;
  const avail = w - (mini ? 0 : 34);
  const scale = Math.min((avail - pad * 2) / (right - left), (h - pad * 2) / (bottom - top)) * view.zoom;
  const x0 = avail / 2 - ((left + right) * 0.5 + view.dx) * scale;
  const y0 = h / 2 - ((top + bottom) * 0.5 + view.dz) * scale;
  const X = (x) => x0 + x * scale,
    Z = (z) => y0 + z * scale;
  const rect = (x, z, width, height, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(X(x), Z(z), width * scale, height * scale);
  };
  const path = (points, color, size) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    points.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))));
    ctx.stroke();
  };
  const text = (str, x, y, color, size = 11) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + size + 'px system-ui';
    ctx.strokeStyle = '#142736';
    ctx.lineWidth = 3;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  };
  const hits = [];
  ctx.fillStyle = '#183432';
  ctx.fillRect(0, 0, w, h);
  if (!mini) {
    ctx.fillStyle = '#25453c';
    for (let row = 0; row < h / 17; row++)
      for (let col = 0; col < w / 20; col++) {
        const x = col * 20 + (row % 2) * 10,
          y = row * 17;
        ctx.beginPath();
        ctx.moveTo(x - 3, y + 3);
        ctx.lineTo(x, y - 4);
        ctx.lineTo(x + 3, y + 3);
        ctx.fill();
      }
  }
  rect(-13.6, -20, 22, 30, '#869550');
  rect(14.4, -10, 3.4, 20, '#637e4f');
  for (const plot of map.built.values())
    rect(cellX(plot.i), plot.cz - 5, cellWidth, cellDepth, plot.raid ? '#978052' : '#7c9355');
  const channel = [];
  for (let z = Math.floor(-y0 / scale) - 1; z <= (h - y0) / scale + 2; z += Math.max(0.68, 1 / scale))
    channel.push([riverX(z), z]);
  path(channel, '#5da4a2', Math.max(2, scale * 4.54));
  path(channel, '#207385', Math.max(1.5, scale * 3.85));
  for (const plot of map.built.values())
    path(plot.path.slice(plot.raid ? 0 : 1), '#c8ac72', Math.max(1, scale * 0.64));
  for (const road of map.roads.values()) {
    if (road.path) path(road.path.slice(1), '#dac07e', Math.max(1, scale * 1.27));
    path([road.spawn, ...road.approach], '#ee8660', Math.max(1.5, scale * 0.77));
  }
  for (const z of crossings) rect(riverX(z) - 3.36, z - 1.14, 6.72, 2.28, '#c98850');
  if (!mini) {
    for (const plot of map.frontier.values()) {
      const col = plot.raid ? colors.raid : colors.safe;
      const x = X(plot.cx),
        y = Z(plot.cz),
        sw = cellWidth * scale,
        sh = cellDepth * scale;
      ctx.fillStyle = col + (plot === selected ? '65' : '22');
      ctx.fillRect(x - sw * 0.5 + 1, y - sh * 0.5 + 1, sw - 2, sh - 2);
      ctx.strokeStyle = plot === selected ? '#ffe390' : col;
      ctx.lineWidth = plot === selected ? 2.3 : 1.1;
      ctx.setLineDash(plot === selected ? [] : [3, 3]);
      ctx.strokeRect(x - sw * 0.5 + 1, y - sh * 0.5 + 1, sw - 2, sh - 2);
      ctx.setLineDash([]);
      if (sw >= 27) text(plot.raid ? '⚔' : '+', x, y - (sw > 41 ? 7 : 0), col, 17);
      if (sw > 41) text(plot.cost, x, y + 9, '#fff1c6');
      hits.push({ x, y, id: plot.id, r: Math.max(sw * 0.47, 11), kind: 'grow' });
    }
    for (const [x, z] of map.houses) rect(x - 0.69, z - 0.67, 1.4, 1.34, '#d7b578');
  }
  if (!mini && selected?.approach) {
    const points = [selected.spawn, ...selected.approach];
    for (let i = 1; i <= map.built.size + 10; i++) {
      const point = roadPoint(state, selected.id, i);
      points.push(point);
      if ((point[0] === -5.35 && point[1] === -2.4) || (point[0] === -4 && point[1] === -1)) break;
    }
    path(points, '#253339', Math.max(4, scale * 1.14));
    path(points, '#ffdb76', Math.max(2, scale * 0.68));
  }
  for (const b of map.buildings) {
    const x = X(b.x),
      y = Z(b.z);
    const keep = b.id === 'hall';
    const color = !operational(state, b.id)
      ? '#ef7163'
      : keep
        ? '#ffe2a2'
        : b.id === 'treasury'
          ? '#ffd856'
          : b.service === 'store'
            ? '#5be6b3'
            : b.id === 'market'
              ? '#ff9c83'
              : state.levels[b.id]
                ? '#97dcff'
                : '#ddd4a7';
    const size = mini ? (keep ? 4 : 1.8) : clamp(scale * (keep ? 2.6 : 1.73), 5, 15);
    ctx.fillStyle = '#202c38';
    ctx.fillRect(x - size * 0.5 - 1, y - size * 0.5 - 1, size + 2, size + 2);
    ctx.fillStyle = color;
    ctx.fillRect(x - size * 0.5, y - size * 0.5, size, size);
    if (!mini) {
      if (scale > 3.8)
        text(
          !operational(state, b.id)
            ? '×'
            : keep
              ? '♜'
              : b.id === 'crew'
                ? 'W'
                : b.id === 'army'
                  ? 'B'
                  : b.service === 'store'
                    ? 'H'
                    : b.id === 'market'
                      ? '$'
                      : b.id === 'treasury'
                        ? 'G'
                        : b.tower
                          ? '▲'
                          : b.id === 'range'
                            ? '➶'
                            : b.id === 'mill'
                              ? '✣'
                              : 'Ⅱ',
          x,
          y,
          '#fff6da',
          keep ? 16 : 10
        );
      if (selected === b) rounds(ctx, x, y, size * 0.5 + 5, null, '#ffe088', 2);
      hits.push({ x, y, r: 13, id: b.id, kind: 'places' });
    }
  }
  // Label the approaches in world coordinates. When routes share a gate,
  // the highlighted one gets the label and every road remains selectable.
  const labels = [];
  const gates = [...map.roads.values()].sort((a, b) => (b === selected) - (a === selected));
  for (const road of gates) {
    const x = X(road.edge.x),
      y = Z(road.edge.z);
    const chosen = road === selected;
    const key = String(road.id);
    rounds(
      ctx,
      x,
      y,
      mini ? 1.9 : chosen ? 5.5 : 3.6,
      '#ed674e',
      chosen ? '#fff398' : '#732f2a',
      chosen ? 2 : 1
    );
    if (mini) continue;
    hits.push({ x, y, r: 12, id: key, kind: 'routes' });
    if (road.path) {
      const bridgeX = X((road.near.x + road.far.x) / 2),
        bridgeY = Z(road.near.z);
      hits.push({ x: bridgeX, y: bridgeY, r: Math.max(12, 2.3 * scale), id: key, kind: 'routes' });
    }
    if (!chosen && scale < (road.plot ? 6.2 : 3.65)) continue;
    const width = Math.max(70, road.name.length * 6.1);
    const tx = clamp(x + (road.path ? 4 : 0), width / 2 + 2, avail - width / 2 - 1);
    const ty = y - (road.id === 1 ? -1 : 1) * Math.max(12, Math.min(22, scale * 2));
    if (
      y < -10 ||
      x < -10 ||
      x > avail + 10 ||
      y > h + 10 ||
      ty < 5 ||
      ty > h - 5 ||
      labels.some((l) => Math.abs(l.x - tx) < width && Math.abs(l.y - ty) < 15)
    )
      continue;
    text(road.name, tx, ty, chosen ? '#ffea8a' : '#ffd2ba', chosen ? 11 : 10);
    hits.push({ x: tx, y: ty, r: 13, id: key, kind: 'routes' });
    labels.push({ x: tx, y: ty });
  }
  if (!mini) for (const d of state.drops) rounds(ctx, X(d.x), Z(d.z), 2.1, '#fef2c7', '#80562c', 1);
  const dot = (pos, color, size = 3) =>
    rounds(ctx, X(pos.x), Z(pos.z), mini ? 1.75 : size, color, '#152330', mini ? 0.7 : 1.34);
  if (!mini && scale > 5) for (const p of state.market.queue) dot(p, '#f4d3ad', 2.15);
  for (const u of state.army) if (u.hp) dot(u, colors.ally, 3.53);
  for (const e of state.enemies) dot(e, colors.enemy, e.brute ? 4.14 : 3);
  for (const u of state.workers) dot(u, colors[u.role], 4.08);
  dot(state.player, colors.rider, 4.68);
  rounds(ctx, X(state.player.x), Z(state.player.z), mini ? 3.2 : 7.1, null, '#fff7dc', 1.22);
  if (!mini) {
    for (const slot of slots) {
      const x = X(slot.x),
        y = Z(slot.z);
      rounds(ctx, x, y, choice === slot.id ? 9 : 6, '#1f775e', choice === slot.id ? '#fff3a0' : '#94ffca', 2);
      text('+', x, y, '#ffffff', 12);
      hits.push({ x, y, r: 16, id: slot.id, kind: 'slot' });
    }
    text('N', 17, 17, '#ffe9b7', 11);
    ctx.fillStyle = '#ffe6a5';
    ctx.beginPath();
    ctx.moveTo(17, 24);
    ctx.lineTo(13, 34);
    ctx.lineTo(17, 31);
    ctx.lineTo(21, 34);
    ctx.fill();
  }
  return { scale, hits, x0, y0, left, right, top, bottom };
}

export function atlas(state, actions) {
  const panel = get('atlas'),
    canvas = get('overview'),
    location = get('location'),
    slot = get('slot');
  let tab = 'grow',
    view = defaults(),
    surface,
    selected,
    slots = [],
    last = '',
    lastDraw = 0,
    drag,
    source,
    activeMap;
  const active = () => !panel.hidden;
  function redraw() {
    if (!active()) return;
    surface = draw(canvas, state, view, selected, slots, slot.value);
  }
  function refresh(force = false) {
    const map = world(state);
    if (activeMap !== map) {
      activeMap = map;
      populate(tab, location.value);
      return;
    }
    selected = tab === 'routes' ? getRoad(map, location.value) : map.byId.get(location.value);
    if (!selected) return;
    const id = selected.id;
    const stats = tab === 'routes' ? routeStats(state, id) : {};
    const key = [
      tab,
      id,
      state.facilities[id],
      state.structureHP[id],
      ...Object.values(stats),
      state.coins,
      state.treasury,
      state.helmets,
      state.stores[selected.lane],
      state.levels[id],
      state.towerHealth[id],
      waiting(state),
      slot.value,
    ].join('/');
    if (last === key && !force) return;
    last = key;
    const grow = tab === 'grow',
      move = tab === 'move';
    const confirm = get('confirm');
    const lv = state.levels[id] || 0;
    const cost = price(selected, lv);
    const maxed = !selected.service && !grow && lv >= limit(state.levels, selected);
    const enough = state.coins >= cost;
    slot.hidden = !move;
    get('ride').hidden = move;
    confirm.hidden = maxed && !move;
    confirm.disabled = false;
    if (tab === 'routes') {
      slots = [];
      const { posts, enemies, air, workers } = stats;
      const compass =
        selected.edge.di === 1
          ? 'East'
          : selected.edge.di === -1
            ? 'West'
            : selected.edge.dj === 1
              ? 'South'
              : 'North';
      get('description').textContent =
        compass +
        ' entrance · ' +
        posts +
        ' defenders · ' +
        workers +
        ' workers · ' +
        (enemies - air) +
        ' ground, ' +
        air +
        ' flying raiders';
      confirm.textContent = operational(state, 'army') ? 'Visit barracks' : 'Barracks ruins';
      confirm.hidden = false;
      get('ride').hidden = false;
      get('ride').textContent = selected.path ? 'Ride to bridge' : 'Ride to gate';
    } else if (move) {
      slots = availableSlots(state, selected);
      const prev = slot.value;
      options(slot, slots, (p) => pointName(p));
      if (slots.some((p) => p.id === prev)) slot.value = prev;
      get('description').textContent = slots.length
        ? 'Choose a green +. Ride to the building to move it for free with all upgrades.'
        : 'Clear more land for a suitable position.';
      confirm.textContent = 'Ride & move';
      confirm.disabled = !slots.length;
    } else {
      slots = [];
      let detail = selected.effect;
      if (grow)
        detail =
          (selected.raid ? 'New road' : 'Quiet') +
          ' · +' +
          selected.rent +
          ' gold at dawn · 2 homes and a tower site';
      if (id === 'market')
        detail = waiting(state) + ' buyers · ' + buyerPrice(state) + ' gold per helmet. Promote in Market.';
      if (selected.service === 'store')
        detail =
          state.stores[selected.lane] +
          '/' +
          storeCapacity(state, selected.lane) +
          ' helmets · Carry these to the market.';
      if (maxed)
        detail =
          'Level ' + lv + ' · Requires Town Hall ' + hallNeeded(lv, selected.tower) + ' for the next level.';
      else if (id === 'hall')
        detail = 'Town Hall ' + lv + ' · Next limits · Towers ' + (lv + 4) + ' · Other upgrades ' + (lv + 2);
      else if (!selected.service && !grow) detail = (lv ? 'Lv. ' + lv + ' · ' : '') + detail;
      if (selected.tower && lv) detail += ' · ' + state.towerHealth[id] + '/' + towerHP(lv) + ' HP';
      if (state.structureHP[id]) detail += ' · ' + state.structureHP[id] + '/' + towerHP(lv) + ' HP';
      if (selected.workplace) {
        if (!operational(state, id))
          detail = 'Ruined · Ride to the site to rebuild for ' + rebuildCost(state, selected) + ' gold.';
        else detail += ' · ' + state.facilities[id] + '/' + workplaceHP(state, id) + ' HP';
      }
      if (!selected.service && !maxed && !enough)
        detail += ' · ' + cost + ' gold · ' + actions.shortfall(cost);
      get('description').textContent = detail;
      confirm.textContent = selected.service
        ? 'Visit'
        : !enough
          ? 'Treasury'
          : (grow ? 'Clear ' : lv ? 'Upgrade ' : 'Build ') + cost + ' gold';
      get('ride').textContent = 'Ride here';
      get('ride').hidden = !!selected.service;
    }
    get('land-count').textContent = map.built.size + ' plots · ' + map.roads.size + ' roads';
    redraw();
  }
  function pointName(p) {
    return (
      (p.x < 0 ? 'West ' : 'East ') +
      Math.abs(p.x).toFixed(1) +
      ' · ' +
      (p.z < 0 ? 'North ' : 'South ') +
      Math.abs(p.z).toFixed(1)
    );
  }
  function populate(mode, id) {
    const map = world(state);
    activeMap = map;
    tab = mode;
    for (const k of tabs) get(k).setAttribute('aria-pressed', String(tab === k));
    const items =
      mode === 'routes'
        ? [...map.roads.values()]
        : mode === 'grow'
          ? [...map.frontier.values()]
          : map.buildings.filter((b) => mode !== 'move' || b.slot);
    options(
      location,
      items,
      mode === 'grow'
        ? label
        : mode === 'routes'
          ? (road) => road.name
          : (b) =>
              b.name +
              (!operational(state, b.id) ? ' ruins' : '') +
              (b.tower && !state.levels[b.id] ? ' site' : '')
    );
    if (items.some((b) => String(b.id) === String(id))) location.value = id;
    refresh(true);
  }
  function close() {
    panel.hidden = true;
    panel.classList.remove('large');
    get('expand').setAttribute('aria-pressed', 'false');
    get('expand').setAttribute('aria-label', 'Larger map');
    get('map').setAttribute('aria-expanded', 'false');
    drag = null;
  }
  function open(mode = 'grow', id) {
    actions.dismiss();
    panel.hidden = false;
    get('map').setAttribute('aria-expanded', 'true');
    view = defaults();
    populate(mode, id);
  }
  function zoom(factor) {
    const max = Math.max(4, Math.sqrt(state.land.length) * 3);
    view.zoom = clamp(view.zoom * factor, 1, max);
    if (view.zoom === 1) view = defaults();
    redraw();
  }
  function center() {
    const focus =
      tab === 'move' ? slots.find((s) => s.id === slot.value) : tab === 'routes' ? selected.edge : selected;
    if (!surface || !focus) return;
    const { left, right, top, bottom, scale } = surface;
    if (scale < 3.5 || view.zoom > 1) {
      view.dx = (focus.cx ?? focus.x) - (left + right) / 2;
      view.dz = (focus.cz ?? focus.z) - (top + bottom) / 2;
      view.zoom *= Math.max(1, 4.8 / scale);
      redraw();
    }
  }
  get('map').onclick = () => (active() ? close() : open());
  get('close-map').onclick = close;
  get('expand').onclick = () => {
    const full = panel.classList.toggle('large');
    get('expand').setAttribute('aria-pressed', String(full));
    get('expand').setAttribute('aria-label', full ? 'Compact map' : 'Larger map');
    redraw();
  };
  get('zoom-in').onclick = () => zoom(1.5);
  get('zoom-out').onclick = () => zoom(1 / 1.5);
  get('fit').onclick = () => {
    view = defaults();
    redraw();
  };
  for (const mode of tabs) get(mode).onclick = () => populate(mode, location.value);
  location.onchange = () => {
    refresh(true);
    center();
  };
  slot.onchange = () => {
    refresh(true);
    center();
  };
  get('ride').onclick = () => {
    close();
    if (tab === 'routes') actions.ride(selected.path ? selected.near : selected.far);
    else actions.ride(door(selected));
  };
  get('confirm').onclick = () => {
    close();
    if (tab === 'routes') {
      actions.post(selected.id);
      return;
    }
    if (tab === 'move') {
      actions.visit(selected, { kind: 'move', slot: slot.value });
      return;
    }
    if (!selected.service && state.coins < price(selected, state.levels[selected.id])) {
      actions.funds();
      return;
    }
    actions.visit(selected, tab === 'grow' ? 'clear' : 'manage');
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ...view };
    source = surface;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId || !source) return;
    const dx = e.clientX - drag.x,
      dz = e.clientY - drag.y;
    if (!drag.panned && Math.hypot(dx, dz) < 6) return;
    drag.panned = true;
    const right = (source.right - source.left) / 2,
      down = (source.bottom - source.top) / 2;
    view.dx = clamp(drag.dx - dx / source.scale, -right, right);
    view.dz = clamp(drag.dz - dz / source.scale, -down, down);
    redraw();
  });
  canvas.addEventListener('pointercancel', () => (drag = null));
  canvas.addEventListener('pointerup', (e) => {
    if (drag?.id !== e.pointerId) return;
    const tap = !drag.panned;
    drag = null;
    if (!tap || !surface) return;
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    const hit = surface.hits
      .filter((p) =>
        tab === 'move'
          ? p.kind === 'slot' || (p.kind === 'places' && world(state).byId.get(p.id)?.slot)
          : true
      )
      .map((p) => ({ ...p, d: Math.hypot(x - p.x, y - p.y) }))
      .filter((p) => p.d < p.r)
      .sort((a, b) => (b.kind === 'slot') - (a.kind === 'slot') || a.d - b.d)[0];
    if (!hit) return;
    if (hit.kind === 'slot') {
      slot.value = hit.id;
      refresh(true);
    } else populate(tab === 'move' ? 'move' : hit.kind, hit.id);
  });
  new ResizeObserver(redraw).observe(canvas);
  return {
    open,
    close,
    active,
    update(time) {
      if (time - lastDraw < 0.105 && time >= lastDraw && lastDraw) return;
      lastDraw = time;
      draw(get('mini'), state, defaults());
      if (active()) {
        refresh();
        redraw();
      }
    },
  };
}

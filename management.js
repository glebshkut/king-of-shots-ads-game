import { priceStep } from './progression.js';
import { staffing, teamSlots, interval } from './staffing.js';
import {
  advertise,
  advertisingCost,
  advertisingSeconds,
  buyerPrice,
  demand,
  lineSize,
  patience,
  fairGoal,
  waiting,
} from './market.js';
import { world, improvementLimit, hallNeeded, onsite } from './map.js';
import { income, openRoads } from './campaign.js';
import { companies, enlist, unitCost, upgradeTroops, doctrinePrice, troopLimit, companySize, post, maxUnitHP } from './army.js';
import {
  roles,
  hire,
  assign,
  maxCrew,
  maxTraining,
  workerCapacity,
  trainingPrice,
  hirePrice,
  crewCount,
  capacity,
  upgrades,
  costOf,
  upgrade,
  withdraw,
  withdrawable,
  transit,
  storedHelmets,
  marketLeft,
  resetIn,
  vaultRoom,
  pocketRoom,
  nearestStore,
} from './economy.js';

const get = (id) => document.getElementById(id);
export const icon = (id) => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>';
export const gold = (amount) => '<span class="cost">' + icon('coin') + amount + '</span>';

export function management(state, actions) {
  const box = get('management'),
    list = get('options'),
    roster = get('roster'),
    newRoad = get('new-road');
  let sheet = '',
    lastSheet = '',
    lastMap,
    lastLedger,
    lastTeam;
  const getTarget = (value) => (value === '' ? null : value === '0' || value === '1' ? Number(value) : value);
  const isBank = () => sheet === 'treasury';
  const isMarket = () => sheet === 'market';
  const shopItems = ['exchange', 'line', 'shade', 'warehouse'];
  const auto = () => new Option('Auto · All roads', '');
  const roadOptions = () => [
    auto(),
    ...[...world(state).roads.values()].map((road) => new Option(road.name, String(road.id))),
  ];
  function shortfall(amount) {
    if (amount > capacity(state, 'pocket')) return 'Needs a pocket for ' + amount + ' gold';
    const need = amount - state.coins;
    if (need <= 0) return '';
    if (withdrawable(state) >= need) return 'Withdraw ' + need + ' gold';
    if (state.player.gold) return 'Deliver gold to the chest';
    return 'Need ' + need + ' more gold';
  }
  function button(id, label, amount) {
    const blocked = state.coins < amount;
    const reason = blocked ? shortfall(amount) : '';
    return (
      '<button data-buy="' +
      id +
      '" ' +
      (blocked ? 'disabled title="' + reason + '"' : '') +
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
  function show(id, lane) {
    if (id === 'pocket') id = 'treasury';
    if (id && !onsite(state, id)) {
      actions.visit(id);
      return;
    }
    sheet = id;
    get('staff-controls').hidden = !['army','crew'].includes(sheet);
    box.hidden = !id;
    for (const name of ['crew', 'army', 'market', 'treasury', 'pocket'])
      get(name).setAttribute('aria-expanded', String((name === 'pocket' ? 'treasury' : name) === id));
    if (!sheet) return;
    actions.dismiss();
    lastSheet = '';
    lastLedger = '';
    marketKey = '';
    get('sheet-title').textContent = isMarket()
      ? 'Helmet market'
      : isBank()
        ? 'Treasury'
        : id === 'crew'
          ? 'Village workers'
          : 'Barracks';
    get('assignment').hidden = isBank() || isMarket();
    get('market-panel').hidden = !isMarket();
    get('account').hidden = !isBank();
    box.dataset.panel = sheet;
    roster.replaceChildren();
    box.querySelector('.sheet-body').scrollTop = 0;
    refresh();
    if (lane != null && world(state).roads.has(lane)) newRoad.value = String(lane);
  }
  function renderChoices() {
    const cap = improvementLimit(state.levels);
    const locked = (level) =>
      '<span class="hall-lock">' + icon('castle') + ' Hall ' + hallNeeded(level) + '</span>';
    if (isBank() || isMarket()) {
      list.innerHTML = Object.entries(upgrades)
        .filter(([id]) => isMarket() === shopItems.includes(id))
        .map(([id, spec]) => {
          const rank = state.ranks[id];
          const detail =
            capacity(state, id) + (rank < cap ? ' → ' + spec.capacity(rank + 1) : '') + ' ' + spec.unit;
          return choice(
            id,
            spec.symbol,
            spec.name + ' · ' + rank + '/' + Math.max(cap, rank),
            detail,
            rank >= cap ? locked(rank) : button('raise-' + id, 'Upgrade', costOf(state, id))
          );
        })
        .join('');
    } else if (sheet === 'crew') {
      list.innerHTML = roles
        .map((role) => {
          const count = crewCount(state, role),
            rank = state.training[role];
          const collector = role === 'collector';
          const title = (collector ? 'Collectors' : role === 'miner' ? 'Stone miners' : role === 'courier' ? 'Couriers' : 'Traders') + ' · ' + count + '/' + maxCrew(state);
          const details =
            (collector ? 'Field → store' : role === 'miner' ? 'South quarry → Stone Refinery' : role === 'courier' ? 'Treasury → rider' : 'Store → market → chest') +
            '<br>Lv. ' +
            rank +
            '/' +
            Math.max(cap, rank) +
            (role === 'miner' ? ' · Stone per trip ' : role === 'courier' ? ' · Coins per trip ' : ' · Helmets per trip ') +
            workerCapacity(role, rank);
          const add = count < maxCrew(state) ? button(role, 'Hire', hirePrice(state, role)) : '';
          const train = count
            ? rank < maxTraining(state)
              ? button('train-' + role, 'Train', trainingPrice(state, role))
              : locked(rank)
            : '';
          return choice(role, collector ? 'helmet' : 'coin', title, details, add + train);
        })
        .join('');
    } else {
      list.innerHTML = companies
        .map((kind) => {
          const count = companySize(state, kind.id);
          const owned = teamSlots(state).filter(entry=>entry.kind===kind.id).length;
          const extra = owned > count && owned < troopLimit(state) ? button('extra-'+kind.id,'Add slot',unitCost(state,kind)) : '';
          const detail = kind.targets + ' · ' + maxUnitHP({type:kind.id,tier:state.doctrine}) + ' HP';
          return choice(
            kind.id,
            kind.icon,
            kind.name + ' · ' + count + '/' + troopLimit(state),
            detail,
            (count < troopLimit(state) ? button(kind.id, 'Recruit', unitCost(state, kind)) : '') + extra
          );
        })
        .join('');
    }
    const nodes = Array.from(list.querySelectorAll('button'));
    for (const el of nodes) {
      const title = el.closest('.choice').querySelector('b').textContent;
      el.setAttribute(
        'aria-label',
        el.innerText.split('\n')[0] + ' ' + title + ' for ' + el.querySelector('.cost').textContent + ' gold'
      );
    }
  }
  function renderPosts() {
    if (isBank() || isMarket()) return;
    const team = sheet === 'crew' ? state.workers : state.army;
    if (roster.children.length - 1 > team.length) roster.replaceChildren();
    if (!team.length) return;
    if (!roster.firstChild) {
      const h = document.createElement('h3');
      h.textContent = 'Route assignments';
      roster.append(h);
    }
    team.forEach((u, index) => {
      let row = roster.children[index + 1];
      if (!row) {
        row = document.createElement('div');
        row.className = 'posting';
        const type = u.role
          ? u.role === 'collector'
            ? 'Collector'
            : u.role === 'miner' ? 'Miner' : u.role === 'courier' ? 'Courier' : 'Trader'
          : companies.find((c) => c.id === u.type).name;
        const title = type + ' ' + (index + 1);
        row.innerHTML = '<div><b>' + title + '</b><small></small></div>';
        const picker = document.createElement('select');
        picker.setAttribute('aria-label', 'Route for ' + title);
        picker.dataset.index = index;
        picker.append(...roadOptions());
        picker.value = String(u.assignment ?? '');
        if (!['courier','miner'].includes(u.role)) row.append(picker);
        roster.append(row);
      }
      const name = world(state).roads.get(u.lane)?.name || 'Choosing road';
      const small = row.querySelector('small');
      const cargo = [
        u.gold && u.gold + ' gold',
        u.load && u.load + (u.load === 1 ? ' helmet' : ' helmets'),
      ].filter(Boolean);
      const status = [
        u.role ? (u.task || 'Ready') + ' · '+Math.ceil(u.hp ?? 30)+'/30 HP' : Math.ceil(u.hp) + '/' + maxUnitHP(u) + ' HP',
        ...cargo,
        u.assignment == null ? name : '',
      ]
        .filter(Boolean)
        .join(' · ');
      if (small.textContent !== status) small.textContent = status;
    });
  }
  function refreshMarket() {
    const m = state.market;
    const queue = get('line');
    const cap = lineSize(state);
    const visible = Math.min(cap, 12);
    queue.setAttribute('aria-label', 'Patience of the first ' + visible + ' buyers');
    if (queue.children.length !== visible) {
      queue.replaceChildren(
        ...Array.from({ length: visible }, () => {
          const el = document.createElement('span');
          el.innerHTML = icon('crew') + '<i></i>';
          return el;
        })
      );
    }
    Array.from(queue.children).forEach((node, i) => {
      const p = m.queue[i];
      const percent = p ? Math.max(0, 1 - p.wait / patience(state)) : 0;
      node.className = !p
        ? 'empty'
        : !p.arrived
          ? 'coming'
          : percent < 0.25
            ? 'urgent'
            : percent < 0.55
              ? 'waiting'
              : 'happy';
      node.lastChild.style.transform = 'scaleX(' + percent + ')';
    });
    const cost = buyerPrice(state);
    get('customers').innerHTML = icon('crew') + waiting(state) + '/' + cap + ' waiting';
    get('rate').innerHTML = icon('coin') + cost + ' / helmet';
    const first = m.queue[0];
    const until = first?.arrived ? Math.ceil(patience(state) - first.wait) + 's left' : 'Buyers arriving';
    const room = pocketRoom(state) + vaultRoom(state);
    get('line-status').textContent =
      until +
      ' · ' +
      (room < cost ? 'Storage full' : marketLeft(state) + ' trades left') +
      (resetIn(state) ? ' · Reset ' + resetIn(state) + 's' : '');
    const sale = get('visit-shop');
    sale.textContent = 'Sell helmets' + (state.helmets ? ' · ' + state.helmets + ' carried' : '');
    sale.disabled = !state.helmets || room < cost;
    const loaded = state.helmets > 0;
    get('unload').hidden = get('cargo-help').hidden = !loaded;
    if (loaded) {
      const store = nearestStore(state);
      get('store-helmets').disabled = !store;
      get('store-helmets').textContent = store ? 'Store helmets' : 'Stores full';
      get('cargo-help').textContent =
        state.helmets +
        ' on saddle · ' +
        (store
          ? 'Ride to ' + store.name + ' or leave a pile for collectors.'
          : 'Set them down or upgrade stores in Treasury.');
    }
    const button = get('promote');
    button.innerHTML =
      icon('horn') + (m.ads ? 'Boost ' + Math.ceil(m.ads) + 's' : 'Promote ' + gold(advertisingCost(state)));
    button.disabled = m.ads > 0 || state.coins < advertisingCost(state);
    get('fair-status').textContent =
      (m.fair ? 'Fair · ' + Math.ceil(m.fair) + 's left' : m.streak + '/' + fairGoal + ' to fair') +
      ' · ' +
      m.served +
      ' served · ' +
      m.lost +
      ' left';
    get('ledger').textContent = m.fair
      ? 'Market fair in progress. Visitors arrive 50% faster. Promotions can boost arrivals further.'
      : 'Every two buyers add 1 gold to the price, up to 9. Promote for ' +
        Math.round(50 + 50 / Math.sqrt(1 + (m.promotions || 0))) +
        '% more arrivals over ' +
        advertisingSeconds +
        's. Serve ' +
        fairGoal +
        ' in a row for a fair.';
  }
  let marketKey = '';
  get('auto-hire').onclick = () => {
    if (!['army','crew'].includes(sheet) || !onsite(state,sheet)) return;
    const office=staffing(state,sheet);
    office.enabled=!office.enabled;
    actions.save(); refresh();
  };
  get('troop-tier').onclick = () => {
    if (sheet === 'army' && upgradeTroops(state)) { actions.save(); lastSheet=''; refresh(); }
  };
  get('recruit-speed').onclick = () => {
    if (sheet !== 'army' || !onsite(state,sheet)) return;
    const office=staffing(state,sheet), price=20*office.tier;
    if (office.tier >= Math.min(12,improvementLimit(state.levels)) || state.coins < price) return;
    state.coins-=price; office.tier++; office.wait=Math.min(office.wait,interval(office));
    actions.save(); refresh();
  };
  function refresh() {
    if (!sheet) return;
    if (!onsite(state, sheet)) {
      show('');
      return;
    }
    const map = world(state);
    if (lastMap !== map || !newRoad.children.length) {
      const lane = newRoad.value;
      lastMap = map;
      newRoad.replaceChildren(...roadOptions());
      if (map.roads.has(getTarget(lane))) newRoad.value = lane;
      roster.replaceChildren();
      lastSheet = '';
    }
    const team = sheet === 'army' ? state.army : state.workers;
    if (lastTeam !== team) {
      lastTeam = team;
      roster.replaceChildren();
      lastSheet = '';
    }
    const key = [
      sheet,
      state.levels.hall,
      state.coins,
      state.workers.length,
      state.army.length,
      ...Object.values(state.training),
      ...Object.values(state.ranks),
    ].join('|');
    if (lastSheet !== key) {
      lastSheet = key;
      renderChoices();
    }
    if (isMarket()) {
      const m = state.market;
      const e = [
        key,
        state.drops.length,
        state.player.gold,
        state.helmets,
        storedHelmets(state),
        state.helmets && nearestStore(state)?.id,
        pocketRoom(state) + vaultRoom(state),
        demand(state),
        m.served,
        m.lost,
        Math.ceil(m.ads),
        Math.ceil(m.fair),
        marketLeft(state),
        resetIn(state),
        m.queue.length,
        Math.floor(5 * m.queue[0]?.wait),
        waiting(state),
      ].join('/');
      if (marketKey !== e) {
        marketKey = e;
        refreshMarket();
      }
      return;
    }
    marketKey = '';
    const room = vaultRoom(state);
    const ledger = [
      key,
      state.treasury,
      transit(state),
      state.player.gold,
      marketLeft(state),
      resetIn(state),
      storedHelmets(state),
      buyerPrice(state),
      state.army.filter((u) => u.hp > 0).length,
    ].join('/');
    if (lastLedger !== ledger) {
      lastLedger = ledger;
      let message = '';
      if (isBank()) {
        const amount = withdrawable(state);
        get('bank-label').innerHTML = icon('chest') + ' ' + state.treasury + '/' + capacity(state, 'vault');
        get('pocket-label').innerHTML = icon('coin') + ' ' + state.coins + '/' + capacity(state, 'pocket');
        get('withdraw').textContent = amount
          ? 'Withdraw ' + amount + ' gold'
          : state.coins === capacity(state, 'pocket')
            ? 'Storage full'
            : 'Treasury empty';
        get('withdraw').disabled = !amount;
        get('deliver').hidden = !state.player.gold;
        get('deliver').textContent = 'Deliver ' + state.player.gold + ' gold';
        get('market-status').textContent =
          marketLeft(state) +
          '/' +
          capacity(state, 'exchange') +
          ' trades left' +
          (resetIn(state) ? ' · Resets in ' + resetIn(state) + 's' : '') +
          (room < buyerPrice(state) ? ' · Treasury full' : '') +
          (transit(state) ? ' · ' + transit(state) + ' gold in transit' : '');
        message =
          'Spend from your pocket. Set trading limits in Market. Up to ' +
          income(state) +
          ' gold arrives at dawn.';
      } else {
        if (sheet === 'crew')
          message =
            storedHelmets(state) +
            ' helmets in stores · ' +
            transit(state) +
            ' gold in transit. Train to improve speed and load.';
        else
          message =
            state.army.filter((u) => u.hp > 0).length +
            ' on patrol · ' +
            openRoads(state) +
            ' roads · ' +
            state.casualties +
            ' lost. Survivors heal at dawn.';
        if (
          sheet === 'crew'
            ? roles.some((role) => crewCount(state, role) >= maxCrew(state))
            : companies.some((kind) => companySize(state, kind.id) >= troopLimit(state))
        )
          message += ' Upgrade Town Hall to raise hiring limits.';
        if (list.querySelector('button:disabled')) {
          const larger = Array.from(list.querySelectorAll('button:disabled .cost')).some(
            (e) => Number(e.textContent) > capacity(state, 'pocket')
          );
          message +=
            ' ' +
            (larger
              ? 'Upgrade your pocket in Treasury.'
              : withdrawable(state)
                ? 'Withdraw gold at the treasury.'
                : 'Trade helmets to earn more gold.');
        }
      }
      get('ledger').textContent = message;
    }
    const staffingOpen = sheet === 'army' || sheet === 'crew';
    get('staff-controls').hidden = !staffingOpen;
    if (staffingOpen) {
      const office=staffing(state,sheet);
      get('auto-hire').textContent = office.enabled ? 'Cancel auto-hire' : 'Enable auto-hire';
      get('auto-hire').setAttribute('aria-pressed',String(office.enabled));
      const tier = state.doctrine || 1;
      const training = get('troop-tier');
      training.hidden = sheet !== 'army' || tier >= state.levels.hall+1;
      training.textContent = 'Train all troops to Lv. '+(tier+1)+' · '+doctrinePrice(state)+' coins';
      training.disabled = state.treasury + state.coins < doctrinePrice(state);
      training.title = 'Uses treasury coins first, then pocket coins. Raises health, damage, healing and roster limits.';
      const speed = get('recruit-speed');
      speed.hidden = sheet !== 'army' || office.tier >= Math.min(12,improvementLimit(state.levels));
      speed.textContent = 'Improve barracks · '+20*office.tier+' coins';
      speed.disabled = state.coins < 20*office.tier;
      get('staff-status').textContent = (sheet==='army' ? 'Barracks Lv. '+office.tier+' · '+interval(office)+'s per soldier before auto-replacement. Manual recruitment is immediate. ' : '') +
        (office.enabled ? 'Replacing losses using treasury, then pocket coins.' : 'Auto-hire restores your previous team size.');

    }
    renderPosts();
  }
  for (const id of ['crew', 'army', 'market', 'pocket', 'treasury']) {
    const destination = id === 'pocket' ? 'treasury' : id;
    get(id).title = 'Ride to ' + world(state).byId.get(destination).name;
    get(id).onclick = () => (sheet === destination ? show('') : actions.visit(destination));
  }
  get('dismiss').onclick = () => show('');
  get('withdraw').onclick = () => {
    const n = withdraw(state);
    if (n) {
      actions.paid('+' + n + ' pocket gold', true);
      refresh();
    }
  };
  get('deliver').onclick = () => {
    show('');
    actions.deliver();
  };
  get('store-helmets').onclick = () => {
    show('');
    actions.store();
  };
  get('set-down').onclick = () => {
    show('');
    actions.setDown();
  };
  get('promote').onclick = () => {
    if (advertise(state)) {
      actions.paid('Market promoted');
      marketKey = '';
      refresh();
    }
  };
  get('visit-shop').onclick = () => {
    if (!state.player.gold && pocketRoom(state) + vaultRoom(state) < buyerPrice(state)) {
      return;
    }
    show('');
    actions.visitMarket();
  };
  list.onclick = (e) => {
    const el = e.target.closest('[data-buy]');
    if (!el || el.disabled || !sheet) return;
    const key = el.dataset.buy,
      lane = getTarget(newRoad.value);
    let ok;
    if (isBank() || isMarket()) ok = upgrade(state, key.replace('raise-', ''));
    else if (sheet === 'crew') ok = hire(state, key.replace('train-', ''), key.startsWith('train-'), lane);
    else
      ok = enlist(
        state,
        companies.find((c) => c.id === key.replace('extra-','')),
        lane, false, key.startsWith('extra-')
      );
    if (ok) {
      actions.paid(
        isBank() || isMarket()
          ? 'Capacity increased'
          : key.startsWith('train')
            ? 'Training complete'
            : 'Recruited'
      );
      refresh();
    }
  };
  roster.onchange = (e) => {
    if (!roster.contains(e.target)) return;
    const index = Number(e.target.dataset.index),
      lane = getTarget(e.target.value);
    if (sheet === 'crew') assign(state, state.workers[index], lane);
    else post(state, state.army[index], lane);
    actions.save();
    refresh();
  };
  return { show, active: () => !!sheet, refresh, shortfall };
}

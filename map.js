export function riverX(z) {
  return 11.5 + Math.sin(0.36 * z + 0.4) * 1.15 + Math.cos(z * 0.58) * 0.38;
}

export const crossings = [-5.8, 6.1];
export const lanes = crossings.map((z, i) => {
  const sign = i ? 1 : -1;
  return [
    [23, z + sign * 2],
    [17, z],
    [riverX(z) + 2, z],
    [riverX(z) - 2.5, z],
    [7, sign * 2 + 0.8],
    [5, 0.8],
    [1, 0.8],
    [-2, 0.4],
    [-4, -1],
  ];
});

export const bridgeHalfWidth = 2.17;
export const depot = { x: -1.91, z: 2.07 };
export const districts = [
  {
    id: 'west',
    name: 'West orchard',
    x: -14.2,
    z: 0.26,
    door: [-12.53, 1.32],
    cost: 65,
    houses: [
      [-15.4, -2.02, 0.21],
      [-18.45, -1.85, 0.23],
      [-14.96, 4.08, -0.3],
    ],
    road: [
      [-22, 1.4],
      [-17, 1.4],
      [-13, 1.15],
      [-9, 1.56],
      [-6.1, 0.83],
      [-5.3, -2.4],
    ],
  },
  {
    id: 'grove',
    name: 'South grove',
    x: 2.18,
    z: 10.7,
    door: [1, 8.1],
    cost: 95,
    houses: [
      [-1.36, 11.36, 0.51],
      [4.5, 12.21, -0.49],
      [-1.49, 14.16, 0.12],
    ],
    road: [
      [1.84, 18],
      [1.65, 14],
      [1.42, 10],
      [0.91, 6.5],
      [-1.8, 3.57],
      [-3.1, 0.73],
      [-5.3, -2.4],
    ],
  },
];
export const routes = [...lanes, ...districts.map((d) => d.road)];
export const sites = [
  {
    id: 'hall',
    name: 'Town Hall',
    x: -5.35,
    z: -2.4,
    door: [-3.65, 0.1],
    yaw: 0.53,
    r: 2.18,
    cost: 30,
    max: 5,
    icon: 'castle',
    effect: 'Add a house, restore the keep and raise all tower caps by one.',
  },
  {
    id: 'market',
    name: 'Helmet market',
    x: -5.4,
    z: 4.76,
    door: [-3.54, 5.5],
    yaw: 0.59,
    r: 1.32,
    icon: 'exchange',
    effect: 'Ride here to sell every helmet for 5 gold.',
  },
  {
    id: 'north',
    name: 'North tower',
    x: 5.14,
    z: -3.12,
    door: [4.26, -1.94],
    yaw: 0.35,
    r: 0.84,
    cost: 10,
    tower: true,
    icon: 'tower',
    effect: 'Fires arrows at raiders on the north road.',
  },
  {
    id: 'south',
    name: 'South tower',
    x: 5.22,
    z: 4.87,
    door: [4.12, 3.92],
    yaw: 0.32,
    r: 0.84,
    cost: 10,
    tower: true,
    icon: 'tower',
    effect: 'Fires arrows at raiders on the south road.',
  },
  {
    id: 'range',
    name: 'Archery camp',
    x: 0.36,
    z: -5.88,
    door: [0.55, -4.1],
    yaw: -0.42,
    r: 1.36,
    cost: 20,
    max: 5,
    icon: 'bow',
    effect: 'Recruit an archer and strengthen your own bow.',
  },
  {
    id: 'mill',
    name: 'Windmill',
    x: -10.68,
    z: 4.33,
    door: [-9.07, 4.85],
    yaw: 0.23,
    r: 1.3,
    cost: 15,
    max: 3,
    icon: 'mill',
    effect: 'Earn 10 more gold every dawn.',
  },
  {
    id: 'walls',
    name: 'Gatehouse',
    x: 5.23,
    z: 0.78,
    door: [4.22, 0.8],
    yaw: 0,
    r: 0,
    cost: 20,
    max: 5,
    icon: 'gate',
    effect: 'Block both bridge approaches. Repairs at dawn.',
  },
  {
    id: 'orchard',
    name: 'Orchard tower',
    x: -17.96,
    z: 4.03,
    door: [-17.38, 2.68],
    yaw: 0.22,
    r: 0.88,
    cost: 10,
    tower: true,
    district: 'west',
    icon: 'tower',
    effect: 'Guards the new road through the western orchard.',
  },
  {
    id: 'lookout',
    name: 'Grove tower',
    x: 4.02,
    z: 9.61,
    door: [2.6, 8.95],
    yaw: -0.27,
    r: 0.88,
    cost: 10,
    tower: true,
    district: 'grove',
    icon: 'tower',
    effect: 'Guards the forest road into the south quarter.',
  },
  ...districts.map((d) => ({
    ...d,
    icon: 'axe',
    clearing: true,
    r: 0,
    max: 1,
    effect: 'Clear trees for three homes, +15 gold at dawn and a tower site. Opens a new raider road.',
  })),
];

export const towers = sites.filter((s) => s.tower);
export const visible = (levels, site) =>
  (!site.district || levels[site.district]) && (!site.clearing || !levels[site.id]);
export const limit = (levels, site) => (site.tower ? 3 + levels.hall : site.max);
export function homes(levels) {
  const list = homesteads.slice(0, levels.hall + 1);
  for (const district of districts) if (levels[district.id]) list.push(...district.houses);
  return list;
}

export const homesteads = [
  [-10.6, -1.16, 0.51],
  [-9, -5.62, -0.36],
  [-2.12, 7.75, 0.71],
  [-12.64, -5.9, 0.25],
  [-6.82, -8.18, -0.26],
  [-7.14, 8.92, -0.5],
];

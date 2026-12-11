// Rift Outpost — the labyrinth beyond the first crypt. Pure data, no rendering.
// It is built once from a fixed seed, so every player (and later every multiplayer
// client) gets exactly the same maze, and it can be checked in Node tests.
//
// Three zones, crossed in this order. Each is a maze of 2 m corridors around a few
// hand-drawn rooms, and is joined to the next by a single gate:
//   vaults     flooded: wading, a deep cistern, a sunken tunnel to a hidden shrine
//   ossuary    dry and lined with bones: crypts and the bone hall
//   galleries  near the surface: sinkholes open to the sky, windows in the cliff, the rift
//
// The map characters are explained in map.js.

export const WIDTH = 69, DEPTH = 55;
const SEED = 20261208;
const LOOPS = 0.09;        // share of maze walls knocked through, so there is more than one way round
const TORCH_GAP = 7.5;     // cells between torches: long dark stretches in between
const HUSK_GAP = 9;

export const ZONES = [
  { id: 'vaults', name: 'The Drowned Vaults', x0: 1, z0: 25, x1: 23, z1: 53, entry: [15, 25], husks: 1 },
  { id: 'ossuary', name: 'The Ossuary', x0: 25, z0: 29, x1: 67, z1: 53, entry: [25, 51], husks: 4 },
  { id: 'galleries', name: 'The Galleries', x0: 25, z0: 1, x1: 67, z1: 27, entry: [65, 27], husks: 3 },
];
// single cells that join the first crypt to the vaults, and each zone to the next
const GATES = [[15, 23], [15, 24], [24, 51], [65, 28]];
const CHECKPOINTS = [[15, 25], [25, 51], [35, 41], [65, 27], [51, 13]];

// Rooms: top-left cell, rows of map characters, and doors (cells in the wall around the room).
const ROOMS = [
  // --- vaults
  { name: 'sinkhole', x: 15, z: 29, doors: [[17, 28], [19, 34], [14, 31]], rows: [
    'oqqqqqo',
    'qqqqqqq',
    'qqqoqqq',
    'qqqqqqq',
    'oqqqqqo'] },
  { name: 'cistern', x: 5, z: 37, doors: [[7, 36], [4, 39], [12, 41]], rows: [
    'mmmmmmm',
    'mWWWWWm',
    'mWWWWWm',
    'mWWWWWm',
    'mWWWWWm',
    'mWWWWWm',
    'mWWWWWm'] },
  // no doors: the only way in is the sunken tunnel from the cistern
  { name: 'shrine', x: 5, z: 45, doors: [], rows: [
    '##u####',
    '##u####',
    'WWWWWWW',
    'mmmmmmm',
    'wwwwwww',
    'ooooooo',
    'ooooooo'] },
  // --- ossuary
  { name: 'bone hall', x: 37, z: 37, doors: [[36, 41], [48, 39], [41, 36], [45, 46]], rows: [
    ':::::::::::',
    ':%:::%:::%:',
    ':::::::::::',
    ':::c:::c:::',
    '::E:::::E::',
    ':::c:::c:::',
    ':::::::::::',
    ':%:::%:::%:',
    ':::::::::::'] },
  { name: 'crypt', x: 27, z: 31, doors: [[26, 33], [32, 33]], rows: ['.....', '.c.c.', '..E..', '.c.c.', '.....'] },
  { name: 'crypt', x: 57, z: 45, doors: [[59, 44], [56, 47]], rows: ['.....', '.c.c.', '..E..', '.c.c.', '.....'] },
  { name: 'crypt', x: 53, z: 31, doors: [[55, 36], [58, 33]], rows: ['.....', '.c.c.', '..E..', '.c.c.', '.....'] },
  // --- galleries
  { name: 'lookout', x: 67, z: 3, doors: [[66, 3], [66, 13], [66, 25], [67, 2], [67, 26]], rows: Array(23).fill('.') },
  { name: 'fallen dome', x: 41, z: 9, doors: [[40, 11], [50, 13], [45, 16], [43, 8]], rows: [
    '..ooooo..',
    '.ooooooo.',
    'oooqqqooo',
    'oEoqqqooo',
    'oooqqqoEo',
    '.ooooooo.',
    '..ooooo..'] },
  { name: 'well', x: 29, z: 19, doors: [[32, 19], [29, 22]], rows: ['oqo', 'qqq', 'oqo'] },
  { name: 'rift chamber', x: 25, z: 1, doors: [[29, 8]], rows: [
    ',,,,,,,',
    ',,,,,,,',
    ',,E,,,,',
    ',,,X,,,',
    ',,,,E,,',
    ',,,,,,,',
    ',,,,,,,'] },
];
const SUMP = [7, 44];                                    // the sunken tunnel's mouth in the cistern wall
// windows: open alcoves on the edge of the map, closed by iron bars
const WINDOWS = [[68, 5], [68, 9], [68, 13], [68, 17], [68, 21], [37, 0], [45, 0], [53, 0], [61, 0]];

const FIRE = 0xffac64, GHOST = 0xb060ff, MOON = 0x8fb4ff;
const FIXED_LIGHTS = [
  { type: 'torch', cell: [25, 3], side: 'w', color: GHOST, intensity: 26 },
  { type: 'torch', cell: [31, 5], side: 'e', color: GHOST, intensity: 26 },
  { type: 'torch', cell: [41, 38], side: 'e', color: FIRE, intensity: 30 },   // on the pillars of the bone hall
  { type: 'torch', cell: [41, 44], side: 'e', color: FIRE, intensity: 30 },
  { type: 'torch', cell: [47, 38], side: 'w', color: FIRE, intensity: 30 },
  { type: 'torch', cell: [47, 44], side: 'w', color: FIRE, intensity: 30 },
  { type: 'glow', cell: [7, 45], y: -1.7, color: 0x40e0c0, intensity: 9, range: 9 },   // something shines in the sunken tunnel
];
// moonlight falling into the rooms that are open to the sky: [cellX, cellZ (centre, may be fractional), intensity, range]
const MOONLIGHT = [[18, 31, 34, 17], [8, 50.5, 26, 13], [45, 12, 40, 20], [30, 20, 16, 10]];

const RELICS = [
  { cell: [18, 31], text: 'Field note: the vaults were dry when we arrived. The water came the week the rift opened.' },
  { cell: [8, 40], y: -2.3, text: 'Field note: something lies at the bottom of the cistern. Bring a full breath.' },
  { cell: [8, 51], text: 'Field note: the sunken shrine is older than the bones. Whoever built it wanted the moon to see it.' },
  { cell: [42, 41], text: 'Field note: sixty thousand dead in this hall alone. They were carried down here. None of them walked.' },
  { cell: [61, 49], text: 'Field note: the Husks will not cross deep water. Remember that.' },
  { cell: [45, 12], text: 'Field note: the dome fell in long ago. Rain has been filling the font ever since.' },
  { cell: [30, 20], text: 'Field note: we lowered a lamp into the well. It did not come back up.' },
  { cell: [68, 13], text: 'Field note: from the lookout you can see the whole valley. The outpost lights are all out.' },
];
const DEAD_END_NOTES = [
  'Field note: dead end. We marked the wall and turned back. The marks were gone the next day.',
  'Field note: the corridors are not where the old survey drew them.',
  'Field note: if you are reading these in order, you are closer to the rift than we ever got.',
];

function mulberry32(a) {
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(list, rnd) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
const key = (x, z) => x + ',' + z;
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SOLID = '#%';
const SIDE_OF = { '1,0': 'e', '-1,0': 'w', '0,1': 's', '0,-1': 'n' };

/** Returns { rows, lights, relics } for the whole map: the first crypt (`intro`) with the labyrinth around it. */
export function buildLabyrinth(intro) {
  const rnd = mulberry32(SEED);
  const g = Array.from({ length: DEPTH }, () => Array(WIDTH).fill('#'));
  const get = (x, z) => (g[z] && g[z][x]) || '#';
  const set = (x, z, ch) => { g[z][x] = ch; };
  const open = (x, z) => !SOLID.includes(get(x, z));

  // the first crypt keeps its place in the top-left corner; its rift moves to the far end
  intro.forEach((row, z) => [...row].forEach((ch, x) => set(x, z, ch === 'X' ? ',' : ch)));

  const reserved = new Set();
  for (const r of ROOMS) r.rows.forEach((row, j) => [...row].forEach((_, i) => reserved.add(key(r.x + i, r.z + j))));

  // --- a maze in each zone: corridors on odd cells, walls on even ones
  const nodes = [];
  for (const zone of ZONES) {
    const inZone = (x, z) => x >= zone.x0 && x <= zone.x1 && z >= zone.z0 && z <= zone.z1 && !reserved.has(key(x, z));
    const seen = new Set([key(...zone.entry)]), stack = [zone.entry];
    set(...zone.entry, '.');
    while (stack.length) {
      const [x, z] = stack[stack.length - 1];
      const next = shuffle([[2, 0], [-2, 0], [0, 2], [0, -2]], rnd)
        .find(([dx, dz]) => inZone(x + dx, z + dz) && !seen.has(key(x + dx, z + dz)));
      if (!next) { stack.pop(); continue; }
      const [dx, dz] = next;
      set(x + dx / 2, z + dz / 2, '.'); set(x + dx, z + dz, '.');
      seen.add(key(x + dx, z + dz)); stack.push([x + dx, z + dz]);
    }
    for (let z = zone.z0; z <= zone.z1; z += 2) for (let x = zone.x0; x <= zone.x1; x += 2) {
      if (!inZone(x, z)) continue;
      if (!seen.has(key(x, z))) throw new Error(`maze cell ${x},${z} in ${zone.id} is cut off`);
      nodes.push({ x, z, zone });
    }
    for (let z = zone.z0; z <= zone.z1; z++) for (let x = zone.x0; x <= zone.x1; x++) {
      if (get(x, z) !== '#') continue;
      const across = x % 2 === 0 && z % 2 === 1 && inZone(x - 1, z) && inZone(x + 1, z);
      const along = x % 2 === 1 && z % 2 === 0 && inZone(x, z - 1) && inZone(x, z + 1);
      if ((across || along) && rnd() < LOOPS) set(x, z, '.');
    }
  }

  // --- rooms, doors and gates
  for (const r of ROOMS) {
    r.rows.forEach((row, j) => [...row].forEach((ch, i) => set(r.x + i, r.z + j, ch)));
    for (const [x, z] of r.doors) {
      if (!NEAR.some(([dx, dz]) => get(x + dx, z + dz) === '.' && !reserved.has(key(x + dx, z + dz)))) {
        throw new Error(`door ${x},${z} of the ${r.name} does not reach a corridor`);
      }
      set(x, z, '.');
    }
  }
  for (const [x, z] of GATES) set(x, z, '.');
  set(...SUMP, 'u');
  for (const [x, z] of WINDOWS) set(x, z, 'B');

  // --- flood the vaults: waist-deep around the cistern, ankle-deep across the lower half
  const vaults = ZONES[0];
  const level = (x, z) => { const d = Math.hypot(x - 8, z - 40); return d < 7.5 ? 2 : (z >= 33 || d < 12) ? 1 : 0; };
  for (let z = vaults.z0; z <= vaults.z1; z++) for (let x = vaults.x0; x <= vaults.x1; x++) {
    if (get(x, z) === '.' && !reserved.has(key(x, z))) set(x, z, '.wm'[level(x, z)]);
  }
  // waist-deep water never borders dry floor: the step out would be too high to climb
  for (let pass = 0; pass < 2; pass++) for (let z = vaults.z0; z <= vaults.z1; z++) for (let x = vaults.x0; x <= vaults.x1; x++) {
    if (get(x, z) === 'm' && !reserved.has(key(x, z)) && NEAR.some(([dx, dz]) => '.ok'.includes(get(x + dx, z + dz)))) set(x, z, 'w');
  }

  for (const [x, z] of CHECKPOINTS) set(x, z, 'k');

  // --- Husks wandering the corridors, kept apart and away from the checkpoints
  const husks = [];
  const far = (list, x, z, gap) => list.every(([px, pz]) => Math.hypot(px - x, pz - z) >= gap);
  for (const zone of ZONES) {
    let left = zone.husks;
    for (const n of shuffle(nodes.filter(n => n.zone === zone), rnd)) {
      if (!left) break;
      if (get(n.x, n.z) !== '.' || !far(husks, n.x, n.z, HUSK_GAP) || !far(CHECKPOINTS, n.x, n.z, 6)) continue;
      set(n.x, n.z, 'E'); husks.push([n.x, n.z]); left--;
    }
  }

  // --- low arches: a few dry corridor cells you have to duck under (Husks cannot follow)
  for (const zone of ZONES.slice(1)) {
    for (let z = zone.z0; z <= zone.z1; z++) for (let x = zone.x0; x <= zone.x1; x++) {
      if ((x + z) % 2 === 0 || get(x, z) !== '.' || reserved.has(key(x, z))) continue;
      const [dx, dz] = x % 2 === 0 ? [1, 0] : [0, 1];
      const straight = get(x - dx, z - dz) === '.' && get(x + dx, z + dz) === '.' && !open(x - dz, z - dx) && !open(x + dz, z + dx);
      if (straight && rnd() < 0.05) set(x, z, 'v');
    }
  }

  // --- distance from the start of the labyrinth to every cell, to find the deepest dead ends
  const dist = new Map([[key(15, 24), 0]]);
  for (const queue = [[15, 24]]; queue.length;) {
    const [x, z] = queue.shift();
    for (const [dx, dz] of NEAR) {
      const k = key(x + dx, z + dz);
      if (z + dz < 24 && x + dx < 24) continue;            // not back up into the first crypt
      if (!dist.has(k) && open(x + dx, z + dz)) { dist.set(k, dist.get(key(x, z)) + 1); queue.push([x + dx, z + dz]); }
    }
  }
  const relics = RELICS.map(r => ({ ...r }));
  ZONES.forEach((zone, i) => {
    const ends = nodes.filter(n => n.zone === zone && '.wm'.includes(get(n.x, n.z)) &&
      NEAR.filter(([dx, dz]) => open(n.x + dx, n.z + dz)).length === 1);
    ends.sort((a, b) => dist.get(key(b.x, b.z)) - dist.get(key(a.x, a.z)));
    if (ends[0]) relics.push({ cell: [ends[0].x, ends[0].z], text: DEAD_END_NOTES[i] });
  });

  // --- lights: torches far apart, moonlight in the open rooms and at the windows
  const lights = FIXED_LIGHTS.map(l => ({ ...l }));
  const torches = lights.filter(l => l.type === 'torch').map(l => l.cell);
  const spots = [];
  for (let z = 0; z < DEPTH; z++) for (let x = 0; x < WIDTH; x++) {
    if ((x < 24 && z < 24) || !'.wm:k'.includes(get(x, z))) continue;
    const wall = NEAR.find(([dx, dz]) => SOLID.includes(get(x + dx, z + dz)) && z + dz >= 0 && z + dz < DEPTH && x + dx >= 0 && x + dx < WIDTH);
    if (wall) spots.push([x, z, SIDE_OF[wall.join(',')]]);
  }
  for (const [x, z, side] of shuffle(spots, rnd)) {
    if (!far(torches, x, z, TORCH_GAP) || !far(MOONLIGHT, x, z, 5)) continue;
    torches.push([x, z]);
    lights.push({ type: 'torch', cell: [x, z], side, color: FIRE, intensity: 20 + Math.floor(rnd() * 7) });
  }
  for (const [x, z, intensity, range] of MOONLIGHT) lights.push({ type: 'moon', cell: [x, z], y: 5, color: MOON, intensity, range });
  for (const [x, z] of WINDOWS) lights.push({ type: 'moon', cell: [x, z], y: 1.9, color: MOON, intensity: 9, range: 8 });

  // --- bones: a few stretches of wall everywhere, most of them in the ossuary
  const ossuary = ZONES[1];
  for (let z = 0; z < DEPTH; z++) for (let x = 0; x < WIDTH; x++) {
    if (get(x, z) !== '#') continue;
    const inIntro = x < 24 && z < 24;
    const inOssuary = x >= ossuary.x0 - 1 && x <= ossuary.x1 + 1 && z >= ossuary.z0 - 1 && z <= ossuary.z1 + 1;
    if (inIntro ? (x * 5 + z * 3) % 11 < 3 : rnd() < (inOssuary ? 0.42 : 0.08)) set(x, z, '%');
  }

  return { rows: g.map(row => row.join('')), lights, relics };
}

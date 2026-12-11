// Rift Outpost — the map. Pure data + parsing, no rendering, so it can be
// tested in Node and shared by host and clients later.
//
// One character per 2 m cell:
//   #  wall          %  wall stacked with bones
//   .  floor (ceiling 4 m)      ,  tall room, cracked floor (7 m)      :  tall hall (7 m)
//   v  crawl tunnel (ceiling 1.2 m: crouch to pass)   c  floor with a crate (cover)
//   1-4 stairs (0.4 m per step)                       P  stone causeway at 1.6 m over the pit
//   ~  burning pit (deadly)                           S  start       X  rift (exit)
//   E  creature spawn        K  checkpoint on the causeway       k  checkpoint on the floor
//   w  ankle-deep water      m  waist-deep water      W  deep water (swim)
//   u  sunken tunnel: under water from floor to ceiling (dive)
//   o  floor open to the sky                          q  shallow water open to the sky
//   B  window alcove on the edge of the map, barred on the outside
import { buildLabyrinth, ZONES } from './labyrinth.js';

export const CELL = 2;
export { ZONES };

// The first crypt: a short tutorial. The labyrinth is generated around it (see labyrinth.js),
// and the rift marked X here is moved to the labyrinth's far end.
export const INTRO = [
  '########################',
  '#......#################',
  '#.S....#################',
  '#......vvvvvvv.c....####',
  '#......#######..c.c.####',
  '#......#######.c....####',
  '##############..E.E.####',
  '################1#######',
  '################2#######',
  '################3#######',
  '##########~~~~~~K~~~~###',
  '##########~~~~~~P~~~~###',
  '##########~~~~~~~~~~~###',
  '##########~~~~~~P~~~~###',
  '##########~~~~~~P~~~~###',
  '################4#######',
  '################3#######',
  '################2#######',
  '################1#######',
  '############,,,,,,,,####',
  '############,E,,,,,,####',
  '############,,,X,,,E####',
  '############,,,,,,,,####',
  '########################',
];

const LABYRINTH = buildLabyrinth(INTRO);
export const MAP = LABYRINTH.rows;

// Light sources, each in an open cell [x, z]:
//   torch    hangs on the wall on the given side of the cell (n/s/e/w; that neighbour must be a wall)
//   candles  stand on the floor against that side of the cell
//   glow     no fixture: light from below (the burning pit, the sunken tunnel)
//   moon     no fixture: moonlight in a room open to the sky, or at a window
// Only the few nearest are lit at any moment (see main.js), so there can be many.
const FIRE = 0xffac64;
export const LIGHTS = [
  { type: 'torch', cell: [3, 1], side: 'n', color: FIRE, intensity: 24 },
  { type: 'torch', cell: [3, 5], side: 's', color: FIRE, intensity: 24 },
  { type: 'candles', cell: [10, 3], side: 's', color: FIRE, intensity: 5 },
  { type: 'torch', cell: [16, 3], side: 'n', color: FIRE, intensity: 26 },
  { type: 'torch', cell: [14, 5], side: 'w', color: FIRE, intensity: 22 },
  { type: 'torch', cell: [16, 8], side: 'w', color: FIRE, intensity: 16 },
  { type: 'glow', cell: [13, 12], color: 0xff5a20, intensity: 55 },
  { type: 'glow', cell: [18, 12], color: 0xff5a20, intensity: 55 },
  { type: 'torch', cell: [16, 17], side: 'e', color: FIRE, intensity: 16 },
  { type: 'torch', cell: [12, 20], side: 'w', color: FIRE, intensity: 24 },
  { type: 'torch', cell: [19, 20], side: 'e', color: FIRE, intensity: 24 },
  ...LABYRINTH.lights,
];

// Things to find: { cell: [x, z], y (optional, metres), text }
export const RELICS = LABYRINTH.relics;

// Tutorial prompts: shown while the player is inside the cell rectangle [x0, z0, x1, z1]
export const HINTS = [
  { area: [1, 1, 6, 5], text: 'WASD to move · mouse to look · Shift to sprint. Head for the low tunnel to the east.',
    touch: 'Left thumb to move, right thumb to look. Push far forward to sprint. Head for the low tunnel to the east.' },
  { area: [7, 3, 13, 3], text: 'Too low to stand: hold C or Ctrl to crouch.', touch: 'Too low to stand: tap CROUCH.' },
  { area: [14, 3, 19, 6], text: 'Crouch behind crates for cover. Hold Q / E to lean out and peek. Click to shoot.',
    touch: 'Crouch behind crates for cover. Hold ◀ or ▶ to lean out and peek. Tap FIRE to shoot.' },
  { area: [16, 7, 16, 11], text: 'The causeway has a gap. Run and press Space to jump it.',
    touch: 'The causeway has a gap. Run and tap JUMP near the edge.' },
  { area: [16, 13, 16, 18], text: 'Something is waiting in the crypt below.' },
  { area: [12, 19, 19, 22], text: 'The labyrinth begins through the south door. Press M to see the map of what you have explored.',
    touch: 'The labyrinth begins through the south door. Tap MAP to see what you have explored.' },
  { area: [25, 1, 31, 7], text: 'Reach the rift to seal it.' },
];

export const WATER_LEVEL = -0.1;   // every flooded cell fills to this height
const DEEP = -3;
const KINDS = {
  '#': { solid: true },
  '%': { solid: true, bones: true },
  '.': { floor: 0, ceil: 4, mat: 'floor' },
  ',': { floor: 0, ceil: 7, mat: 'floor2' },
  ':': { floor: 0, ceil: 7, mat: 'floor' },
  'v': { floor: 0, ceil: 1.2, mat: 'vent', ceilMat: 'vent' },
  'c': { floor: 0, ceil: 4, mat: 'floor', crate: true },
  '1': { floor: 0.4, ceil: 4.4, mat: 'stair' },
  '2': { floor: 0.8, ceil: 4.8, mat: 'stair' },
  '3': { floor: 1.2, ceil: 5.2, mat: 'stair' },
  '4': { floor: 1.6, ceil: 5.6, mat: 'stair' },
  'P': { floor: 1.6, ceil: 7, mat: 'walkway' },
  'K': { floor: 1.6, ceil: 7, mat: 'walkway', checkpoint: true },
  'k': { floor: 0, ceil: 4, mat: 'floor', checkpoint: true },
  '~': { floor: -1.2, ceil: 7, mat: 'lava', deadly: true },
  'S': { floor: 0, ceil: 4, mat: 'floor', start: true },
  'X': { floor: 0, ceil: 7, mat: 'rift', exit: true },
  'E': { floor: 0, ceil: 4, mat: 'floor', enemy: true },
  'w': { floor: -0.4, ceil: 4, mat: 'floor', water: WATER_LEVEL },
  'm': { floor: -0.8, ceil: 4, mat: 'floor', water: WATER_LEVEL },
  'W': { floor: DEEP, ceil: 6, mat: 'floor', water: WATER_LEVEL },
  'u': { floor: DEEP, ceil: -0.7, mat: 'floor', ceilMat: 'wet', water: WATER_LEVEL },
  'o': { floor: 0, ceil: 99, mat: 'vent', sky: true },
  'q': { floor: -0.4, ceil: 99, mat: 'vent', sky: true, water: WATER_LEVEL },
  'B': { floor: 0, ceil: 4, mat: 'floor', window: true },
};
// a crate or a creature stands on whatever floor is to its left (so tall rooms stay tall)
const PLAIN = '.,:owq';
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const CRATE = 1.25;      // crate size: taller than a crouching player's eyes
export const WALL_TOP = 8;
export const BOTTOM = -5;       // how far down walls and floors reach
export const DEATH_Y = -0.6;    // falling this low into the pit is fatal
const WINDOW_WALL = 0.3;        // thickness of the barred wall that closes a window alcove

export function parseMap(rows = MAP) {
  const depth = rows.length, width = rows[0].length;
  const cells = [];
  const out = { width, depth, cells, enemies: [], checkpoints: [], start: null, exit: null };
  rows.forEach((row, z) => {
    if (row.length !== width) throw new Error(`row ${z} has length ${row.length}, expected ${width}`);
    cells.push([...row].map((ch, x) => {
      const k = KINDS[ch];
      if (!k) throw new Error(`unknown map character "${ch}" at ${x},${z}`);
      const c = Object.assign({ ch, x, z }, k);
      if ((k.enemy || k.crate) && PLAIN.includes(row[x - 1])) {
        const { floor, ceil, mat, sky, water } = KINDS[row[x - 1]];
        Object.assign(c, { floor, ceil, mat, sky, water });
      }
      const centre = { x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, y: c.floor || 0 };
      if (k.start) out.start = centre;
      if (k.exit) out.exit = centre;
      if (k.enemy) out.enemies.push(centre);
      if (k.checkpoint || k.start) out.checkpoints.push(centre);
      return c;
    }));
  });
  if (!out.start) throw new Error('map has no start');
  for (const row of cells) for (const c of row) {
    const next = NEAR.map(([dx, dz]) => [dx, dz, cells[c.z + dz] && cells[c.z + dz][c.x + dx]]);
    if (c.solid) c.wet = next.some(([, , n]) => n && n.water !== undefined);   // walls beside water are damp and mossy
    if (c.window) {
      const outside = next.find(([, , n]) => !n);
      if (!outside) throw new Error(`window at ${c.x},${c.z} is not on the edge of the map`);
      c.out = [outside[0], outside[1]];
    }
  }
  return out;
}

export const cellAt = (map, wx, wz) => {
  const x = Math.floor(wx / CELL), z = Math.floor(wz / CELL);
  return map.cells[z] && map.cells[z][x] ? map.cells[z][x] : null;
};

/**
 * Boxes for the whole map: { min: [x,y,z], max: [x,y,z], mat, kind }.
 * All of them are solid except kind 'water', which only marks a flooded volume.
 */
export function buildBoxes(map) {
  const boxes = [];
  const solidAt = (x, z) => !map.cells[z] || !map.cells[z][x] || map.cells[z][x].solid;
  for (const row of map.cells) for (const c of row) {
    const x0 = c.x * CELL, z0 = c.z * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    if (c.solid) {
      // only walls that touch open space matter
      const nearOpen = NEAR.some(([dx, dz]) => !solidAt(c.x + dx, c.z + dz));
      if (nearOpen) boxes.push({ min: [x0, BOTTOM, z0], max: [x1, WALL_TOP, z1], mat: c.bones ? 'bones' : c.wet ? 'wet' : 'wall', kind: 'wall' });
      continue;
    }
    boxes.push({ min: [x0, BOTTOM, z0], max: [x1, c.floor, z1], mat: c.mat, kind: c.deadly ? 'lava' : 'floor' });
    // the rock above a ceiling is solid all the way up, so shafts to the sky have proper sides
    if (!c.sky) boxes.push({ min: [x0, c.ceil, z0], max: [x1, Math.max(WALL_TOP, c.ceil + 0.4), z1], mat: c.ceilMat || 'ceil', kind: 'ceil' });
    if (c.water !== undefined) {
      boxes.push({ min: [x0, c.floor, z0], max: [x1, Math.min(c.water, c.ceil), z1], mat: 'water', kind: 'water', surface: c.water });
    }
    if (c.crate) {
      const s = CRATE / 2, cx = x0 + CELL / 2, cz = z0 + CELL / 2;
      boxes.push({ min: [cx - s, c.floor, cz - s], max: [cx + s, c.floor + CRATE, cz + s], mat: 'crate', kind: 'crate' });
    }
    if (c.window) {
      // the barred wall on the outer edge: you can look through it but not walk or shoot through
      const [dx, dz] = c.out, t = WINDOW_WALL;
      boxes.push({
        min: [dx > 0 ? x1 - t : x0, BOTTOM, dz > 0 ? z1 - t : z0],
        max: [dx < 0 ? x0 + t : x1, WALL_TOP, dz < 0 ? z0 + t : z1], mat: 'wall', kind: 'window',
      });
    }
  }
  return boxes;
}

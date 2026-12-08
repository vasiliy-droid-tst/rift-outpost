// Rift Outpost — intro map. Pure data + parsing, no rendering, so it can be
// tested in Node and shared by host and clients later.
//
// One character per 2 m cell:
//   #  wall               .  floor (ceiling 4 m)      ,  floor, tall room (ceiling 7 m)
//   v  crawl vent (ceiling 1.2 m: crouch to pass)     c  floor with a crate (cover)
//   1-4 stairs (0.4 m per step)                       P  walkway at 1.6 m over the pit
//   ~  burning pit (deadly)                           S  start       X  rift (exit)
//   E  creature spawn        K  checkpoint (respawn point)
export const CELL = 2;

export const MAP = [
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

// Emergency lights: [cellX, cellZ, colour, intensity]
export const LIGHTS = [
  [3, 2, 0xff5a3c, 30], [10, 3, 0xff3020, 12], [16, 4, 0xff6a3a, 34],
  [16, 8, 0xffa060, 18], [13, 12, 0xff5a20, 40], [18, 12, 0xff5a20, 40],
  [16, 17, 0xff8050, 16], [15, 20, 0xc040ff, 40],
];

// Tutorial prompts: shown while the player is inside the cell rectangle [x0, z0, x1, z1]
export const HINTS = [
  { area: [1, 1, 6, 5], text: 'WASD to move · mouse to look · Shift to sprint. Head for the vent to the east.',
    touch: 'Left thumb to move, right thumb to look. Push far forward to sprint. Head for the vent to the east.' },
  { area: [7, 3, 13, 3], text: 'Too low to stand: hold C or Ctrl to crouch.', touch: 'Too low to stand: tap CROUCH.' },
  { area: [14, 3, 19, 6], text: 'Crouch behind crates for cover. Hold Q / E to lean out and peek. Click to shoot.',
    touch: 'Crouch behind crates for cover. Hold ◀ or ▶ to lean out and peek. Tap FIRE to shoot.' },
  { area: [16, 7, 16, 11], text: 'The walkway has a gap. Run and press Space to jump it.',
    touch: 'The walkway has a gap. Run and tap JUMP near the edge.' },
  { area: [16, 13, 16, 18], text: 'Something is waiting below. The rift is close.' },
  { area: [12, 19, 19, 22], text: 'Reach the rift to seal it.' },
];

const KINDS = {
  '#': { solid: true },
  '.': { floor: 0, ceil: 4, mat: 'floor' },
  ',': { floor: 0, ceil: 7, mat: 'floor2' },
  'v': { floor: 0, ceil: 1.2, mat: 'vent', ceilMat: 'vent' },
  'c': { floor: 0, ceil: 4, mat: 'floor', crate: true },
  '1': { floor: 0.4, ceil: 4.4, mat: 'stair' },
  '2': { floor: 0.8, ceil: 4.8, mat: 'stair' },
  '3': { floor: 1.2, ceil: 5.2, mat: 'stair' },
  '4': { floor: 1.6, ceil: 5.6, mat: 'stair' },
  'P': { floor: 1.6, ceil: 7, mat: 'walkway' },
  'K': { floor: 1.6, ceil: 7, mat: 'walkway', checkpoint: true },
  '~': { floor: -1.2, ceil: 7, mat: 'lava', deadly: true },
  'S': { floor: 0, ceil: 4, mat: 'floor', start: true },
  'X': { floor: 0, ceil: 7, mat: 'rift', exit: true },
  'E': { floor: 0, ceil: 4, mat: 'floor', enemy: true },
};
// enemies in tall rooms keep the tall ceiling
const TALL_ROWS = new Set([19, 20, 21, 22]);

export const CRATE = 1.25;   // crate size: taller than a crouching player's eyes
export const WALL_TOP = 8;
export const DEATH_Y = -0.6; // falling this low into the pit is fatal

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
      if (k.enemy && TALL_ROWS.has(z)) c.ceil = 7, c.mat = 'floor2';
      const centre = { x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, y: c.floor || 0 };
      if (k.start) out.start = centre;
      if (k.exit) out.exit = centre;
      if (k.enemy) out.enemies.push(centre);
      if (k.checkpoint || k.start) out.checkpoints.push(centre);
      return c;
    }));
  });
  if (!out.start) throw new Error('map has no start');
  return out;
}

export const cellAt = (map, wx, wz) => {
  const x = Math.floor(wx / CELL), z = Math.floor(wz / CELL);
  return map.cells[z] && map.cells[z][x] ? map.cells[z][x] : null;
};

/** Collision boxes for the whole map: {min:[x,y,z], max:[x,y,z], mat, kind} */
export function buildBoxes(map) {
  const boxes = [];
  const solidAt = (x, z) => !map.cells[z] || !map.cells[z][x] || map.cells[z][x].solid;
  for (const row of map.cells) for (const c of row) {
    const x0 = c.x * CELL, z0 = c.z * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
    if (c.solid) {
      // only walls that touch open space matter
      const nearOpen = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !solidAt(c.x + dx, c.z + dz));
      if (nearOpen) boxes.push({ min: [x0, -3, z0], max: [x1, WALL_TOP, z1], mat: 'wall', kind: 'wall' });
      continue;
    }
    boxes.push({ min: [x0, -3, z0], max: [x1, c.floor, z1], mat: c.mat, kind: c.deadly ? 'lava' : 'floor' });
    boxes.push({ min: [x0, c.ceil, z0], max: [x1, c.ceil + 0.4, z1], mat: c.ceilMat || 'ceil', kind: 'ceil' });
    // walls only reach the top of tall rooms; fill the gap above lower ceilings next to tall ones
    if (c.crate) {
      const s = CRATE / 2, cx = x0 + CELL / 2, cz = z0 + CELL / 2;
      boxes.push({ min: [cx - s, c.floor, cz - s], max: [cx + s, c.floor + CRATE, cz + s], mat: 'crate', kind: 'crate' });
    }
  }
  return boxes;
}

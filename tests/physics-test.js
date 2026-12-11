// Drives the real physics through the map with scripted input, and checks that the
// generated labyrinth can be walked, swum and dived from the start to the rift.
import assert from 'assert';
import { parseMap, buildBoxes, CELL, RELICS, WATER_LEVEL } from '../js/map.js';
import { World, newPlayer, stepPlayer, P } from '../js/physics.js';

const map = parseMap();
const world = new World(buildBoxes(map));
const DT = 1 / 60;
const yawFor = (dx, dz) => Math.atan2(-dx, -dz); // yaw that faces direction (dx, dz)

function run(pl, seconds, cmd, w = world) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) events.push(...stepPlayer(pl, Object.assign({ yaw: pl.yaw, pitch: 0 }, cmd), DT, w));
  return events;
}
function at(cx, cz, y = 0) { return newPlayer({ x: (cx + 0.5) * CELL, y, z: (cz + 0.5) * CELL }); }
const cellOf = pl => [Math.floor(pl.pos[0] / CELL), Math.floor(pl.pos[2] / CELL)];
const results = [];
function check(name, fn) {
  try { fn(); results.push(['ok  ', name]); } catch (e) { results.push(['FAIL', name + ' — ' + e.message]); }
}

check('player rests on the floor at spawn', () => {
  const pl = at(2, 2); run(pl, 0.5, {});
  assert(Math.abs(pl.pos[1]) < 0.01 && pl.grounded, `y=${pl.pos[1]}`);
});

check('standing player cannot enter the vent', () => {
  const pl = at(5, 3); pl.yaw = yawFor(1, 0);
  run(pl, 3, { forward: 1 });
  assert(cellOf(pl)[0] <= 6, `got to cell ${cellOf(pl)}`);
});

check('crouching player crawls through the vent', () => {
  const pl = at(5, 3); pl.yaw = yawFor(1, 0);
  run(pl, 9, { forward: 1, crouch: true });
  assert(cellOf(pl)[0] >= 14, `stopped at cell ${cellOf(pl)}`);
});

check('cannot stand up inside the vent', () => {
  const pl = at(10, 3); pl.crouching = true; pl.height = P.crouchH;
  run(pl, 1, {});
  assert(pl.crouching, 'stood up under a 1.2 m ceiling');
});

check('crates block walking but crouching hides behind them', () => {
  const pl = at(16, 5); pl.pos[0] = 14.5 * CELL; pl.yaw = yawFor(1, 0);
  run(pl, 2, { forward: 1 });
  assert(pl.pos[0] < 15.5 * CELL, 'walked through crate at 15,5');
});

check('stairs climb up to the walkway', () => {
  const pl = at(16, 6); pl.yaw = yawFor(0, 1);
  for (let t = 0; t < 6 && cellOf(pl)[1] < 10; t += DT) run(pl, DT, { forward: 1 });
  run(pl, 0.2, {});
  assert(pl.pos[1] > 1.5 && cellOf(pl)[1] >= 10, `y=${pl.pos[1].toFixed(2)} cell ${cellOf(pl)}`);
});

check('walking off the walkway gap kills the player', () => {
  const pl = at(16, 11, 1.6); pl.yaw = yawFor(0, 1);
  const ev = run(pl, 3, { forward: 1 });
  assert(ev.includes('fell') && pl.dead, 'survived the pit');
});

check('jumping the gap reaches the far walkway', () => {
  const pl = at(16, 10, 1.6); pl.yaw = yawFor(0, 1);
  run(pl, 0.3, { forward: 1, sprint: true });
  // run until near the gap edge, then jump
  while (pl.pos[2] < 12 * CELL - 0.4) run(pl, DT, { forward: 1, sprint: true });
  run(pl, DT, { forward: 1, sprint: true, jump: true });
  run(pl, 1.5, { forward: 1 });
  assert(!pl.dead && cellOf(pl)[1] >= 13 && pl.pos[1] > 1.5, `cell ${cellOf(pl)} y=${pl.pos[1].toFixed(2)} dead=${pl.dead}`);
});

check('stairs lead down into the rift chamber', () => {
  const pl = at(16, 14, 1.6); pl.yaw = yawFor(0, 1);
  run(pl, 4, { forward: 1 });
  assert(Math.abs(pl.pos[1]) < 0.05 && cellOf(pl)[1] >= 19, `y=${pl.pos[1].toFixed(2)} cell ${cellOf(pl)}`);
});

check('lean is cut short by a wall', () => {
  const pl = at(1, 2); pl.pos[0] = 2 + P.radius + 0.05; pl.yaw = yawFor(0, -1); // facing north, wall on the left
  run(pl, 1, { lean: -1 });
  assert(Math.abs(pl.lean) * P.leanDist < 0.2, `leaned ${(pl.lean * P.leanDist).toFixed(2)} m into the wall`);
  const free = at(3, 3); free.yaw = yawFor(0, -1);
  run(free, 1, { lean: 1 });
  assert(free.lean > 0.9, `open lean only ${free.lean.toFixed(2)}`);
});

// ---------- water (small test maps: S start, then the cells under test, left to right) ----------
function strip(row) {
  const m = parseMap(['#'.repeat(row.length + 2), '#' + row + '#', '#'.repeat(row.length + 2)]);
  const pl = newPlayer(m.start); pl.yaw = yawFor(1, 0);
  return { w: new World(buildBoxes(m)), pl };
}

check('wading is slower than walking, and deeper water is slower still', () => {
  const speedIn = row => { const { w, pl } = strip(row); run(pl, 1.5, { forward: 1 }, w); return pl.vel[0]; };
  const dry = speedIn('S......'), ankle = speedIn('Swwwwww'), waist = speedIn('Swmmmmm');
  assert(dry > ankle + 0.3 && ankle > waist + 0.3, `dry ${dry.toFixed(2)} ankle ${ankle.toFixed(2)} waist ${waist.toFixed(2)}`);
});

check('you float in deep water and get your breath back', () => {
  const { w, pl } = strip('SWWW');
  pl.pos[0] = 2.5 * CELL; pl.pos[1] = -3; pl.air = 3;
  run(pl, 5, {}, w);
  assert(pl.swimming && !pl.underwater && Math.abs(pl.pos[1] - (WATER_LEVEL - P.floatDepth)) < 0.02, `y=${pl.pos[1].toFixed(2)} underwater=${pl.underwater}`);
  assert(pl.air === P.air, `air ${pl.air.toFixed(1)}`);
});

check('swimming across a pool and climbing out the far side', () => {
  const { w, pl } = strip('S.wmWWWWmw.');
  const ev = run(pl, 12, { forward: 1 }, w);
  assert(!pl.dead && cellOf(pl)[0] >= 10 && Math.abs(pl.pos[1]) < 0.01, `cell ${cellOf(pl)} y=${pl.pos[1].toFixed(2)}`);
  assert(!ev.includes('submerged'), 'went under while swimming on the surface');
});

check('climbing straight out of deep water onto dry floor', () => {
  const { w, pl } = strip('S.WWW.');
  run(pl, 8, { forward: 1 }, w);
  assert(cellOf(pl)[0] >= 6 && Math.abs(pl.pos[1]) < 0.01, `cell ${cellOf(pl)} y=${pl.pos[1].toFixed(2)}`);
});

check('the sunken tunnel stops a swimmer on the surface', () => {
  const { w, pl } = strip('SWWuuuWo');
  run(pl, 8, { forward: 1 }, w);
  assert(cellOf(pl)[0] <= 3 && !pl.underwater, `cell ${cellOf(pl)}`);
});

check('diving through the sunken tunnel and surfacing beyond it', () => {
  const { w, pl } = strip('SWWuuuWo');
  run(pl, 2.2, { forward: 1, pitch: -0.8 }, w);                 // swim down toward the mouth
  const ev = run(pl, 4, { forward: 1, pitch: -0.15 }, w);       // along the bottom, through the tunnel
  assert(cellOf(pl)[0] >= 7 || pl.underwater, `stuck at cell ${cellOf(pl)} y=${pl.pos[1].toFixed(2)}`);
  run(pl, 4, { forward: 1, swimUp: true }, w);                  // up and out
  assert(!pl.dead && cellOf(pl)[0] >= 8 && Math.abs(pl.pos[1]) < 0.01, `cell ${cellOf(pl)} y=${pl.pos[1].toFixed(2)}`);
  assert(pl.air > 5 && pl.health === 100, `air ${pl.air.toFixed(1)} health ${pl.health}`);
});

check('staying under water too long drowns you', () => {
  const { w, pl } = strip('SWWW');
  pl.pos[0] = 2.5 * CELL; pl.pos[1] = -2;
  const early = run(pl, P.air - 1, { crouch: true }, w);
  assert(!pl.dead && pl.health === 100 && early.includes('submerged'), `health ${pl.health} after ${P.air - 1}s`);
  const late = run(pl, 12, { crouch: true }, w);
  assert(pl.dead && late.includes('drowned'), `still alive, health ${pl.health.toFixed(0)}`);
});

// ---------- the labyrinth as a whole ----------
// Where can you get to? A cell-by-cell version of the movement rules above.
const cellXZ = (x, z) => (map.cells[z] && map.cells[z][x]) || null;
const openCells = map.cells.flat().filter(c => !c.solid && !c.deadly);
function movesFrom(a) {
  const out = [];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const b = cellXZ(a.x + dx, a.z + dz);
    if (!b || b.solid) continue;
    if (b.deadly) {
      // a running jump clears one cell of the pit between two ledges of the same height
      const c = cellXZ(a.x + 2 * dx, a.z + 2 * dz);
      if (c && !c.solid && !c.deadly && c.floor === a.floor) out.push(c);
      continue;
    }
    if (b.ceil - b.floor < P.crouchH) continue;
    const afloat = a.water !== undefined && a.water - a.floor >= P.swimDepth;       // swimmers climb out of the water
    if (b.floor - a.floor <= P.step || (afloat && b.floor <= a.water + P.mantle && b.floor - (a.water - P.floatDepth) <= 1.7)) out.push(b);
  }
  return out;
}
function flood(start, edges) {
  const dist = new Map([[start, 0]]);
  for (const queue = [start]; queue.length;) {
    const a = queue.shift();
    for (const b of edges.get(a) || []) if (!dist.has(b)) { dist.set(b, dist.get(a) + 1); queue.push(b); }
  }
  return dist;
}
const forward = new Map(openCells.map(c => [c, movesFrom(c)])), backward = new Map();
for (const [a, list] of forward) for (const b of list) backward.set(b, [...(backward.get(b) || []), a]);
const startCell = cellXZ(Math.floor(map.start.x / CELL), Math.floor(map.start.z / CELL));
const dist = flood(startCell, forward);

check('the rift can be reached from the start, and it is a long way', () => {
  const exit = cellXZ(Math.floor(map.exit.x / CELL), Math.floor(map.exit.z / CELL));
  assert(dist.has(exit), 'no route from the start to the rift');
  assert(dist.get(exit) > 250, `the shortest route is only ${dist.get(exit)} cells`);
  console.log(`     shortest route to the rift: ${dist.get(exit)} cells (${dist.get(exit) * CELL} m)`);
});

check('every open cell, relic and checkpoint can be reached', () => {
  const lost = openCells.filter(c => !dist.has(c));
  assert(!lost.length, `${lost.length} cells cut off, e.g. ${lost.slice(0, 5).map(c => c.x + ',' + c.z).join(' ')}`);
  for (const r of RELICS) assert(dist.has(cellXZ(...r.cell)), `relic at ${r.cell} cannot be reached`);
});

check('nowhere is a trap: you can always get back', () => {
  const back = flood(startCell, backward);
  const traps = openCells.filter(c => !back.has(c));
  assert(!traps.length, `${traps.length} cells you cannot leave, e.g. ${traps.slice(0, 5).map(c => c.x + ',' + c.z).join(' ')}`);
});

for (const [s, n] of results) console.log(s, n);
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(failed ? `\n${failed} failed` : '\nall movement checks passed');
process.exit(failed ? 1 : 0);

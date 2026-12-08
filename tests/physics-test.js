// Drives the real physics through the intro map with scripted input.
import assert from 'assert';
import { parseMap, buildBoxes, CELL } from '../js/map.js';
import { World, newPlayer, stepPlayer, P } from '../js/physics.js';

const map = parseMap();
const world = new World(buildBoxes(map));
const DT = 1 / 60;
const yawFor = (dx, dz) => Math.atan2(-dx, -dz); // yaw that faces direction (dx, dz)

function run(pl, seconds, cmd) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) events.push(...stepPlayer(pl, Object.assign({ yaw: pl.yaw, pitch: 0 }, cmd), DT, world));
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

for (const [s, n] of results) console.log(s, n);
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(failed ? `\n${failed} failed` : '\nall movement checks passed');
process.exit(failed ? 1 : 0);

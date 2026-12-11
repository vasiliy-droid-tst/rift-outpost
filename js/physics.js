// Rift Outpost — player movement and collision. No rendering and no DOM:
// the same code will run on the host and on every player's machine (for
// instant local response in multiplayer), and in Node tests.
import { CELL, DEATH_Y } from './map.js';

export const P = {
  radius: 0.3,
  standH: 1.75, crouchH: 1.05,     // body height
  eyeDrop: 0.13,                   // eyes sit this far below the top of the head
  walk: 4.6, sprint: 7.2, crouchSpeed: 2.3,
  accelGround: 60, accelAir: 12, friction: 10,
  gravity: 19, jumpV: 6.4,
  step: 0.45,                      // highest ledge you walk up without jumping
  leanDist: 0.55, leanRoll: 0.2,   // metres / radians
  crouchRate: 7, leanRate: 9,
  // water
  wadeDrag: 0.5,                   // share of speed lost when wading in water 1.2 m deep or more
  swimDepth: 1.3,                  // water this deep over your feet: you float and swim
  floatDepth: 1.38,                // how far your feet hang below the surface while floating
  swim: 3.1, swimAccel: 14, buoyancy: 0.6,
  sink: 1.6,                       // fastest you can fall through water
  mantle: 0.5,                     // highest edge above the water you can pull yourself onto
  air: 15, airRefill: 5, drown: 14, // seconds of breath, refill rate, damage per second without air
};

const EPS = 1e-4;

/** Spatial index: boxes bucketed by map cell, so collision only checks nearby boxes. */
export class World {
  constructor(boxes) {
    this.boxes = [];
    this.buckets = new Map();
    this.water = new Map();          // flooded cells: 'x,z' -> height of the water surface
    for (const b of boxes) {
      const x0 = Math.floor(b.min[0] / CELL), x1 = Math.floor((b.max[0] - EPS) / CELL);
      const z0 = Math.floor(b.min[2] / CELL), z1 = Math.floor((b.max[2] - EPS) / CELL);
      if (b.kind === 'water') { this.water.set(x0 + ',' + z0, b.surface); continue; }   // not solid
      this.boxes.push(b);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const k = x + ',' + z;
        if (!this.buckets.has(k)) this.buckets.set(k, []);
        this.buckets.get(k).push(b);
      }
    }
  }

  /** Boxes overlapping the given AABB. */
  query(minX, minY, minZ, maxX, maxY, maxZ) {
    const out = new Set();
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const list = this.buckets.get(x + ',' + z);
      if (!list) continue;
      for (const b of list) {
        if (b.max[0] > minX && b.min[0] < maxX && b.max[1] > minY && b.min[1] < maxY &&
            b.max[2] > minZ && b.min[2] < maxZ) out.add(b);
      }
    }
    return [...out];
  }

  bodyHits(x, y, z, r, h) {
    return this.query(x - r, y + EPS, z - r, x + r, y + h, z + r);
  }

  /** Height of the water surface over this point, or null on dry ground. */
  waterAt(x, z) {
    const s = this.water.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
    return s === undefined ? null : s;
  }

  /** Nearest hit of a ray against the boxes: { dist, box, normal } or null. */
  raycast(o, d, maxDist = 100, filter = null) {
    // walk the map cells the ray crosses, nearest first, and stop at the first cell with a hit
    let best = null;
    let cx = Math.floor(o[0] / CELL), cz = Math.floor(o[2] / CELL);
    const flatX = Math.abs(d[0]) < 1e-9, flatZ = Math.abs(d[2]) < 1e-9;
    const sx = d[0] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1;
    const stepX = flatX ? Infinity : CELL / Math.abs(d[0]), stepZ = flatZ ? Infinity : CELL / Math.abs(d[2]);
    let nextX = flatX ? Infinity : (d[0] > 0 ? (cx + 1) * CELL - o[0] : o[0] - cx * CELL) / Math.abs(d[0]);
    let nextZ = flatZ ? Infinity : (d[2] > 0 ? (cz + 1) * CELL - o[2] : o[2] - cz * CELL) / Math.abs(d[2]);
    for (let t = 0; t <= maxDist;) {
      const list = this.buckets.get(cx + ',' + cz);
      if (list) best = this.rayBoxes(list, o, d, maxDist, filter, best);
      if (best && best.dist <= Math.min(nextX, nextZ)) break;
      if (nextX < nextZ) { cx += sx; t = nextX; nextX += stepX; } else { cz += sz; t = nextZ; nextZ += stepZ; }
    }
    return best;
  }

  rayBoxes(list, o, d, maxDist, filter, best) {
    for (const b of list) {
      if (filter && !filter(b)) continue;
      let tmin = 0, tmax = maxDist, axis = -1, sign = 0;
      let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) {
          if (o[i] < b.min[i] || o[i] > b.max[i]) { ok = false; break; }
          continue;
        }
        let t1 = (b.min[i] - o[i]) / d[i], t2 = (b.max[i] - o[i]) / d[i];
        let s = -1;
        if (t1 > t2) { [t1, t2] = [t2, t1]; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { ok = false; break; }
      }
      if (!ok || axis < 0) continue;
      if (!best || tmin < best.dist) {
        const normal = [0, 0, 0]; normal[axis] = sign;
        best = { dist: tmin, box: b, normal };
      }
    }
    return best;
  }
}

export function newPlayer(spawn) {
  return {
    pos: [spawn.x, spawn.y, spawn.z], vel: [0, 0, 0],
    yaw: Math.PI, pitch: 0,            // yaw 0 looks toward -z
    height: P.standH, crouching: false, lean: 0,
    grounded: true, health: 100, dead: false,
    stepSmooth: 0,                     // eases the camera when stepping up stairs
    depth: 0,                          // how deep the feet are under water (0 on dry ground)
    swimming: false, underwater: false, air: P.air,
  };
}

/**
 * Advance one player by dt seconds.
 * cmd: { forward, strafe (-1..1), yaw, pitch, jump, swimUp, crouch, sprint, lean (-1..1) }
 * Returns events such as 'landed', 'jumped', 'fell', 'splash', 'submerged', 'surfaced', 'drowned'.
 *
 * Water: you wade (slower) until it is deep enough to float, then you swim. Swimming goes
 * where you look, so you dive by looking down; swimUp rises, crouch sinks. Under the
 * surface your air runs down, and with none left you take damage.
 */
export function stepPlayer(pl, cmd, dt, world) {
  const ev = [];
  pl.yaw = cmd.yaw; pl.pitch = cmd.pitch;
  if (pl.dead) return ev;

  // --- water under the player
  const surface = world.waterAt(pl.pos[0], pl.pos[2]);
  const depth = surface === null ? 0 : Math.max(0, surface - pl.pos[1]);
  if (depth > 0.25 && pl.depth <= 0.25 && pl.vel[1] < -1.5) ev.push('splash');
  pl.depth = depth;
  pl.swimming = depth >= P.swimDepth - (pl.swimming ? 0.2 : 0);
  if (pl.swimming) return swim(pl, cmd, dt, world, surface, ev);

  // --- crouch (stand up only if there is headroom)
  const wantCrouch = !!cmd.crouch;
  if (wantCrouch) pl.crouching = true;
  else if (pl.crouching) {
    const blocked = world.bodyHits(pl.pos[0], pl.pos[1], pl.pos[2], P.radius * 0.95, P.standH).length > 0;
    if (!blocked) pl.crouching = false;
  }
  const targetH = pl.crouching ? P.crouchH : P.standH;
  pl.height += (targetH - pl.height) * Math.min(1, dt * P.crouchRate);
  if (!pl.crouching && pl.height > P.standH - 0.01) pl.height = P.standH;

  // --- horizontal velocity from input, relative to where the player faces
  const sin = Math.sin(pl.yaw), cos = Math.cos(pl.yaw);
  let fx = cmd.forward || 0, sx = cmd.strafe || 0;
  const len = Math.hypot(fx, sx);
  if (len > 1) { fx /= len; sx /= len; }
  // forward is -z when yaw = 0; right is +x
  const wishX = -sin * fx + cos * sx, wishZ = -cos * fx - sin * sx;
  const wade = 1 - P.wadeDrag * Math.min(1, depth / 1.2);
  const speed = (pl.crouching ? P.crouchSpeed : (cmd.sprint && fx > 0 ? P.sprint : P.walk)) * wade;
  const accel = pl.grounded ? P.accelGround : P.accelAir;
  const tx = wishX * speed, tz = wishZ * speed;
  if (pl.grounded && len < 0.01) {
    const k = Math.max(0, 1 - P.friction * dt);
    pl.vel[0] *= k; pl.vel[2] *= k;
  } else {
    pl.vel[0] += clamp(tx - pl.vel[0], -accel * dt, accel * dt);
    pl.vel[2] += clamp(tz - pl.vel[2], -accel * dt, accel * dt);
  }

  // --- jump
  if (cmd.jump && pl.grounded) {
    pl.vel[1] = P.jumpV * wade; pl.grounded = false; ev.push('jumped');
  }

  // --- move and collide, one axis at a time
  const wasGrounded = pl.grounded;
  moveAxis(pl, 0, pl.vel[0] * dt, world);
  moveAxis(pl, 2, pl.vel[2] * dt, world);

  pl.vel[1] -= P.gravity * dt;
  if (depth > 0.4) pl.vel[1] = Math.max(pl.vel[1], -P.sink);     // water breaks a fall
  const dy = pl.vel[1] * dt;
  pl.pos[1] += dy;
  const hits = world.bodyHits(pl.pos[0], pl.pos[1] - EPS * 2, pl.pos[2], P.radius, pl.height);
  if (hits.length) {
    if (dy <= 0) {
      const top = Math.max(...hits.map(b => b.max[1]));
      if (!pl.grounded && pl.vel[1] < -3) ev.push('landed');
      pl.pos[1] = top; pl.vel[1] = 0; pl.grounded = true;
    } else {
      const bottom = Math.min(...hits.map(b => b.min[1]));
      pl.pos[1] = bottom - pl.height - EPS; pl.vel[1] = 0;
    }
  } else if (wasGrounded && pl.vel[1] <= 0) {
    // walking down stairs: stick to the ground if it is within one step below
    const below = world.query(pl.pos[0] - P.radius, pl.pos[1] - P.step, pl.pos[2] - P.radius,
      pl.pos[0] + P.radius, pl.pos[1] + EPS, pl.pos[2] + P.radius);
    const tops = below.map(b => b.max[1]).filter(t => t <= pl.pos[1] + EPS);
    if (tops.length) {
      const top = Math.max(...tops);
      pl.stepSmooth += pl.pos[1] - top;
      pl.pos[1] = top; pl.vel[1] = 0; pl.grounded = true;
    } else pl.grounded = false;
  } else pl.grounded = false;

  // --- lean: slide the eyes sideways, but never into a wall
  const wantLean = clamp(cmd.lean || 0, -1, 1);
  pl.lean += (wantLean - pl.lean) * Math.min(1, dt * P.leanRate);
  const maxLean = leanRoom(pl, Math.sign(pl.lean) || 1, world);
  if (Math.abs(pl.lean) * P.leanDist > maxLean) pl.lean = Math.sign(pl.lean) * maxLean / P.leanDist;

  pl.stepSmooth *= Math.max(0, 1 - dt * 12);

  const here = world.waterAt(pl.pos[0], pl.pos[2]);
  breathe(pl, dt, here, ev);
  // the pit is deadly; flooded places go just as deep but are only water
  if (pl.pos[1] < DEATH_Y && here === null && !pl.dead) { pl.dead = true; pl.health = 0; ev.push('fell'); }
  return ev;
}

/** One tick of swimming: no gravity, movement follows the view, the surface holds you up. */
function swim(pl, cmd, dt, world, surface, ev) {
  // upright in the water (if there is room)
  if (pl.crouching && !world.bodyHits(pl.pos[0], pl.pos[1], pl.pos[2], P.radius * 0.95, P.standH).length) pl.crouching = false;
  const targetH = pl.crouching ? P.crouchH : P.standH;
  pl.height += (targetH - pl.height) * Math.min(1, dt * P.crouchRate);

  const sin = Math.sin(pl.yaw), cos = Math.cos(pl.yaw), cp = Math.cos(pl.pitch), sp = Math.sin(pl.pitch);
  const fx = cmd.forward || 0, sx = cmd.strafe || 0;
  const rise = (cmd.swimUp ? 1 : 0) - (cmd.crouch ? 1 : 0);
  let wx = -sin * cp * fx + cos * sx, wy = sp * fx + rise, wz = -cos * cp * fx - sin * sx;
  const len = Math.hypot(wx, wy, wz);
  if (len > 1) { wx /= len; wy /= len; wz /= len; }
  // left alone you drift slowly back up
  const target = [wx * P.swim, Math.abs(wy) < 0.05 ? P.buoyancy : wy * P.swim, wz * P.swim];
  for (let i = 0; i < 3; i++) pl.vel[i] += clamp(target[i] - pl.vel[i], -P.swimAccel * dt, P.swimAccel * dt);

  const ledge = surface + P.mantle;      // pull yourself out onto anything this low
  moveAxis(pl, 0, pl.vel[0] * dt, world, ledge);
  moveAxis(pl, 2, pl.vel[2] * dt, world, ledge);

  const dy = pl.vel[1] * dt;
  pl.pos[1] += dy;
  pl.grounded = false;
  const hits = world.bodyHits(pl.pos[0], pl.pos[1] - EPS * 2, pl.pos[2], P.radius, pl.height);
  if (hits.length) {
    if (dy <= 0) pl.pos[1] = Math.max(...hits.map(b => b.max[1]));
    else pl.pos[1] = Math.min(...hits.map(b => b.min[1])) - pl.height - EPS;
    pl.vel[1] = 0;
  }
  // float: the feet never rise above this unless you have climbed out
  const here = world.waterAt(pl.pos[0], pl.pos[2]);
  if (here !== null && pl.pos[1] > here - P.floatDepth && here - pl.pos[1] >= P.swimDepth - 0.2) {
    pl.pos[1] = here - P.floatDepth;
    if (pl.vel[1] > 0) pl.vel[1] = 0;
  }

  pl.lean += (0 - pl.lean) * Math.min(1, dt * P.leanRate);
  pl.stepSmooth *= Math.max(0, 1 - dt * 12);
  breathe(pl, dt, here, ev);
  return ev;
}

/** Air runs down while the eyes are under water and comes back at the surface. */
function breathe(pl, dt, surface, ev) {
  const under = surface !== null && pl.pos[1] + pl.height - P.eyeDrop < surface;
  if (under !== pl.underwater) { pl.underwater = under; ev.push(under ? 'submerged' : 'surfaced'); }
  if (!under) { pl.air = Math.min(P.air, pl.air + P.airRefill * dt); return; }
  pl.air = Math.max(0, pl.air - dt);
  if (pl.air > 0 || pl.dead) return;
  pl.health -= P.drown * dt;
  if (pl.health <= 0) { pl.health = 0; pl.dead = true; ev.push('drowned'); }
}

function moveAxis(pl, axis, delta, world, ledge = null) {
  if (!delta) return;
  pl.pos[axis] += delta;
  const hits = world.bodyHits(pl.pos[0], pl.pos[1], pl.pos[2], P.radius, pl.height);
  if (!hits.length) return;
  // step up onto low ledges (stairs, kerbs, or the edge of a pool when swimming) when there is room above
  const top = Math.max(...hits.map(b => b.max[1]));
  if ((top - pl.pos[1] <= P.step && (pl.grounded || pl.vel[1] <= 0)) || (ledge !== null && top <= ledge && top - pl.pos[1] <= 1.7)) {
    if (!world.bodyHits(pl.pos[0], top, pl.pos[2], P.radius, pl.height).length) {
      pl.stepSmooth -= top - pl.pos[1];
      pl.pos[1] = top;
      return;
    }
  }
  // otherwise slide along the obstacle
  for (const b of hits) {
    if (delta > 0) pl.pos[axis] = Math.min(pl.pos[axis], b.min[axis] - P.radius - EPS);
    else pl.pos[axis] = Math.max(pl.pos[axis], b.max[axis] + P.radius + EPS);
  }
  pl.vel[axis] = 0;
}

function leanRoom(pl, side, world) {
  // right vector for yaw: (cos, 0, -sin)
  const rx = Math.cos(pl.yaw) * side, rz = -Math.sin(pl.yaw) * side;
  const eyeY = pl.pos[1] + pl.height - P.eyeDrop;
  const hit = world.raycast([pl.pos[0], eyeY, pl.pos[2]], [rx, 0, rz], P.leanDist + 0.2,
    b => b.kind !== 'floor' && b.kind !== 'lava');
  return hit ? Math.max(0, hit.dist - 0.2) : P.leanDist;
}

/** Camera position for a player, including lean offset and stair smoothing. */
export function eyeOf(pl) {
  const side = pl.lean * P.leanDist;
  return [
    pl.pos[0] + Math.cos(pl.yaw) * side,
    pl.pos[1] + pl.height - P.eyeDrop + pl.stepSmooth - Math.abs(pl.lean) * 0.08,
    pl.pos[2] - Math.sin(pl.yaw) * side,
  ];
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

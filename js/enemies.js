// Rift Outpost — Husks: original creatures that crawled out of the rift.
// Logic (update) is separate from the 3D model so the host can run it in multiplayer.
import * as THREE from '../vendor/three/three.min.js';
import { cellAt } from './map.js';

export const HUSK = { radius: 0.42, height: 1.6, speed: 2.4, sight: 16, reach: 1.35, damage: 14, cooldown: 1.1, health: 3 };

export function newHusk(spawn, id) {
  return { id, pos: [spawn.x, spawn.y, spawn.z], yaw: 0, health: HUSK.health, state: 'idle',
    attackT: 0, hurtT: 0, deadT: 0, walkT: Math.random() * 10, home: [spawn.x, spawn.z] };
}

/** One tick of Husk behaviour. Returns events: 'attack', 'alert'. */
export function updateHusk(h, dt, players, world, map) {
  const ev = [];
  h.hurtT = Math.max(0, h.hurtT - dt);
  if (h.state === 'dead') { h.deadT += dt; return ev; }
  h.attackT = Math.max(0, h.attackT - dt);

  // nearest living player it can see
  let target = null, best = Infinity;
  for (const p of players) {
    if (p.dead) continue;
    const dx = p.pos[0] - h.pos[0], dz = p.pos[2] - h.pos[2], d = Math.hypot(dx, dz);
    if (d > HUSK.sight || d >= best) continue;
    if (h.state === 'idle' && !canSee(h, p, world)) continue;
    best = d; target = p;
  }
  if (!target) { if (h.state === 'chase') h.state = 'idle'; return ev; }
  if (h.state === 'idle') { h.state = 'chase'; ev.push('alert'); }

  const dx = target.pos[0] - h.pos[0], dz = target.pos[2] - h.pos[2];
  h.yaw = Math.atan2(-dx, -dz);
  if (best > HUSK.reach * 0.85) {
    const step = HUSK.speed * dt * (h.hurtT > 0 ? 0.3 : 1);
    tryMove(h, (dx / best) * step, 0, world, map);
    tryMove(h, 0, (dz / best) * step, world, map);
    h.walkT += dt * 7;
  }
  if (best < HUSK.reach && h.attackT === 0 && Math.abs(target.pos[1] - h.pos[1]) < 1.2) {
    h.attackT = HUSK.cooldown;
    ev.push({ type: 'attack', target, damage: HUSK.damage });
  }
  return ev;
}

function canSee(h, p, world) {
  const o = [h.pos[0], h.pos[1] + 1.3, h.pos[2]];
  const t = [p.pos[0], p.pos[1] + p.height - 0.2, p.pos[2]];
  const d = [t[0] - o[0], t[1] - o[1], t[2] - o[2]];
  const len = Math.hypot(...d);
  const hit = world.raycast(o, d.map(v => v / len), len);
  return !hit;
}

function tryMove(h, dx, dz, world, map) {
  const nx = h.pos[0] + dx, nz = h.pos[2] + dz, r = HUSK.radius;
  // never walk into the burning pit, and only climb small steps
  const cell = cellAt(map, nx + Math.sign(dx) * r, nz + Math.sign(dz) * r);
  if (!cell || cell.solid || cell.deadly) return;
  if (Math.abs((cell.floor || 0) - h.pos[1]) > 0.45) return;
  const hits = world.query(nx - r, h.pos[1] + 0.46, nz - r, nx + r, h.pos[1] + HUSK.height, nz + r);
  if (hits.length) return;
  h.pos[0] = nx; h.pos[2] = nz;
  h.pos[1] = cellAt(map, nx, nz).floor || 0;
}

/** Hit test for a ray: distance along the ray, or null. */
export function rayHitsHusk(h, o, d) {
  if (h.state === 'dead') return null;
  // two spheres: body and head
  let best = null;
  for (const [y, r] of [[0.75, 0.45], [1.3, 0.3]]) {
    const c = [h.pos[0], h.pos[1] + y, h.pos[2]];
    const oc = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
    const b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2];
    const cc = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - r * r;
    const disc = b * b - cc;
    if (disc < 0) continue;
    const t = -b - Math.sqrt(disc);
    if (t > 0 && (best === null || t < best)) best = t;
  }
  return best;
}

// ---------- 3D model ----------
const M = (color, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8 }, extra));

export function makeHuskModel() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const skin = M(0x4a4440), dark = M(0x2a2421);
  const glow = M(0xff6a1a, { emissive: 0xff4a00, emissiveIntensity: 2.2 });
  const eye = M(0xfff0a0, { emissive: 0xffd040, emissiveIntensity: 3 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), skin);
  torso.scale.set(1, 1.15, 0.8); torso.position.set(0, 0.85, 0.05); torso.rotation.x = 0.35; body.add(torso);
  // glowing cracks across the chest
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.02), glow);
    c.position.set(-0.15 + i * 0.1, 0.85 + (i % 2) * 0.08, -0.3); c.rotation.z = (i - 1.5) * 0.4; body.add(c);
  }
  const head = new THREE.Group(); head.position.set(0, 1.28, -0.12); body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), skin);
  skull.scale.set(1, 0.85, 1.15); head.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.22), dark);
  jaw.position.set(0, -0.15, -0.1); head.add(jaw);
  // three eyes in a row
  for (const x of [-0.1, 0, 0.1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(x ? 0.035 : 0.045, 8, 6), eye);
    e.position.set(x, 0.03 + (x ? 0 : 0.05), -0.25); head.add(e);
  }
  // spines down the back
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 6), dark);
    s.position.set(0, 1.2 - i * 0.16, 0.32 - i * 0.02); s.rotation.x = -0.9; body.add(s);
  }
  // long arms with claws
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * 0.42, 1.05, -0.05); body.add(arm);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.75, 8), skin);
    upper.position.y = -0.37; arm.add(upper);
    for (const cx of [-0.04, 0, 0.04]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.18, 5), dark);
      claw.position.set(cx, -0.82, -0.04); claw.rotation.x = Math.PI; arm.add(claw);
    }
    arm.rotation.x = -0.3; arms.push(arm);
  }
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * 0.18, 0.55, 0.1); body.add(leg);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.55, 8), dark);
    l.position.y = -0.27; leg.add(l); legs.push(leg);
  }
  const light = new THREE.PointLight(0xff5a10, 1.5, 3, 2); light.position.set(0, 0.9, -0.4); root.add(light);
  const mats = [skin, dark];
  return { root, body, head, arms, legs, glow, light, mats };
}

export function poseHusk(model, h, time) {
  model.root.position.set(h.pos[0], h.pos[1], h.pos[2]);
  model.root.rotation.y = h.yaw;
  const w = Math.sin(h.walkT);
  model.legs[0].rotation.x = w * 0.6; model.legs[1].rotation.x = -w * 0.6;
  const swipe = h.attackT > 0.7 ? Math.sin((1.1 - h.attackT) / 0.4 * Math.PI) * 1.6 : 0;
  model.arms[0].rotation.x = -0.3 - w * 0.4 - swipe; model.arms[1].rotation.x = -0.3 + w * 0.4 - swipe * 0.6;
  model.head.rotation.z = Math.sin(time * 0.003 + h.id) * 0.15;
  model.body.position.y = Math.abs(w) * 0.04;
  const flash = h.hurtT > 0 ? 1 : 0;
  for (const m of model.mats) m.emissive.setRGB(flash * 0.8, flash * 0.1, 0);
  if (h.state === 'dead') {
    const t = Math.min(1, h.deadT * 2.5);
    model.body.rotation.x = -t * 1.45;
    model.body.position.y = -t * 0.35;
    model.light.intensity = Math.max(0, 1.5 - h.deadT);
    model.glow.emissiveIntensity = Math.max(0, 2.2 - h.deadT * 1.5);
  }
}

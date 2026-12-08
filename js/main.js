// Rift Outpost — game loop, level building, weapon and HUD.
import * as THREE from '../vendor/three/three.min.js';
import { parseMap, buildBoxes, LIGHTS, HINTS, CELL, cellAt } from './map.js';
import { World, newPlayer, stepPlayer, eyeOf, P } from './physics.js';
import { newHusk, updateHusk, makeHuskModel, poseHusk, rayHitsHusk } from './enemies.js';
import { makeTextures } from './textures.js';
import { Input, isTouchDevice } from './input.js';
import { Sound } from './audio.js';

const $ = s => document.querySelector(s);
const FIXED_DT = 1 / 60;          // physics runs at a fixed rate (keeps multiplayer in sync later)
const FIRE_INTERVAL = 0.28;

// ---------- renderer ----------
const canvas = $('#game');
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const TOUCH = isTouchDevice();
document.body.classList.toggle('touch', TOUCH);
// phones: render a bit below native resolution to keep the frame rate up
gl.setPixelRatio(Math.min(devicePixelRatio || 1, TOUCH ? 1.25 : 1.5));
gl.outputColorSpace = THREE.SRGBColorSpace;
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0605);
scene.fog = new THREE.FogExp2(0x140806, 0.045);
const camera = new THREE.PerspectiveCamera(78, 1, 0.05, 120);
camera.rotation.order = 'YXZ';
scene.add(camera);

scene.add(new THREE.HemisphereLight(0x7a7a90, 0x2a1008, 0.8));
scene.add(new THREE.AmbientLight(0x40302c, 0.8));

// ---------- level ----------
const map = parseMap();
const boxes = buildBoxes(map);
const world = new World(boxes);
const tex = makeTextures();

const MATS = {
  wall: new THREE.MeshStandardMaterial({ map: tex.wall, roughness: 0.75, metalness: 0.35 }),
  floor: new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.8, metalness: 0.3 }),
  floor2: new THREE.MeshStandardMaterial({ map: tex.floor2, roughness: 0.9, metalness: 0.2,
    emissive: 0xffffff, emissiveMap: tex.floor2, emissiveIntensity: 0.15 }),
  ceil: new THREE.MeshStandardMaterial({ map: tex.ceil, roughness: 0.9 }),
  vent: new THREE.MeshStandardMaterial({ map: tex.vent, roughness: 0.6, metalness: 0.5 }),
  stair: new THREE.MeshStandardMaterial({ map: tex.stair, roughness: 0.8, metalness: 0.3 }),
  walkway: new THREE.MeshStandardMaterial({ map: tex.walkway, roughness: 0.6, metalness: 0.6 }),
  crate: new THREE.MeshStandardMaterial({ map: tex.crate, roughness: 0.85 }),
  lava: new THREE.MeshStandardMaterial({ map: tex.lava, emissive: 0xffffff, emissiveMap: tex.lava, emissiveIntensity: 1.6, roughness: 1 }),
  rift: new THREE.MeshStandardMaterial({ map: tex.floor2, roughness: 0.9 }),
};

/** Merge all boxes of each material into one mesh, with world-space texture coordinates. */
function buildLevelMeshes() {
  const groups = {};
  const solid = (x, y, z) => world.query(x - 0.01, y - 0.01, z - 0.01, x + 0.01, y + 0.01, z + 0.01).length > 0;
  for (const b of boxes) {
    const g = groups[b.mat] || (groups[b.mat] = { pos: [], nor: [], uv: [] });
    const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
    const faces = [
      // normal, 4 corners (counter-clockwise seen from outside)
      [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
      [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    for (const [n, q] of faces) {
      // skip faces buried inside another box (saves a lot of triangles)
      const c = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
      if (b.kind === 'wall' && solid(c[0] + n[0] * 0.05, c[1] + n[1] * 0.05, c[2] + n[2] * 0.05)) continue;
      const uvOf = p => n[0] ? [p[2] / 2, p[1] / 2] : n[1] ? [p[0] / 2, p[2] / 2] : [p[0] / 2, p[1] / 2];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        g.pos.push(...q[i]); g.nor.push(...n); g.uv.push(...uvOf(q[i]));
      }
    }
  }
  for (const [mat, g] of Object.entries(groups)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    scene.add(new THREE.Mesh(geo, MATS[mat] || MATS.floor));
  }
}
buildLevelMeshes();

// emergency lights: a glowing fixture on the ceiling plus a point light that flickers
const lights = [];
for (const [cx, cz, color, intensity] of LIGHTS) {
  const cell = map.cells[cz][cx];
  const y = Math.min(cell.ceil, 6.6) - 0.15;
  const light = new THREE.PointLight(color, intensity, 14, 1.7);
  light.position.set((cx + 0.5) * CELL, y - 0.3, (cz + 0.5) * CELL);
  scene.add(light);
  const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.2),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 3 }));
  fixture.position.set(light.position.x, y, light.position.z);
  scene.add(fixture);
  lights.push({ light, base: intensity, seed: Math.random() * 100, flicker: Math.random() < 0.4 });
}

// the rift: a swirling ring of energy over the exit
const rift = new THREE.Group();
rift.position.set(map.exit.x, 1.6, map.exit.z);
const ringMat = new THREE.MeshStandardMaterial({ color: 0x220010, emissive: 0xff2a60, emissiveIntensity: 2.5 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 12, 48), ringMat);
const core = new THREE.Mesh(new THREE.CircleGeometry(1.05, 40),
  new THREE.MeshBasicMaterial({ color: 0xff3a80, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
rift.add(ring, core);
const sparks = [];
for (let i = 0; i < 40; i++) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.03, 4, 3), new THREE.MeshBasicMaterial({ color: 0xffa0c0 }));
  s.userData = { a: Math.random() * 7, r: 0.3 + Math.random() * 0.9, sp: 0.5 + Math.random() * 2 };
  rift.add(s); sparks.push(s);
}
const riftLight = new THREE.PointLight(0xff3080, 40, 12, 1.6);
rift.add(riftLight);
scene.add(rift);

// ---------- weapon (arc pistol), drawn in its own pass so it never clips into walls ----------
const gunScene = new THREE.Scene();
const gunCamera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
gunScene.add(new THREE.HemisphereLight(0xffd8c8, 0x301010, 1.4));
const gunKey = new THREE.DirectionalLight(0xff9a70, 1.6); gunKey.position.set(1, 1.5, 1); gunScene.add(gunKey);
const gunRim = new THREE.DirectionalLight(0x60fff0, 0.8); gunRim.position.set(-1, 0.5, -1); gunScene.add(gunRim);
const gun = new THREE.Group();
const gunMetal = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.45, metalness: 0.6 });
const gunDark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.4 });
const gunGlow = new THREE.MeshStandardMaterial({ color: 0x103030, emissive: 0x30ffd0, emissiveIntensity: 0.8 });
const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.38), gunMetal);
const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.08), gunDark);
grip.position.set(0, -0.11, 0.1); grip.rotation.x = 0.25;
const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 10), gunMetal);
barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.015, -0.27);
const coils = [];
for (let i = 0; i < 3; i++) {
  const c = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 8, 20), gunGlow);
  c.position.set(0, 0.015, -0.08 - i * 0.07); coils.push(c); gun.add(c);
}
gun.add(body, grip, barrel);
const flash = new THREE.PointLight(0x60ffe0, 0, 2, 2);
flash.position.set(0, 0.02, -0.45);
const flashSprite = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xb0fff0, transparent: true, opacity: 0 }));
flashSprite.position.copy(flash.position);
gun.add(flash, flashSprite);
// a top rail and a side vent so the silhouette reads as a weapon
const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.3), gunDark); rail.position.set(0, 0.067, -0.02);
const guard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.12), gunDark); guard.position.set(0, -0.06, -0.12);
gun.add(rail, guard);
gun.position.set(0.2, -0.2, -0.38);
gun.rotation.y = 0.04;
gunScene.add(gun);

const worldFlash = new THREE.PointLight(0x60ffe0, 0, 8, 2);
camera.add(worldFlash); worldFlash.position.set(0.2, 0, -0.6);

// impact sparks
const impacts = [];
function spawnImpact(p, colour) {
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.025, 4, 3), new THREE.MeshBasicMaterial({ color: colour }));
    m.position.set(p[0], p[1], p[2]);
    m.userData = { v: [(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], t: 0.4 };
    scene.add(m); impacts.push(m);
  }
}

// ---------- game state ----------
const input = new Input(canvas);
if (TOUCH) {
  input.attachTouch({
    stickZone: $('#stickZone'), stickBase: $('#stickBase'), stickKnob: $('#stickKnob'),
    lookZone: $('#lookZone'), fire: $('#tFire'), jump: $('#tJump'), crouch: $('#tCrouch'),
    leanL: $('#tLeanL'), leanR: $('#tLeanR'),
  });
}
const sound = new Sound();
let player, husks, huskModels = [], checkpoint, fireCool = 0, stepT = 0, hurtFlash = 0, startTime = 0, kills = 0;
let state = 'menu'; // menu | playing | dead | won

function spawnHusks() {
  for (const m of huskModels) scene.remove(m.root);
  husks = map.enemies.map((e, i) => newHusk(e, i));
  huskModels = husks.map(() => { const m = makeHuskModel(); scene.add(m.root); return m; });
}

function respawn(full) {
  const at = full ? map.start : checkpoint;
  player = newPlayer({ x: at.x, y: at.y, z: at.z });
  input.yaw = full ? -Math.PI / 2 : Math.PI;  // start facing east toward the vent
  input.pitch = 0; input.crouchToggle = false;
  if (full) { spawnHusks(); kills = 0; startTime = performance.now(); checkpoint = map.start; }
}

function shoot() {
  sound.shot();
  flash.intensity = 6; flashSprite.material.opacity = 1; worldFlash.intensity = 12;
  gunKick = 1;
  const o = eyeOf(player);
  const d = [-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch)];
  const wall = world.raycast(o, d, 60);
  let target = null, tBest = wall ? wall.dist : 60;
  for (const h of husks) {
    const t = rayHitsHusk(h, o, d);
    if (t !== null && t < tBest) { tBest = t; target = h; }
  }
  const p = [o[0] + d[0] * tBest, o[1] + d[1] * tBest, o[2] + d[2] * tBest];
  if (target) {
    target.health--; target.hurtT = 0.25; target.state = target.state === 'idle' ? 'chase' : target.state;
    spawnImpact(p, 0xff6a20); sound.hit();
    if (target.health <= 0) { target.state = 'dead'; kills++; sound.huskDie(); }
  } else if (wall) spawnImpact(p, 0x80ffe0);
}

// ---------- HUD ----------
let hintText = '';
function updateHud() {
  $('#health').textContent = Math.max(0, Math.ceil(player.health));
  $('#healthBar').style.width = Math.max(0, player.health) + '%';
  $('#hurt').style.opacity = Math.min(0.7, hurtFlash);
  const cx = Math.floor(player.pos[0] / CELL), cz = Math.floor(player.pos[2] / CELL);
  const h = HINTS.find(({ area: [x0, z0, x1, z1] }) => cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1);
  const text = h ? (TOUCH && h.touch) || h.text : '';
  if (text !== hintText) { hintText = text; $('#hint').textContent = text; $('#hint').classList.toggle('show', !!text); }
  $('#stance').textContent = (player.crouching ? 'CROUCH' : 'STAND') + (Math.abs(player.lean) > 0.3 ? (player.lean < 0 ? ' · LEAN ◀' : ' · LEAN ▶') : '');
}

function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  document.body.classList.toggle('playing', !id);   // phone controls only show while playing
}

// ---------- main loop ----------
let last = performance.now(), acc = 0, gunKick = 0, bob = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t = now / 1000;

  if (state === 'playing') {
    acc += dt;
    while (acc >= FIXED_DT) { tick(FIXED_DT); acc -= FIXED_DT; }
  }

  // camera follows the player's eyes, with lean roll and a gentle walk bob
  if (player) {
    const e = eyeOf(player);
    const speed = Math.hypot(player.vel[0], player.vel[2]);
    if (player.grounded) bob += dt * speed * 1.9;
    const bobY = player.grounded ? Math.sin(bob * 2) * 0.035 * Math.min(1, speed / 4) : 0;
    camera.position.set(e[0], e[1] + bobY, e[2]);
    camera.rotation.set(player.pitch, player.yaw, -player.lean * P.leanRoll);
    gun.position.set(0.2 + Math.cos(bob) * 0.012 * Math.min(1, speed / 4), -0.2 + bobY * 0.5 - gunKick * 0.02, -0.38 + gunKick * 0.06);
    gun.rotation.x = gunKick * 0.25;
  }
  gunKick = Math.max(0, gunKick - dt * 8);
  flash.intensity = Math.max(0, flash.intensity - dt * 60);
  worldFlash.intensity = Math.max(0, worldFlash.intensity - dt * 120);
  flashSprite.material.opacity = Math.max(0, flashSprite.material.opacity - dt * 12);
  coils.forEach((c, i) => { c.material.emissiveIntensity = 1.2 + Math.sin(t * 6 + i) * 0.4 + (fireCool > 0.15 ? 1.5 : 0); });

  for (const l of lights) {
    l.light.intensity = l.flicker && Math.sin(t * 13 + l.seed) + Math.sin(t * 31 + l.seed * 2) > 1.6 ? l.base * 0.25 : l.base * (0.9 + Math.sin(t * 2 + l.seed) * 0.1);
  }
  tex.lava.offset.set(t * 0.03, Math.sin(t * 0.4) * 0.05);
  MATS.lava.emissiveIntensity = 1.4 + Math.sin(t * 1.7) * 0.25;
  ring.rotation.z = t * 0.8; core.material.opacity = 0.35 + Math.sin(t * 3) * 0.12;
  rift.rotation.y = Math.sin(t * 0.3) * 0.4;
  riftLight.intensity = 35 + Math.sin(t * 5) * 8;
  for (const s of sparks) {
    const u = s.userData; u.a += dt * u.sp;
    s.position.set(Math.cos(u.a) * u.r, Math.sin(u.a * 1.3) * u.r, Math.sin(u.a) * 0.1);
  }
  for (let i = impacts.length - 1; i >= 0; i--) {
    const m = impacts[i], u = m.userData;
    u.t -= dt; u.v[1] -= 9 * dt;
    m.position.x += u.v[0] * dt; m.position.y += u.v[1] * dt; m.position.z += u.v[2] * dt;
    if (u.t <= 0) { scene.remove(m); impacts.splice(i, 1); }
  }
  husks?.forEach((h, i) => poseHusk(huskModels[i], h, now));
  hurtFlash = Math.max(0, hurtFlash - dt * 1.5);
  if (player) updateHud();

  gl.autoClear = true;
  gl.render(scene, camera);
  gl.autoClear = false;
  gl.clearDepth();
  gl.render(gunScene, gunCamera);
  requestAnimationFrame(frame);
}

function tick(dt) {
  const cmd = input.command();
  const wasGrounded = player.grounded;
  const ev = stepPlayer(player, cmd, dt, world);
  if (ev.includes('jumped')) sound.jump();
  if (ev.includes('landed')) sound.land();
  if (ev.includes('fell')) return die('You fell into the burning pit.');

  // footsteps
  const speed = Math.hypot(player.vel[0], player.vel[2]);
  if (player.grounded && speed > 1) {
    stepT -= dt * speed;
    if (stepT <= 0) { sound.step(player.crouching); stepT = player.crouching ? 1.4 : 2.1; }
  }

  // checkpoints and exit
  const cell = cellAt(map, player.pos[0], player.pos[2]);
  if (cell?.checkpoint && checkpoint !== map.checkpoints[1]) {
    checkpoint = map.checkpoints.find(c => Math.floor(c.x / CELL) === cell.x && Math.floor(c.z / CELL) === cell.z) || checkpoint;
    toast('Checkpoint');
  }
  if (cell?.exit) return win();

  fireCool = Math.max(0, fireCool - dt);
  if (cmd.fire && fireCool === 0) { shoot(); fireCool = FIRE_INTERVAL; }

  for (const h of husks) {
    for (const e of updateHusk(h, dt, [player], world, map)) {
      if (e === 'alert') sound.huskAlert();
      else if (e.type === 'attack') {
        player.health -= e.damage; hurtFlash = 0.8; sound.hurt();
        if (player.health <= 0) return die('A Husk tore you apart.');
      }
    }
  }
}

let toastTimer;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
}

function die(reason) {
  state = 'dead'; player.dead = true;
  $('#deathReason').textContent = reason;
  showScreen('deathScreen');
  input.resetTouch();
  document.exitPointerLock?.();
}

function win() {
  state = 'won'; sound.rift();
  const secs = (performance.now() - startTime) / 1000;
  $('#winStats').textContent = `Time ${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')} · Husks destroyed ${kills}/${husks.length}`;
  showScreen('winScreen');
  input.resetTouch();
  document.exitPointerLock?.();
}

// ---------- menus ----------
function play() {
  sound.start();
  if (state !== 'playing') {
    if (state === 'dead') respawn(false);
    if (state === 'won' || state === 'menu') respawn(true);
    state = 'playing';
  }
  showScreen(null);
  if (TOUCH) {
    input.resetTouch();
    // full screen, sideways: best effort, some browsers refuse
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    }
  } else input.lock();
}

function pause() {
  if (state !== 'playing') return;
  state = 'paused'; input.resetTouch(); showScreen('pauseScreen');
}
$('#tPause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
// leaving the app (switching apps, locking the phone) pauses the game
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('#startBtn').onclick = play;
$('#retryBtn').onclick = play;
$('#againBtn').onclick = () => { state = 'menu'; play(); };
$('#resumeBtn').onclick = play;
$('#restartBtn').onclick = () => { state = 'menu'; play(); };
input.onLockChange = locked => {
  if (!locked && state === 'playing') { state = 'paused'; showScreen('pauseScreen'); }
};
canvas.addEventListener('click', () => { if (!TOUCH && state === 'playing' && !input.locked) input.lock(); });

const sens = $('#sens');
sens.value = Math.round(input.sensitivity * 10000);
sens.oninput = () => input.setSensitivity(sens.value / 10000);
const tsens = $('#touchSens');
tsens.value = Math.round(input.touchSens * 1000);
tsens.oninput = () => input.setTouchSensitivity(tsens.value / 1000);
$('#invert').checked = input.invertY;
$('#invert').onchange = e => input.setInvert(e.target.checked);

function resize() {
  const w = innerWidth, h = innerHeight;
  gl.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  gunCamera.aspect = w / h; gunCamera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

respawn(true);
state = 'menu';
showScreen('startScreen');
requestAnimationFrame(frame);

// small debug hook for automated tests
window.__rift = { get player() { return player; }, get state() { return state; }, get husks() { return husks; }, input };

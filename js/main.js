// Rift Outpost — game loop, level building, weapon and HUD.
import * as THREE from '../vendor/three/three.min.js';
import { parseMap, buildBoxes, LIGHTS, HINTS, RELICS, ZONES, CELL, WALL_TOP, BOTTOM, cellAt } from './map.js';
import { World, newPlayer, stepPlayer, eyeOf, P } from './physics.js';
import { newHusk, updateHusk, makeHuskModel, poseHusk, rayHitsHusk } from './enemies.js';
import { makeTextures } from './textures.js';
import { Input, isTouchDevice } from './input.js';
import { Sound } from './audio.js';

const $ = s => document.querySelector(s);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const FIXED_DT = 1 / 60;          // physics runs at a fixed rate (keeps multiplayer in sync later)
const FIRE_INTERVAL = 0.28;
const AIR = { colour: 0x060607, fog: 0.065 }, UNDERWATER = { colour: 0x05211f, fog: 0.2 };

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
scene.background = new THREE.Color(AIR.colour);
scene.fog = new THREE.FogExp2(AIR.colour, AIR.fog);
const camera = new THREE.PerspectiveCamera(78, 1, 0.05, 120);
camera.rotation.order = 'YXZ';
scene.add(camera);

// catacombs: barely any ambient light, so the torches and the player's lantern do the work
scene.add(new THREE.HemisphereLight(0x60708a, 0x140d08, 0.6));
scene.add(new THREE.AmbientLight(0x2a2420, 0.6));
const lantern = new THREE.PointLight(0xffd2a0, 4.5, 10, 1.8);
lantern.position.set(0.25, -0.15, 0.1);
camera.add(lantern);

// ---------- level ----------
const map = parseMap();
const boxes = buildBoxes(map);
const world = new World(boxes);
const tex = makeTextures();

const ironMat = new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.7, metalness: 0.5 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2616, roughness: 1 });
const charMat = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 1 });
const waxMat = new THREE.MeshStandardMaterial({ color: 0xcfc4a0, roughness: 0.9, emissive: 0x4a2c10, emissiveIntensity: 0.7 });
const MATS = {
  wall: new THREE.MeshStandardMaterial({ map: tex.wall, roughness: 0.95 }),
  wet: new THREE.MeshStandardMaterial({ map: tex.wet, roughness: 0.55 }),
  bones: new THREE.MeshStandardMaterial({ map: tex.bones, roughness: 0.85 }),
  floor: new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.9 }),
  floor2: new THREE.MeshStandardMaterial({ map: tex.floor2, roughness: 0.9,
    emissive: 0xffffff, emissiveMap: tex.floor2, emissiveIntensity: 0.15 }),
  ceil: new THREE.MeshStandardMaterial({ map: tex.ceil, roughness: 1 }),
  vent: new THREE.MeshStandardMaterial({ map: tex.vent, roughness: 1 }),
  stair: new THREE.MeshStandardMaterial({ map: tex.stair, roughness: 0.85 }),
  walkway: new THREE.MeshStandardMaterial({ map: tex.walkway, roughness: 0.85 }),
  crate: new THREE.MeshStandardMaterial({ map: tex.crate, roughness: 0.8 }),
  lava: new THREE.MeshStandardMaterial({ map: tex.lava, emissive: 0xffffff, emissiveMap: tex.lava, emissiveIntensity: 1.6, roughness: 1 }),
  rift: new THREE.MeshStandardMaterial({ map: tex.floor2, roughness: 0.9 }),
  // dark, glassy water: the ripples only show where torchlight or moonlight glints off them
  water: new THREE.MeshStandardMaterial({ color: 0x163c3c, emissive: 0x06302b, emissiveIntensity: 0.5, roughness: 0.14, metalness: 0.35, transparent: true, opacity: 0.8,
    normalMap: tex.ripples, normalScale: new THREE.Vector2(0.55, 0.55), side: THREE.DoubleSide, depthWrite: false }),
  iron: ironMat,
};

// Geometry is collected per material and merged, so the whole level is a dozen draw calls.
const groups = {};
const groupOf = mat => groups[mat] || (groups[mat] = { pos: [], nor: [], uv: [] });

/** Add the faces of a box (those for which visible(normal) is true) with world-space texture coordinates. */
function addBox(g, [x0, y0, z0], [x1, y1, z1], visible = null) {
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
    if (visible && !visible(n)) continue;
    const uvOf = p => n[0] ? [p[2] / 2, p[1] / 2] : n[1] ? [p[0] / 2, p[2] / 2] : [p[0] / 2, p[1] / 2];
    for (const i of [0, 1, 2, 0, 2, 3]) { g.pos.push(...q[i]); g.nor.push(...n); g.uv.push(...uvOf(q[i])); }
  }
}

function buildLevel() {
  const openCell = (x, z) => { const c = map.cells[z] && map.cells[z][x]; return c && !c.solid ? c : null; };
  for (const b of boxes) {
    if (b.kind === 'window') continue;                    // drawn below, as a wall with a barred opening
    const here = cellAt(map, (b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2);
    // only faces that can be seen from somewhere you can stand (saves most of the triangles)
    addBox(groupOf(b.mat), b.min, b.max, n => {
      const up = n[1] > 0, down = n[1] < 0, next = n[1] ? null : openCell(here.x + n[0], here.z + n[2]);
      switch (b.kind) {
        case 'wall': return !!next;
        case 'floor': case 'lava': return up || (!!next && next.floor < here.floor);
        case 'ceil': return down || (!!next && (next.sky || next.ceil > here.ceil));
        case 'water': return up && b.max[1] === b.surface;
        default: return !down;                            // crates
      }
    });
  }

  // windows: a thin wall on the outer edge of the alcove with a barred opening to the night outside
  const THICK = 0.3, SILL = 0.95, HEAD = 2.5, JAMB = 0.2;
  for (const c of map.cells.flat().filter(c => c.window)) {
    const x0 = c.x * CELL, z0 = c.z * CELL, [dx, dz] = c.out;
    // a0..a1 runs along the wall, t0..t1 into it (measured from its outer face)
    const part = (a0, a1, y0, y1, t0 = 0, t1 = THICK) => {
      if (dx) {
        const edge = dx > 0 ? x0 + CELL : x0, xa = edge - dx * t0, xb = edge - dx * t1;
        return [[Math.min(xa, xb), y0, z0 + a0], [Math.max(xa, xb), y1, z0 + a1]];
      }
      const edge = dz > 0 ? z0 + CELL : z0, za = edge - dz * t0, zb = edge - dz * t1;
      return [[x0 + a0, y0, Math.min(za, zb)], [x0 + a1, y1, Math.max(za, zb)]];
    };
    const wall = groupOf('wall'), iron = groupOf('iron'), mid = (SILL + HEAD) / 2;
    addBox(wall, ...part(0, CELL, BOTTOM, SILL));
    addBox(wall, ...part(0, CELL, HEAD, WALL_TOP));
    addBox(wall, ...part(0, JAMB, SILL, HEAD));
    addBox(wall, ...part(CELL - JAMB, CELL, SILL, HEAD));
    for (let i = 1; i <= 4; i++) {
      const a = JAMB + (CELL - 2 * JAMB) * i / 5;
      addBox(iron, ...part(a - 0.025, a + 0.025, SILL, HEAD, 0.12, 0.17));
    }
    addBox(iron, ...part(JAMB, CELL - JAMB, mid - 0.025, mid + 0.025, 0.11, 0.18));
  }

  for (const [mat, g] of Object.entries(groups)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    const mesh = new THREE.Mesh(geo, MATS[mat] || MATS.floor);
    if (mat === 'water') mesh.renderOrder = -1;           // before the flames and dust, so they show against it
    scene.add(mesh);
  }
}
buildLevel();

// the night outside: a painted sphere that travels with the camera, so it is always far away.
// It only ever shows through the windows and above the rooms that are open to the sky.
const sky = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16),
  new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
sky.renderOrder = -2; sky.frustumCulled = false;
scene.add(sky);

// ---------- light: wall torches, candles, the glow of the pit, moonlight ----------
// soft round dot, used for the halo around each flame and for the dust motes
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const FIRE_STYLE = { fog: false, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
// teardrop outline of a flame (radius, height), spun around its axis
const flameShape = [[0, 0], [0.045, 0.02], [0.07, 0.08], [0.06, 0.16], [0.032, 0.25], [0, 0.34]].map(([r, y]) => new THREE.Vector2(r, y));
const flameOuter = new THREE.LatheGeometry(flameShape, 8), flameCore = new THREE.LatheGeometry(flameShape, 6);
const flameMats = new Map();        // one set of materials per flame colour

/** A small flame: a bright core inside a glowing teardrop, with a soft halo. Its base sits at the group's origin. */
function makeFlame(color, size) {
  if (!flameMats.has(color)) {
    flameMats.set(color, {
      outer: new THREE.MeshBasicMaterial({ color, opacity: 0.85, ...FIRE_STYLE }),
      core: new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xfff2c0), 0.75), ...FIRE_STYLE }),
      halo: new THREE.SpriteMaterial({ map: glowTex, color, opacity: 0.55, ...FIRE_STYLE }),
    });
  }
  const m = flameMats.get(color), f = new THREE.Group();
  const core = new THREE.Mesh(flameCore, m.core);
  core.scale.set(0.5, 0.6, 0.5); core.position.y = 0.02;
  // the halo stays smaller than the gap to the wall, so the wall never cuts it off
  const halo = new THREE.Sprite(m.halo);
  halo.scale.setScalar(0.62); halo.position.y = 0.14;
  f.add(new THREE.Mesh(flameOuter, m.outer), core, halo);
  f.scale.setScalar(size);
  f.userData.size = size;
  scene.add(f);
  return f;
}

// The level has dozens of light sources but the renderer is given only a few lights: each
// frame they are handed to the nearest sources and faded in and out with distance.
const POOL = 8, LIGHT_FAR = 24, FLAME_FAR = 44;
const pool = Array.from({ length: POOL }, () => { const l = new THREE.PointLight(0xffffff, 0, 13, 1.8); scene.add(l); return l; });
const sources = [];      // { x, y, z, color, base, range, seed, steady, flames, off }

// torch brackets and candles never move, so they are merged into one mesh per material
const fixtures = { iron: { pos: [], nor: [] }, wood: { pos: [], nor: [] }, char: { pos: [], nor: [] }, wax: { pos: [], nor: [] } };
function bake(mesh, parent, into) {
  parent.add(mesh); parent.updateMatrixWorld(true);
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed();
  for (const v of geo.attributes.position.array) into.pos.push(v);
  for (const v of geo.attributes.normal.array) into.nor.push(v);
  geo.dispose();
}
const SIDE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const bracketGeo = new THREE.BoxGeometry(0.07, 0.07, 0.22), shaftGeo = new THREE.CylinderGeometry(0.035, 0.022, 0.6, 7);
const headGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.14, 8);

for (const L of LIGHTS) {
  const cell = map.cells[Math.floor(L.cell[1])][Math.floor(L.cell[0])];
  const [dx, dz] = SIDE[L.side] || [0, 0];
  const x = (L.cell[0] + 0.5) * CELL, z = (L.cell[1] + 0.5) * CELL, floorY = Math.max(cell.floor, 0);
  const src = { x, y: L.y === undefined ? 0.5 : L.y, z, color: new THREE.Color(L.color), base: L.intensity, range: L.range || 13,
    seed: Math.random() * 100, steady: L.type === 'glow' || L.type === 'moon', flames: [], off: false };
  const g = new THREE.Group();
  g.rotation.y = Math.atan2(-dx, -dz);          // the group's +z points out of the wall, into the room
  if (L.type === 'torch') {
    g.position.set(x + dx * CELL / 2, floorY + 2.05, z + dz * CELL / 2);
    const bracket = new THREE.Mesh(bracketGeo); bracket.position.set(0, -0.12, 0.1);
    const shaft = new THREE.Mesh(shaftGeo); shaft.rotation.x = 0.35; shaft.position.set(0, 0, 0.23);
    const head = new THREE.Mesh(headGeo); head.rotation.x = 0.35; head.position.set(0, 0.27, 0.325);
    bake(bracket, g, fixtures.iron); bake(shaft, g, fixtures.wood); bake(head, g, fixtures.char);
    const flame = makeFlame(L.color, 1);
    flame.position.copy(g.localToWorld(new THREE.Vector3(0, 0.32, 0.345)));
    src.flames.push(flame);
    g.localToWorld(new THREE.Vector3(0, 0.45, 0.6)).toArray(src._p = []);
  } else if (L.type === 'candles') {
    g.position.set(x + dx * (CELL / 2 - 0.2), floorY, z + dz * (CELL / 2 - 0.2));
    for (const [ox, oz, h] of [[0, 0, 0.17], [0.11, 0.05, 0.1], [-0.1, 0.06, 0.07]]) {
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, h, 7)); wax.position.set(ox, h / 2, oz);
      bake(wax, g, fixtures.wax);
      const flame = makeFlame(L.color, 0.3);
      flame.position.copy(g.localToWorld(new THREE.Vector3(ox, h, oz)));
      src.flames.push(flame);
    }
    g.localToWorld(new THREE.Vector3(0, 0.4, 0.3)).toArray(src._p = []);
  }
  if (src._p) { [src.x, src.y, src.z] = src._p; delete src._p; }
  sources.push(src);
}
for (const [name, mat] of [['iron', ironMat], ['wood', woodMat], ['char', charMat], ['wax', waxMat]]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(fixtures[name].pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(fixtures[name].nor, 3));
  scene.add(new THREE.Mesh(geo, mat));
}

function updateLights(t) {
  const c = camera.position;
  for (const s of sources) {
    s.d = s.off ? Infinity : Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z);
    // fire never burns evenly: torches and candles flicker, the rest only swells and fades
    s.f = s.steady ? 0.92 + Math.sin(t * 1.7 + s.seed) * 0.08
      : 0.82 + Math.sin(t * 9 + s.seed) * 0.09 + Math.sin(t * 23 + s.seed * 1.7) * 0.06 + Math.sin(t * 47 + s.seed * 3.1) * 0.03;
    const near = s.d < FLAME_FAR;
    for (let i = 0; i < s.flames.length; i++) {
      const fl = s.flames[i], k = fl.userData.size;
      fl.visible = near;
      if (!near) continue;
      fl.scale.set(k * (0.9 + s.f * 0.12), k * (0.55 + s.f * 0.55 + Math.sin(t * 31 + s.seed + i * 2) * 0.06), k * (0.9 + s.f * 0.12));
      fl.rotation.z = Math.sin(t * 5 + s.seed + i) * 0.12;
    }
  }
  sources.sort((a, b) => a.d - b.d);
  // a light fades out before it is dropped for a nearer one, so nothing pops
  const limit = Math.min(LIGHT_FAR, sources.length > POOL ? sources[POOL].d : Infinity);
  for (let i = 0; i < POOL; i++) {
    const s = sources[i], l = pool[i];
    const fade = s ? clamp((limit - s.d) / 5, 0, 1) : 0;
    if (!fade) { l.intensity = 0; continue; }
    l.position.set(s.x, s.y, s.z); l.color.copy(s.color); l.distance = s.range;
    l.intensity = s.base * s.f * fade;
  }
}

// dust motes drifting around the player
const DUST = 140, DUST_BOX = 12, dustPos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST * 3; i++) dustPos[i] = (Math.random() - 0.5) * (i % 3 === 1 ? 3.6 : DUST_BOX);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffd6a0, size: 0.05, transparent: true, opacity: 0.4, depthWrite: false }));
dust.frustumCulled = false;
scene.add(dust);
function wrapDust(i, centre, half) {
  if (dustPos[i] < centre - half) dustPos[i] += half * 2;
  else if (dustPos[i] > centre + half) dustPos[i] -= half * 2;
}

// ---------- things to find ----------
// field notes left by the survey team: a small glowing shard hanging in the air
const relicMat = new THREE.MeshStandardMaterial({ color: 0x103a36, emissive: 0x4fffe0, emissiveIntensity: 1.6, roughness: 0.3 });
const relicHalo = new THREE.SpriteMaterial({ map: glowTex, color: 0x4fffe0, opacity: 0.5, ...FIRE_STYLE });
const relicGeo = new THREE.OctahedronGeometry(0.16);
const relics = RELICS.map(r => {
  const cell = map.cells[r.cell[1]][r.cell[0]];
  const x = (r.cell[0] + 0.5) * CELL, z = (r.cell[1] + 0.5) * CELL;
  const y = r.y === undefined ? Math.max(cell.floor, cell.water === undefined ? -99 : cell.water) + 1.05 : r.y;
  const group = new THREE.Group(), halo = new THREE.Sprite(relicHalo);
  halo.scale.setScalar(0.9);
  group.add(new THREE.Mesh(relicGeo, relicMat), halo);
  group.position.set(x, y, z);
  scene.add(group);
  const src = { x, y, z, color: new THREE.Color(0x4fffe0), base: 4, range: 6, seed: Math.random() * 100, steady: true, flames: [], off: false };
  sources.push(src);
  return { text: r.text, x, y, z, group, src, found: false };
});

// checkpoints: a ring of pale light on the floor, brighter on the one you will return to
const ringGeo = new THREE.RingGeometry(0.5, 0.62, 28);
const marks = map.checkpoints.filter(c => !cellAt(map, c.x, c.z).start).map(c => {
  const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7fb8ff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(c.x, c.y + 0.03, c.z);
  scene.add(mesh);
  return { at: c, mesh };
});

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
scene.add(rift);
// its light takes its turn in the pool like any other source
sources.push({ x: map.exit.x, y: 1.6, z: map.exit.z, color: new THREE.Color(0xff3080), base: 40, range: 12, seed: 0, steady: true, flames: [], off: false });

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
let state = 'menu'; // menu | playing | paused | dead | won
let lastCell = null, zone = null, submerged = false, mapOpen = false, wasSwimming = false;

// what the player has seen so far, for the map
const seen = new Uint8Array(map.width * map.depth);
const openTotal = map.cells.flat().filter(c => !c.solid && !c.deadly).length;
let seenCount = 0;
function mark(c) {
  if (!c || c.solid || c.deadly || seen[c.z * map.width + c.x]) return;
  seen[c.z * map.width + c.x] = 1; seenCount++;
}
/** You see the cell you stand in, straight down each passage, and the cells to either side of those. */
function reveal(cell) {
  mark(cell);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let i = 1; i <= 5; i++) {
      const c = map.cells[cell.z + dz * i] && map.cells[cell.z + dz * i][cell.x + dx * i];
      if (!c || c.solid) break;
      mark(c);
      mark(map.cells[c.z + dx] && map.cells[c.z + dx][c.x + dz]);
      mark(map.cells[c.z - dx] && map.cells[c.z - dx][c.x - dz]);
    }
  }
}
const zoneAt = c => ZONES.find(z => c.x >= z.x0 && c.x <= z.x1 && c.z >= z.z0 && c.z <= z.z1) || null;

function spawnHusks() {
  for (const m of huskModels) scene.remove(m.root);
  husks = map.enemies.map((e, i) => newHusk(e, i));
  huskModels = husks.map(() => { const m = makeHuskModel(); scene.add(m.root); return m; });
}

function respawn(full) {
  const at = full ? map.start : checkpoint;
  player = newPlayer({ x: at.x, y: at.y, z: at.z });
  input.yaw = full ? -Math.PI / 2 : Math.PI;  // start facing east toward the tunnel
  input.pitch = 0; input.crouchToggle = false;
  lastCell = null;
  sound.underwater(false);
  if (full) {
    spawnHusks(); kills = 0; startTime = performance.now(); checkpoint = map.start; zone = null;
    seen.fill(0); seenCount = 0;
    for (const r of relics) { r.found = false; r.group.visible = true; r.src.off = false; }
  }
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
let hintText = '', noteText = '', noteUntil = 0, discoverText = '';
const tipsShown = new Set();
/** Show a message in the hint box for a while (it takes priority over the standing hints). */
function note(text, seconds) { noteText = text; noteUntil = performance.now() + seconds * 1000; }
/** A one-off explanation, shown the first time something new happens. */
function tip(id, text, touchText) {
  if (tipsShown.has(id)) return;
  tipsShown.add(id);
  note((TOUCH && touchText) || text, 9);
}

function updateHud() {
  $('#health').textContent = Math.max(0, Math.ceil(player.health));
  $('#healthBar').style.width = Math.max(0, player.health) + '%';
  $('#hurt').style.opacity = Math.min(0.7, hurtFlash);
  const breathless = player.air < P.air - 0.01;
  $('#air').classList.toggle('show', breathless);
  if (breathless) {
    $('#airBar').style.width = (player.air / P.air * 100) + '%';
    $('#air').classList.toggle('low', player.air < 4);
  }
  let text = noteText;
  if (performance.now() >= noteUntil) {
    const cx = Math.floor(player.pos[0] / CELL), cz = Math.floor(player.pos[2] / CELL);
    const h = HINTS.find(({ area: [x0, z0, x1, z1] }) => cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1);
    text = h ? (TOUCH && h.touch) || h.text : '';
  }
  if (text !== hintText) { hintText = text; $('#hint').textContent = text; $('#hint').classList.toggle('show', !!text); }
  const posture = player.swimming ? (player.underwater ? 'DIVING' : 'SWIMMING') : player.crouching ? 'CROUCH' : 'STAND';
  $('#stance').textContent = posture + (Math.abs(player.lean) > 0.3 ? (player.lean < 0 ? ' · LEAN ◀' : ' · LEAN ▶') : '');
  const d = `NOTES ${relics.filter(r => r.found).length}/${relics.length} · EXPLORED ${Math.floor(seenCount / openTotal * 100)}%`;
  if (d !== discoverText) { discoverText = d; $('#discover').textContent = d; }
}

function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  document.body.classList.toggle('playing', !id);   // phone controls only show while playing
}

// ---------- the map: only what you have seen so far ----------
const mapCanvas = $('#automap'), mapCtx = mapCanvas.getContext('2d');
function setMap(open) {
  mapOpen = open;
  mapCanvas.classList.toggle('show', open);
  $('#tMap').classList.toggle('active', open);
}
function cellColour(c) {
  if (c.exit) return '#ff5aa0';
  if (c.water !== undefined) {
    if (c.sky) return '#6aa3b8';
    return c.ceil < c.water ? '#12303c' : c.water - c.floor > 1.3 ? '#1c4a58' : c.water - c.floor > 0.5 ? '#2c6f78' : '#3d8f94';
  }
  if (c.sky) return '#9aa7bd';
  if (c.ceil - c.floor < 1.5) return '#5e5444';
  return c.floor > 0 ? '#a8936c' : '#8a7a5e';
}
function drawMap() {
  const w = mapCanvas.width, h = mapCanvas.height, g = mapCtx;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(6,5,4,0.84)'; g.fillRect(0, 0, w, h);
  // the whole labyrinth if it fits; on a small screen, a closer view that follows you
  const fit = Math.floor(Math.min(w / (map.width + 2), (h - 50) / (map.depth + 1)));
  const s = Math.max(fit, 9), px = player.pos[0] / CELL, pz = player.pos[2] / CELL;
  const ox = s === fit ? (w - s * map.width) / 2 : clamp(w / 2 - px * s, w - s * map.width - 12, 12);
  const oz = s === fit ? 38 + (h - 50 - s * map.depth) / 2 : clamp(h / 2 - pz * s, h - s * map.depth - 12, 44);
  for (let z = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++) {
    if (!seen[z * map.width + x]) continue;
    const c = map.cells[z][x];
    g.fillStyle = cellColour(c);
    g.fillRect(ox + x * s, oz + z * s, s, s);
    if (c.window) {                                     // a bright edge where you can see out
      g.fillStyle = '#cfe0ff';
      g.fillRect(ox + x * s + (c.out[0] > 0 ? s - 2 : 0), oz + z * s + (c.out[1] > 0 ? s - 2 : 0), c.out[0] ? 2 : s, c.out[1] ? 2 : s);
    }
  }
  g.lineWidth = 1.5;
  for (const m of marks) {
    if (!seen[Math.floor(m.at.z / CELL) * map.width + Math.floor(m.at.x / CELL)]) continue;
    g.strokeStyle = m.at === checkpoint ? '#bfe0ff' : '#5f86b8';
    g.beginPath(); g.arc(ox + m.at.x / CELL * s, oz + m.at.z / CELL * s, s * 0.32, 0, 7); g.stroke();
  }
  g.fillStyle = '#4fffe0';
  for (const r of relics.filter(r => r.found)) {
    const x = ox + r.x / CELL * s, y = oz + r.z / CELL * s, k = s * 0.36;
    g.beginPath(); g.moveTo(x, y - k); g.lineTo(x + k, y); g.lineTo(x, y + k); g.lineTo(x - k, y); g.fill();
  }
  // you: an arrow pointing the way you face
  const ax = -Math.sin(player.yaw), az = -Math.cos(player.yaw), k = Math.max(7, s * 0.8);
  const cx = ox + px * s, cz = oz + pz * s;
  g.fillStyle = '#ffd27a'; g.strokeStyle = '#201408'; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(cx + ax * k, cz + az * k);
  g.lineTo(cx - ax * k * 0.6 - az * k * 0.55, cz - az * k * 0.6 + ax * k * 0.55);
  g.lineTo(cx - ax * k * 0.6 + az * k * 0.55, cz - az * k * 0.6 - ax * k * 0.55);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#d9a65a'; g.font = '600 15px Georgia, serif'; g.textAlign = 'center';
  g.fillText(`${(zone && zone.name) || 'The First Crypt'}  ·  ${discoverText}`, w / 2, 26);
}
addEventListener('keydown', e => {
  if (e.code !== 'KeyM' && e.code !== 'Tab') return;
  e.preventDefault();
  if (!e.repeat && state === 'playing') setMap(!mapOpen);
});
$('#tMap').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setMap(!mapOpen); });

// ---------- main loop ----------
let last = performance.now(), acc = 0, gunKick = 0, bob = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const t = now / 1000;

  if (state === 'playing') {
    acc += dt;
    while (acc >= FIXED_DT && state === 'playing') { tick(FIXED_DT); acc -= FIXED_DT; }
  }

  // camera follows the player's eyes, with lean roll and a gentle walk bob
  if (player) {
    const e = eyeOf(player);
    const speed = Math.hypot(player.vel[0], player.vel[2]);
    if (player.grounded) bob += dt * speed * 1.9;
    const bobY = player.swimming ? Math.sin(t * 1.6) * 0.03 : player.grounded ? Math.sin(bob * 2) * 0.035 * Math.min(1, speed / 4) : 0;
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

  // under the surface everything closes in, green and murky
  const camCell = cellAt(map, camera.position.x, camera.position.z);
  const under = !!camCell && camCell.water !== undefined && camera.position.y < camCell.water;
  if (under !== submerged) {
    submerged = under;
    const look = under ? UNDERWATER : AIR;
    scene.fog.color.setHex(look.colour); scene.fog.density = look.fog; scene.background.setHex(look.colour);
    sky.visible = !under;
    $('#underwater').classList.toggle('show', under);
  }

  updateLights(t);
  lantern.intensity = 4.5 * (0.92 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 17.9) * 0.03);
  sky.position.copy(camera.position);
  // dust sinks slowly and wraps around so there is always some near the camera
  for (let i = 0; i < DUST; i++) {
    const k = i * 3;
    dustPos[k] += Math.sin(t * 0.4 + i) * 0.06 * dt;
    dustPos[k + 1] -= (0.03 + (i % 5) * 0.008) * dt;
    dustPos[k + 2] += Math.cos(t * 0.3 + i * 1.7) * 0.06 * dt;
    wrapDust(k, camera.position.x, DUST_BOX / 2);
    wrapDust(k + 1, camera.position.y, 1.8);
    wrapDust(k + 2, camera.position.z, DUST_BOX / 2);
  }
  dustGeo.attributes.position.needsUpdate = true;

  tex.lava.offset.set(t * 0.03, Math.sin(t * 0.4) * 0.05);
  MATS.lava.emissiveIntensity = 1.4 + Math.sin(t * 1.7) * 0.25;
  tex.ripples.offset.set(t * 0.012, t * 0.02);
  ring.rotation.z = t * 0.8; core.material.opacity = 0.35 + Math.sin(t * 3) * 0.12;
  rift.rotation.y = Math.sin(t * 0.3) * 0.4;
  for (const s of sparks) {
    const u = s.userData; u.a += dt * u.sp;
    s.position.set(Math.cos(u.a) * u.r, Math.sin(u.a * 1.3) * u.r, Math.sin(u.a) * 0.1);
  }
  relics.forEach((r, i) => {
    if (r.found) return;
    r.group.rotation.y = t * 1.2 + i;
    r.group.position.y = r.y + Math.sin(t * 1.5 + i) * 0.07;
  });
  for (const m of marks) m.mesh.material.opacity = m.at === checkpoint ? 0.75 + Math.sin(t * 2) * 0.15 : 0.3;
  for (let i = impacts.length - 1; i >= 0; i--) {
    const m = impacts[i], u = m.userData;
    u.t -= dt; u.v[1] -= 9 * dt;
    m.position.x += u.v[0] * dt; m.position.y += u.v[1] * dt; m.position.z += u.v[2] * dt;
    if (u.t <= 0) { scene.remove(m); impacts.splice(i, 1); }
  }
  // creatures far off in the dark are not drawn at all
  husks?.forEach((h, i) => {
    const near = Math.hypot(h.pos[0] - camera.position.x, h.pos[2] - camera.position.z) < 34;
    huskModels[i].root.visible = near;
    if (near) poseHusk(huskModels[i], h, now);
  });
  hurtFlash = Math.max(0, hurtFlash - dt * 1.5);
  if (player) updateHud();
  if (mapOpen && player) drawMap();

  gl.autoClear = true;
  gl.render(scene, camera);
  gl.autoClear = false;
  gl.clearDepth();
  gl.render(gunScene, gunCamera);
  requestAnimationFrame(frame);
}

function tick(dt) {
  const cmd = input.command();
  const ev = stepPlayer(player, cmd, dt, world);
  for (const e of ev) {
    if (e === 'jumped') sound.jump();
    else if (e === 'landed') sound.land();
    else if (e === 'splash') sound.splash();
    else if (e === 'submerged') sound.underwater(true);
    else if (e === 'surfaced') { sound.underwater(false); if (player.air < P.air * 0.6) sound.gasp(); }
  }
  if (ev.includes('fell')) return die('You fell into the burning pit.');
  if (ev.includes('drowned')) return die('You ran out of air.');
  // a crouch left switched on would drag you straight to the bottom
  if (player.swimming && !wasSwimming) input.crouchToggle = false;
  wasSwimming = player.swimming;
  if (player.swimming) tip('swim', 'Deep water: you swim, and you go where you look. Hold Space to rise, C to dive. Watch your air.',
    'Deep water: you swim, and you go where you look. Hold JUMP to rise, tap CROUCH to dive. Watch your air.');
  else if (player.depth > 0.2) tip('wade', 'A flooded passage. Water slows you down, and it gets deeper further in.');

  // footsteps, wading and swimming strokes
  const speed = Math.hypot(player.vel[0], player.vel[2]);
  if (player.swimming) {
    if (Math.hypot(player.vel[0], player.vel[1], player.vel[2]) > 0.9) {
      stepT -= dt * 3;
      if (stepT <= 0) { sound.stroke(player.underwater); stepT = 2.4; }
    }
  } else if (player.grounded && speed > 1) {
    stepT -= dt * speed;
    if (stepT <= 0) {
      if (player.depth > 0.15) sound.wade(player.depth); else sound.step(player.crouching);
      stepT = player.crouching ? 1.4 : 2.1;
    }
  }

  // entering a new cell: the map fills in, zones are announced, checkpoints are taken
  const cell = cellAt(map, player.pos[0], player.pos[2]);
  if (cell && cell !== lastCell) {
    lastCell = cell;
    reveal(cell);
    const z = zoneAt(cell);
    if (z && z !== zone) { zone = z; toast(z.name); }
    if (cell.checkpoint) {
      const at = map.checkpoints.find(c => Math.floor(c.x / CELL) === cell.x && Math.floor(c.z / CELL) === cell.z);
      if (at && at !== checkpoint) { checkpoint = at; player.health = 100; toast('Checkpoint'); sound.chime(); }
    }
    if (cell.exit) return win();
  }

  for (const r of relics) {
    if (r.found || Math.hypot(r.x - player.pos[0], r.z - player.pos[2]) > 1.1) continue;
    if (r.y < player.pos[1] - 0.6 || r.y > player.pos[1] + player.height + 0.7) continue;
    r.found = true; r.group.visible = false; r.src.off = true;
    sound.relic(); note(r.text, 10);
  }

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
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function die(reason) {
  state = 'dead'; player.dead = true;
  $('#deathReason').textContent = reason;
  setMap(false);
  showScreen('deathScreen');
  input.resetTouch();
  document.exitPointerLock?.();
}

function win() {
  state = 'won'; sound.rift();
  const secs = (performance.now() - startTime) / 1000;
  $('#winStats').textContent = `Time ${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')} · ` +
    `Husks destroyed ${kills}/${husks.length} · Field notes ${relics.filter(r => r.found).length}/${relics.length} · ` +
    `Explored ${Math.floor(seenCount / openTotal * 100)}%`;
  setMap(false);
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
  playedAt = performance.now();
  if (TOUCH) input.resetTouch(); else input.lock();
  enterFullscreen();
}

// Full screen. On a phone it is for the space (and to turn the screen sideways). On a computer
// it is what makes Ctrl safe as a crouch key: only in full screen will the browser hand
// Ctrl+W (close tab), Ctrl+T and Ctrl+N to the game instead of acting on them.
// Best effort: some browsers refuse, and Firefox cannot lock the keyboard.
const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC', 'KeyX', 'KeyM', 'KeyT', 'KeyN', 'KeyR', 'KeyF', 'KeyG',
  'KeyH', 'KeyJ', 'KeyL', 'KeyP', 'KeyU', 'KeyO', 'Tab', 'Space'];
let playedAt = 0;
function enterFullscreen() {
  const el = document.documentElement;
  if (!el.requestFullscreen || (!TOUCH && !input.fullscreen)) return;
  const ready = document.fullscreenElement ? Promise.resolve() : el.requestFullscreen({ navigationUI: 'hide' });
  ready.then(() => TOUCH ? screen.orientation?.lock?.('landscape') : navigator.keyboard?.lock?.(GAME_KEYS)).catch(() => {});
}
// If the tab is closed or reloaded in the middle of a game, the browser asks first.
addEventListener('beforeunload', e => {
  if (state !== 'playing' && state !== 'paused' && state !== 'dead') return;
  e.preventDefault(); e.returnValue = '';
});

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
  // (the mouse can be let go for a moment while the screen switches to full screen: that is not a pause)
  if (!locked && state === 'playing' && performance.now() - playedAt > 1200) { state = 'paused'; showScreen('pauseScreen'); }
};
canvas.addEventListener('click', () => { if (!TOUCH && state === 'playing' && !input.locked) { input.lock(); enterFullscreen(); } });

const sens = $('#sens');
sens.value = Math.round(input.sensitivity * 10000);
sens.oninput = () => input.setSensitivity(sens.value / 10000);
const tsens = $('#touchSens');
tsens.value = Math.round(input.touchSens * 1000);
tsens.oninput = () => input.setTouchSensitivity(tsens.value / 1000);
$('#invert').checked = input.invertY;
$('#invert').onchange = e => input.setInvert(e.target.checked);
$('#fullscreen').checked = input.fullscreen;
$('#fullscreen').onchange = e => { input.setFullscreen(e.target.checked); if (!e.target.checked) document.exitFullscreen?.().catch(() => {}); };

function resize() {
  const w = innerWidth, h = innerHeight;
  gl.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  gunCamera.aspect = w / h; gunCamera.updateProjectionMatrix();
  mapCanvas.width = w; mapCanvas.height = h;
}
addEventListener('resize', resize);
resize();

respawn(true);
state = 'menu';
showScreen('startScreen');
requestAnimationFrame(frame);

// small debug hook for automated tests
window.__rift = {
  get player() { return player; }, get state() { return state; }, get husks() { return husks; },
  input, map, relics, reveal, setMap,
};

// Rift Outpost — procedurally painted textures (no image files, all original).
// The outpost sits in old catacombs: rough masonry, flagstones, walls stacked with bones.
import * as THREE from '../vendor/three/three.min.js';

function canvas(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  paint(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// deterministic noise so textures look the same every load
function rand(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function grime(g, n, r, colour, alpha, rnd) {
  for (let i = 0; i < r; i++) {
    g.fillStyle = colour.replace('A', (rnd() * alpha).toFixed(3));
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3);
  }
}

/** '#rrggbb' made lighter or darker by the factor k. */
function shade(hex, k) {
  const v = parseInt(hex.slice(1), 16);
  const c = s => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * k)));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

/**
 * Courses of rough-cut stone blocks. `heights` are the course heights in pixels and must
 * add up to the tile size; blocks wrap around the left and right edge so the tile repeats.
 */
function masonry(g, n, r, heights, minW, maxW, stone, mortar) {
  g.fillStyle = mortar; g.fillRect(0, 0, n, n);
  let y = 0;
  for (const h of heights) {
    const widths = [];
    for (let total = 0; total < n;) {
      let w = minW + r() * (maxW - minW);
      if (n - total - w < minW) w = n - total;
      widths.push(w); total += w;
    }
    let x = r() * maxW;
    for (const w of widths) {
      const colour = shade(stone, 0.76 + r() * 0.42);
      for (const dx of [0, -n]) {
        const bx = x + dx + 1.5, by = y + 1.5, bw = w - 3, bh = h - 3;
        g.fillStyle = colour; g.fillRect(bx, by, bw, bh);
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(bx, by, bw, 2); g.fillRect(bx, by, 2, bh);
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(bx, by + bh - 2, bw, 2); g.fillRect(bx + bw - 2, by, 2, bh);
      }
      x += w;
    }
    y += h;
  }
}

/** Soft stains (damp, moss, soot). They wrap around every edge so the tile still repeats. */
function blotches(g, n, r, count, rgb, alpha, minR, maxR) {
  for (let i = 0; i < count; i++) {
    const x = r() * n, y = r() * n, rad = minR + r() * (maxR - minR), a = (alpha * (0.4 + r() * 0.6)).toFixed(3);
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      grad.addColorStop(0, `rgba(${rgb},${a})`); grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
}

function cracks(g, n, r, count, colour, width, step = 22) {
  g.strokeStyle = colour; g.lineWidth = width;
  for (let k = 0; k < count; k++) {
    let x = n * 0.1 + r() * n * 0.8, y = n * 0.1 + r() * n * 0.8;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 7; i++) { x += (r() - 0.5) * step; y += (r() - 0.5) * step; g.lineTo(x, y); }
    g.stroke();
  }
}

function skull(g, cx, cy, colour) {
  g.fillStyle = colour;
  g.beginPath(); g.ellipse(cx, cy - 3, 13, 14, 0, 0, 7); g.fill();          // cranium
  g.fillRect(cx - 8, cy + 6, 16, 10);                                        // upper jaw
  const hi = g.createRadialGradient(cx - 4, cy - 9, 1, cx, cy - 3, 15);
  hi.addColorStop(0, 'rgba(255,250,230,0.28)'); hi.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = hi; g.beginPath(); g.ellipse(cx, cy - 3, 13, 14, 0, 0, 7); g.fill();
  g.fillStyle = '#0b0705';
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 5.5, cy - 1, 4, 4.6, 0, 0, 7); g.fill(); }   // eye sockets
  g.beginPath(); g.moveTo(cx, cy + 3); g.lineTo(cx - 2.4, cy + 8); g.lineTo(cx + 2.4, cy + 8); g.fill();    // nose
  g.fillRect(cx - 8, cy + 11, 16, 1);
  for (let x = cx - 6; x <= cx + 6; x += 3) g.fillRect(x, cy + 11, 1, 5);                                    // teeth
}

export function makeTextures() {
  const T = {};

  T.wall = canvas(256, (g, n) => {
    const r = rand(7);
    masonry(g, n, r, [70, 58, 66, 62], 56, 120, '#6c6a64', '#191613');
    grime(g, n, 2200, 'rgba(0,0,0,A)', 0.32, r);
    grime(g, n, 700, 'rgba(255,240,210,A)', 0.09, r);
    blotches(g, n, r, 12, '8,10,9', 0.45, 20, 60);     // damp
    blotches(g, n, r, 7, '58,78,40', 0.24, 10, 28);    // moss
    cracks(g, n, r, 5, 'rgba(8,6,5,0.7)', 1.2);
  });

  // walls beside water: darker, streaked and green with moss
  T.wet = canvas(256, (g, n) => {
    const r = rand(9);
    masonry(g, n, r, [70, 58, 66, 62], 56, 120, '#565a52', '#12140f');
    grime(g, n, 2400, 'rgba(0,0,0,A)', 0.36, r);
    blotches(g, n, r, 16, '5,9,8', 0.55, 22, 64);
    blotches(g, n, r, 22, '52,92,46', 0.34, 10, 34);
    for (let i = 0; i < 9; i++) {                       // runs of water down the stone
      const x = r() * n, w = 3 + r() * 7, grad = g.createLinearGradient(0, 0, 0, n);
      grad.addColorStop(0, 'rgba(4,10,9,0.5)'); grad.addColorStop(1, 'rgba(4,10,9,0)');
      g.fillStyle = grad; g.fillRect(x, 0, w, n);
    }
    cracks(g, n, r, 4, 'rgba(6,7,5,0.7)', 1.2);
  });

  // ossuary wall: stacked bone ends with rows of skulls
  T.bones = canvas(256, (g, n) => {
    const r = rand(41);
    g.fillStyle = '#120e0a'; g.fillRect(0, 0, n, n);
    const rows = 23, cols = 20, ry = n / rows, rx = n / cols;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i + (j % 2 ? 0.5 : 0)) * rx + (r() - 0.5) * 3, y = (j + 0.5) * ry + (r() - 0.5) * 2.5;
      const rad = 4.4 + r() * 2;
      g.fillStyle = shade('#a39473', 0.55 + r() * 0.5);
      for (const dx of [0, -n, n]) { g.beginPath(); g.arc(x + dx, y, rad, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(30,20,12,0.65)';
      g.beginPath(); g.arc(x, y, 1.2 + r() * 1.4, 0, 7); g.fill();
    }
    const tones = [0.95, 0.8, 1.02, 0.86, 0.92, 1.0, 0.78, 0.9];
    for (const [cy, shift] of [[58, 16], [186, 0]]) {
      g.fillStyle = '#0e0a07'; g.fillRect(0, cy - 20, n, 39);
      for (let i = 0; i <= 8; i++) skull(g, shift + i * 32, cy, shade('#b0a17e', tones[i % 8]));
    }
    grime(g, n, 3000, 'rgba(0,0,0,A)', 0.45, r);
    blotches(g, n, r, 10, '10,8,6', 0.4, 18, 50);
  });

  T.floor = canvas(256, (g, n) => {
    const r = rand(11);
    masonry(g, n, r, [64, 70, 58, 64], 50, 110, '#57554f', '#100e0c');
    grime(g, n, 2400, 'rgba(0,0,0,A)', 0.34, r);
    grime(g, n, 500, 'rgba(255,240,210,A)', 0.08, r);
    blotches(g, n, r, 10, '6,7,7', 0.4, 20, 55);
    cracks(g, n, r, 4, 'rgba(6,5,4,0.7)', 1.2);
  });

  // the rift chamber: older, darker slabs, split by glowing cracks spreading from the rift
  T.floor2 = canvas(256, (g, n) => {
    const r = rand(13);
    masonry(g, n, r, [128, 128], 100, 156, '#383234', '#0c090a');
    grime(g, n, 3500, 'rgba(0,0,0,A)', 0.45, r);
    cracks(g, n, r, 4, 'rgba(255,70,130,0.6)', 1.5, 40);
  });

  T.ceil = canvas(128, (g, n) => {
    const r = rand(17);
    masonry(g, n, r, [44, 40, 44], 30, 62, '#36322c', '#0b0a09');
    grime(g, n, 1100, 'rgba(0,0,0,A)', 0.5, r);
    blotches(g, n, r, 6, '4,5,5', 0.5, 14, 36);
  });

  // the crawl tunnel: packed earth, pebbles and splinters of bone
  T.vent = canvas(128, (g, n) => {
    const r = rand(19);
    g.fillStyle = '#3b3026'; g.fillRect(0, 0, n, n);
    blotches(g, n, r, 14, '14,10,7', 0.55, 10, 30);
    blotches(g, n, r, 8, '110,92,70', 0.2, 8, 22);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = shade('#6a6258', 0.6 + r() * 0.6);
      g.beginPath(); g.ellipse(r() * n, r() * n, 1.5 + r() * 3.5, 1 + r() * 2.5, r() * 3, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(190,176,140,0.7)'; g.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      const x = 8 + r() * (n - 16), y = 8 + r() * (n - 16), a = r() * 7, len = 4 + r() * 6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    grime(g, n, 1000, 'rgba(0,0,0,A)', 0.4, r);
  });

  // worn stone steps: one slab per step, paler where feet have polished it
  T.stair = canvas(128, (g, n) => {
    const r = rand(23);
    g.fillStyle = '#0f0d0b'; g.fillRect(0, 0, n, n);
    g.fillStyle = '#5a554c'; g.fillRect(2, 2, n - 4, n - 4);
    const wear = g.createRadialGradient(n / 2, n / 2, 6, n / 2, n / 2, n * 0.55);
    wear.addColorStop(0, 'rgba(255,245,220,0.14)'); wear.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = wear; g.fillRect(2, 2, n - 4, n - 4);
    grime(g, n, 1000, 'rgba(0,0,0,A)', 0.42, r);
    cracks(g, n, r, 3, 'rgba(8,6,5,0.7)', 1.1, 16);
  });

  // the causeway over the pit: big slabs with a pale kerb along both edges
  T.walkway = canvas(128, (g, n) => {
    const r = rand(27);
    g.fillStyle = '#0f0d0b'; g.fillRect(0, 0, n, n);
    for (const y of [0, n / 2]) { g.fillStyle = shade('#4f4a43', 0.9 + r() * 0.25); g.fillRect(0, y + 1.5, n, n / 2 - 3); }
    for (const x of [0, n - 11]) {
      g.fillStyle = '#857c68'; g.fillRect(x, 0, 11, n);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x ? x - 2 : 11, 0, 2, n);
    }
    grime(g, n, 1100, 'rgba(0,0,0,A)', 0.42, r);
    cracks(g, n, r, 3, 'rgba(8,6,5,0.7)', 1.1, 16);
  });

  // iron-bound chest. Only the middle of the tile shows on a crate (x 24-104; y 48-128 on the
  // sides, 24-104 on the lid), so the iron bands are placed on the edges of those windows.
  T.crate = canvas(128, (g, n) => {
    const r = rand(29);
    for (let y = 0; y < n; y += 16) {
      g.fillStyle = shade('#4b3520', 0.75 + r() * 0.45); g.fillRect(0, y, n, 15);
      g.fillStyle = '#150e08'; g.fillRect(0, y + 15, n, 1);
      g.strokeStyle = 'rgba(20,12,6,0.45)'; g.lineWidth = 1;
      for (let k = 0; k < 2; k++) { const gy = y + 3 + r() * 9; g.beginPath(); g.moveTo(0, gy); g.lineTo(n, gy + (r() - 0.5) * 3); g.stroke(); }
    }
    const iron = '#2b2927', rivet = '#77726a';
    g.fillStyle = iron;
    for (const y of [24, 48, 98, 122]) g.fillRect(0, y, n, 6);
    for (const x of [24, 96]) g.fillRect(x, 0, 8, n);
    g.fillStyle = rivet;
    for (const y of [27, 51, 101, 125]) for (let x = 38; x < 96; x += 14) { g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); }
    for (const x of [28, 100]) for (let y = 38; y < n; y += 14) { g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); }
    grime(g, n, 1100, 'rgba(0,0,0,A)', 0.4, r);
  });

  T.lava = canvas(256, (g, n) => {
    const r = rand(31);
    g.fillStyle = '#5a0e02'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 70; i++) {
      const x = r() * n, y = r() * n, rad = 10 + r() * 40;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, 'rgba(255,200,60,0.9)'); grad.addColorStop(0.4, 'rgba(255,90,10,0.6)'); grad.addColorStop(1, 'rgba(120,10,0,0)');
      g.fillStyle = grad; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // dark crust plates
    for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(25,8,4,0.7)'; g.beginPath(); g.ellipse(r() * n, r() * n, 6 + r() * 16, 4 + r() * 10, r() * 3, 0, 7); g.fill(); }
  });

  T.rift = T.floor2;

  // ripples on the water: a normal map made from a few overlapping waves (it tiles)
  T.ripples = (() => {
    const n = 128, c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d'), img = g.createImageData(n, n), k = Math.PI * 2 / n;
    const waves = [[2, 1, 1, 0], [-3, 2, 0.6, 1.3], [1, -4, 0.45, 2.1], [5, 3, 0.3, 0.7], [-6, -5, 0.2, 4]];   // [fx, fy, height, phase]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let dx = 0, dy = 0;
      for (const [fx, fy, a, ph] of waves) { const s = Math.cos((fx * x + fy * y) * k + ph) * a; dx += s * fx; dy += s * fy; }
      const nx = -dx * 0.16, ny = -dy * 0.16, len = Math.hypot(nx, ny, 1), i = (y * n + x) * 4;
      img.data[i] = (nx / len * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.5, 0.5);
    return t;
  })();

  // the night outside, wrapped around a sphere: zenith along the top edge, horizon across the
  // middle. Seen only through the windows and from the rooms that are open to the sky.
  T.sky = (() => {
    const w = 1024, h = 512, c = document.createElement('canvas');     // drawn at twice this size
    c.width = w * 2; c.height = h * 2;
    const g = c.getContext('2d'), r = rand(53), horizon = h / 2;
    g.scale(2, 2);
    const night = g.createLinearGradient(0, 0, 0, horizon);
    night.addColorStop(0, '#03050c'); night.addColorStop(0.55, '#0a1326'); night.addColorStop(1, '#27395e');
    g.fillStyle = night; g.fillRect(0, 0, w, horizon);
    for (let i = 0; i < 900; i++) {
      const size = r() < 0.07 ? 1.5 : 0.75;
      g.fillStyle = `rgba(${200 + Math.floor(r() * 55)},${210 + Math.floor(r() * 45)},255,${(0.25 + r() * 0.75).toFixed(2)})`;
      g.fillRect(r() * w, r() * horizon * 0.94, size, size);
    }
    // the moon, in the east, with a wide halo
    const mx = w * 0.55, my = horizon - 38 / 90 * horizon;
    const halo = g.createRadialGradient(mx, my, 6, mx, my, 110);
    halo.addColorStop(0, 'rgba(190,210,255,0.5)'); halo.addColorStop(0.25, 'rgba(150,180,240,0.16)'); halo.addColorStop(1, 'rgba(120,150,220,0)');
    g.fillStyle = halo; g.fillRect(mx - 110, my - 110, 220, 220);
    g.fillStyle = '#eef2ff'; g.beginPath(); g.arc(mx, my, 13, 0, 7); g.fill();
    g.fillStyle = 'rgba(150,165,200,0.5)';
    for (const [ox, oy, rad] of [[-4, -3, 3.5], [4, 2, 2.6], [-1, 5, 2], [5, -5, 1.6]]) { g.beginPath(); g.arc(mx + ox, my + oy, rad, 0, 7); g.fill(); }
    // thin cloud drifting across the lower sky
    for (let i = 0; i < 16; i++) {
      const x = r() * w, y = horizon * (0.55 + r() * 0.36), len = 60 + r() * 150;
      for (const dx of [-w, 0, w]) {
        const cl = g.createRadialGradient(x + dx, y, 0, x + dx, y, len);
        cl.addColorStop(0, 'rgba(120,140,185,0.13)'); cl.addColorStop(1, 'rgba(120,140,185,0)');
        g.save(); g.translate(0, y); g.scale(1, 0.14); g.translate(0, -y);
        g.fillStyle = cl; g.fillRect(x + dx - len, y - len, len * 2, len * 2); g.restore();
      }
    }
    // two ranges of hills against the sky (the sums of sines join up where the picture wraps)
    const ridge = (colour, base, parts) => {
      g.fillStyle = colour; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) {
        let y = base;
        for (const [f, a, ph] of parts) y += Math.sin(x / w * Math.PI * 2 * f + ph) * a;
        g.lineTo(x, horizon - Math.max(2, y));
      }
      g.lineTo(w, h); g.fill();
    };
    ridge('#16223c', 26, [[3, 12, 1], [7, 8, 2], [17, 4, 0.5], [41, 2, 3]]);
    ridge('#080d18', 12, [[2, 6, 4], [9, 5, 1.5], [23, 3, 0.2], [57, 1.5, 2]]);
    // below the horizon: the valley floor, lost in mist
    const valley = g.createLinearGradient(0, horizon, 0, h);
    valley.addColorStop(0, '#080d18'); valley.addColorStop(0.3, '#04060b'); valley.addColorStop(1, '#020305');
    g.fillStyle = valley; g.fillRect(0, horizon, w, h - horizon);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  return T;
}

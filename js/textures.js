// Rift Outpost — procedurally painted textures (no image files, all original).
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

export function makeTextures() {
  const T = {};

  T.wall = canvas(256, (g, n) => {
    const r = rand(7);
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, n, n);
    // two tall panels with a seam and a darker base band
    for (const x0 of [0, n / 2]) {
      const grad = g.createLinearGradient(x0, 0, x0 + n / 2, 0);
      grad.addColorStop(0, '#55595f'); grad.addColorStop(1, '#43464b');
      g.fillStyle = grad; g.fillRect(x0 + 3, 3, n / 2 - 6, n - 70);
      g.fillStyle = '#3a3c40'; g.fillRect(x0 + 3, n - 62, n / 2 - 6, 59);
      g.fillStyle = '#2b2d30';
      for (const [px, py] of [[10, 10], [n / 2 - 14, 10], [10, n - 76], [n / 2 - 14, n - 76]]) {
        g.beginPath(); g.arc(x0 + px, py, 3, 0, 7); g.fill();
      }
    }
    g.fillStyle = '#1e1f22'; g.fillRect(n / 2 - 2, 0, 4, n);
    // hazard stripe along the base
    g.save(); g.beginPath(); g.rect(0, n - 22, n, 14); g.clip();
    for (let x = -20; x < n + 20; x += 20) {
      g.fillStyle = '#b8892a'; g.beginPath();
      g.moveTo(x, n - 8); g.lineTo(x + 10, n - 22); g.lineTo(x + 20, n - 22); g.lineTo(x + 10, n - 8); g.fill();
    }
    g.restore();
    grime(g, n, 2500, 'rgba(0,0,0,A)', 0.35, r);
    // scorch streaks
    for (let i = 0; i < 6; i++) {
      const x = r() * n, grad = g.createLinearGradient(x, 0, x, n);
      grad.addColorStop(0, 'rgba(20,10,5,0)'); grad.addColorStop(1, 'rgba(20,10,5,0.35)');
      g.fillStyle = grad; g.fillRect(x, n * 0.4, 6 + r() * 12, n * 0.6);
    }
  });

  T.floor = canvas(256, (g, n) => {
    const r = rand(11);
    g.fillStyle = '#34363a'; g.fillRect(0, 0, n, n);
    for (const [x, y] of [[0, 0], [n / 2, 0], [0, n / 2], [n / 2, n / 2]]) {
      g.fillStyle = '#3d4044'; g.fillRect(x + 2, y + 2, n / 2 - 4, n / 2 - 4);
      g.strokeStyle = '#26282b'; g.lineWidth = 2;
      for (let i = 10; i < n / 2 - 6; i += 9) { g.beginPath(); g.moveTo(x + 8, y + i); g.lineTo(x + n / 2 - 8, y + i); g.stroke(); }
    }
    grime(g, n, 3000, 'rgba(0,0,0,A)', 0.4, r);
    grime(g, n, 300, 'rgba(120,40,20,A)', 0.25, r);
  });

  T.floor2 = canvas(256, (g, n) => {
    const r = rand(13);
    g.fillStyle = '#2e2a2a'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#1d1a1a'; g.lineWidth = 3;
    for (let i = 0; i <= n; i += n / 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, n); g.moveTo(0, i); g.lineTo(n, i); g.stroke(); }
    grime(g, n, 3500, 'rgba(0,0,0,A)', 0.45, r);
    // faint glowing cracks spreading from the rift
    g.strokeStyle = 'rgba(255,90,30,0.55)'; g.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      let x = r() * n, y = r() * n; g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < 8; i++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
  });

  T.ceil = canvas(128, (g, n) => {
    const r = rand(17);
    g.fillStyle = '#222326'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#151618'; g.lineWidth = 3; g.strokeRect(2, 2, n - 4, n - 4);
    g.fillStyle = '#2b2c30'; g.fillRect(n / 2 - 10, 8, 20, n - 16);
    grime(g, n, 800, 'rgba(0,0,0,A)', 0.5, r);
  });

  T.vent = canvas(128, (g, n) => {
    const r = rand(19);
    g.fillStyle = '#5a5e63'; g.fillRect(0, 0, n, n);
    g.fillStyle = '#4b4f54';
    for (let y = 0; y < n; y += 16) g.fillRect(0, y, n, 3);
    g.fillStyle = '#2f3134';
    for (let x = 6; x < n; x += 30) for (let y = 6; y < n; y += 30) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
    grime(g, n, 900, 'rgba(0,0,0,A)', 0.4, r);
  });

  T.stair = canvas(128, (g, n) => {
    const r = rand(23);
    g.fillStyle = '#3b3d41'; g.fillRect(0, 0, n, n);
    for (let x = 0; x < n; x += 8) { g.fillStyle = x % 16 ? '#34363a' : '#43464a'; g.fillRect(x, 0, 4, n); }
    g.fillStyle = '#b8892a'; g.fillRect(0, 0, n, 8); g.fillRect(0, n - 8, n, 8);
    grime(g, n, 900, 'rgba(0,0,0,A)', 0.4, r);
  });

  T.walkway = canvas(128, (g, n) => {
    g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#5a5d62'; g.lineWidth = 3;
    for (let i = 0; i <= n; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, n); g.stroke(); }
    for (let i = 0; i <= n; i += 32) { g.beginPath(); g.moveTo(0, i); g.lineTo(n, i); g.stroke(); }
    g.fillStyle = '#b8892a'; g.fillRect(0, 0, 6, n); g.fillRect(n - 6, 0, 6, n);
  });

  T.crate = canvas(128, (g, n) => {
    const r = rand(29);
    g.fillStyle = '#5b4a2e'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#3a2f1c'; g.lineWidth = 8; g.strokeRect(4, 4, n - 8, n - 8);
    g.beginPath(); g.moveTo(8, 8); g.lineTo(n - 8, n - 8); g.stroke();
    g.fillStyle = 'rgba(230,220,200,0.55)'; g.font = 'bold 18px monospace'; g.textAlign = 'center';
    g.fillText('RX-07', n / 2, n / 2 + 26);
    grime(g, n, 900, 'rgba(0,0,0,A)', 0.35, r);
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
  return T;
}

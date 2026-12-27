// Texturas de detalle del suelo, hechas al vuelo (sin descargar nada): una por zona.
// Son grises alrededor de 0,5 con un poco de color: en el shader se multiplican por la ortofoto (x2), así que
// la foto manda en el color y la textura solo pone grano de cerca.
import * as THREE from 'three';

const N = 256;
// ruido de valor periódico: se repite sin costuras si x, y se escalan por enteros
function ruido(seed) {
  let s = seed; const r = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0) / 4294967296;
  const capas = [4, 8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, r) }));
  return (x, y, pesos) => { // x, y en 0..1
    let t = 0, w = 0;
    capas.forEach((c, k) => {
      const fx = x * c.n, fy = y * c.n, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, n = c.n;
      const a = c.v[(j % n) * n + i % n], b = c.v[(j % n) * n + (i + 1) % n], cc = c.v[((j + 1) % n) * n + i % n], d = c.v[((j + 1) % n) * n + (i + 1) % n];
      const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      t += (a + (b - a) * su + (cc - a) * sv + (a - b - cc + d) * su * sv) * pesos[k]; w += pesos[k];
    });
    return t / w;
  };
}
function tex(seed, fn) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), n = ruido(seed);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [r, gg, b] = fn(x / N, y / N, n), k = (y * N + x) * 4;
    im.data[k] = r * 255; im.data[k + 1] = gg * 255; im.data[k + 2] = b * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}
const cl = v => Math.max(0, Math.min(1, v));

export function texturasSuelo() {
  return {
    // tierra: grano fino y piedrecitas claras
    tierra: tex(11, (x, y, n) => { const g = n(x, y, [0.3, 0.4, 0.6, 0.8, 1]), p = n(x * 2, y * 2, [0, 0, 0, 0.4, 1]); let v = 0.5 + (g - 0.5) * 0.5 + (p > 0.72 ? 0.18 : 0); return [cl(v * 1.02), cl(v), cl(v * 0.96)]; }),
    // hierba: hojitas (rayas cortas) verdes y amarillentas
    hierba: tex(23, (x, y, n) => { const g = n(x, y, [0, 0.2, 0.4, 0.8, 1]), m = n(x, y, [1, 0.8, 0.3, 0, 0]); const v = 0.5 + (g - 0.5) * 0.55; return [cl(v * (0.96 + 0.1 * m)), cl(v * 1.04), cl(v * 0.9)]; }),
    // monte: brezo y escoba, manchas oscuras y claras más gruesas
    monte: tex(37, (x, y, n) => { const g = n(x, y, [0.2, 0.6, 1, 0.7, 0.3]), f = n(x * 2, y * 2, [0, 0, 0.3, 0.7, 1]); const v = 0.5 + (g - 0.5) * 0.7 + (f - 0.5) * 0.25; return [cl(v * 1.03), cl(v), cl(v * 0.95)]; }),
    // bosque: hojarasca y pinocha
    bosque: tex(53, (x, y, n) => { const g = n(x, y, [0.3, 0.3, 0.6, 1, 0.8]), h = n(x, y * 2, [0, 0, 0, 0.5, 1]); const v = 0.48 + (g - 0.5) * 0.5 + (h > 0.7 ? 0.12 : 0); return [cl(v * 1.05), cl(v * 0.99), cl(v * 0.9)]; }),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Texturas de las casas, dibujadas al vuelo en un lienzo: piedra de mampostería, revoco, hormigón pintado, teja árabe,
// pizarra y azotea. Todas se repiten sin costura en horizontal (y la mayoría también en vertical).
function lienzo(n, fn, color = true) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); fn(g, n);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t;
}
function azar(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0) / 4294967296; }
// grano: puntitos claros y oscuros por encima
function grano(g, n, r, cuantos, a) {
  for (let k = 0; k < cuantos; k++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${a * r()})`; g.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2); }
}
// mancha suave
function mancha(g, x, y, rad, col) { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
const envuelve = (g, n, fn) => { for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) fn(dx, dy); };

export function texturasCasas() {
  // mampostería de granito y pizarra de la Carballeda: hiladas irregulares, llagas de mortero (2,5 m por textura)
  const piedra = (bump) => lienzo(512, (g, n) => {
    const r = azar(7), q = azar(bump ? 9 : 8); // r: forma de las piedras (igual en las dos); q: color
    g.fillStyle = bump ? '#202020' : '#8d877c'; g.fillRect(0, 0, n, n);
    let y = 0;
    while (y < n) {
      let h = 26 + r() * 30; if (n - y < 40) h = n - y; if (n - y - h < 26 && n - y - h > 0) h = n - y;
      let x = r() * 40;
      const x0 = x;
      while (x < x0 + n) {
        const wdt = 34 + r() * 70, tono = q();
        const base = [[128, 120, 108], [112, 106, 98], [140, 128, 112], [96, 92, 88], [150, 140, 122]][Math.floor(tono * 5)];
        const k = 0.85 + q() * 0.3, c2 = 190 + q() * 65, col = bump ? `rgb(${c2},${c2},${c2})` : `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
        const sx = x + 2 + r() * 2, sy = y + 2 + r() * 2, sw = wdt - 4 - r() * 3, sh = h - 4 - r() * 3, rr = 4 + r() * 8;
        envuelve(g, n, (dx) => { g.fillStyle = col; g.beginPath(); g.roundRect(sx + dx, sy, sw, sh, rr); g.fill(); });
        if (!bump) { const mx = sx + sw * q(), my = sy + sh * q(), mr = 10 + q() * 14, mc = `rgba(${q() < 0.5 ? '60,55,45' : '190,180,160'},0.12)`; envuelve(g, n, (dx) => mancha(g, mx + dx, my, mr, mc)); }
        x += wdt;
      }
      y += h;
    }
    if (!bump) grano(g, n, q, 9000, 0.18);
  }, !bump);
  // revoco (cal o mortero pintado): grano fino, churretes y manchas de humedad; el color lo pone cada casa
  const revoco = lienzo(512, (g, n) => {
    const r = azar(19); g.fillStyle = '#e9e5dd'; g.fillRect(0, 0, n, n);
    for (let k = 0; k < 60; k++) envuelve(g, n, (dx, dy) => mancha(g, r() * n + dx, r() * n + dy, 20 + r() * 60, `rgba(${r() < 0.6 ? '150,140,120' : '255,255,250'},0.07)`));
    for (let k = 0; k < 40; k++) { const x = r() * n, y = r() * n, l = 30 + r() * 120; g.fillStyle = 'rgba(120,110,95,0.06)'; g.fillRect(x, y, 2 + r() * 4, l); }
    grano(g, n, r, 14000, 0.12);
  });
  // hormigón pintado: liso, con las juntas del encofrado cada ~0,6 m y los agujeros de los latiguillos
  const hormigon = lienzo(512, (g, n) => {
    const r = azar(31); g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, n, n);
    for (let k = 0; k < 30; k++) envuelve(g, n, (dx, dy) => mancha(g, r() * n + dx, r() * n + dy, 30 + r() * 70, 'rgba(140,135,125,0.06)'));
    for (let y = 0; y < n; y += 128) { g.fillStyle = 'rgba(90,88,82,0.22)'; g.fillRect(0, y, n, 2); for (let x = 32; x < n; x += 128) { g.fillStyle = 'rgba(70,68,64,0.35)'; g.beginPath(); g.arc(x, y + 64, 2.5, 0, 7); g.fill(); } }
    grano(g, n, r, 8000, 0.08);
  });
  // teja árabe: canales y cobijas en columnas, solapadas por hiladas (1 m por textura)
  const teja = lienzo(512, (g, n) => {
    const r = azar(43), cols = 8, filas = 6, cw = n / cols, fh = n / filas;
    g.fillStyle = '#5a2e1e'; g.fillRect(0, 0, n, n);
    for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
      const x = i * cw, y = j * fh, k = 0.8 + r() * 0.35, ton = r();
      const base = ton < 0.15 ? [120, 84, 60] : ton < 0.3 ? [170, 92, 58] : [152, 78, 50];
      const gr = g.createLinearGradient(x, 0, x + cw, 0);
      gr.addColorStop(0, `rgb(${base[0] * k * 0.55 | 0},${base[1] * k * 0.55 | 0},${base[2] * k * 0.55 | 0})`);
      gr.addColorStop(0.5, `rgb(${Math.min(255, base[0] * k * 1.15) | 0},${base[1] * k * 1.1 | 0},${base[2] * k | 0})`);
      gr.addColorStop(1, `rgb(${base[0] * k * 0.55 | 0},${base[1] * k * 0.55 | 0},${base[2] * k * 0.55 | 0})`);
      g.fillStyle = gr; g.fillRect(x + 2, y, cw - 4, fh + 10);
      const sg = g.createLinearGradient(0, y, 0, y + 14); sg.addColorStop(0, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(x, y, cw, 14);
      if (r() < 0.35) mancha(g, x + cw * r(), y + fh * r(), 8 + r() * 14, r() < 0.5 ? 'rgba(60,70,40,0.35)' : 'rgba(200,190,160,0.3)'); // líquenes
    }
    grano(g, n, r, 6000, 0.15);
  });
  // pizarra: losas pequeñas a matajunta, gris azulado (1 m por textura)
  const pizarra = lienzo(512, (g, n) => {
    const r = azar(59), filas = 10, fh = n / filas; g.fillStyle = '#25292d'; g.fillRect(0, 0, n, n);
    for (let j = 0; j < filas; j++) {
      const off = (j % 2) * 32;
      for (let x = -64 + off; x < n; x += 64) {
        const k = 0.75 + r() * 0.4, v = [74, 80, 88].map(c => c * k | 0);
        g.fillStyle = `rgb(${v})`; g.fillRect(x + 2, j * fh + 2, 60, fh + 6);
        const sg = g.createLinearGradient(0, j * fh, 0, j * fh + 10); sg.addColorStop(0, 'rgba(0,0,0,0.5)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(x, j * fh, 64, 10);
      }
    }
    grano(g, n, r, 7000, 0.12);
  });
  // azotea / tejado plano de chapa o cemento
  const azotea = lienzo(256, (g, n) => { const r = azar(71); g.fillStyle = '#8e8a84'; g.fillRect(0, 0, n, n); for (let k = 0; k < 20; k++) envuelve(g, n, (dx, dy) => mancha(g, r() * n + dx, r() * n + dy, 20 + r() * 40, 'rgba(60,58,54,0.12)')); grano(g, n, r, 5000, 0.2); });
  return { piedra: piedra(false), piedraBump: piedra(true), revoco, hormigon, teja, pizarra, azotea };
}

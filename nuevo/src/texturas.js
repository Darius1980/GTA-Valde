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

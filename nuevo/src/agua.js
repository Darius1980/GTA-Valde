// Agua del embalse: una lámina al nivel que saca tools/nuevo_terreno.py, solo donde la ortofoto dice agua; el vaso
// está excavado debajo, así que en la orilla se ve el fondo a través. Olas pequeñas que se mueven, reflejo del cielo
// y del sol.
import * as THREE from 'three';

// mapa de normales de olas, periódico, hecho al vuelo
function normalesOlas() {
  const N = 256, h = new Float32Array(N * N);
  for (let k = 0; k < 7; k++) { // suma de ondas en direcciones distintas, enteras para que se repita sin costura
    const fx = [1, 2, 3, -2, 4, 5, -3][k], fy = [2, -1, 1, 3, -3, 2, 4][k], a = 1 / (1 + k * 0.6), ph = k * 1.7;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] += a * Math.sin((fx * x + fy * y) / N * Math.PI * 2 * 2 + ph);
  }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const v = new THREE.Vector3(-dx * 0.6, -dy * 0.6, 1).normalize(), k = (y * N + x) * 4;
    im.data[k] = (v.x * 0.5 + 0.5) * 255; im.data[k + 1] = (v.y * 0.5 + 0.5) * 255; im.data[k + 2] = (v.z * 0.5 + 0.5) * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}

export function crearAgua(info, mascara, mapa, envMap) {
  if (!info || info.nivel == null) return null;
  const [x0, z0, x1, z1] = info.caja;
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, info.nivel, (z0 + z1) / 2);
  const nm = normalesOlas();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b3640, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.86,
    normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35), envMap, envMapIntensity: 1.0 });
  const bF = new THREE.Vector4(...mapa.ortofoto), tiempo = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tMasc: { value: mascara }, bF: { value: bF }, uT: tiempo, tOla: { value: nm } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMundo; uniform sampler2D tMasc; uniform vec4 bF; uniform float uT; uniform sampler2D tOla;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec2 um = vec2((vMundo.x - bF.x) / (bF.z - bF.x), (vMundo.z - bF.y) / (bF.w - bF.y));
      if (texture2D(tMasc, um).r < 0.06) discard;`)
      // dos capas de olas que se mueven en direcciones distintas
      .replace('#include <normal_fragment_maps>', `
      vec3 o1 = texture2D(tOla, vMundo.xz / 23.0 + vec2(uT * 0.011, uT * 0.006)).xyz * 2.0 - 1.0;
      vec3 o2 = texture2D(tOla, vMundo.xz / 9.0 + vec2(-uT * 0.017, uT * 0.013)).xyz * 2.0 - 1.0;
      vec3 mapN = normalize(vec3((o1.xy + o2.xy) * normalScale, 1.0));
      normal = normalize(tbn * mapN);`);
  };
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 2;
  m.userData.actualizar = (t) => { tiempo.value = t; };
  return m;
}

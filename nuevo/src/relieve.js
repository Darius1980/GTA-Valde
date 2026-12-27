// Relieve del IGN (MDT remuestreado a una rejilla de 4 m) con la ortofoto del PNOA encima.
// La malla va por trozos de 240 m con cuatro niveles de detalle (4, 8, 16 y 32 m) según la distancia al jugador;
// cada trozo lleva una falda hacia abajo para que no se vean rendijas entre trozos de distinto detalle.
// Las normales salen de la rejilla entera, así que la luz no marca las juntas.
// Coordenadas de todo el juego nuevo: x = este, z = sur, y = altura, en metros, con el 0 en el centro del pueblo.
import * as THREE from 'three';
import { GLSL_PBR } from './pbr.js';

const TROZO = 60;                       // celdas por lado de cada trozo
const NIVELES = [[420, 1], [900, 2], [1800, 4], [1e9, 8]]; // [distancia máx, paso en celdas]
const FALDA = 4;                        // m que baja la falda

export class Relieve {
  constructor(meta, buf) {
    const n = this.n = meta.n; this.celda = meta.celda; this.x0 = this.z0 = meta.origen;
    const q = new Uint16Array(buf), h = this.h = new Float32Array(n * n);
    for (let k = 0; k < n * n; k++) h[k] = meta.min + q[k] / 100;
    this.min = this.x0; this.max = this.x0 + (n - 1) * this.celda;
    // normales por nodo (diferencias centradas)
    const nr = this.nr = new Float32Array(n * n * 3), c2 = 2 * this.celda, v = new THREE.Vector3();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const hx = h[j * n + Math.min(n - 1, i + 1)] - h[j * n + Math.max(0, i - 1)], hz = h[Math.min(n - 1, j + 1) * n + i] - h[Math.max(0, j - 1) * n + i];
      v.set(-hx / c2, 1, -hz / c2).normalize(); const k = (j * n + i) * 3;
      nr[k] = v.x; nr[k + 1] = v.y; nr[k + 2] = v.z;
    }
  }
  // altura del suelo en (x, z): los mismos dos triángulos por celda que la malla de más detalle
  altura(x, z) {
    const n = this.n, c = this.celda;
    const fx = Math.max(0, Math.min(n - 1.0001, (x - this.x0) / c)), fz = Math.max(0, Math.min(n - 1.0001, (z - this.z0) / c));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = this.h;
    const a = h[j * n + i], b = h[j * n + i + 1], cc = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (cc - a) * v : d + (cc - d) * (1 - u) + (b - d) * (1 - v);
  }

  // grupo con todos los trozos; llamar a actualizar(x, z) cada fotograma para elegir el detalle
  malla(foto, fotoCentro, mapa, zonas) {
    this.mat = materialSuelo(foto, fotoCentro, mapa, zonas);
    this.grupo = new THREE.Group(); this.trozos = [];
    const nt = Math.ceil((this.n - 1) / TROZO);
    for (let tj = 0; tj < nt; tj++) for (let ti = 0; ti < nt; ti++) {
      const i0 = ti * TROZO, j0 = tj * TROZO, i1 = Math.min(this.n - 1, i0 + TROZO), j1 = Math.min(this.n - 1, j0 + TROZO);
      const m = new THREE.Mesh(undefined, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
      const t = { i0, j0, i1, j1, m, geos: {}, paso: 0, cx: this.x0 + (i0 + i1) / 2 * this.celda, cz: this.z0 + (j0 + j1) / 2 * this.celda };
      this.trozos.push(t); this.grupo.add(m);
    }
    this.actualizar(0, 0);
    return this.grupo;
  }

  actualizar(x, z) {
    const r = TROZO * this.celda * 0.5;
    for (const t of this.trozos) {
      // distancia al borde del trozo, no a su centro
      const d = Math.hypot(Math.max(0, Math.abs(x - t.cx) - r), Math.max(0, Math.abs(z - t.cz) - r));
      const paso = NIVELES.find(l => d < l[0])[1];
      if (paso === t.paso) continue;
      t.paso = paso; t.m.geometry = t.geos[paso] || (t.geos[paso] = this.geoTrozo(t, paso));
    }
  }

  geoTrozo(t, s) {
    const n = this.n, c = this.celda, h = this.h, nr = this.nr;
    const is = [], js = [];
    for (let i = t.i0; i < t.i1; i += s) is.push(i); is.push(t.i1);
    for (let j = t.j0; j < t.j1; j += s) js.push(j); js.push(t.j1);
    const W = is.length, Hh = js.length, nv = W * Hh + 2 * (W + Hh) * 2;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = [];
    let v = 0;
    const put = (i, j, bajar) => {
      const k = j * n + i; pos[v * 3] = this.x0 + i * c; pos[v * 3 + 1] = h[k] - bajar; pos[v * 3 + 2] = this.z0 + j * c;
      nor[v * 3] = nr[k * 3]; nor[v * 3 + 1] = nr[k * 3 + 1]; nor[v * 3 + 2] = nr[k * 3 + 2]; return v++;
    };
    for (const j of js) for (const i of is) put(i, j, 0);
    for (let b = 0; b < Hh - 1; b++) for (let a = 0; a < W - 1; a++) {
      const p = b * W + a, q = p + 1, r = p + W, u = r + 1;
      idx.push(p, r, q, q, r, u); // diagonal q-r, como altura()
    }
    // faldas en los cuatro bordes (las dos caras: así da igual el sentido)
    const borde = (lista) => {
      for (let k = 0; k < lista.length - 1; k++) {
        const [a, ia, ja] = lista[k], [b, ib, jb] = lista[k + 1];
        const a2 = put(ia, ja, FALDA), b2 = put(ib, jb, FALDA);
        idx.push(a, b, a2, b, b2, a2, a, a2, b, b, a2, b2);
      }
    };
    borde(is.map((i, a) => [a, i, js[0]]));
    borde(is.map((i, a) => [(Hh - 1) * W + a, i, js[Hh - 1]]));
    borde(js.map((j, b) => [b * W, is[0], j]));
    borde(js.map((j, b) => [b * W + W - 1, is[W - 1], j]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, v * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, v * 3), 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
}

// Suelo: la foto de 3,6 km por todas partes y la del casco (0,25 m/píxel) donde la hay, fundidas en el borde.
// Encima, material PBR hecho en el shader (pbr.js) según las zonas sacadas de la foto (tools/nuevo_zonas.py):
// hierba, tierra con piedrecitas, monte, hojarasca, roca en las laderas fuertes y en algún berrocal, barro mojado en
// la orilla del embalse. Cada uno pone su relieve (normales), su rugosidad y su brillo; el color sigue siendo el de
// la foto (solo un poco de grano de cerca, que el suelo muy marcado no gustó).
function materialSuelo(foto, fotoCentro, mapa, z) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  // límites de cada foto: [x oeste, z del borde de abajo, x este, z del borde de arriba] (v = 1 arriba = norte)
  const bF = new THREE.Vector4(...mapa.ortofoto), bC = new THREE.Vector4(...mapa.ortofoto_centro);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tFoto: { value: foto }, tCentro: { value: fotoCentro }, bF: { value: bF }, bC: { value: bC },
      tZ: { value: z.zonas }, tZC: { value: z.zonasCentro }, tAgua: { value: z.agua }, nivel: { value: z.nivel ?? -1000 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMundo; uniform sampler2D tFoto; uniform sampler2D tCentro; uniform vec4 bF; uniform vec4 bC;
      uniform sampler2D tZ; uniform sampler2D tZC; uniform sampler2D tAgua; uniform float nivel;
      ${GLSL_PBR}
      float aguaW, altS, rugS, cercaS;
      vec2 uvDe(vec4 b) { return vec2((vMundo.x - b.x) / (b.z - b.x), (vMundo.z - b.y) / (b.w - b.y)); }`)
      .replace('#include <map_fragment>', `
      vec2 uf = uvDe(bF), uc = uvDe(bC);
      vec3 col = texture2D(tFoto, uf).rgb;
      vec3 zw = texture2D(tZ, uf).rgb;
      float e = min(min(uc.x, 1.0 - uc.x), min(uc.y, 1.0 - uc.y));
      if (e > 0.0) { float k = smoothstep(0.0, 0.04, e); col = mix(col, texture2D(tCentro, uc).rgb, k); zw = mix(zw, texture2D(tZC, uc).rgb, k); }
      float wb = max(0.0, 1.0 - zw.r - zw.g - zw.b);
      float dist = length(vMundo - cameraPosition); cercaS = 1.0 - smoothstep(40.0, 200.0, dist);
      FINO = 1.0 - smoothstep(25.0, 120.0, dist);
      vec3 nW = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
      vec2 p = vMundo.xz;
      // roca: laderas de más de ~35° y algún berrocal de granito en el monte
      float wR = smoothstep(0.84, 0.72, nW.y) + smoothstep(0.74, 0.8, fbm(p * 0.045 + 5.0)) * zw.b * 0.8;
      wR = clamp(wR, 0.0, 1.0);
      // embalse: franja de orilla (barro mojado) y fondo
      float cercaAgua = texture2D(tAgua, uf, 4.0).r, sobre = vMundo.y - nivel, wBarro = 0.0;
      aguaW = 0.0;
      if (nivel > -999.0 && cercaAgua > 0.01) {
        float zona = smoothstep(0.01, 0.15, cercaAgua);
        wBarro = (1.0 - smoothstep(0.4, 2.8, sobre)) * zona;
        aguaW = smoothstep(0.7, -0.2, sobre) * zona;
      }
      altS = 0.0; rugS = 0.95;
      if (cercaS > 0.0) {
        float suma = zw.r + zw.g + zw.b + wb + 0.0001;
        vec3 f = vec3(0.0); float h = 0.0, r = 0.0;
        if (zw.r > 0.03) { Sup s = tierra(p); f += s.col * zw.r; h += s.alt * zw.r; r += s.rug * zw.r; }
        if (zw.g > 0.03) { Sup s = hierba(p); f += s.col * zw.g; h += s.alt * zw.g; r += s.rug * zw.g; }
        if (zw.b > 0.03) { Sup s = monte(p); f += s.col * zw.b; h += s.alt * zw.b; r += s.rug * zw.b; }
        if (wb > 0.03) { Sup s = hojarasca(p); f += s.col * wb; h += s.alt * wb; r += s.rug * wb; }
        f /= suma; h /= suma; r /= suma;
        col *= mix(vec3(1.0), f, cercaS * 0.6);
        altS = h; rugS = r;
      }
      if (wR > 0.01) { // la roca sí pone su color (gris del granito), con el brillo de la foto
        Sup s = roca(p); float lum = dot(col, vec3(0.33)) / 0.33;
        col = mix(col, s.col * clamp(lum * 1.4, 0.6, 1.3), wR * 0.85); altS = mix(altS, s.alt * 1.6, wR); rugS = mix(rugS, s.rug, wR);
      }
      if (wBarro > 0.01) { Sup s = barro(p); col = mix(col, s.col, wBarro * 0.8); altS = mix(altS, s.alt, wBarro); rugS = mix(rugS, s.rug, wBarro); }
      if (sobre < 0.0 && aguaW > 0.0) col = mix(col, vec3(0.13, 0.12, 0.09), smoothstep(0.0, -1.5, sobre)); // fondo
      diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rugS;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalDeAltura(-vViewPosition, normal, altS, 0.06 * cercaS, faceDirection);`);
  };
  return mat;
}

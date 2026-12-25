// Agua de embalses, lagunas, ríos y arroyos: ondas que se mueven (el viento en las láminas, la corriente en los cauces),
// reflejo del cielo según el ángulo (de lejos refleja, de cerca y mirando abajo se ve el fondo) y brillos del sol.
import * as THREE from 'three';
import { RU, REFL_GLSL } from './reflejo.js';

// ruido suave que se repite sin costuras (tres octavas de ruido de valores), para las ondas
let NT = null;
function noiseTex() {
  if (NT) return NT;
  const N = 256, d = new Uint8Array(N * N * 4); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const oct = [[8, 0.5], [16, 0.3], [32, 0.2]].map(([n, w]) => ({ n, w, g: Float32Array.from({ length: n * n }, rnd) }));
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const { n, w, g } of oct) {
      const fx = x / N * n, fy = y / N * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0), x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      const a = g[y0 * n + x0] + (g[y0 * n + x1] - g[y0 * n + x0]) * tx, b = g[y1 * n + x0] + (g[y1 * n + x1] - g[y1 * n + x0]) * tx;
      v += (a + (b - a) * ty) * w;
    }
    const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = v * 255; d[i + 3] = 255;
  }
  NT = new THREE.DataTexture(d, N, N); NT.wrapS = NT.wrapT = THREE.RepeatWrapping; NT.magFilter = THREE.LinearFilter; NT.minFilter = THREE.LinearMipmapLinearFilter; NT.generateMipmaps = true; NT.needsUpdate = true;
  return NT;
}

export function waterMaterial() {
  const U = { uT: { value: 0 }, uSky: { value: new THREE.Color(0xc9d6e2) } };
  const mat = new THREE.MeshStandardMaterial({ color: 0x1d3a40, roughness: 0.07, metalness: 0, transparent: true, opacity: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT; sh.uniforms.uSky = U.uSky; sh.uniforms.tN = { value: noiseTex() }; Object.assign(sh.uniforms, { tRefl: RU.tRefl, uRM: RU.uRM, uRY: RU.uRY, uRon: RU.uRon });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFlow; varying vec2 vFlow; varying vec3 vWP;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vFlow = aFlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT; uniform vec3 uSky; uniform sampler2D tN; varying vec2 vFlow; varying vec3 vWP;\n' + REFL_GLSL + '\n'
        + 'float wH(vec2 p) { vec2 f = vFlow * uT; return texture2D(tN, p / 60.0 + f / 60.0 + vec2(0.011, 0.004) * uT).r * 0.55 + texture2D(tN, p / 23.0 + f / 23.0 + vec2(-0.017, 0.021) * uT).r * 0.3 + texture2D(tN, p / 9.0 + f / 9.0 + vec2(0.03, -0.024) * uT).r * 0.15; }')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float fast = clamp(length(vFlow), 0.0, 1.5);
      float e = 0.25, h0 = wH(vWP.xz), amp = 0.9 + 0.8 * fast;
      vec3 wn = normalize(vec3(-(wH(vWP.xz + vec2(e, 0.0)) - h0) / e * amp, 1.0, -(wH(vWP.xz + vec2(0.0, e)) - h0) / e * amp));
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      float cosV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float fres = 0.03 + 0.97 * pow(1.0 - cosV, 5.0);
      float foam = smoothstep(0.66, 0.8, h0) * smoothstep(0.35, 1.2, fast) * 0.45; // espuma donde corre el agua
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 0.9), foam);
      // lo que refleja: cerca del horizonte las laderas de enfrente (oscuras), más arriba el cielo azul; todo según la luz del día
      vec3 Rw = reflect(-normalize(cameraPosition - vWP), wn);
      float day = clamp(dot(uSky, vec3(0.3, 0.59, 0.11)) / 0.83, 0.0, 1.2);
      vec3 refl = mix(mix(vec3(0.24, 0.28, 0.25) * day, uSky * 0.85, smoothstep(0.0, 0.08, Rw.y)), vec3(0.32, 0.5, 0.78) * day, smoothstep(0.08, 0.5, Rw.y));
      // (3.3.73) reflejo plano: lo que de verdad hay alrededor (laderas, árboles, casas, coches, cielo), ondulado por las olas
      vec4 pr = reflSample(vWP, wn.xz * vec2(0.035, 0.05) * (1.0 + fast), 2.5);
      refl = mix(refl, pr.rgb * 0.9, pr.a);
      totalEmissiveRadiance += refl * fres * (1.0 - foam);
      diffuseColor.a = clamp(mix(0.55, 0.97, fres) + foam, 0.0, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'water2';
  return { mat, U };
}

// cada vértice de las láminas quietas: corriente cero
export function stillFlow(g) { g.setAttribute('aFlow', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }

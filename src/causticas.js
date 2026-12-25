// (3.3.81) Cáusticas: la luz del sol, al atravesar las olas, se concentra en el fondo en una red de líneas brillantes que
// ondulan. Se dibujan en el propio sombreador del terreno, solo bajo el agua del embalse o laguna que tienes cerca y hasta
// unos metros de hondo (luego el agua ya no deja verlas). Sin texturas: el terreno ya va al límite de los móviles.
// La red sale de dos capas de celdas (Voronoi) que se mueven en sentidos distintos: el borde entre celdas es la línea de luz.
export const CU = { uCauY: { value: -1e5 }, uCauK: { value: 0 }, uCauT: { value: 0 } };

const GLSL = `
uniform float uCauY; uniform float uCauK; uniform float uCauT;
vec2 cauH(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }
float cauEdge(vec2 p, float t) { // distancia al borde de celda más cercano (0 en el borde)
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = cauH(i + g); o = 0.5 + 0.42 * sin(t + 6.2831 * o);
    float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}
float caustica(vec2 p, float t) {
  p += 0.45 * vec2(sin(p.y * 1.3 + t * 0.8), cos(p.x * 1.1 - t * 0.6)) + 0.2 * vec2(sin(p.y * 3.1 - t), cos(p.x * 2.7 + t * 1.2)); // líneas curvas, no rectas
  float a = cauEdge(p / 1.1 + vec2(0.11, 0.07) * t, t * 0.9), b = cauEdge(p / 1.5 - vec2(0.05, 0.12) * t + 3.7, t * 0.7 + 1.3);
  float la = 1.0 - smoothstep(0.0, 0.1, a), lb = 1.0 - smoothstep(0.0, 0.13, b);
  return la * lb * 1.8 + (la + lb) * 0.28;
}`;

export function causticas(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    if (!/varying vec3 vWPos/.test(sh.fragmentShader)) return;
    Object.assign(sh.uniforms, CU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uCauK > 0.01) {
        float cd = uCauY - vWPos.y, cdist = distance(vWPos, cameraPosition);
        if (cd > 0.03 && cd < 7.0 && cdist < 260.0) {
          float k = uCauK * smoothstep(0.03, 0.5, cd) * (1.0 - smoothstep(1.5, 7.0, cd)) * (1.0 - smoothstep(140.0, 260.0, cdist));
          totalEmissiveRadiance += diffuseColor.rgb * caustica(vWPos.xz, uCauT) * k * 2.0;
        }
      }`);
  };
  const key = mat.customProgramCacheKey; mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + 'cau';
  return mat;
}

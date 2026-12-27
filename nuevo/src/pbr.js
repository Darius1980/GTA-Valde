// Materiales PBR generados en el shader, sin ninguna imagen: cada superficie calcula en cada píxel su color,
// su relieve (del que salen las normales), su rugosidad y su brillo a partir de ruido y celdas (Voronoi).
// - GLSL_PBR: funciones comunes (ruido, fbm, celdas) y una función por superficie que rellena una Sup.
// - normalDeAltura(): perturba la normal con las derivadas en pantalla de la altura (como un bump map).
// - pbr(material, tipo, escala): engancha la superficie a un MeshStandardMaterial de three.
// El detalle se apaga con la distancia para que no haya ruido ni centelleo de lejos.
import * as THREE from 'three';

export const GLSL_PBR = /* glsl */`
struct Sup { vec3 col; float alt; float rug; };
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; mat2 r = mat2(0.8, 0.6, -0.6, 0.8); for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = r * p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }
// detalle fino: FINO baja a 0 con la distancia para que lo menudo no centellee de lejos
float FINO = 1.0;
float hf(vec2 p) { return mix(0.5, hash12(floor(p)), FINO); }
float fbmF(vec2 p) { return FINO < 0.01 ? 0.5 : mix(0.5, fbm(p), FINO); }
// celdas: x = distancia al centro más cercano, y = al segundo, z = número de la celda
vec3 celdas(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = hash22(i + g), r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(i + g); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), id); }

// ---- suelo (p en metros, en el plano) ----
Sup hierba(vec2 p) { float h = fbmF(p * vec2(9.0, 3.0)) * 0.6 + fbm(p * 2.0) * 0.4; float m = fbm(p * 0.35);
  return Sup(mix(vec3(0.92, 0.98, 0.86), vec3(1.08, 1.04, 0.9), m) * (0.9 + 0.2 * h), h * 0.5, 0.95); }
Sup tierra(vec2 p) { float h = fbm(p * 2.2); vec3 c = celdas(p * 6.0); float piedra = smoothstep(0.24, 0.14, c.x) * step(0.9, c.z) * FINO;
  return Sup(vec3(1.02, 0.99, 0.95) * (0.9 + 0.18 * h) + piedra * 0.02, h * 0.35 + piedra * 0.18, 0.92 - piedra * 0.1); }
Sup monte(vec2 p) { float h = fbm(p * 1.3), f = fbmF(p * 7.0); float mata = smoothstep(0.45, 0.7, h);
  return Sup(mix(vec3(1.05, 1.0, 0.92), vec3(0.85, 0.88, 0.78), mata) * (0.92 + 0.16 * f), mata * 0.8 + f * 0.2, 0.96); }
Sup hojarasca(vec2 p) { vec3 c = celdas(p * 9.0); float h = smoothstep(0.0, 0.5, c.y - c.x) * 0.6 + fbm(p * 3.0) * 0.4;
  return Sup(mix(vec3(1.1, 0.98, 0.82), vec3(0.85, 0.82, 0.7), c.z) * (0.9 + 0.2 * h), h * 0.6, 0.9); }
Sup roca(vec2 p) { vec3 c = celdas(p * 0.9); float grieta = smoothstep(0.04, 0.12, c.y - c.x); float g = fbmF(p * 5.0), m = hf(p * 60.0);
  vec3 col = vec3(0.56, 0.54, 0.5) * (0.8 + 0.3 * c.z) * (0.9 + 0.2 * g) * (0.92 + 0.16 * m);
  return Sup(col * mix(0.45, 1.0, grieta), grieta * 0.7 + g * 0.3, 0.72 + 0.15 * g); }
// barro: oscuro y mojado (brilla), con charquitos lisos
Sup barro(vec2 p) { float h = fbm(p * 1.8), charco = smoothstep(0.58, 0.68, fbm(p * 0.6 + 3.0));
  return Sup(vec3(0.26, 0.21, 0.16) * (0.85 + 0.3 * h), h * 0.4 * (1.0 - charco), mix(0.42, 0.08, charco)); }

// ---- calles (q.x a lo ancho en metros desde el eje, q.y a lo largo) ----
Sup asfalto(vec2 p) { float g = hf(p * 55.0), f = fbm(p * 0.7), parche = smoothstep(0.62, 0.66, fbm(p * 0.18 + 9.0));
  vec3 c = celdas(p * 0.35); float grieta = 1.0 - smoothstep(0.0, 0.025, c.y - c.x) * 1.0; grieta *= step(0.7, fbm(p * 0.5));
  vec3 col = vec3(0.26, 0.26, 0.27) * (0.85 + 0.3 * f) * (0.82 + 0.36 * g) * (parche > 0.5 ? 0.78 : 1.0);
  col = mix(col, vec3(0.1), grieta * 0.8);
  return Sup(col, g * 0.25 - grieta * 0.6, 0.82 - 0.1 * parche); }
Sup camino(vec2 p, float ancho, float x) { Sup s = tierra(p * 1.3); float r = smoothstep(0.35, 0.0, abs(abs(x) - ancho * 0.28));
  s.col *= 1.0 - 0.18 * r; s.alt -= r * 0.5; s.rug -= r * 0.12; return s; }

// ---- casas (u en metros a lo largo de la pared, v en metros de altura) ----
Sup mamposteria(vec2 uv) { vec3 c = celdas(uv * vec2(1.7, 2.9)); float junta = smoothstep(0.02, 0.1, c.y - c.x);
  float g = fbmF(uv * 7.0), m = fbmF(uv * 30.0);
  vec3 piedra = mix(vec3(0.5, 0.47, 0.42), vec3(0.66, 0.61, 0.53), c.z) * (0.82 + 0.3 * g) * (0.95 + 0.1 * m);
  if (c.z > 0.85) piedra *= vec3(0.78, 0.8, 0.84); // alguna lasca de pizarra
  vec3 mortero = vec3(0.68, 0.64, 0.57) * (0.9 + 0.2 * g);
  return Sup(mix(mortero, piedra, junta), junta * (0.75 + 0.25 * g), mix(0.97, 0.82, junta)); }
Sup revoco(vec2 uv) { float g = fbmF(uv * 14.0), m = fbm(uv * 0.8), ch = smoothstep(0.7, 0.9, fbm(vec2(uv.x * 3.0, uv.y * 0.25)));
  return Sup(vec3(0.93, 0.92, 0.89) * (0.94 + 0.1 * g) * (1.0 - 0.12 * m * m) * (1.0 - 0.1 * ch), g * 0.5, 0.9); }
Sup hormigon(vec2 uv) { float g = fbmF(uv * 6.0), j = smoothstep(0.012, 0.0, abs(fract(uv.y / 0.6 + 0.5) - 0.5) * 0.6);
  vec2 q = vec2(fract(uv.x / 0.9) - 0.5, fract(uv.y / 0.6) - 0.5) * vec2(0.9, 0.6); float agujero = smoothstep(0.03, 0.02, length(q));
  return Sup(vec3(0.9, 0.89, 0.86) * (0.95 + 0.08 * g) * (1.0 - 0.25 * j - 0.35 * agujero), g * 0.15 - j * 0.6 - agujero * 0.8, 0.62 + 0.1 * g); }
// teja árabe: canales y cobijas cuesta abajo (v), hiladas solapadas
Sup tejaArabe(vec2 uv) { float x = uv.x * 7.0, fila = floor(uv.y * 5.0); float id = hash12(vec2(floor(x), fila));
  float aa = FINO * (1.0 - smoothstep(0.15, 0.45, max(fwidth(x), fwidth(uv.y * 5.0)))); // sin moiré: se apaga cuando la teja ocupa pocos píxeles
  float perfil = mix(0.64, sin(fract(x) * 3.14159), aa); float solape = mix(0.85, smoothstep(0.0, 0.25, fract(uv.y * 5.0)), aa);
  vec3 col = mix(vec3(0.62, 0.3, 0.19), vec3(0.72, 0.42, 0.27), id) * (0.55 + 0.5 * perfil) * (0.7 + 0.3 * solape);
  float liquen = smoothstep(0.72, 0.8, fbm(uv * 3.0 + id)); col = mix(col, vec3(0.42, 0.44, 0.3), liquen * 0.5);
  return Sup(col, perfil * 0.8 + solape * 0.2, 0.7 + 0.15 * liquen); }
Sup pizarra(vec2 uv) { float fila = floor(uv.y * 10.0); float x = uv.x * 8.0 + mod(fila, 2.0) * 0.5; float id = hash12(vec2(floor(x), fila));
  float aa = FINO * (1.0 - smoothstep(0.15, 0.45, max(fwidth(x), fwidth(uv.y * 10.0))));
  float borde = mix(0.8, smoothstep(0.0, 0.06, fract(x)) * smoothstep(0.0, 0.2, fract(uv.y * 10.0)), aa); float g = fbmF(uv * 20.0);
  return Sup(vec3(0.27, 0.29, 0.32) * (0.75 + 0.45 * id) * (0.6 + 0.4 * borde) * (0.92 + 0.12 * g), borde * 0.6 + g * 0.1, 0.45 + 0.2 * id); }
Sup azotea(vec2 uv) { float g = hf(uv * 40.0), f = fbm(uv * 1.5);
  return Sup(vec3(0.58, 0.56, 0.53) * (0.8 + 0.3 * g) * (0.9 + 0.2 * f), g * 0.3, 0.9); }

// normal perturbada por la altura h (en las unidades que se quiera; k la escala), con derivadas en pantalla
vec3 normalDeAltura(vec3 surf_pos, vec3 surf_norm, float h, float k, float faceDir) {
  vec3 vSigmaX = dFdx(surf_pos), vSigmaY = dFdy(surf_pos), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX); float fDet = dot(vSigmaX, R1) * faceDir;
  vec2 dH = vec2(dFdx(h), dFdy(h)) * k; vec3 vGrad = sign(fDet) * (dH.x * R1 + dH.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad); }
`;

// tipo: nombre de una de las funciones de casas; escala: metros por unidad de uv; relieve: fuerza de las normales
export function pbr(mat, tipo, escala, relieve = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEsc = { value: escala };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvM; varying vec3 vMundoP;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvUvM = uv;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMundoP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uEsc; varying vec2 vUvM; varying vec3 vMundoP;
      ${GLSL_PBR}
      Sup sup_;`)
      .replace('#include <map_fragment>', `
      float dist_ = length(vMundoP - cameraPosition), detalle_ = 1.0 - smoothstep(25.0, 140.0, dist_);
      FINO = 1.0 - smoothstep(40.0, 220.0, dist_);
      sup_ = ${tipo}(vUvM * uEsc);
      diffuseColor.rgb *= sup_.col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sup_.rug;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalDeAltura(-vViewPosition, normal, sup_.alt, ${(0.02 * relieve).toFixed(4)} * detalle_, faceDirection);`);
  };
  mat.customProgramCacheKey = () => 'pbr-' + tipo + relieve;
  return mat;
}

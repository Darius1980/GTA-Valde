// (3.3.75, Darío: «utiliza subsurface scattering para los objetos que permiten pasar la luz, como hojas, telas…»)
// Luz que atraviesa: una dispersión subsuperficial aproximada para materiales finos o tiernos. A cada luz directa
// (el sol, la luna, los faros) se le suman dos términos en el sombreador de MeshStandardMaterial:
//  - trasluz difuso: la luz que da por detrás de una hoja o un toldo sale por delante, filtrada por su propio color
//    (y por el tinte del material, más amarillo en las hojas, rojizo en la piel); respeta las sombras recibidas,
//    así que una hoja tapada por otras no brilla;
//  - halo hacia delante: mirando hacia el sol a través de la copa, los bordes se encienden (más concentrado).
// No se añaden luces ni pasadas: es una cuenta más por luz y píxel.
import * as THREE from 'three';

// trasluz difuso, halo hacia delante, concentración del halo, cuánto se tuerce la luz con la normal; tinte (sRGB)
export const SSS = {
  hoja:  { back: 0.6, fwd: 1.2, pow: 4, dist: 0.3, tint: 0xfff4a0 },  // hojas sueltas, hierba, espigas: finas
  copa:  { back: 0.12, fwd: 0.6, pow: 3, dist: 0.5, tint: 0xfff4a0 }, // copas macizas, setos, arbustos: solo el borde
  tela:  { back: 0.55, fwd: 0.5, pow: 3, dist: 0.2, tint: 0xfff2e0 },  // toldos, ropa, pancartas
  piel:  { back: 0.1, fwd: 0.35, pow: 3, dist: 0.6, tint: 0xff6a45 },  // orejas y nariz rojizas a contraluz
};

export function translucir(mat, tipo = 'hoja') {
  if (!mat || mat.userData.sss) return mat;
  const o = typeof tipo === 'string' ? SSS[tipo] : tipo; mat.userData.sss = o;
  const tint = new THREE.Color(o.tint); // en luz lineal (THREE.Color convierte desde sRGB)
  const U = { uSssTint: { value: tint }, uSss: { value: new THREE.Vector4(o.back, o.fwd, o.pow, o.dist) } };
  mat.userData.sssU = U.uSss.value; // (para comparar en pruebas: x = y = 0 lo apaga)
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSssTint; uniform vec4 uSss;')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Trasluz( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float back = saturate( -dot( geometryNormal, directLight.direction ) );
  vec3 H = normalize( directLight.direction + geometryNormal * uSss.w );
  float fwd = pow( saturate( dot( geometryViewDir, -H ) ), uSss.z );
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * uSssTint * ( uSss.x * back + uSss.y * fwd ) * RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Trasluz`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + 'sss';
  mat.needsUpdate = true;
  return mat;
}

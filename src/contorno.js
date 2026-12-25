// (3.3.83) Luz de contorno (fresnel rim light): el borde de las personas y de la chapa de los coches recoge la luz del
// cielo que les llega rasante, y más si están a contraluz (el sol detrás). Así se despegan del fondo en vez de quedar
// como recortes planos. Es luz indirecta (va con el color del cielo y se apaga de noche), no un contorno dibujado.
import * as THREE from 'three';

export const RIM = { uRimC: { value: new THREE.Color(0, 0, 0) }, uRimSun: { value: new THREE.Vector3(0, 1, 0) } };

export function contorno(mat, k = 1) {
  if (!mat || mat.userData.rim) return mat; mat.userData.rim = true;
  const uK = { value: k }, prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, RIM, { uRimK: uK });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimC; uniform vec3 uRimSun; uniform float uRimK;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 rv = normalize(vViewPosition);
        float rf = pow(1.0 - saturate(dot(normal, rv)), 2.5);           // solo en el borde, visto de canto
        float contra = saturate(dot(-rv, uRimSun));                      // mirando hacia el sol: contraluz
        float up = 0.6 + 0.4 * saturate(dot(normal, vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]))); // más por arriba
        reflectedLight.indirectDiffuse += uRimC * rf * up * (0.6 + 2.2 * contra * contra) * uRimK * (0.4 + 0.6 * material.diffuseColor * 3.0);
      }`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + 'rim';
  mat.needsUpdate = true;
  return mat;
}

// cada fotograma: color del cielo (la luz hemisférica) y dirección del sol vista desde la cámara
const _d = new THREE.Vector3();
export function contornoFrame(camera, sun, hemi) {
  RIM.uRimC.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.8);
  _d.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
  RIM.uRimSun.value.copy(_d);
}

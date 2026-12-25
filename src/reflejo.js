// (3.3.73) Reflejo plano (planar reflection): una segunda cámara, simétrica respecto al plano del agua (o del suelo
// mojado), pinta la escena en una textura; el agua y la calzada encharcada la leen en la posición de cada píxel
// proyectada sobre ese plano. Así se ven reflejados de verdad las laderas, los árboles, las casas, los coches y el cielo.
// Solo hay un plano a la vez: el del embalse que tienes cerca o a la vista; si no hay agua y llueve, el del suelo que
// pisas. Las láminas a otra altura siguen con el reflejo aproximado de siempre (cielo y laderas según el ángulo).
import * as THREE from 'three';

const dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dummy.needsUpdate = true;
// uniformes compartidos por todos los materiales que reflejan
export const RU = { tRefl: { value: dummy }, uRM: { value: new THREE.Matrix4() }, uRY: { value: -1e5 }, uRon: { value: 0 }, uCW: { value: new THREE.Matrix4() } };

// muestra el reflejo en el punto del plano bajo/encima de wp; devuelve rgb ya en luz lineal
export const REFL_GLSL = `
uniform sampler2D tRefl; uniform mat4 uRM; uniform float uRY; uniform float uRon;
vec4 reflSample(vec3 wp, vec2 dist, float tol) {
  vec4 c = uRM * vec4(wp.x, uRY, wp.z, 1.0);
  if (c.w <= 0.0 || uRon < 0.5) return vec4(0.0);
  vec2 uv = c.xy / c.w + dist;
  vec2 e = smoothstep(vec2(0.0), vec2(0.06), uv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - uv); // sin cortes en los bordes
  float k = e.x * e.y * (1.0 - smoothstep(tol * 0.35, tol, abs(wp.y - uRY)));
  return vec4(texture2D(tRefl, clamp(uv, 0.001, 0.999)).rgb, k);
}`;

// charcos en la calzada mojada (materiales a los que ya se aplicó weatherize: usan uWet y uSnowCover)
export function wetMirror(mat) {
  if (mat.userData.wetMirror || mat.userData.tV) return; mat.userData.wetMirror = true; // tV: sombreador del terreno, sin sitio para más texturas
  const prev = mat.onBeforeCompile, key0 = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    // los materiales con el sombreador del terreno (arcenes fundidos con el suelo) ya van al límite de texturas de los
    // móviles (16): uno más y el suelo dejaría de verse en Android. Esos se quedan sin reflejo
    if (Object.values(sh.uniforms).filter(u => u?.value?.isTexture).length > 6) return;
    Object.assign(sh.uniforms, { tRefl: RU.tRefl, uRM: RU.uRM, uRY: RU.uRY, uRon: RU.uRon, uCW: RU.uCW });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform mat4 uCW;' + REFL_GLSL
      + '\nfloat pudN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5), c = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5), d = fract(sin(dot(i + 1.0, vec2(127.1, 311.7))) * 43758.5); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uRon > 0.5 && uWet > 0.05) {
        vec3 wp = (uCW * vec4(-vViewPosition, 1.0)).xyz;
        float upW = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);
        float pud = smoothstep(0.42, 0.62, pudN(wp.xz * 0.28) * 0.7 + pudN(wp.xz * 0.9) * 0.3); // dónde se junta el agua
        float amt = uWet * smoothstep(0.85, 0.97, upW) * (1.0 - uSnowCover) * mix(0.22, 0.8, pud);
        vec3 V = normalize(cameraPosition - wp);
        float fr = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
        // asfalto mojado: el reflejo se alarga hacia abajo (tres muestras en vertical); en el charco es casi un espejo
        float sp = mix(0.018, 0.003, pud);
        vec4 a = reflSample(wp, vec2(0.0), 1.4), b = reflSample(wp, vec2(0.0, -sp), 1.4), c = reflSample(wp, vec2(0.0, -2.0 * sp), 1.4);
        vec3 rc = (a.rgb * 0.5 + b.rgb * 0.3 + c.rgb * 0.2);
        float k = a.a * amt * fr;
        diffuseColor.rgb *= 1.0 - 0.5 * k;
        totalEmissiveRadiance += rc * k;
      }`);
  };
  mat.customProgramCacheKey = () => (key0 ? key0.call(mat) : mat.uuid) + 'wr';
  mat.needsUpdate = true;
}

const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
export class Reflejo {
  constructor(renderer, { isMobile }) {
    this.renderer = renderer; this.isMobile = isMobile; this.scale = isMobile ? 0.35 : 0.5; this.on = true; this.frame = 0;
    this.rt = new THREE.WebGLRenderTarget(16, 16, { samples: 0 }); this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.generateMipmaps = false;
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = true;
    this.hide = []; // materiales que no salen en su propio reflejo (el agua)
    this.v = new THREE.Vector3(); this.d = new THREE.Vector3(); this.u = new THREE.Vector3(); this.pl = new THREE.Plane(); this.q = new THREE.Vector4(); this.c = new THREE.Vector4(); this.pv = new THREE.Matrix4();
  }
  // y: altura del plano (o null, sin reflejo este fotograma); before/after: lo que hay que ocultar o recolocar en la pasada
  render(scene, camera, y, { maxFar = 2500, scale = 1, before, after } = {}) {
    camera.updateMatrixWorld(); RU.uCW.value.copy(camera.matrixWorld);
    if (!this.on || y == null || camera.position.y < y + 0.05) { RU.uRon.value = 0; return; }
    this.frame++;
    if (this.isMobile && (this.frame & 1) && RU.uRon.value && Math.abs(RU.uRY.value - y) < 0.01) return; // en el móvil, cada 2 fotogramas
    const R = this.renderer, sz = R.getDrawingBufferSize(this.v), k = this.scale * scale, w = Math.min(1280, Math.max(64, Math.round(sz.x * k))), h = Math.max(64, Math.round(sz.y * w / Math.max(1, sz.x)));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const C = this.cam;
    // la cámara espejo: misma posición reflejada en el plano, mirando a la dirección reflejada
    C.position.setFromMatrixPosition(camera.matrixWorld); C.position.y = 2 * y - C.position.y;
    this.d.set(0, 0, -1).transformDirection(camera.matrixWorld); this.d.y = -this.d.y;
    this.u.set(0, 1, 0).transformDirection(camera.matrixWorld); this.u.y = -this.u.y; C.up.copy(this.u);
    C.lookAt(C.position.x + this.d.x, C.position.y + this.d.y, C.position.z + this.d.z);
    C.fov = camera.fov; C.aspect = camera.aspect; C.near = camera.near; C.far = Math.min(camera.far, maxFar); C.updateProjectionMatrix(); C.updateMatrixWorld();
    RU.uRM.value.copy(bias).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse); RU.uRY.value = y;
    this.pv.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); // para descartar lo que no se ve, la proyección sin el corte oblicuo
    // plano de corte oblicuo (Lengyel): lo que queda bajo el agua no sale en el reflejo
    this.pl.set(new THREE.Vector3(0, 1, 0), -(y - 0.05)).applyMatrix4(C.matrixWorldInverse);
    const P = C.projectionMatrix.elements, c = this.c.set(this.pl.normal.x, this.pl.normal.y, this.pl.normal.z, this.pl.constant), q = this.q;
    q.x = (Math.sign(c.x) + P[8]) / P[0]; q.y = (Math.sign(c.y) + P[9]) / P[5]; q.z = -1; q.w = (1 + P[10]) / P[14];
    c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
    C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
    // la pasada: sin actualizar sombras, sin el agua y sin leer la textura que se está pintando
    const au = R.shadowMap.autoUpdate, tgt = R.getRenderTarget(); R.shadowMap.autoUpdate = false;
    RU.uRon.value = 0; RU.tRefl.value = dummy; for (const m of this.hide) m.visible = false;
    before?.(C);
    // el corte oblicuo deforma el plano lejano de la cámara y three.js dejaba de descartar casi nada (dibujaba el doble):
    // durante la pasada, el descarte usa la proyección limpia
    const FP = THREE.Frustum.prototype, sfp = FP.setFromProjectionMatrix, pv = this.pv; FP.setFromProjectionMatrix = function (m, cs) { return sfp.call(this, pv, cs); };
    try { R.setRenderTarget(this.rt); R.clear(); R.render(scene, C); } finally {
      FP.setFromProjectionMatrix = sfp; after?.(C); R.setRenderTarget(tgt); R.shadowMap.autoUpdate = au; for (const m of this.hide) m.visible = true;
      RU.tRefl.value = this.rt.texture; RU.uRon.value = 1;
    }
  }
}

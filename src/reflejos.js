// (3.3.77, Darío: «corrige los reflejos y el rebote de la luz en los objetos que lo precisan usando roughness map»)
// Hasta ahora nada reflejaba el cielo: la chapa metalizada, los cristales y el metal solo tenían el brillo del sol y
// por eso se veían apagados (un metal sin nada que reflejar sale casi negro). Aquí:
//  · un mapa de entorno pequeño (128 px) sacado del mismo cielo del juego, sin el disco del sol (su brillo ya lo da
//    la luz del sol), con el suelo abajo y que se apaga de noche y se agrisa con nubes; se rehace cada 2 s;
//  · mapas de rugosidad dibujados en canvas para cada tipo de superficie (polvo y remolinos en la pintura, huellas y
//    gotas en los cristales, rayado del metal cepillado, cristal liso en las ventanas de las fachadas), así el reflejo
//    no es un espejo perfecto sino que se rompe como en la realidad;
//  · solo se añade el reflejo (luz especular del entorno): la luz difusa de rebote sigue viniendo de la luz del
//    cielo/suelo (HemisphereLight), así ni las paredes ni el campo cambian de brillo;
//  · el suelo, las calles y los tejados reflejan el cielo solo cuando están mojados (la lluvia ya los alisaba en
//    weather.js, pero sin nada que reflejar solo brillaba el sol).
import * as THREE from 'three';
import { contorno } from './contorno.js';

const U = { k: { value: 1 }, wet: { value: 0 } };
const mats = new Set();           // materiales con reflejo (se les pone el mapa de entorno)
const done = new WeakSet();       // los ya tratados (no en userData: un clone() lo copiaría sin el shader)
let R = null;                     // lo que hace falta para rehacer el mapa de entorno

// ---------- mapas de rugosidad (canal verde = multiplicador de material.roughness) ----------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; }
const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
function texOf(c) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; }

const MAPS = {}; // tipo → { t: textura, mean: valor medio (para no cambiar la rugosidad media del material) }
const BUILD = {
  // pintura: lisa, con polvo fino (más rugoso), remolinos del lavado (más liso) y algo más de polvo abajo
  pintura(g, n, r) {
    g.fillStyle = grey(225); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 2600; i++) { g.fillStyle = grey(r() < 0.6 ? 255 : 190, 0.35); g.fillRect(r() * n, r() * n, 1, 1); }
    g.lineWidth = 1;
    for (let i = 0; i < 70; i++) { const x = r() * n, y = r() * n, rr = 8 + r() * 40, a0 = r() * 6.3;
      g.strokeStyle = grey(170, 0.22); g.beginPath(); g.arc(x, y, rr, a0, a0 + 0.6 + r() * 1.6); g.stroke(); }
    for (let i = 0; i < 12; i++) { const x = r() * n, y = r() * n, rr = 10 + r() * 30, gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, grey(255, 0.35)); gr.addColorStop(1, grey(255, 0)); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  },
  // cristal: muy liso, con huellas, cercos de gotas secas y una veladura de polvo
  cristal(g, n, r) {
    g.fillStyle = grey(70); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 18; i++) { const x = r() * n, y = r() * n, rr = 14 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, grey(200, 0.35)); gr.addColorStop(1, grey(200, 0)); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    g.lineWidth = 1.2;
    for (let i = 0; i < 160; i++) { const x = r() * n, y = r() * n, rr = 1 + r() * 3.5; g.strokeStyle = grey(255, 0.55); g.beginPath(); g.arc(x, y, rr, 0, 6.3); g.stroke(); }
    for (let i = 0; i < 6; i++) { const x = r() * n, y = r() * n; g.fillStyle = grey(230, 0.25); // huellas de dedos
      for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse(x, y, 4 + k * 2.2, 6 + k * 3, r(), 0, 6.3); g.strokeStyle = grey(235, 0.18); g.stroke(); } }
  },
  // metal cepillado: rayas finas en una dirección, rayones sueltos y algún golpe mate
  metal(g, n, r) {
    g.fillStyle = grey(215); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 900; i++) { const y = r() * n, v = 150 + r() * 105; g.fillStyle = grey(v, 0.25); g.fillRect(0, y, n, 1); }
    g.lineWidth = 1;
    for (let i = 0; i < 60; i++) { const x = r() * n, y = r() * n, a = r() * 6.3, L = 6 + r() * 40; g.strokeStyle = grey(r() < 0.5 ? 255 : 140, 0.5);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
    for (let i = 0; i < 10; i++) { const x = r() * n, y = r() * n, rr = 6 + r() * 22, gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, grey(255, 0.4)); gr.addColorStop(1, grey(255, 0)); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  },
  // cromo: casi espejo, con motas y alguna mancha de agua
  cromo(g, n, r) {
    g.fillStyle = grey(150); g.fillRect(0, 0, n, n);
    for (let i = 0; i < 500; i++) { g.fillStyle = grey(255, 0.5); g.fillRect(r() * n, r() * n, 1, 1); }
    for (let i = 0; i < 60; i++) { const x = r() * n, y = r() * n, rr = 1 + r() * 4; g.strokeStyle = grey(255, 0.4); g.beginPath(); g.arc(x, y, rr, 0, 6.3); g.stroke(); }
  },
};
function mapOf(tipo) {
  if (MAPS[tipo]) return MAPS[tipo];
  const n = 256, [c, g] = canvas(n); BUILD[tipo](g, n, rng(tipo.length * 977 + 13));
  const d = g.getImageData(0, 0, n, n).data; let s = 0; for (let i = 1; i < d.length; i += 16) s += d[i]; // canal verde, 1 de cada 4 px
  return (MAPS[tipo] = { t: texOf(c), mean: s / (d.length / 16) / 255 });
}

// ---------- el sombreado: solo el reflejo, escalado ----------
function patch(mat, wet) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uRefK = U.k; if (wet) sh.uniforms.uRefWet = U.wet;
    const chunk = THREE.ShaderChunk.lights_fragment_maps
      .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') // el rebote difuso ya lo pone la HemisphereLight
      .replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
        wet ? 'if ( uRefWet > 0.002 ) radiance += 0.35 * uRefK * uRefWet * getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );'
          : 'radiance += uRefK * getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );')
      .replace('clearcoatRadiance += getIBLRadiance(', 'clearcoatRadiance += uRefK * getIBLRadiance(');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRefK;' + (wet ? ' uniform float uRefWet;' : ''))
      .replace('#include <lights_fragment_maps>', chunk);
  };
  const tag = wet ? '|rfw' : '|rf';
  mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + tag;
}

// Pone el reflejo a un material. tipo: 'pintura' | 'cristal' | 'metal' | 'cromo' | null (sin mapa; p. ej. ya trae el
// suyo, como las fachadas) | 'mojado' (solo refleja con el suelo mojado). k: intensidad del reflejo (envMapIntensity).
export function reflejo(mat, tipo = null, k = 1) {
  if (!mat || done.has(mat) || !(mat.isMeshStandardMaterial)) return mat;
  done.add(mat);
  const wet = tipo === 'mojado';
  // (3.3.80, Darío: «no me aparece suelo en la 79») el sombreador del terreno ya usa ~14 texturas: con el mapa de entorno
  // pasaba del límite de la tarjeta (16) y el suelo no se dibujaba. Además la hierba mojada no es un espejo: el terreno no se toca
  if (wet && mat.userData?.tV) return mat;
  if (tipo && !wet && !mat.roughnessMap) { const M = mapOf(tipo); mat.roughnessMap = M.t; mat.roughness = Math.min(1, mat.roughness / M.mean); }
  mat.envMapIntensity = k;
  patch(mat, wet);
  if (R) mat.envMap = R.rt.texture;
  mats.add(mat); mat.needsUpdate = true;
  return mat;
}

// Pone a un material el reflejo que le toca según cómo es (chapa, cristal, cromo, metal, plástico brillante)
export function reflejoAuto(m) {
  if (!m?.isMeshStandardMaterial || done.has(m) || m.map?.isVideoTexture) return m;
  const lum = m.color ? m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11 : 1;
  if (m.clearcoat > 0) return contorno(reflejo(m, 'pintura'), 0.8); // (3.3.83) la chapa, con luz de contorno                                              // chapa con barniz
  if (m.roughness <= 0.12 && (m.transparent || lum < 0.05 || m.metalness > 0.15)) return reflejo(m, 'cristal'); // lunas, faros
  if (m.metalness >= 0.8 && m.roughness <= 0.3) return reflejo(m, 'cromo');
  if (m.metalness >= 0.3) return reflejo(m, 'metal');
  if (m.roughness <= 0.45) return reflejo(m, 'pintura', 0.8);                                     // plásticos y pinturas brillantes
  return m; // lo mate (neumáticos, telas, madera, plástico negro) no se toca
}
// Recorre un objeto (coche, avioneta…) y trata todos sus materiales
export function reflejar(root) {
  root?.traverse?.(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) reflejoAuto(m); });
  return root;
}

// ---------- el mapa de entorno ----------
const SKY_FRAG_FIX = (fs) => fs
  .replace('L0 += ( vSunE * 19000.0 * Fex ) * sundisk;', '') // sin el disco del sol: su brillo ya lo da la luz direccional
  .replace('gl_FragColor = vec4( retColor, 1.0 );', `
      float lumC = dot( retColor, vec3( 0.2126, 0.7152, 0.0722 ) );
      retColor = mix( retColor, vec3( lumC * 0.6 ), uCloud * 0.85 );            // con nubes, gris y más oscuro
      retColor = mix( retColor, uNightC, clamp( uNight, 0.0, 1.0 ) );           // de noche, casi negro (como la cúpula de daynight)
      gl_FragColor = vec4( retColor * uSkyK, 1.0 );`)
  .replace('uniform vec3 up;', 'uniform vec3 up;\nuniform float uCloud; uniform float uNight; uniform vec3 uNightC; uniform float uSkyK;')
  .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');

export function initReflejos(renderer, sky, hemi, { size = 128, sun = null } = {}) {
  const scene = new THREE.Scene();
  const su = sky.material.uniforms;
  const uniforms = { ...su, uCloud: { value: 0 }, uNight: { value: 0 }, uNightC: { value: new THREE.Color(0.006, 0.009, 0.016) }, uSkyK: { value: 1 } };
  if (!su.up) uniforms.up = { value: new THREE.Vector3(0, 1, 0) };
  const skyMat = new THREE.ShaderMaterial({ name: 'CieloReflejo', uniforms, vertexShader: sky.material.vertexShader, fragmentShader: SKY_FRAG_FIX(sky.material.fragmentShader),
    side: THREE.BackSide, depthWrite: false, fog: false });
  const skyBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), skyMat); skyBox.scale.setScalar(900); scene.add(skyBox);
  // suelo: media esfera de abajo con el color de la luz de suelo (campo pardo verdoso), algo por debajo del horizonte
  const groundMat = new THREE.MeshBasicMaterial({ color: 0x222018, side: THREE.BackSide, fog: false, depthWrite: false });
  const ground = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 8, 0, Math.PI * 2, Math.PI / 2 + 0.03, Math.PI / 2 - 0.03), groundMat); ground.renderOrder = 1; scene.add(ground);
  const cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cam = new THREE.CubeCamera(1, 2000, cubeRT); scene.add(cam);
  const pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileCubemapShader();
  R = { renderer, scene, uniforms, groundMat, hemi, sun, cubeRT, cam, pmrem, rt: null, t: 0, sunY: 9 };
  rebuild();
  for (const m of mats) { m.envMap = R.rt.texture; m.needsUpdate = true; }
}

function rebuild() {
  const { renderer, scene, cam, cubeRT, pmrem, hemi, groundMat, uniforms } = R;
  // suelo = color de la luz de suelo × su intensidad × lo que alumbra el cielo (de noche, oscuro)
  // suelo = su color (el de la luz de suelo, pardo verdoso) × lo que le llega del sol y del cielo / π (difuso)
  const sun = R.sun, sunY = sun ? Math.max(0, R.uniforms.sunPosition.value.clone().normalize().y) : 0.5;
  groundMat.color.copy(hemi.groundColor).multiplyScalar(((sun ? sun.intensity : 2) * sunY + hemi.intensity) / Math.PI * (1 - 0.85 * uniforms.uNight.value) * uniforms.uSkyK.value);
  const prevRT = renderer.getRenderTarget(), prevXR = renderer.xr.enabled, tm = renderer.toneMapping;
  renderer.xr.enabled = false; renderer.toneMapping = THREE.NoToneMapping;
  cam.update(renderer, scene);
  R.rt = pmrem.fromCubemap(cubeRT.texture, R.rt);
  renderer.setRenderTarget(prevRT); renderer.xr.enabled = prevXR; renderer.toneMapping = tm;
}

// cada fotograma: dt, noche (0..1), nubes (0..1), mojado (0..1), dentro de una casa
export function updateReflejos(dt, { night = 0, cloud = 0, wet = 0, inside = false } = {}) {
  if (!R) return;
  U.wet.value = wet;
  U.k.value += ((U.off ? 0 : inside ? 0.15 : 1) - U.k.value) * Math.min(1, dt * 4); // U.off: para comparar sin reflejos (consola) // dentro de una casa no se ve el cielo
  R.t -= dt;
  const u = R.uniforms, sy = u.sunPosition.value.y;
  if (R.t <= 0 || U.force || Math.abs(sy - R.sunY) > 0.03) {
    U.force = false;
    R.t = 2; R.sunY = sy;
    u.uCloud.value = cloud; u.uNight.value = Math.pow(night, 1.3) * 0.97;
    rebuild();
  }
}
export const reflejosU = U;
if (typeof window !== 'undefined') window.__reflejos = U;

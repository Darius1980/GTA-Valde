// GTA Valde · base nueva. Paso 1: un personaje que anda por Val de Santa María (relieve del IGN, ortofoto del PNOA,
// casas del Catastro y calles de OpenStreetMap). Paso 2: zonas del suelo sacadas de la foto, con árboles, matas y hierba.
// Se juega en tercera persona, con teclado, ratón, mando o pantalla táctil.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Relieve } from './relieve.js';
import { crearCasas } from './casas.js';
import { crearCalles } from './calles.js';
import { Personaje } from './personaje.js';
import { Controles } from './controles.js';
import { Camara } from './camara.js';
import { Vegetacion } from './vegetacion.js';
import { texturasSuelo, texturasCasas } from './texturas.js';
import { crearAgua } from './agua.js';

const D = './datos/';
const barra = document.getElementById('barra'), msg = document.getElementById('msg');
const progreso = (p, t) => { barra.style.width = Math.round(p * 100) + '%'; if (t) msg.textContent = t; };

const lienzo = document.getElementById('juego');
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const escena = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 6000);
function tam() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', tam); tam();

// cielo y sol de una tarde de verano en la Carballeda
const sol = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(215));
const cielo = new Sky(); cielo.scale.setScalar(5000); escena.add(cielo);
Object.assign(cielo.material.uniforms, { turbidity: { value: 4 }, rayleigh: { value: 1.2 }, mieCoefficient: { value: 0.004 }, mieDirectionalG: { value: 0.8 } });
cielo.material.uniforms.sunPosition.value.copy(sol);
escena.fog = new THREE.Fog(0xb9cbe0, 900, 4200);
escena.add(new THREE.HemisphereLight(0xcfe2ff, 0x8a7a60, 1.5));
const luz = new THREE.DirectionalLight(0xfff1dc, 2.1); luz.castShadow = true;
luz.shadow.mapSize.set(2048, 2048); luz.shadow.bias = -0.0004; luz.shadow.normalBias = 0.03;
Object.assign(luz.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 400 });
escena.add(luz, luz.target);

const cargaTex = (f) => new Promise((ok, mal) => new THREE.TextureLoader().load(D + f, t => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; ok(t);
}, undefined, mal));

async function iniciar() {
  progreso(0.05, 'Cargando relieve, casas y calles…');
  const [meta, buf, casas, calles, mapa, aguaInfo] = await Promise.all([
    fetch(D + 'relieve.json').then(r => r.json()), fetch(D + 'relieve.bin').then(r => r.arrayBuffer()),
    fetch(D + 'casas.json').then(r => r.json()), fetch(D + 'calles.json').then(r => r.json()), fetch(D + 'mapa.json').then(r => r.json()),
    fetch(D + 'agua.json').then(r => r.ok ? r.json() : null).catch(() => null)]);
  progreso(0.35, 'Cargando ortofoto…');
  const datoTex = (f) => cargaTex(f).then(t => { t.colorSpace = THREE.NoColorSpace; return t; }); // mapas de datos, no color
  const [foto, fotoC, zonas, zonasC, agua, veg] = await Promise.all([cargaTex('ortofoto.jpg'), cargaTex('ortofoto_centro.jpg'),
    datoTex('zonas.jpg'), datoTex('zonas_centro.jpg'), datoTex('agua.png'), fetch(D + 'vegetacion.bin').then(r => r.arrayBuffer())]);
  progreso(0.75, 'Levantando el pueblo…');
  await new Promise(r => setTimeout(r, 0));
  const relieve = new Relieve(meta, buf);
  escena.add(relieve.malla(foto, fotoC, mapa, { zonas, zonasCentro: zonasC, agua, det: texturasSuelo(), nivel: aguaInfo?.nivel }));
  const { malla: mCasas, choques } = crearCasas(casas.casas, relieve, casas.iglesia, texturasCasas());
  // reflejo del cielo para el agua
  const pm = new THREE.PMREMGenerator(renderer), esCielo = new THREE.Scene(), c2 = new Sky(); c2.scale.setScalar(1000);
  c2.material.uniforms = THREE.UniformsUtils.clone(cielo.material.uniforms); esCielo.add(c2);
  const envMap = pm.fromScene(esCielo, 0, 0.1, 2000).texture;
  const lamina = crearAgua(aguaInfo, agua, mapa, envMap); if (lamina) escena.add(lamina);
  escena.add(mCasas, crearCalles(calles, relieve));
  const vegetacion = new Vegetacion(veg, relieve, choques, zonas.image); escena.add(vegetacion.grupo);

  const pj = new Personaje(); escena.add(pj.obj);
  const [sx, sz] = casas.salida; pj.colocar(sx, sz, relieve);
  const ctl = new Controles(lienzo), camara = new Camara(cam);
  camara.yaw = Math.PI * 0.75; camara.actualizar(0, ctl.leer(0), pj, relieve, mCasas.children);
  progreso(1, ''); document.getElementById('carga').classList.add('fuera');

  const reloj = new THREE.Clock(), info = document.getElementById('info');
  let fps = 60, t = 0;
  window.__nuevo = { pj, camara, relieve, escena, renderer, cam, vegetacion };
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, reloj.getDelta()); t += dt; fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
    ctl.leer(dt);
    pj.actualizar(dt, ctl, camara.rumbo, relieve, choques, aguaInfo?.nivel);
    camara.actualizar(dt, ctl, pj, relieve, mCasas.children);
    relieve.actualizar(pj.pos.x, pj.pos.z); vegetacion.actualizar(pj.pos.x, pj.pos.z, t); lamina?.userData.actualizar(t);
    // la sombra sigue al personaje, a saltos de un texel para que no tiemble
    const k = 90 / 2048, sx2 = Math.round(pj.pos.x / k) * k, sz2 = Math.round(pj.pos.z / k) * k;
    luz.target.position.set(sx2, pj.pos.y, sz2); luz.position.copy(luz.target.position).addScaledVector(sol, 200);
    if ((t % 0.5) < dt) info.textContent = `${ctl.mando ? '🎮 ' : ''}${Math.round(fps)} fps · ${Math.round(meta.cota_plaza + pj.pos.y)} m`;
    renderer.render(escena, cam);
  });
}
iniciar().catch(e => { msg.textContent = 'No se ha podido cargar: ' + e.message; console.error(e); });

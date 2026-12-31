import { nieblaFrame } from './niebla.js'; // (3.3.85) antes que nada: cambia las piezas de niebla de three.js
import { AeroDanos, peor as peorZona, dzTexto, dzAplica } from './aerodanos.js';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { AmbientOcclusion } from './ao.js';
import { installSoftShadows, placeSun } from './sombras.js';
import { Input, PAD_ACTS, PAD_NAMES } from './input.js';
import { makeTextures, loadPhotos } from './textures.js';
import { Heli, buildHelipad } from './heli.js';
import { Plane, flattenAirfield, flattenAirfieldOuter, buildAirfield, onAirfield, aeroZone } from './plane.js';
import { PhotoMode } from './photo.js';
import { applyRail, fitRailBridges, railUnderpasses, pairBridges, smoothRail, Rail, TrainSound } from './rail.js';
import { carvePonds } from './embalses.js';
import { outerPaint, planoTreeBlock, applyPuentes, levelRoads, Terrain, Colliders, buildTerrain, buildBuildings, buildRoads, buildWalls, buildPlaza, Trees, treeWet, smoothRoads, villageMask, yardWalls, buildBridges, applyPlano, planoWalls, buildRocks, applyLevels, groundPaint } from './world.js';
import { Animals } from './animals.js';
import { Player } from './player.js';
import { Car } from './car.js';
import { Minimap, EngineSound, BigMap, MapTiles } from './hud.js';
import { showNews, watchUpdates, refresh, VERSION, remoteVersion, isNewer, IN_APP } from './novedades.js';
import { DayNight } from './daynight.js';
import { RoadNet, Driver, Walker, nearestSpot } from './traffic.js';
import { NpcSync, RemoteBody } from './npcsync.js';
import { Missions, deliveryPoints, MARK_LAYER, beam } from './missions.js';
import { Race } from './race.js';
import { findCompSites, inPad } from './competicion.js';
import { Police } from './police.js';
import { SpeedTraps } from './radar.js';
import { CarAlarms } from './alarma.js';
import { Weather, weatherize } from './weather.js';
import { initReflejos, updateReflejos, reflejo } from './reflejos.js';
import { Ambient, PlaneSound, HeliSound } from './sound.js';
import { Radio } from './radio.js';
import { makeCabin, makeCharacter } from './models.js';
import { loadSave, writeSave } from './save.js';
import { startSession } from './sesion.js';
import { Vias } from './vias.js';
import { Shops, findShopSites, findVillageGas, siteAt } from './shops.js';
import { Jobs } from './jobs.js';
import { Ranking } from './ranking.js';
import { Online } from './online.js';
import { Chat } from './chat.js';
import { Actividad, act as actLog, actWhere } from './actividad.js';
import { Report } from './report.js';
import { Colabora } from './colabora.js';
import { Wildlife, SPECIES as WSPECIES } from './wildlife.js';
import { Casas } from './casas.js';
import { Locales, EAT } from './locales.js';
import { Necesidades } from './necesidades.js';
import { Hogar } from './hogar.js';
import { Retos } from './retos.js';
import { Taller, findTaller } from './taller.js';
const SPECIES_NAME = Object.fromEntries(Object.entries(WSPECIES).map(([k, v]) => [k, v.name.toLowerCase()]));
import { Album } from './album.js';
import { HudMenu } from './hudmenu.js';
import { FlySchool } from './flyschool.js';
import { MIRADORES, buildMirador, onMirador } from './mirador.js';
import { Plaza } from './fiesta.js';
import { Interiors } from './interiors.js';
import { Outer } from './outer.js';
import { Boat, BOAT_SPOTS } from './boat.js';
import { Region, RegionTraffic, rerouteIfOff } from './region.js';
import { Senales } from './senales.js';
import { Comercios } from './comercios.js';
import { Guia } from './guia.js';
import { Deposito, DEPOSIT_AFTER } from './deposito.js';
import { Rodadas } from './rodadas.js';
import { buildPresas, presaPuentes } from './presas.js';
import { Molinos } from './molinos.js';
import { Negocios } from './negocios.js';
import { buildSetos } from './setos.js';
import { startCrashLog } from './cierres.js';
import { FotoShop, FOTO_SHOP } from './fotoshop.js';
import { Drone } from './drone.js';
import { VideoRec } from './video.js';
import { Trip } from './trip.js';
import { Tren } from './tren.js';
import { Ave, Trenes, addAveLink } from './ave.js';
import { Campos } from './campos.js';
import { Fumiga } from './fumiga.js';
import { Bombero } from './bombero.js';
import { Granja } from './granja.js';
import { Parcelas } from './parcelas.js';
import { Caza, ARMERIA } from './caza.js';
import { Mundo } from './mundo.js';
import { Llamada } from './llamada.js';
import { showCarta } from './compra.js';
import { PadNav } from './padnav.js';
import { Ropa } from './ropa.js';
import { MapaSalida } from './mapasalida.js';
import { Reflejo, wetMirror } from './reflejo.js';
import { CU } from './causticas.js';
import { contornoFrame, RIM } from './contorno.js';
import { probeGL, showAptitud, attempt } from './aptitud.js';
import { quiereReducido, guardaMundo, insideFromMapa, recortaComarca, recortaCampos, RADIO, sueltaAlSubir, tickSoltar } from './reducido.js';

const isMobile = matchMedia('(pointer: coarse)').matches;
// (3.2.30, Darío: a un jugador de iPhone el navegador le cierra el juego, «No se puede abrir esta página») en iPhone y iPad
// (Safari y Chrome usan el mismo motor) la pestaña tiene poca memoria: fotos aéreas a la mitad y modo ligero en «auto»
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
// portada de la pantalla de carga (public/portada.jpg)
// la portada con dirección completa: una ruta relativa en la variable se resolvería desde la carpeta del CSS (assets/)
document.getElementById('loading')?.style.setProperty('--cover', `url("${new URL(import.meta.env.BASE_URL + 'portada.jpg', location.href)}")`);
const canvas = document.getElementById('game');
// (3.3.36) sin WebGL 2 el juego no puede arrancar: se dice en la pantalla de carga en vez de quedarse en «Cargando…»
const gl0 = probeGL();
if (!gl0.ok) {
  const b = document.createElement('div'); b.id = 'apt'; b.className = 'res no'; b.innerHTML = '<div class="at">⛔ Tu dispositivo no es apto para el juego</div><div class="aw"></div>';
  b.querySelector('.aw').textContent = gl0.why; const mp = document.getElementById('maps'); mp?.parentNode.insertBefore(b, mp);
  document.getElementById('lmsg').textContent = ''; document.getElementById('bar').style.animation = 'none';
  throw new Error(gl0.why);
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
// (3.3.34, Darío: iPhones que se cerraban a los 30–40 s de jugar) en iPhone ninguna imagen pasa de 1024 px en la tarjeta:
// las 14 de 2048 px (ortofotos de los pueblos, fachadas, suelos) eran ~230 MB de los ~260 MB de texturas. three.js las
// reduce al subirlas si superan este máximo.
if (isIOS) renderer.capabilities.maxTextureSize = Math.min(renderer.capabilities.maxTextureSize, 1024);
// resolución de dibujo: en móviles y consolas con pantalla grande no se pasa de ~1,4 Mpx (la app a pantalla completa
// dibujaba a casi 3K y daba tirones); si aun así va lento, se baja sola un poco más
let quality = 'auto'; try { quality = localStorage.getItem('valde.quality') || 'auto'; } catch (_) {}
const QSCALE = { alta: 1, media: 0.75, baja: 0.5 };
let prScale = QSCALE[quality] || 1, autoLv = 'alta'; // autoLv (3.3.36): con «Auto», la calidad con la que empieza según la prueba del aparato
// (3.1.7, Darío: en móviles flojos va lento incluso en baja) calidad baja = modo ligero: además de menos resolución y
// sin sombras, se ve menos lejos, menos árboles detallados, menos coches y peatones y los vehículos lejanos no se dibujan
let lite0 = quality === 'baja' || isIOS, lite = false; // (3.2.33) en iPhone siempre ligero: con «Alta» también se cerraba
const pixelRatio = () => Math.min(devicePixelRatio, isMobile ? 1.5 : 2, isMobile ? Math.sqrt(1.4e6 / (innerWidth * innerHeight)) : 9) * prScale;
renderer.setPixelRatio(pixelRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 4000);
camera.layers.enable(MARK_LAYER); // columnas de misiones/carreras/tiendas (ocultas en modo foto)
scene.fog = new THREE.Fog(0xc9d6e2, 250, 1600);
const ao = new AmbientOcclusion(renderer, scene, camera); // (3.3.76) oclusión ambiental, solo en ordenador con calidad alta

// Cielo y sol (tarde de verano en la meseta)
const sky = new Sky(); sky.scale.setScalar(10000); scene.add(sky);
const su = sky.material.uniforms; su.turbidity.value = 4; su.rayleigh.value = 1.2; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.8;
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(50), THREE.MathUtils.degToRad(215));
su.sunPosition.value.copy(sunDir);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
const sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 400;
// (3.3.78) sombras suaves que se endurecen al tocar el objeto (sombras.js); menos desplazamiento: con 16 cm la sombra de
// personas y coches salía despegada de los pies
sun.shadow.bias = -0.00005; sun.shadow.normalBias = 0.05;
installSoftShadows({ mobile: isMobile, mapSize: sun.shadow.mapSize.x, frustum: sc.right - sc.left, depthRange: sc.far - sc.near });
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbfd4ee, 0x6b5a40, 0.9); scene.add(hemi);
// (2.9.8) luz de relleno de los interiores: de noche las personas salían casi negras (apagada en la calle; se crea ya
// para que encenderla no recompile los materiales)
const indoorLight = new THREE.AmbientLight(0xfff0dc, 0); scene.add(indoorLight);
initReflejos(renderer, sky, hemi, { sun }); // (3.3.78) mapa de entorno del cielo: reflejos en chapa, cristales, metal y suelo mojado

const loading = document.getElementById('loading'), bar = document.getElementById('bar');
// (3.3.10) el registro de cierres empieza ya durante la carga (un cierre cargando también queda apuntado, con la fase)
let crashInfo = null, crashName = () => '', loadPhase = 'cargando';
startCrashLog({ info: () => crashInfo ? crashInfo() : { x: 0, z: 0, place: loadPhase, mode: 'carga', quality, fps: null }, renderer, name: () => crashName(), canvas: renderer.domElement });
// (3.3.11, Darío: «que la barra avance, que no parezca bloqueada») la barra se anima en el hilo de composición (transform):
// sigue moviéndose aunque el juego esté ocupado construyendo. Cada fase va de su inicio hacia el de la siguiente, cada vez
// más despacio, sin llegar nunca antes de tiempo (los tramos van según lo que tarda cada fase en un ordenador normal)
const PHASES = { 'Cargando mapa…': [0.03, 0.12, 2], 'Cargando ortofoto…': [0.12, 0.2, 2], 'Construyendo el pueblo…': [0.2, 0.5, 8], 'Últimos detalles…': [0.5, 0.96, 9], 'Preparando gráficos…': [0.96, 0.99, 4] };
let barAnim = null;
const progress = (f, msg) => {
  const [a, b, secs] = PHASES[msg] || [f, f, 0.3];
  let cur = a; try { const m = new DOMMatrixReadOnly(getComputedStyle(bar).transform); if (m.a > cur && m.a < 1) cur = m.a; } catch (_) {}
  try { barAnim?.cancel(); barAnim = bar.animate([{ transform: `scaleX(${cur})` }, { transform: `scaleX(${b})` }], { duration: secs * 2500, easing: 'cubic-bezier(.2,.75,.35,1)', fill: 'forwards' }); }
  catch (_) { bar.style.transform = `scaleX(${b})`; }
  if (msg) { document.getElementById('lmsg').textContent = msg; loadPhase = msg; window.__crashEv?.('carga: ' + msg); }
};
// deja pintar un fotograma (para que la animación de la barra arranque antes de un tramo largo sin pausas)
const paint = () => new Promise(r => { let d = false; const go = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 80); });

// (3.3.33, Darío: iPhones que se cerraban al cargar) el registro de cierres mostró que el iPhone moría justo en el primer
// dibujo: subía de golpe a la tarjeta todas las texturas, geometrías y sombreadores mientras la memoria seguía llena de
// restos de la carga. En iPhone se deja respirar al recolector y se dibuja la escena por partes (cada dibujo sube solo lo
// suyo), con pausas, detrás de la pantalla de carga.
const warmed = new WeakSet();
async function warmGPU(tag) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  await sleep(600);
  const kids = scene.children.filter(o => o.visible && !warmed.has(o));
  for (const o of kids) o.visible = false;
  const per = Math.max(1, Math.ceil(kids.length / 16)); // como mucho 16 dibujos
  for (let k = 0; k < kids.length; k += per) {
    const part = kids.slice(k, k + per); for (const o of part) { warmed.add(o); o.visible = true; }
    try { renderer.render(scene, camera); } catch (_) {}
    for (const o of part) o.visible = false; await sleep(30);
  }
  for (const o of kids) o.visible = true;
  window.__crashEv?.(`paso: gráficos poco a poco (${tag}): ${kids.length} partes, ${renderer.info.memory.textures} texturas`);
  await sleep(400);
}

async function load(map, sal) { // sal (3.3.37): dónde se empieza, elegido antes de cargar ({ x, z, reducido })
  const base = import.meta.env.BASE_URL + 'world/' + map + '/', WV = '?v=' + VERSION; // (3.1.10) con la versión: el navegador no reutiliza datos del mapa de una versión vieja
  progress(0.05, 'Cargando mapa…');
  const photosP = loadPhotos(import.meta.env.BASE_URL, WV); // (3.2.52) fotos de materiales
  const fontsP = Promise.race([Promise.all(['400', '600', '700', '800', '900'].map(w => document.fonts?.load(`${w} 20px Valde`)).concat(['700', '900'].map(w => document.fonts?.load(`${w} 20px "Valde Titulo"`)))).catch(() => {}), new Promise(r => setTimeout(r, 6000))]);
  const pullP = Ranking.pull(); // con cuenta: la partida más nueva del servidor (por si se jugó en otro dispositivo)
  const [, data, hbuf, plano] = await Promise.all([pullP, fetch(base + 'world.json' + WV).then(r => r.json()), fetch(base + 'terrain.json' + WV).then(r => r.json()),
    fetch(base + 'plano.json' + WV).then(r => r.ok ? r.json() : null).catch(() => null)]); // lo que Darío dibujó en el plano
  if (plano) applyPlano(data, plano);
  progress(0.3, 'Cargando ortofoto…');
  const tl = new THREE.TextureLoader();
  const MAXT = isIOS || sal?.reducido ? 1024 : 1e9; // (3.3.37) en la versión ligera también // (3.2.30) una foto de 4096 px son ~90 MB en la tarjeta; a 2048, ~22 MB
  const loadTex = (f, maxT = MAXT) => new Promise(res => tl.load(base + f, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const im = t.image, k = im && Math.min(1, Math.min(maxT, MAXT) / Math.max(im.width, im.height));
    if (k < 1) { const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; }
    res(t);
  }));
  // entorno lejano (radio de 10 km), si el mapa lo tiene
  const railP = fetch(base + 'rail.json' + WV).then(r => r.ok ? r.json() : null).catch(() => null); // vía del AVE
  const camposP = fetch(base + 'campos.json' + WV).then(r => r.ok ? r.json() : []).catch(() => []); // (1.47) campos de cultivo
  const fieldsP = fetch(base + 'aerodromos.json' + WV).then(r => r.ok ? r.json() : []).catch(() => []); // pistas junto a los otros pueblos
  // (3.3) relieve lejano en binario (int16 en decímetros, filas en diferencias, gzip); los mapas de antes, en JSON
  const outerP = fetch(base + 'outer.json' + WV).then(r => r.ok ? r.json() : null).then(async od => {
    if (!od) return [null, null];
    od.raw = { nb: (od.groups || []).reduce((s, g) => s + (g.b?.length || 0), 0), nt: (od.trees || []).length }; // (3.3.60) para comprobar las teselas outer_o
    const t = od.terrain; if (!t.bin) return [od, await fetch(base + 'terrain_outer.json' + WV).then(r => r.ok ? r.json() : null)];
    let buf = new Uint8Array(await (await fetch(base + t.bin + WV)).arrayBuffer());
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); // (el servidor puede haberlo descomprimido ya)
    const nx = t.nx || t.n, nz = t.nz || t.n, q = new Int16Array(buf.buffer, buf.byteOffset, nx * nz), h = new Float32Array(nx * nz);
    const acc = new Int32Array(nx); for (let k = 0; k < nx * nz; k++) { const i = k % nx; acc[i] += q[k]; h[k] = acc[i] * t.scale; }
    return [od, { h, scale: 1, f32: true }];
  }).then(r => { if (r[0] && sal?.reducido) recortaComarca(r[0], sal.x, sal.z); return r; }) // (3.3.37) versión ligera: solo el círculo alrededor de la salida
    .catch(() => [null, null]);
  const [oFull, oCenter] = await Promise.all([loadTex(data.ortho.full.file, 2048), loadTex(data.ortho.center.file)]); // (3.3.2) la de 3,6 km a 2048 px también en ordenador (~65 MB menos): de cerca manda la foto de detalle de cada pueblo
  // mapa de suelo (tierra/hierba/monte/bosque) sacado de la ortofoto con tools/landcover.py; son datos, no color
  const loadData = (f) => new Promise(res => tl.load(base + f, t => { t.anisotropy = 4; res(t); }, undefined, () => res(null)));
  const [lcFull, lcCenter] = await Promise.all([loadData('suelo_full.jpg'), loadData('suelo_center.jpg')]);
  const lc = lcFull && lcCenter ? { full: lcFull, center: lcCenter } : null;
  const [odata, ohbuf] = await outerP;
  const oOuter = odata && ohbuf ? await loadTex(odata.ortho.file, 2048) : null; // (3.3.2) la foto de toda la comarca solo se ve de lejos: a 2048 px (~75 MB menos en la tarjeta)
  progress(0.6, 'Construyendo el pueblo…');
  await paint();
  await fontsP; // (3.2.54) los letreros en canvas se dibujan ya con la tipografía del juego
  window.__crashEv?.('paso: texturas');
  const tex = makeTextures(renderer, await photosP);
  window.__crashEv?.('paso: terreno');
  const terrain = new Terrain(data.terrain, Float32Array.from(hbuf.h, v => v * hbuf.scale));
  if (oOuter) terrain.setOuter(odata.terrain, ohbuf.f32 ? ohbuf.h : Float32Array.from(ohbuf.h, v => v * ohbuf.scale));
  if (oOuter) carvePonds(terrain, odata.water); /* (3.3.55) fondo de los embalses bajo el agua: no más llanos a ras de agua */
  const airfield = plano?.aerodromo ? flattenAirfield(terrain, plano.aerodromo) : null; // pista de la avioneta (antes de dibujar el suelo)
  const airfields = [airfield, ...(oOuter ? (await fieldsP).map(af => flattenAirfieldOuter(terrain, af)) : [])].filter(Boolean);
  data.terrain.ortho = data.ortho; // límites para el shader
  const meta = { ...data.terrain, ortho: { full: data.ortho.full.bounds, center: data.ortho.center.bounds } };
  window.__crashEv?.('paso: suavizar calles');
  smoothRoads(data.roads); // curvas redondeadas
  if (odata) { smoothRoads(odata.roads); odata.roads.smoothed = true; }
  const center = data.plaza?.start || data.spawn;
  window.__crashEv?.('paso: vía del tren');
  const railData = await railP;
  smoothRail(railData); // (3.2.42) curvas sin quiebros y rasante sin escalones
  if (railData) { // terraplenes y trincheras de la vía
    addAveLink(railData); // (3.3.5) vía del AVE hasta la estación de Zamora
    const rl = [data.roads || [], odata?.roads || []];
    pairBridges(railData); // (3.3.62) las dos vías del AVE, las dos en puente o ninguna
    railUnderpasses(railData, rl, terrain); // (3.3.3) sin muros donde la vía cruzaba una carretera a ras
    pairBridges(railData); // (3.3.62) y otra vez: los puentes alargados en los cruces, en las dos vías
    const mounds = fitRailBridges(railData, [...rl[0], ...rl[1]], terrain);
    railUnderpasses(railData, rl, terrain, true); // los pasos superiores bajan la vía: los viaductos cercanos se vuelven a mirar
    applyRail(terrain, railData, mounds);
  }
  window.__crashEv?.('paso: niveles y puentes');
  if (plano?.niveles?.length) applyLevels(terrain, plano.niveles); // desniveles y taludes del plano
  if (plano?.puentes?.length) applyPuentes(plano.puentes, [data.roads, odata?.roads || []], terrain); // puentes retocados en el plano
  if (odata) applyPuentes(presaPuentes(), [data.roads, odata.roads], terrain); // (2.0) carretera por la coronación de las presas
  window.__crashEv?.('paso: nivelar calzadas');
  if (data.style !== 'urban') levelRoads(terrain, [data.roads, odata?.roads || []]); // calzadas sin peralte
  window.__crashEv?.('paso: suelo');
  const ground = buildTerrain(meta, terrain, oFull, oCenter, tex, data.style === 'urban' ? null : villageMask(data, center), data.style === 'urban' ? null : groundPaint(plano?.suelo), lc); scene.add(ground);
  const colliders = new Colliders();
  for (const f of airfields) { const a = buildAirfield(f, terrain, colliders), h = buildHelipad(f, terrain); scene.add(a); scene.add(h); f.objs = [a, h]; } // (1.62) con la H del helicóptero
  window.__crashEv?.('paso: puentes');
  const SU = sueltaAlSubir; // (3.3.37) sin copia de lo que ya está en la tarjeta (3.3.60: en todos los aparatos, antes solo en la versión ligera y en iPhone)
  SU(ground);
  scene.add(SU(buildBridges(data.roads, terrain, tex, colliders))); // antes que las calles: su altura pasa por el tablero
  const buildings = buildBuildings(data, terrain, tex, colliders); scene.add(SU(buildings));
  scene.add(buildPlaza(data, terrain, colliders));
  let bellTower = null; buildings.traverse(o => { if (o.userData.bellTower) bellTower = o.userData.bellTower; });
  data.groundMat = ground.material; // los arcenes se pintan con el material del terreno
  window.__crashEv?.('paso: calles');
  const roads = buildRoads(data, terrain, tex, colliders); scene.add(SU(roads));
  // la gasolinera y el concesionario necesitan el terreno libre de árboles
  const sites = findShopSites(data, data.plaza?.start || data.spawn, colliders);
  // (3.1.18, Darío) gasolinera, concesionario, depósito, taller... movidos en el plano
  const SIT = plano?.sitios || {}, sitRoads = [...data.roads, ...(odata?.roads || [])];
  for (const [ref, add] of [['gas', 8], ['shop', 11], ['dep', 10.5]]) if (Array.isArray(SIT[ref])) sites[ref] = siteAt(SIT[ref], sitRoads, w => w / 2 + add);
  // (3.3.28, Darío) explanadas de los centros de competición: sitio del plano o uno libre junto a la carretera, sin árboles
  window.__crashEv?.('paso: centros de competición');
  const compSites = odata ? findCompSites([{ full: data.title, c: data.plaza?.start || data.spawn, kind: 'village' }, ...(odata.places || []).filter(p => p.kind === 'village' || p.kind === 'town' || p.kind === 'city').map(p => ({ full: p.name, c: p.c, kind: p.kind }))],
    [...data.roads, ...odata.roads], [...data.buildings.map(b => b.p), ...odata.groups.flatMap(g => (g.b || []).map(b => b.p))], terrain, SIT, [sites.gas, sites.shop, sites.dep].filter(Boolean).map(s => [s.x, s.z])) : {};
  const padCell = new Map(); for (const f of Object.values(compSites)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (Math.floor(f.x / 64) + a) * 100003 + Math.floor(f.z / 64) + b; if (!padCell.has(k)) padCell.set(k, []); padCell.get(k).push(f); }
  const padBlock = (x, z) => { const l = padCell.get(Math.floor(x / 64) * 100003 + Math.floor(z / 64)); return !!l && l.some(f => inPad(f, x, z, 2)); };
  window.__crashEv?.('paso: tapias, rocas y molinos');
  if (plano) data.walls = planoWalls(plano); // las tapias y ruinas reales sustituyen a las automáticas
  else if (data.style !== 'urban' && !data.walls.length) data.walls = yardWalls(data, colliders, [sites.gas, sites.shop, sites.dep, sites.taller?.b].filter(Boolean));
  scene.add(SU(buildWalls(data, terrain, tex, colliders)));
  const rocks = plano ? buildRocks(plano, terrain, tex, colliders) : null; if (rocks) scene.add(rocks); // berrocales dibujados en el plano
  const molinos = new Molinos(plano?.molinos, terrain, colliders); scene.add(molinos.group); // molinos eólicos del plano
  const clearR = [[sites.gas, 13], [sites.shop, 15], [sites.dep, 13]].filter(([s]) => s);
  data.trees = data.trees.filter(([x, z]) => !padBlock(x, z) && !clearR.some(([s, r]) => Math.hypot(x - s.x, z - s.z) < r) && !(airfield && onAirfield(airfield, x, z, 14)));
  window.__crashEv?.('paso: árboles');
  const trees = new Trees(data, terrain, tex, colliders, treeWet(odata?.water)); scene.add(trees.group); trees.rocks = rocks; trees.setos = plano ? buildSetos(plano, terrain, colliders, data) : null; if (trees.setos) scene.add(trees.setos); // (3.2.21) setos, vallas y arbustos del plano
  // casas de los otros pueblos quitadas o retocadas en el plano (van con id 'o' y su centro)
  window.__crashEv?.('paso: casas de otros pueblos');
  // (3.3.60) lo mismo vale para las teselas del cuadrado viejo que se vuelven a pedir al acercarse (outer.fixOld)
  let fixOB = null;
  if (odata && plano) {
    const cen = (p) => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]), near = (c, q) => Math.hypot(c[0] - q.c[0], c[1] - q.c[1]) < 1.5;
    const qs = (plano.quitar || []).filter(q => q.id === 'o'), fs = (plano.formas || []).filter(q => q.id === 'o'), es = (plano.estilos || []).filter(q => q.id === 'o');
    if (qs.length || fs.length || es.length) fixOB = (list) => {
      list = list.filter(b => { const c = cen(b.p); return !qs.some(q => near(c, q)); });
      for (const e of es) { const b = list.find(b => near(cen(b.p), e)); if (b) b.style = e.estilo; } // (3.1.17) estilo de las casas de los otros pueblos
      for (const fm of fs) { const b = list.find(b => near(cen(b.p), fm)); if (b) { const p = []; for (let i = 0; i + 1 < fm.xy.length; i += 2) p.push([fm.xy[i], fm.xy[i + 1]]); if (p.length >= 3) b.p = p; } }
      return list;
    };
    if (fixOB) for (const g of odata.groups) g.b = fixOB(g.b);
  }
  const fixOT = (list) => list.filter(([x, z]) => !airfields.some(f => f !== airfield && onAirfield(f, x, z, 30)));
  if (odata) odata.trees = fixOT(odata.trees);
  window.__crashEv?.('paso: comarca');
  const outer = oOuter ? new Outer({ data: odata, v: VERSION, terrain, tex, colliders, ortho: oOuter, scene, base, mainMat: ground.material, paint: data.style === 'urban' ? null : outerPaint(plano?.suelo), treeBlock: ((tb, H) => (x, z) => (x > H + 520 && x < H + 960 && Math.abs(z) < 45) || padBlock(x, z) || tb?.(x, z))(planoTreeBlock(plano), data.half || 1000) }) : null; // (3.2.57) sin árboles donde están los cuartos de dentro (se metían en la iglesia)
  if (outer) { trees.ext = outer; outer.onTrees = () => { trees.last = null; }; } // (3.3.88) las encinas de fuera también pasan al modelo detallado de cerca
  if (outer) outer.fixOld = (d) => { // (3.3.60) tesela del cuadrado viejo pedida otra vez: como quedó al cargar
    let b = d.b || [], t = d.trees || []; const L = odata.reducido;
    if (L) { const RC = L.R + 1600; b = b.filter(q => (q.p[0][0] - L.x) ** 2 + (q.p[0][1] - L.z) ** 2 < RC * RC); t = t.filter(q => (q[0] - L.x) ** 2 + (q[1] - L.z) ** 2 < L.R * L.R); } // como recortaComarca
    d.b = fixOB ? fixOB(b) : b; d.trees = fixOT(t);
  };
  if (outer) { outer.budget = lite0 ? 4 : 6; outer.bStep = lite0 ? 120 : 250; } // (3.3.37) ms por fotograma construyendo lo de alrededor
  if (outer) outer.soltar = sueltaAlSubir; // (3.3.60) en todos los aparatos
  if (outer) outer.freeAt = isIOS ? 250 : 350; // (3.3.2, Darío) antes 700 en ordenador: con el mapa grande la pestaña llegaba a 1,4 GB // (3.2.33) menos teselas guardadas en memoria
  window.__crashEv?.('paso: presas');
  if (outer) buildPresas(scene, terrain, outer); // (2.0) presa de Agavanzal
  if (outer && roads.userData.blendOut) roads.userData.blendOut.material = outer.terrainMat; // taludes de las calles del pueblo que salen a la comarca
  window.__crashEv?.('paso: tren');
  if (outer?.soltar) { for (const c of outer.chunks) if (c.obj) sueltaAlSubir(c.obj); sueltaAlSubir(outer.group, false); } // (3.3.60) también los puentes y el agua de toda la comarca (~37 MB de copia)
  const rail = railData ? new Rail(railData, { terrain, colliders, scene, roads: [...(data.roads || []), ...(odata?.roads || [])], terrainMat: outer?.terrainMat }) : null;
  if (rail) sueltaAlSubir(rail.group);
  progress(0.95, 'Últimos detalles…');
  await paint();
  window.__crashEv?.('paso: superficies');
  // superficies que se mojan con la lluvia y se cubren de nieve
  const surfaces = [ground.material];
  roads.traverse(o => { if (o.isMesh && o.material?.map && !surfaces.includes(o.material)) surfaces.push(o.material); });
  buildings.traverse(o => { if (o.isMesh && (o.material?.map === tex.roof || o.material?.map === tex.flatRoof) && !surfaces.includes(o.material)) surfaces.push(o.material); });
  window.__crashEv?.('paso: campos (await)');
  const campos = sal?.reducido ? recortaCampos(await camposP, sal.x, sal.z) : await camposP;
  // (3.3.33, Darío: iPhones que se cerraban al cargar) el registro de cierres mostró que el iPhone moría justo en el
  // primer dibujo: subía de golpe a la tarjeta todas las texturas mientras la memoria seguía llena de restos de la carga.
  // En iPhone se deja respirar al recolector de basura y se suben las texturas poco a poco, con pausas, antes de dibujar.
  if (isIOS) { progress(0.97, 'Preparando gráficos…'); await warmGPU('carga'); }
  return { compSites, campos, base, data, terrain, colliders, trees, oFull, lamps: roads.userData.lamps, bellTower, tex, surfaces, sites, outer, oOuter, airfield, airfields, molinos, plano, rail };
}

const input = new Input(canvas);
new PadNav(input); // (3.0) los menús con el mando

// Pantalla completa (y horizontal en móvil) con el botón ⛶
{
  const fs = document.getElementById('fs'), el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) fs.hidden = true;
  const toggle = async (e) => {
    e.preventDefault(); e.stopPropagation();
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { await req.call(el, { navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape').catch(() => {}); }
    } catch (_) {}
  };
  fs.addEventListener('click', toggle); fs.addEventListener('touchend', toggle);
  // en el móvil se pone a pantalla completa sola al primer toque (salvo instalada como app, que ya lo está)
  const isFull = () => document.fullscreenElement || document.webkitFullscreenElement || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  window.__goFull = () => { if (req && !isFull()) req.call(el, { navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); };
  if (input.touch) for (const ev of ['touchend', 'click']) addEventListener(ev, () => { if (!window.__noAutoFull) window.__goFull(); }, { capture: true, passive: true });
  const upd = () => { fs.textContent = document.fullscreenElement || document.webkitFullscreenElement ? '✕' : '⛶'; };
  document.addEventListener('fullscreenchange', upd); document.addEventListener('webkitfullscreenchange', upd);
}

// Selección de mapa: por enlace (#valde) o con los botones de la portada (si hay varios)
function waitForMap() {
  const maps = ['valde'];
  const h = location.hash.replace('#', '');
  if (maps.includes(h)) return Promise.resolve(h);
  if (maps.length === 1) return Promise.resolve(maps[0]);
  const menu = document.getElementById('maps'); menu.hidden = false;
  document.getElementById('lmsg').textContent = 'Elige dónde jugar';
  return new Promise(res => menu.addEventListener('click', e => {
    const b = e.target.closest('[data-map]'); if (!b) return;
    menu.hidden = true; try { history.replaceState(null, '', '#' + b.dataset.map); } catch (_) {}
    res(b.dataset.map);
  }));
}
const focusV = new THREE.Vector3();
const cargaZ = { on: false, el: Object.assign(document.createElement('div'), { id: 'cargaz', textContent: '🏗️ Cargando edificios de la zona…' }) }; document.body.appendChild(cargaZ.el);
const actBtn = document.querySelector('#btns [data-btn=action]');
const hud = { mode: document.getElementById('mode'), speed: document.getElementById('speed'), hint: document.getElementById('hint'), place: document.getElementById('place') };

// (3.3.36) antes de descargar el mapa, la prueba del aparato: apto / apto en calidad media o baja / no apto
let aptLv = 'alta';
const aptitud = async () => {
  const { start, report } = await showAptitud({ renderer, gl0, quality, onApply: q => { quality = q; try { localStorage.setItem('valde.quality', q); } catch (_) {} } });
  aptLv = report?.level || start;
  if (quality === 'auto') autoLv = start; else quality = start;
  prScale = QSCALE[start] || 1; lite0 = start === 'baja' || isIOS;
  if (start === 'baja') renderer.shadowMap.enabled = false;
  renderer.setPixelRatio(pixelRatio()); renderer.setSize(innerWidth, innerHeight);
};
// (3.3.37, Darío) se elige dónde empezar ANTES de cargar nada del mundo (antes se cargaba todo, se elegía y se colocaba):
// así la versión ligera sabe qué trozo cargar. Sin elegir: con ?ir= o volviendo a la partida de hace menos de 30 min
let salida = null;
const pickStart = async (map) => {
  const ir = (new URLSearchParams(location.search).get('ir') || '').split(',').map(Number);
  const resume = (() => { try { const r = JSON.parse(localStorage.getItem('valde.resume') || 'null'); return r && Date.now() - r.t < 30 * 60e3 && Number.isFinite(r.x) && Number.isFinite(r.z) ? r : null; } catch (_) { return null; } })();
  const red = quiereReducido({ level: aptLv, isIOS });
  if (ir.length >= 2 && ir.every(Number.isFinite)) return { x: ir[0], z: ir[1], reducido: red };
  if (resume) return { x: resume.x, z: resume.z, reducido: red };
  document.getElementById('lmsg').textContent = 'Preparando el mapa…';
  const mapa = await fetch(import.meta.env.BASE_URL + 'world/' + map + '/mapa.json?v=' + VERSION).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!mapa?.villages?.length) return { reducido: false, tarde: true }; // mapa viejo: se elige después de cargar, con el mundo entero
  const vs = mapa.villages.map(([name, x, z, k]) => ({ name, c: [x, z], main: k === 0, town: k === 1, big: k < 3 }));
  const home = vs.find(v => v.main) || vs[0];
  let last = null; try { last = localStorage.getItem('valde.start'); } catch (_) {}
  const aviso = document.getElementById('aviso'); if (aviso) aviso.querySelector('.n').textContent = vs.length;
  const track = document.querySelector('#loading .track'); track.style.display = 'none'; document.getElementById('lmsg').textContent = '';
  loading.classList.add('picking');
  let mundo = red;
  const v = await new Promise(res => {
    try {
      const ms = new MapaSalida({ parent: loading, mapa, villages: vs, home, last, inside: insideFromMapa(mapa), onPick: res });
      // versión ligera: aviso y botón para cambiar (se recuerda)
      const box = document.createElement('div'); box.className = 'mundo';
      const draw = () => { box.innerHTML = mundo
        ? `<b>📱 Versión ligera</b> <span>Se carga solo lo que hay a ${RADIO / 1000} km del pueblo que elijas, con menos detalle, para que vaya bien en tu móvil. Para ir más lejos, empiezas allí.</span> <button>Cargar el mapa entero</button>`
        : `<b>🗺️ Mapa entero</b> <span>Se carga todo el mapa (necesita un dispositivo potente).</span> <button>Usar la versión ligera</button>`; };
      draw(); box.addEventListener('click', e => { if (!e.target.closest('button')) return; mundo = !mundo; guardaMundo(mundo ? 'reducido' : 'completo'); draw(); });
      ms.el.querySelector('.mfoot').prepend(box);
    } catch (e) { console.error(e); res(null); }
  });
  loading.classList.remove('picking'); document.getElementById('msal')?.remove(); track.style.display = '';
  if (!v) return { reducido: false, tarde: true };
  window.__crashEv?.('elige ' + v.name + (mundo ? ' (versión ligera)' : ''));
  return { x: v.c[0], z: v.c[1], name: v.name, reducido: mundo };
};
waitForMap().then(async map => { await aptitud(); salida = await pickStart(map); if (salida.reducido) { lite0 = true; renderer.capabilities.maxTextureSize = Math.min(renderer.capabilities.maxTextureSize, 1024); } return load(map, salida); }).then(async ({ compSites, base, data, terrain, colliders, trees, oFull, lamps, bellTower, tex, surfaces, sites, outer, oOuter, airfield, airfields, molinos, plano, rail, campos: camposList }) => {
  const world = { terrain, colliders, scene, personScale: data.personScale || 1 };
  window.__crashEv?.('paso: jugador');
  const player = new Player(world); scene.add(player.mesh);
  if (outer) { world.edge = outer.data.half - 250; world.outside = (x, z) => !outer.inside(x, z, 250); } // (3.3) caja de 96 x 80 km y raya con Portugal
  if (outer) world.waterY = (x, z) => { const wy = outer.waterAt(x, z); return wy != null && terrain.meshGround(x, z) < wy - 0.25 ? wy : null; }; // (1.73) agua de verdad (como las lanchas)
  world.molinos = molinos; if (molinos.list.length) { camera.far = 9000; camera.updateProjectionMatrix(); } // los molinos se ven desde lejos
  window.__crashEv?.('paso: avionetas');
  const planes = airfields.map(f => new Plane({ world, f }));
  // (3.3.26) hidroavión de bomberos aparcado en el aeródromo de Valde, junto a la pista: carga agua posándose en los embalses
  if (airfield) { const f = airfield; f.parkH = { x: f.ax + f.ux * 30 + f.nx * (f.w / 2 + 22), z: f.az + f.uz * 30 + f.nz * (f.w / 2 + 22), h: Math.atan2(-f.nx, -f.nz) }; planes.push(new Plane({ world, f, hidro: true })); }
  for (const pl of planes) scene.add(pl.mesh); for (const pl of planes) pl.fields = airfields; // una avioneta en cada pista
  const helis = airfields.map(f => new Heli({ world, f })); for (const h of helis) { scene.add(h.mesh); h.fields = airfields; } // (1.62) y un helicóptero al lado
  const nearPlane = () => { let best = null, bd = 6; for (const pl of [...planes, ...helis]) { if (pl.busyBy) continue; const d = pl.pos.distanceTo(player.pos) + (pl.heli ? 1.5 : 0); if (d < bd) { bd = d; best = pl; } } return best; };
  const craftName = v => v?.heli ? 'al helicóptero' : 'a la avioneta';
  const plane = planes[0] || null;
  // (1.47) lanchas en los embalses, en un embarcadero junto a un camino
  window.__crashEv?.('paso: lanchas');
  const boats = outer ? BOAT_SPOTS.map(spot => new Boat({ world, outer, spot, personScale: data.personScale || 1 })).filter(b => b.ok) : [];
  for (const b of boats) { scene.add(b.mesh); scene.add(b.jetty); scene.add(b.wake); }
  const nearBoat = () => { let best = null, bd = 7; for (const b of boats) { if (b.driver) continue; let d = Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z); if (b.docked) d = Math.min(d, Math.hypot(b.shore[0] - player.pos.x, b.shore[1] - player.pos.z) + 1); /* amarrada: también desde el principio del embarcadero */ if (d < bd) { bd = d; best = b; } } return best; };
  let actPlace = '', actVill, crashCar = null, crashHp = 100; actWhere(() => actPlace); // (3.3.39) registro de actividad: dónde está y golpes
  let flying = null, doorReq = null; // doorReq (1.96): «Estoy atascado» de la pausa pide sacar al jugador a la calle
  player.pos.set(data.spawn[0], terrain.height(data.spawn[0], data.spawn[1]), data.spawn[1]);
  window.__crashEv?.('paso: coches aparcados');
  const palette = [0xb7beca, 0x8a1c1c, 0xf2f2f0, 0x1f3550, 0x2a2a2a, 0x6d6f5a, 0xc8b28a];
  const cars = data.cars.map(([x, z, h], i) => { const c = new Car(world, palette[i % palette.length], i % 3 === 1 ? 'suv' : i % 11 === 4 ? 'van' : i % 13 === 6 ? 'pickup' : 'sedan', data.carScale || 1); c.place(x, z, h); c.home = [x, z, h]; scene.add(c.mesh); return c; });
  world.cars = cars;
  let driving = null;

  RoadNet.limit = (data.half || 1000) - 100;
  // tráfico: unos pocos coches por el pueblo y otros de paso por la N-631
  window.__crashEv?.('init: red de calles');
  const net = new RoadNet(data.roads, new Set(['residential', 'tertiary', 'unclassified', 'living_street', 'trunk']));
  const villageNet = new RoadNet(data.roads, new Set(['residential', 'tertiary', 'living_street']));
  const isTrunk = r => r.k === 'trunk', isVillage = r => r.k !== 'trunk';
  const aiSpawn = (c) => { if (c.aiRespawn) return c.aiRespawn(); const trunk = c.aiKind === 'trunk'; c.ai = new Driver(net, c, net.randomSpot(trunk ? isTrunk : isVillage), trunk ? 19 : 6.5); };
  const aiColors = [0xd8d8d0, 0x2c4a6e, 0x6e1f1f, 0x3a3f3a, 0xb59a5a, 0x1d1d1d];
  for (let i = 0; i < (lite0 ? 2 : isMobile ? 4 : 6); i++) {
    const c = new Car(world, aiColors[i % aiColors.length], i % 3 === 2 ? 'suv' : i % 5 === 1 ? 'van' : 'sedan', data.carScale || 1);
    c.aiKind = i % 2 ? 'trunk' : 'village'; c.npcId = 'v' + i; aiSpawn(c); scene.add(c.mesh); cars.push(c);
  }
  { // un tractor despacio por la nacional
    const c = new Car(world, 0xb8321e, 'tractor', data.carScale || 1); c.aiKind = 'trunk'; c.npcId = 't0';
    c.ai = new Driver(net, c, net.randomSpot(isTrunk), 7.5); scene.add(c.mesh); cars.push(c);
    const sp = c.ai; c.aiRespawn = () => { c.ai = new Driver(net, c, net.randomSpot(isTrunk), 7.5); }; void sp;
  }
  // red de carreteras de toda la comarca y tráfico en los otros pueblos y carreteras
  window.__crashEv?.('init: comarca (Region)');
  const region = outer ? new Region({ roads: data.roads, outerRoads: outer.data.roads, places: outer.places, center: data.plaza?.start || data.spawn, title: data.title }) : null;
  const senales = outer ? new Senales({ scene, terrain, colliders, base, outer, v: VERSION }) : null; // (3.3) señales de tráfico
  const vias = region ? new Vias({ region }) : null; const guia = vias ? new Guia({ region, senales, vias }) : null; // (3.2.41) nombre de la vía y señal de velocidad
  const regionTraffic = region ? new RegionTraffic({
    region, outerRoads: outer.data.roads, innerRoads: data.roads, inner: 1500, count: lite0 ? 2 : isMobile ? 4 : 7, parked: lite0 ? 4 : isMobile ? 8 : 14,
    makeCar: (i, park) => { const j = park ? i + 5 : i; /* (3.2) el modelo y el color solo dependen del número: iguales en todos los juegos */ const c = new Car(world, aiColors[(j + 2) % aiColors.length], ['sedan', 'pickup', 'camion', 'sedan', 'suv', 'van', 'bus', 'sedan', 'sport'][j % 9], data.carScale || 1); scene.add(c.mesh); cars.push(c); return c; },
  }) : null;
  // vecinos paseando
  const walkers = [];
  window.__crashEv?.('init: peatones y animales');
  for (let i = 0; i < (lite0 ? 3 : isMobile ? 6 : 10); i++) { const w = new Walker(villageNet, world, villageNet.randomSpot(), i); scene.add(w.mesh); walkers.push(w); }
  // gatos y perros por las calles; ciervos al atardecer en la carretera de entrada
  const center = data.plaza?.start || data.spawn;
  const animals = new Animals({ scene, world, net: villageNet, roads: data.roads, center, buildings: data.buildings, half: data.half || 1000, isMobile });
  // ciclo de día y noche
  const dayNight = new DayNight({ scene, sky, sun, hemi, renderer, isMobile });
  dayNight.setLamps(lamps);
  const headlight = new THREE.SpotLight(0xfff2d0, 0, 160, 0.42, 0.45, 1); headlight.position.set(0, 0.8, 2.2); headlight.target.position.set(0, -1, 40); // largas
  headlight.add(headlight.target);
  const nearBeam = new THREE.SpotLight(0xfff2d0, 0, 45, 0.85, 0.6, 1.2); nearBeam.target.position.set(0, -1.5, 9); nearBeam.add(nearBeam.target); headlight.add(nearBeam); scene.add(headlight); // cortas, abiertas delante del coche. (3.1.11) Los faros, en la escena desde el principio (apagados): si entran al subir al coche por primera vez, Three.js recompila todos los shaders y el juego se congela unos segundos
  // misiones de reparto
  const start = data.plaza?.start || [data.spawn[0] + 4, data.spawn[1]];
  const ui = { mission: document.getElementById('mission'), money: document.getElementById('money'), toast: document.getElementById('toast') };
  const streets = data.roads.filter(r => r.k !== 'track' && r.k !== 'path').map(r => r.p);
  window.__crashEv?.('init: minimapa');
  const minimap = new Minimap(document.getElementById('minimap'), oFull.image, data.ortho.full.bounds, streets);
  if (outer) { minimap.outer = { img: oOuter.image, b: outer.data.ortho.bounds }; minimap.tiles = new MapTiles(base, outer.data); }
  const engine = new EngineSound();
  const missions = new Missions({ scene, terrain, start, drops: deliveryPoints(data), ui, sound: k => engine.blip(k) });
  let bellTimer = 0, bellRing = null;
  const clockEl = document.getElementById('clock'), gearBtn = document.querySelector('[data-btn=gear]'), evBtn = document.querySelector('[data-btn=ev]');
  const race = new Race({
    scene, world, roads: data.roads, center: data.plaza?.start || data.spawn, start: data.race_start || [data.spawn[0] + 20, data.spawn[1] + 10], ui, sound: k => engine.blip(k), toast: (a, b) => missions.toast(a, b),
    makeCar: (col) => { const c = new Car(world, col, 'sedan', data.carScale || 1); scene.add(c.mesh); cars.push(c); return c; },
  });
  race.onRemove = (c) => { scene.remove(c.mesh); c.mesh.traverse(o => o.geometry?.dispose()); for (const sp of c.smoke) { scene.remove(sp); sp.material.dispose(); } const i = cars.indexOf(c); if (i >= 0 && c !== driving) cars.splice(i, 1); };
  race.onPrize = (p) => { missions.money += p; };
  const ranking = new Ranking({ toast: (a, b) => missions.toast(a, b) }); race.onResult = (r) => ranking.result(r); ranking.race = race;
  window.__crashEv?.('init: online');
  const online = new Online({ scene, ranking, dayNight, region, personScale: data.personScale || 1, carScale: data.carScale || 1, toast: (a, b) => missions.toast(a, b) }); // otros jugadores conectados
  if (rail) rail.clock = () => online.srvNow(); // (3.3.38) los trenes, con el reloj del servidor: los mismos para todos
  // (3.2, Darío) los vecinos y el tráfico, iguales para los jugadores que están cerca (npcsync.js)
  const resumeAI = (c) => { // un coche del tráfico que copiabas sigue solo desde donde está
    const x = c.pos.x, z = c.pos.z, h = c.heading; let n = null, cruise = 6.5;
    if (c.aiKind === 'region') { const a = regionTraffic?.area; n = a && regionTraffic.net(a); if (n) cruise = a[3] ? 6.5 : 13; }
    else if (c.aiKind === 'village' || c.aiKind === 'trunk') { n = net; cruise = c.kind === 'tractor' ? 7.5 : c.aiKind === 'trunk' ? 19 : 6.5; }
    const sp = n && nearestSpot(n, x, z, h);
    c.mesh.visible = true; c.asleep = false;
    if (!sp || sp.d > 30) return aiSpawn(c);
    c.ai = new Driver(n, c, sp, cruise); c.place(x, z, h);
  };
  const npc = new NpcSync({ online, walkers, cars, scene, terrain, hq: lite0 ? 0 : isMobile ? 1 : 2, toast: (a, b) => missions.toast(a, b),
    makeWalker: (i) => { const w = new Walker(villageNet, world, villageNet.randomSpot(), i); scene.add(w.mesh); walkers.push(w); return w; },
    makeCar: (kind, color) => { const c = new Car(world, color, kind, data.carScale || 1); scene.add(c.mesh); cars.push(c); return c; },
    hideCar: (c) => { c.ai = null; c.speed = 0; c.place(1e5 + Math.random() * 1e3, 1e5, 0); c.mesh.visible = false; },
    resumeCar: (c, off) => {
      if (c.aiKind === 'parked') { if (off) regionTraffic?.sleep(c); else { c.asleep = false; c.parkedIn = regionTraffic?.area?.join(',') ?? null; } return; }
      if (off) { c.mesh.visible = true; return aiSpawn(c); }
      resumeAI(c);
    },
    respawnCar: (c) => { if (c.aiKind === 'parked') regionTraffic?.sleep(c); else if (c.aiKind || c.aiRespawn) { c.speed = 0; aiSpawn(c); } },
  });
  online.extra = () => { const o = { ...(npc.payload(focusNow(), driving) || {}) }; if (drone.active) o.dr = [+drone.pos.x.toFixed(2), +drone.pos.y.toFixed(2), +drone.pos.z.toFixed(2), +(drone.heading || 0).toFixed(2), drone.xl ? 1 : 0]; const cr = race.crPayload; if (cr) o.cr = cr; return o; }; race.online = online; // (3.2.45) y su dron, si lo vuela
  const focusNow = () => flying ? flying.pos : driving ? driving.pos : player.pos;
  // los cuerpos de los demás jugadores (a pie o en coche): tus vecinos se apartan y tu tráfico frena ante ellos
  const remoteBodies = () => { const out = [], f = focusNow(); for (const r of online.remotes.values()) { if (r.m !== 'pie' && r.m !== 'coche') continue; if (Math.abs(r.pos.x - f.x) > 300 || Math.abs(r.pos.z - f.z) > 300) continue; out.push(r.body ||= new RemoteBody(r, data.carScale || 1)); } return out; };
  // (3.2, Darío) de copiloto en el coche de otro jugador
  let riding = null, rideCache = null; const rideR = () => riding && online.remotes.get(riding.id);
  const RIDE = { coche: ['🚗', 'el coche'], avion: ['✈️', 'la avioneta'], heli: ['🚁', 'el helicóptero'] }, rideIco = m => (RIDE[m] || RIDE.coche)[0]; // (3.2.46)
  const rideGround = (x, z) => terrain.height(x, z);
  const alight = (why) => {
    const r = rideR(), m = r?.mesh || null; riding = null;
    if (m) { const h = new THREE.Euler().setFromQuaternion(m.quaternion, 'YXZ').y; player.exitCar({ pos: m.position, heading: h, s: r.m === 'avion' ? 3.5 : r.m === 'heli' ? 2.5 : data.carScale || 1 }); camState.yaw = h + Math.PI; } // (3.2.46) de la avioneta, fuera de las alas
    else { player.inCar = null; player.mesh.visible = true; }
    player.speed = 0; if (why) toast(...why);
  };
  if (region) race.addCenters(region, compSites); // (3.3.27) un centro de competición en cada pueblo (3.3.28: en su explanada)
  const toast = (a, b) => missions.toast(a, b), sound = k => engine.blip(k);
  // vehículos: los que compras se guardan con la partida
  const spawnVehicle = (kind, color, x, z, h) => { const c = new Car(world, color, kind, data.carScale || 1); c.place(x, z, h); scene.add(c.mesh); cars.push(c); return c; };
  const saved = loadSave();
  if (saved) {
    missions.money = saved.money | 0; if (saved.best) missions.best = saved.best;
    if (saved.hour >= 0) dayNight.hour = saved.hour; if (saved.day >= 0) dayNight.day = saved.day;
    if (saved.records) race.records = saved.records;
    for (const v of saved.owned || []) { const c = spawnVehicle(v.kind, v.color, v.x, v.z, v.h); c.owned = true; c.radio = v.radio ?? undefined; c.papeles = v.pp !== 0; c.vid0 = v.vid || null; c.pendingShare = true; c.fuel = v.fuel ?? 1; c.tune = v.tune || 0; if (v.deco) c.setDeco(v.deco); if (v.health < 100) c.damage(100 - v.health, 0, 1.8); }
  }
  let rankMoney = missions.money; // lo que se gana (no lo que se gasta) suma al ranking de dinero
  window.__crashEv?.('init: tiempo y tiendas');
  const weather = new Weather({ scene, isMobile });
  let colabora = null; const rodadas = new Rodadas({ scene, terrain, cover: () => weather.U.snow.value, wet: () => weather.U.wet.value, road: (x, z) => { const r = terrain.rl && terrain.roadAt(x, z); return !!r && r.d < r.hw + 0.6 || !!region?.villageAt(x, z, 90); } }); /* (2.2) (la plaza y el centro de los pueblos, empedrados: sin barro) barro marrón, marca suave en seco, nieve pisada */ // (2.0) rodadas en la nieve
  for (const m of surfaces) { weatherize(m, weather.U); reflejo(m, 'mojado'); if (m !== surfaces[0] && m.map !== tex.roof && m.map !== tex.flatRoof) wetMirror(m); } /* (3.3.78) mojado refleja el cielo; (3.3.79) calles con charcos de reflejo plano */ outer?.setWeather(weather.U); // (2.9) desde la 2.0 esto quedó dentro del comentario: sin nieve ni charcos en el suelo
  weather.outer = outer; weather.ground = (x, z) => terrain.height(x, z); weather.thunder = (d, inside) => ambient.thunder?.(d, inside);
  if (saved?.weather) weather.set(saved.weather);
  weather.toast = toast; // avisos de tormenta, nieve, hielo y charcos
  online.weather = weather; online.engine = engine; // las avionetas de los demás se oyen
  const chat = new Chat({ online, ranking, input, toast, sound: k => engine.blip(k) }); // (1.94) chat entre los conectados
  const actividad = new Actividad({ online, ranking, sound: k => engine.blip(k) }); // (3.2.58) lo que hacen los demás, en pantalla
  const shops = new Shops({ scene, world, data, center, colliders, spawnVehicle, wallet: missions, toast, sound, sites, cans: saved?.garrafas, owned: (saved?.owned || []).map(v => v.kind) });
  shops.cars = cars;
  const deposito = new Deposito({ scene, world, site: sites.dep, spawnVehicle, wallet: missions, toast, sound, saved: saved?.deposito });
  const jobs = new Jobs({ scene, world, data, center, drops: deliveryPoints(data), ui, toast, sound, wallet: missions, personScale: world.personScale, sitios: plano?.sitios || {} });
  // gasolineras en los pueblos de alrededor para poder repostar en ruta
  const SIT = plano?.sitios || {}, sitRoads = [...data.roads, ...(outer?.data.roads || [])]; // (3.1.18) movidos en el plano
  if (outer) for (const b of findVillageGas(outer.places.filter(p => p.kind === 'village' || p.kind === 'town' || p.kind === 'city' || p.kind === 'hamlet'), outer.data.roads, outer.data.groups, shops.gasAt ? [shops.gasAt] : []).map(b => Array.isArray(SIT['gas:' + b.name]) ? { ...siteAt(SIT['gas:' + b.name], sitRoads, w => w / 2 + 8), name: b.name } : b)) shops.addGas(b, b.name);
  jobs.extraDest = [shops.gasAt, jobs.farm].filter(Boolean); jobs.region = region;
  // casas y garajes en venta, y el taller de Otero de Bodas (1.39)
  window.__crashEv?.('init: casas');
  const casas = new Casas({ scene, world, data, outer, plano, saved: saved?.casas, toast, sound, wallet: missions });
  const taller = new Taller({ scene, world, site: Array.isArray(SIT.taller) ? siteAt(SIT.taller, sitRoads, w => w / 2 + 7.5, true) : outer ? findTaller(outer.places, outer.data.roads, outer.data.groups, shops.places.filter(p => p.kind === 'gas').map(p => [p.x, p.z])) : null, toast, sound, wallet: missions });
  // un coche deja de estar en la calle (guardado o llevado por la grúa): si era de los del pueblo o del tráfico, vuelve
  // nuevo a su sitio; si era tuyo (comprado o sacado del garaje), se quita
  const releaseCar = (c) => {
    unshare(c, true);
    c.speed = 0; c.idleT = 0; c.burnT = 0; c.warned = c.fireWarn = false; setFire?.(c, 0);
    if (c.home || c.aiRespawn || c.aiKind) { c.owned = false; c.alarmDone = false; c.tune = 0; c.deco = null; c.color = palette[Math.random() * palette.length | 0]; c.repair(); c.fuel = 1; if (c.home) c.place(...c.home); else if (c.aiRespawn) c.aiRespawn(); else aiSpawn(c); }
    else { scene.remove(c.mesh); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); }
  };
  // (1.99, Darío) un coche tuyo abandonado (sin garaje) se lo lleva la grúa al depósito municipal, con multa
  const toDeposit = (c, why) => { if (!c.owned || c === driving || !deposito.site) return false; deposito.add(c, why); c.owned = false; releaseCar(c); save(); return true; };
  deposito.onTake = (c) => { save(); };
  casas.onPark = (c, p) => {
    if (c !== driving || Math.abs(c.speed) > 1.5 || !c.owned) return;
    if (!casas.store(c, p)) return;
    if (c.mesh.userData.rider) c.mesh.userData.rider.visible = false;
    c.driver = false; player.exitCar(c); driving = null; scene.add(headlight);
    player.pos.set(p.door[0], terrain.height(p.door[0], p.door[1]), p.door[1]);
    releaseCar(c); toast('🏠 Coche guardado', `En ${p.name.toLowerCase().replace(/^casa en |^garaje en /, '')}: ${casas.carsIn(p).length} de ${p.cap}. Sácalo con ${input.touch ? '🏠' : 'E'} junto a la puerta`); sound('ok'); save();
  };
  casas.onChange = () => save(); taller.onChange = () => save(); shops.onChange = () => save();
  // (1.86, Darío) vender en el concesionario el coche que llevas, tuyo o robado: te bajas y el coche se va
  shops.driving = () => driving;
  shops.onSell = (c) => {
    if (c.mesh.userData.rider) c.mesh.userData.rider.visible = false;
    c.driver = false; player.exitCar(c); driving = null; scene.add(headlight);
    const [sx, sz] = shops.sellSpot, a = c.heading + Math.PI / 2, px = sx + Math.sin(a) * 3, pz = sz + Math.cos(a) * 3;
    player.pos.set(px, terrain.height(px, pz), pz);
    c.owned = false; c.papeles = false; c.tune = 0; releaseCar(c); save();
  };
  // (1.48, Darío) el coche que tuneas pasa a ser tuyo: deja de ser de los aparcados del pueblo o del tráfico (sale otro
  // nuevo en su lugar) y se guarda con la partida; si tienes garaje con sitio, cuando lo dejes acaba allí
  // deja de ser de los aparcados del pueblo o del tráfico: sale otro nuevo en su lugar
  const detach = (c) => {
    if (c.starter) { c.home = null; c.starter = false; return; }
    if (c.home || c.aiRespawn || c.aiKind) {
      const n = new Car(world, palette[Math.random() * palette.length | 0], c.kind, data.carScale || 1); scene.add(n.mesh); cars.push(n);
      n.npcId = c.npcId; c.npcId = null; c.puppet = c.puppetOff = false; // (3.2) el nuevo ocupa su número en el tráfico compartido
      const rc = regionTraffic?.cars.indexOf(c) ?? -1, rp = regionTraffic?.parked.indexOf(c) ?? -1;
      if (c.home) { n.home = c.home; n.place(...c.home); }
      else if (rc >= 0) { regionTraffic.cars[rc] = n; n.aiKind = 'region'; n.aiRespawn = () => regionTraffic.spawn(n, regionTraffic.focus || n.pos); regionTraffic.sleep(n); }
      else if (rp >= 0) { regionTraffic.parked[rp] = n; n.aiKind = 'parked'; n.aiRespawn = () => regionTraffic.repark(n); regionTraffic.sleep(n); }
      else if (c.kind === 'tractor') { n.aiKind = 'trunk'; n.aiRespawn = () => { n.ai = new Driver(net, n, net.randomSpot(isTrunk), 7.5); }; n.aiRespawn(); }
      else { n.aiKind = c.aiKind; aiSpawn(n); }
      c.home = null; c.aiRespawn = null; c.aiKind = null; c.parkedIn = null; c.ai = null; c.asleep = false;
    }
  };
  const adopt = (c) => {
    if (c.owned || c.otherOwner) return; c.owned = true;
    detach(c);
    if (c.shared) mundo.push({ op: 'take', vid: c.shared, car: carData(c) }); // ya es tuyo también para los demás (sigues al volante)
    const g = casas.room(c.pos.x, c.pos.z);
    toast('🔑 Este coche ya es tuyo', c.alarmDone && !c.starter ? (g ? `Ya no es robado: guárdalo en tu garaje (${g.name}) o, si lo dejas, la grúa te lo lleva allí` : 'Ya no es robado. No tienes garaje con sitio: lo encontrarás en la calle donde lo dejes') : g ? `Cuando lo dejes, la grúa te lo lleva a tu garaje (${g.name})` : 'No tienes garaje con sitio: lo encontrarás en la calle donde lo dejes');
    save();
  };
  taller.onOwn = adopt;
  // (1.82, Darío) mundo compartido con los demás jugadores (mundo.php): cada casa, local o garaje se vende una sola vez y
  // los demás ven de quién es; los vehículos que deja un jugador (coches, avionetas, helicópteros) los ven todos donde
  // los dejó y los puede coger cualquiera. Un coche tuyo que coge otro sigue siendo tuyo (no lo puede guardar ni tunear)
  window.__crashEv?.('init: mundo');
  const mundo = new Mundo({ ranking });
  planes.forEach((o, i) => { o.vid = 'avion' + i; }); helis.forEach((o, i) => { o.vid = 'heli' + i; });
  const crafts = [...planes, ...helis], shared = new Map(), wrSeen = new Set();
  const aeroDanos = new AeroDanos({ scene });
  const carData = (c) => ({ vid: c.shared, k: c.kind, x: +c.pos.x.toFixed(2), y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2), h: +c.heading.toFixed(3), c: c.color, f: +c.fuel.toFixed(3), hp: Math.round(c.health), tu: c.tune || 0, d: c.deco || null, own: !!c.owned, pp: c.papeles ? 1 : 0, r: c.radio ?? null });
  const craftData = (o) => ({ vid: o.vid, k: o.heli ? 'heli' : 'avion', x: +o.pos.x.toFixed(2), y: +o.pos.y.toFixed(2), z: +o.pos.z.toFixed(2), h: +o.heading.toFixed(3), hp: Math.round(o.health ?? 100), dz: dzTexto(o), r: o.radio ?? null }); // (3.3.64) dz: zonas tocadas
  const shareable = (c) => c && !c.boat && !c.police && !c.stolenPolice && !c.racer && !c.forSale && !c.burnt && !c.wrecked;
  const dropCar = (c) => { if (c === driving) return; setFire(c, 0); scene.remove(c.mesh); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); };
  // ya no está en la calle para nadie (guardado, destrozado...)
  function unshare(c, tell, wreck = false) { if (!c.shared) return; if (tell) mundo.push({ op: 'gone', vid: c.shared, wreck: wreck ? 1 : 0 }); shared.delete(c.shared); c.vid0 = null; c.shared = null; c.otherOwner = null; }
  const spawnShared = (vid, e) => {
    const c = spawnVehicle(e.k, e.c, e.x, e.z, e.h); c.shared = vid; c.alarmDone = true; c.fuel = e.f ?? 1; c.tune = e.tu || 0; c.papeles = !!e.pp;
    if (e.d) c.setDeco(e.d); if (e.hp < 100) { c.lastHit = 0; c.damage(100 - e.hp, 0, 1.8); }
    c.radio = e.r ?? undefined; shared.set(vid, c); return c;
  };
  // te bajas: el coche se queda ahí para todos
  const shareCar = (c) => {
    if (!mundo.on || !shareable(c)) return;
    if (!c.shared) {
      if (!c.owned && c.home && Math.hypot(c.pos.x - c.home[0], c.pos.z - c.home[1]) < 12) return; // no lo has movido de su sitio
      detach(c); c.shared = c.vid0 || Mundo.vid(); shared.set(c.shared, c);
    }
    c.sharedAt = performance.now(); c.alarmDone = true; c.pendingShare = false;
    mundo.now({ op: 'park', car: carData(c) });
  };
  const ejectBusy = (who, what) => toast(`🔒 Lo lleva ${who}`, `Se ha subido ${what} antes que tú`);
  const takeCar = (c) => {
    if (!mundo.on || !c.shared) return; c.sharedAt = performance.now();
    mundo.now({ op: 'take', vid: c.shared, car: carData(c) }).then(r => {
      if (!r.busy || driving !== c) return;
      c.driver = false; player.exitCar(c); driving = null; scene.add(headlight); if (c.mesh.userData.rider) c.mesh.userData.rider.visible = false;
      unshare(c, false); dropCar(c); ejectBusy(r.busy, 'a este coche');
    });
  };
  const takeCraft = (o) => {
    o.goneAt = 0; if (!mundo.on) return;
    mundo.now({ op: 'take', vid: o.vid, car: craftData(o) }).then(r => {
      if (!r.busy || flying !== o) return;
      o.engine = false; player.exitCar(o); flying = null; camState.yaw = player.heading + Math.PI; o.busyBy = r.busy; o.mesh.visible = false;
      ejectBusy(r.busy, o.heli ? 'al helicóptero' : 'a la avioneta');
    });
  };
  // (1.99, Darío) con viento fuerte, tormenta o nevada el vuelo se complica un poco: rachas que tumban el ala o el
  // rotor, desvían el rumbo y quitan algo de sustentación; hay que corregirlas. Con buen tiempo, nada
  let crouchTold = false;
  const gust = { t: 0, r: 0, v: 0, y: 0, tr: 0, tv: 0, ty: 0, warned: 0 };
  const gusts = (o, dt) => {
    if (o.onGround) return; const W = weather.wind || { speed: 3, dir: 0 }, C = weather.cur || {};
    const k = THREE.MathUtils.clamp((W.speed - 6) / 12, 0, 1) + (C.storm || 0) * 0.6 + (C.snow || 0) * 0.4; if (k < 0.03) return;
    if ((gust.t -= dt) <= 0) { gust.t = 0.5 + Math.random() * 2.2; gust.tr = Math.random() * 2 - 1; gust.tv = Math.random() * 2 - 1.35; gust.ty = Math.random() * 2 - 1; }
    const a = Math.min(1, dt * 2.2); gust.r += (gust.tr - gust.r) * a; gust.v += (gust.tv - gust.v) * a; gust.y += (gust.ty - gust.y) * a;
    o.roll += gust.r * k * 0.32 * dt; o.heading += gust.y * k * 0.07 * dt; o.vy = (o.vy || 0) + gust.v * k * (o.heli ? 2.4 : 3.2) * dt;
    o.pos.x += Math.sin(W.dir) * k * 1.5 * dt; o.pos.z += Math.cos(W.dir) * k * 1.5 * dt; // el viento te va llevando
    if (k > 0.35 && performance.now() - gust.warned > 240e3) { gust.warned = performance.now(); toast('🌬️ Rachas de viento', `${C.snow > 0.3 ? 'Ventisca' : C.storm > 0.3 ? 'Tormenta' : 'Viento fuerte'}: el aparato se mueve. Corrige con los mandos y no vueles muy bajo`); }
  };
  const parkCraft = (o) => {
    o.leftAt = performance.now(); // (1.98) para devolverla sola a su hangar si se queda más de 1 hora tirada
    if (!mundo.on) return; const home = o.heli ? o.f.heliPark : o.f.park;
    if (home && Math.hypot(o.pos.x - home.x, o.pos.z - home.z) < 20) { o.sharedMoved = false; mundo.push({ op: 'gone', vid: o.vid }); } // en su sitio del aeródromo
    else { o.sharedMoved = true; mundo.now({ op: 'park', car: craftData(o) }); }
  };
  // (1.93, Darío) el coche eléctrico que viene solo a buscarte: mientras viene está «cogido» por ti en el mundo compartido
  // (nadie más se lo lleva) y, al llegar, queda aparcado donde te espera
  const llamada = new Llamada({ cars, region, casas, spawnVehicle, toast, sound, chirp: (v) => engine.chirp(v), terrain });
  llamada.onStart = (c) => { if (mundo.on && c.shared) mundo.now({ op: 'take', vid: c.shared, car: carData(c) }).then(r => { if (r?.busy && llamada.job?.car === c) llamada.cancel(); }); };
  llamada.onEnd = (c) => shareCar(c);
  casas.buyRemote = mundo.on ? (p) => mundo.now({ op: 'buy', pid: p.id }) : null;
  casas.onClaim = (p) => { if (!p.claimed) { p.claimed = true; mundo.push({ op: 'buy', pid: p.id }); } };
  casas.onEvict = (list, p) => { list.forEach((v, i) => { const [sx, sz, sh] = p.out || p.spot, k = i * 6.5; const c = spawnVehicle(v.kind, v.color, sx + Math.sin(sh) * k, sz + Math.cos(sh) * k, sh); c.owned = true; c.fuel = v.fuel ?? 1; c.tune = v.tune || 0; if (v.deco) c.setDeco(v.deco); shareCar(c); }); };
  mundo.onState = ({ first, fresh }) => {
    const me = mundo.me, V = mundo.v, now = performance.now();
    // (2.3) lo que otros jugadores han pagado en tus negocios: se cobra al conectarse
    if (mundo.cash > 0 && !mundo.cobrando) { mundo.cobrando = true; mundo.now({ op: 'cobrar' }).then(r => { mundo.cobrando = false; const a = +r?.amt || 0; if (a > 0) { missions.money += a; sound('ok'); save();
      const ev = (r.ev || []).slice(-3).map(e => `${e.by}: ${e.w}`).join(' · '); toast('💼 Te han pagado en tus negocios', `+${a} €${ev ? ' · ' + ev : ''}`); } }); }
    // al empezar: tus coches de la partida guardada. Si el servidor ya los tiene (puede que otro los haya movido),
    // manda el servidor; si no, se quedan donde estaban y se comparten
    if (first) for (const c of cars.filter(k => k.pendingShare)) {
      c.pendingShare = false; const vid = c.vid0, e = vid && V[vid];
      if (c === driving) { if (e?.u && e.u !== me) continue; c.shared = vid || Mundo.vid(); shared.set(c.shared, c); takeCar(c); continue; }
      if (e || (vid && mundo.wr.some(w => w.vid === vid))) { dropCar(c); continue; }
      shareCar(c);
    }
    if (fresh) {
      casas.setOwners(mundo.p, me); locales.setOwners(mundo.p, me); granja.setOwners(mundo.p, me, mundo); // (3.3.70) las parcelas también
      for (const [vid, e] of Object.entries(V)) {
        const o = crafts.find(k => k.vid === vid);
        if (o) {
          if (o === flying) continue;
          // (3.3.97, Darío) recién estrellada: el servidor aún puede contestar con lo de antes del choque (que la llevo yo, en
          // el aire). Eso no la saca del hangar ni la vuelve a aparcar allí: se insiste en que ha vuelto a su sitio
          if (e.u === me && o.goneAt && now - o.goneAt < 30e3) { if (now - o.goneAt > 6e3 && (o.goneTries || 0) < 3) { o.goneTries = (o.goneTries || 0) + 1; o.goneAt = now - 1; mundo.push({ op: 'gone', vid: o.vid }); } continue; }
          if (e.u && e.u !== me) { o.busyBy = e.un || 'otro jugador'; o.mesh.visible = false; continue; }
          o.busyBy = null; o.mesh.visible = true; o.radio = e.r ?? undefined;
          if (e.u === me) mundo.push({ op: 'park', car: craftData(o) }); // lo llevabas al cerrar el juego: queda libre
          if (Math.hypot(o.pos.x - e.x, o.pos.z - e.z) > 1 || Math.abs(o.heading - e.h) > 0.05) {
            o.pos.set(e.x, e.y, e.z); o.heading = e.h; o.speed = 0; o.vy = 0; o.pitch = 0; o.roll = 0; o.onGround = true; o.engine = false; if (e.hp != null) o.health = e.hp; dzAplica(o, e.dz); o.sharedMoved = true; o.leftAt = now; /* (2.9.5) también la que dejó otro: vuelve sola */ o.update(0, null); /* (3.3.97) el dibujo va con ella: si no, se veía en el hangar estando en otro sitio */
          }
          continue;
        }
        let c = shared.get(vid);
        if (e.u && e.u !== me) { // lo lleva otro: lo ves con él (presencia)
          if (c && c === driving) { c.driver = false; player.exitCar(c); driving = null; scene.add(headlight); ejectBusy(e.un, 'a este coche'); }
          if (c) { unshare(c, false); dropCar(c); } continue;
        }
        if (!c) c = spawnShared(vid, e);
        else if (c !== driving && !c.auto && now - (c.sharedAt || 0) > 6000 && Math.hypot(c.pos.x - e.x, c.pos.z - e.z) > 1.5) { c.place(e.x, e.z, e.h); c.speed = 0; }
        if (e.u === me && c !== driving && !c.auto) mundo.push({ op: 'park', car: carData(c) });
        if (c !== driving) c.radio = e.r ?? undefined;
        if (e.o) c.owned = e.o === me; c.otherOwner = e.o && e.o !== me ? (e.on || 'otro jugador') : null;
      }
      for (const [vid, c] of [...shared]) if (!V[vid] && c !== driving && !c.auto && now - (c.sharedAt || 0) > 6000) {
        if (c.owned && !mundo.wr.some(w => w.vid === vid)) { c.sharedAt = now; mundo.push({ op: 'park', car: carData(c) }); continue; } // el tuyo no se pierde
        unshare(c, false); dropCar(c);
      }
      // (3.1.5) la que llevo yo tiene que constar como mía: si el servidor la soltó (estuve sin conexión), la cojo otra vez
      // para que los demás no la vean en el hangar mientras vuelo
      if (flying?.vid && !V[flying.vid]?.u) mundo.push({ op: 'take', vid: flying.vid, car: craftData(flying) });
      for (const o of crafts) if (!V[o.vid] && o !== flying && (o.sharedMoved || o.busyBy)) { o.busyBy = null; o.mesh.visible = true; if (o.sharedMoved) { o.reset(); o.sharedMoved = false; } }
    }
    // tus coches que ha destrozado otro jugador: la grúa los lleva a tu garaje
    const got = [];
    for (const w of mundo.wr) {
      got.push(w.vid); if (wrSeen.has(w.vid)) continue; wrSeen.add(w.vid);
      const c = shared.get(w.vid); if (c) { unshare(c, false); dropCar(c); }
      const p = casas.store({ kind: w.car.k, color: w.car.c, fuel: w.car.f ?? 1, health: 35, tune: w.car.tu || 0, deco: w.car.d || null, pos: { x: 0, z: 0 } });
      toast('🚛 La grúa', `${w.by || 'Otro jugador'} ha destrozado tu coche${p ? `: los restos están en tu garaje (${p.name})` : ' y no tienes garaje con sitio para guardarlo'}`);
    }
    if (got.length) { mundo.push({ op: 'got', vids: got }); save(); }
  };
  // retos: radares de velocidad y botijos escondidos (1.40)
  window.__crashEv?.('init: retos');
  const retos = new Retos({ scene, world, data, outer, saved: saved?.retos, toast, sound, wallet: missions,
    ok: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 9000 && !region?.villageAt(x, z, 380) && !(terrain.rl && terrain.roadAt(x, z)) && !colliders.nearest(x, z, 14) && outer?.waterAt(x, z) == null });
  retos.onChange = () => save();
  // la grúa: un coche tuyo que explota o que dejas tirado lejos acaba en tu garaje (si tienes uno con sitio)
  const tow = (c, why) => {
    if (!c.owned || c === driving) return false;
    const h = c.health; if (why === 'boom') c.health = 35;
    const p = casas.store(c); c.health = h; if (!p) return false;
    releaseCar(c); toast('🚛 La grúa', why === 'boom' ? `Ha llevado los restos de tu coche al garaje (${p.name}). Arréglalo en el taller de Otero` : `Tu coche estaba abandonado: está en tu garaje (${p.name})`);
    return true;
  };
  window.__crashEv?.('init: negocios y policía');
  const negocios = new Negocios([...(plano?.negocios || []).filter(n => n.tipo !== 'agro' && n.tipo !== 'cooperativa'), FOTO_SHOP, ARMERIA], { terrain, roads: data.roads.filter(r => r.k !== 'path'), region, blds: [...data.buildings, ...(outer?.data?.groups || []).flatMap(g => g.b || [])] }); scene.add(negocios.group); jobs.addNegocios(negocios.list); // negocios del plano: letrero y misiones
  const police = new Police({ scene, world, net, cars, scale: data.carScale || 1, isMobile, ui: { wanted: document.getElementById('wanted') }, toast, sound, wallet: missions });
  shops.police = police;
  world.onHit = (w, c) => { if (c === driving) police.report('atropello'); };
  // exceso de velocidad en el casco de cualquier pueblo, no solo Valde
  police.region = region;
  // ¿fuera del casco de Valde? (alguno de los puntos a más de 350 m de la plaza)
  police.far = (...pts) => { for (let i = 0; i < pts.length; i += 2) if (Math.hypot(pts[i] - center[0], pts[i + 1] - center[1]) > 350) return true; return false; };
  police.inTown = (x, z) => { if (Math.hypot(x - center[0], z - center[1]) < 260) return true; const v = region?.villageAt(x, z, 260); return !!v && Math.hypot(v.c[0] - x, v.c[1] - z) < (v.big ? 220 : 140); };
  // (1.48) controles de velocidad de la Guardia Civil en la autovía y las nacionales
  const speedTraps = new SpeedTraps({ scene, world, region, police, cars, scale: data.carScale || 1, isMobile, toast, sound, avoid: retos.radars || [] });
  police.traps = speedTraps; police.mainRoad = (x, z) => speedTraps.roadAt(x, z, 16); // (3.3.28) autovía y nacionales: persecución más dura y controles
  police.racers = () => race.state === 'running' ? race.rivals : []; // (3.3.40) también persigue a los rivales de las carreras
  const alarms = new CarAlarms({ engine, police, toast }); // (1.58) alarma al coger un coche aparcado ajeno
  const _lisDir = new THREE.Vector3(), _lis = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }; // oyente: la cámara
  window.__crashEv?.('init: sonido');
  const radio = new Radio(base, (a, b) => missions.toast(a, b)); let radioCar = null, radioVeh = null; // el coche donde se quedó puesta la radio
  const ambient = new Ambient(engine), planeSound = new PlaneSound(engine), heliSound = new HeliSound(engine); ambient.loadSamples(base); online.lis = _lis;
  const trainSound = rail ? new TrainSound(engine, ambient) : null;
  const photo = new PhotoMode({ renderer, scene, camera, toast, engine, isMobile }); // modo foto (C, 📷 o cruceta ↑)
  // fauna del monte, álbum de fotos de animales y prueba de vuelo
  window.__crashEv?.('init: fauna');
  const wildlife = new Wildlife({ scene, colliders, ground: (x, z) => terrain.height(x, z), scale: (data.personScale || 1) / 0.88, isMobile, sound: (k, x, z, v) => { if (ambient.ctx) ambient.wild(k, x, z, v); },
    ok: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 9300 && !region?.villageAt(x, z, 380) && !(terrain.rl && terrain.roadAt(x, z)) && !colliders.nearest(x, z, 14) && outer?.waterAt(x, z) == null }); wildlife.stealth = () => player.crouch && !driving && !flying;
  wildlife.pass = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 9300 && !region?.villageAt(x, z, 380) && !colliders.nearest(x, z, 8) && outer?.waterAt(x, z) == null; // (3.3.42) al reclamo cruzan carreteras
  wildlife.onAttack = (a, dx, dz) => { // (3.3.46) embestida de jabalí: te tira al suelo y te quita vida; en el coche solo lo abolla
    if (flying) return false;
    if (driving) { if (driving.boat) return false; driving.damage?.(4, 0, 1); toast('🐗 Jabalí', 'Se ha estrellado contra el coche'); return true; }
    if (player.fling || player.hitCool > 0) return false;
    const d = 12 + Math.round(Math.random() * 10); needs.hurt(d); caza.gore(); shake = Math.max(shake, 0.6);
    player.fling = { vx: dx * 4.5, vz: dz * 4.5, t: 0, rot: 0, spin: (Math.random() < 0.5 ? -1 : 1) * 3 }; player.vy = 3.2; player.grounded = false; player.pos.y += 0.15; player.speed = 0; player.hitCool = 1.2;
    toast('🐗 ¡Te ha embestido el jabalí!', `-${d} de vida${needs.life < 30 ? '. Ve a curarte: come algo y descansa' : '. Dispárale o apártate de su camino'}`); return true;
  };
  wildlife.onRunOver = (k, c, hit, a) => { caza.roadkill(a); if (c === driving && hit > 4) toast('💥 Atropello', `Has atropellado un ${SPECIES_NAME[k] || 'animal'}${hit > 12 ? ': el coche se ha llevado un buen golpe' : ''}${['jabali', 'corzo', 'conejo'].includes(k) ? '. Bájate a recogerlo: la carne se vende' : ''}`); };
  const album = new Album({ toast, sound, colliders, pay: (v) => { missions.money += v; } });
  const fotoShop = new FotoShop({ album, toast, sound, money: { get: () => missions.money, add: (v) => { missions.money += v; } } });
  const drone = new Drone({ scene, terrain, colliders, toast, sound });
  // (1.64) caza y pesca: licencias, escopeta y caña en la armería de Val; lo que se caza y pesca se vende en los comercios
  const caza = new Caza({ scene, camera, canvas, terrain, outer, wildlife, region, colliders, input, toast, sound, ambient, personScale: world.personScale, money: { get: () => missions.money, add: (v) => { missions.money += v; } } });
  const videoRec = new VideoRec({ canvas, toast, sound }); // (1.41) grabar vídeo desde el dron
  videoRec.onStart = () => { videoRec.fp0 = fp; if (!fp) setView(true); }; videoRec.onStop = () => { if (!videoRec.fp0 && fp) setView(false); };
  let trip = null; // se crea cuando ya existe camState
  window.__crashEv?.('init: viajes');
  const trip0 = () => new Trip({ camera, scene, terrain, region, player, camState, outer, dayNight, scale: data.carScale || 1, toast, sound, wallet: missions, placeEl: document.getElementById('place') });
  const droneToggle = () => {
    if (drone.active) { drone.park(); return; } // vuelve a la persona; el dron sigue en el aire
    if (!fotoShop.gear.drone && !granja.state.aperos.dron) { toast('🛸 Dron', 'No tienes dron. Se compra en la tienda de fotos de Villardeciervos (o el agrícola en Agro Valde)'); return; }
    if (driving || flying || interiors.inside) { toast('🛸 Dron', driving || flying ? 'Bájate del vehículo para sacar el dron' : 'Sal a la calle para sacar el dron'); return; }
    if (drone.parked) { drone.resume(player); return; }
    drone.setXL(fotoShop.gear.droneXL); drone.launch(player);
  };
  { const db = document.getElementById('droneb'); if (db) { db.addEventListener('click', droneToggle); db.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); droneToggle(); }, { passive: false }); } }
  photo.gear = fotoShop.gear; album.ctx = () => ({ dark: dayNight.n, nv: photo.nv, flash: photo.flashOn && photo.gear.flash });
  const ANIM = { cat: 'gato', dog: 'perro' }, S0 = (data.personScale || 1) / 0.88;
  const animalTargets = () => [...wildlife.targets(),
    ...animals.list.filter(a => a.mesh.visible).map(a => ({ kind: ANIM[a.kind], pos: a.pos, size: (a.kind === 'cat' ? 0.35 : 0.6) * S0 })),
    ...animals.hens.filter(a => a.mesh.visible).map(a => ({ kind: 'gallina', pos: a.pos, size: 0.4 * S0 })),
    ...animals.sheep.filter(a => a.mesh.visible).map(a => ({ kind: 'oveja', pos: a.pos, size: 0.85 * S0 })),
    ...(animals.sheepdog?.mesh.visible ? [{ kind: 'perro', pos: animals.sheepdog.pos, size: 0.6 * S0 }] : []),
    ...animals.deer.filter(a => a.mesh.visible).map(a => ({ kind: 'ciervo', pos: a.pos, size: 1.4 * S0 }))];
  photo.onShot = (cam, out) => album.check(cam, out, animalTargets());
  // (2.0, Darío) más miradores: uno en el monte de cada pueblo de la comarca (en un alto, lejos de casas y carreteras)
  if (outer) {
    const houses = []; for (const g of outer.data.groups || []) for (const b of g.b || []) houses.push(b.p[0]);
    const near = (x, z) => houses.some(c => Math.abs(c[0] - x) < 70 && Math.abs(c[1] - z) < 70) || outer.data.roads.some(r => r.p.some(q => Math.abs(q[0] - x) < 30 && Math.abs(q[1] - z) < 30));
    const vs = outer.places.filter(p => p.kind === 'village' || p.kind === 'town').filter(p => Math.hypot(p.c[0] - center[0], p.c[1] - center[1]) > 2000).slice(0, 10);
    let sd = 99; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); // siempre los mismos sitios
    for (const v of vs) {
      let best = null, bh = -Infinity;
      for (let k = 0; k < 36; k++) {
        const a = rnd() * 6.283, d = 650 + rnd() * 800, x = v.c[0] + Math.cos(a) * d, z = v.c[1] + Math.sin(a) * d;
        if (Math.max(Math.abs(x), Math.abs(z)) > 9200 || outer.waterAt(x, z) != null || near(x, z)) continue;
        const h = terrain.height(x, z); if (h > bh) { bh = h; best = { x, z }; }
      }
      if (best) MIRADORES.push({ x: +best.x.toFixed(1), z: +best.z.toFixed(1), rot: rnd() * 6.283, name: `Mirador de ${v.short || v.name}` });
    }
  }
  for (const m of MIRADORES) buildMirador(scene, terrain, colliders, m); // miradores de fauna
  let miradorHint = null;
  const fly = new FlySchool({ scene, ground: (x, z) => terrain.height(x, z), toast, sound, pay: (v) => { missions.money += v; } });
  // (1.47) campos de cultivo, fumigación con la avioneta y tu granja
  const villages = [{ name: data.title || 'Val de Santa María', c: center }, ...(outer?.places || []).filter(p => ['village', 'town', 'hamlet'].includes(p.kind))];
  const villageName = (x, z) => { let b = villages[0], bd = Infinity; for (const v of villages) { const d = Math.hypot(v.c[0] - x, v.c[1] - z); if (d < bd) { bd = d; b = v; } } return b.name; };
  window.__crashEv?.('init: campos y granja');
  const campos = new Campos({ list: camposList, terrain, scene, isMobile, villages, blocked: (x, z) => (x > (data.half || 1000) + 560 && x < (data.half || 1000) + 880 && Math.abs(z) < 40) || airfields.some(f => aeroZone(f, x, z)) }); // (1.80) ni dentro de los interiores, que están más allá del borde // (1.77) sin siembra en los aeródromos
  const fumiga = new Fumiga({ scene, campos, ground: (x, z) => terrain.height(x, z), toast, sound, pay: (v) => { missions.money += v; }, villageName });
  const bombero = new Bombero({ scene, terrain, outer, villages, villageName, toast, sound, pay: (v) => { missions.money += v; }, wind: () => weather.wind, wx: () => ({ rain: weather.cur.rain, snow: weather.cur.snow, temp: weather.temp }) });
  // (3.3.64) ranking de bomberos: cada incendio apagado (o perdido) se apunta en el ranking y en «Lo último en la comarca»
  bombero.count = Math.max(bombero.count, ranking.s.fuego?.n || 0);
  bombero.onDone = (r) => {
    const n = ranking.fire(r); actLog('incendio', `${r.w}|${r.pk}|${Math.round(r.t)}`);
    if (r.mejor?.length) setTimeout(() => toast('🏅 Ranking de bomberos', `Es ${r.mejor.join(' y ')}: ${r.pk} focos a la vez, apagado en ${Math.floor(r.t / 60)}:${String(r.t % 60).padStart(2, '0')}. Míralo en Pausa → 🏆 Ranking → 🚒 Bomberos`), 4500);
    return n;
  };
  bombero.onLost = () => ranking.fire(null);
  const houses = []; for (const b of data.buildings) houses.push(b.p[0]); for (const g of outer?.data.groups || []) for (const b of g.b || []) houses.push(b.p[0]);
  const parcelas = new Parcelas({ url: import.meta.env.BASE_URL + 'world/' + (data.id || 'valde') + '/parcelas/', q: '?v=' + VERSION, scene, terrain }); // (3.3.64) todas las parcelas de alrededor de los pueblos, en venta
  const granja = new Granja({ scene, world, campos, roads: [...data.roads, ...(outer?.data.roads || [])], houses, villages, villageName, saved: saved?.granja, toast, sound, wallet: missions, center, spawnVehicle, fumiga, plano, trees, outer, parcelas });
  const showDroneB = () => { if (granja.state.aperos.dron) document.getElementById('droneb')?.style.removeProperty('display'); }; showDroneB();
  let buyHold = 0; // (3.3.82) segundos con A pulsado sobre un terreno en venta
  granja.mundo = mundo; // (3.3.70) compras de parcelas apuntadas en el servidor
  granja.onChange = () => save(); granja.onBuy = () => { save(); showDroneB(); };
  missions.line = () => bombero.line() || fumiga.line() || granja.line() || fly.line(); // (3.3.8) los encargos (fotos, restaurantes) van al botón 📋
  const hudMenu = new HudMenu({ sources: [() => album.encargo(), () => caza.encargo()], almacen: () => granja.showAlmacen(caza) }); // (3.3.8, Darío) 📋 Encargos y 🎒 Actividades
  window.__crashEv?.('init: plaza e interiores');
  const plaza = new Plaza({ scene, world, data, center, isMobile, ambient });
  const interiors = new Interiors({ scene, world, data, center, tex, bellTower, plano }); interiors.addNegocios(negocios.list, [...data.buildings, ...(outer?.data?.groups || []).flatMap(g => g.b)]);
  window.__crashEv?.('init: comercios');
  const comercios = outer ? new Comercios({ scene, terrain, base, v: VERSION, interiors }) : null; // (3.3.7) negocios reales de OSM
  // (1.80) bares, tiendas y locales que se compran y se reforman por dentro
  window.__crashEv?.('init: locales');
  const locales = new Locales({ scene, world, data, interiors, casas, negocios, saved: saved?.locales, toast, sound, wallet: missions, playerName: () => ranking.s.name,
    extra: (r) => ['carniceria', 'restaurante', 'tienda'].includes(r.own?.room?.tipo || r.tipo) ? { label: '🦌 Vender caza y pesca', go: () => caza.shop(r, null) } : null });
  // (2.5, Darío) comer y descansar, y vivir en tus casas amuebladas
  const needs = new Necesidades({ saved: saved?.needs, toast, sound });
  player.onHit = (v, c) => { const d = Math.round(Math.min(80, 8 + v * 2.5)); needs.hurt(d); if (v > 8) actLog('atropello'); sound('fail'); shake = Math.max(shake, Math.min(1, v / 20));
    toast('🚑 ¡Te han atropellado!', `Un coche te ha llevado por delante a ${Math.round(v * 3.6)} km/h: -${d} de vida${needs.life < 30 ? '. Come algo y descansa para recuperarte' : ''}`); };
  window.__crashEv?.('init: hogar');
  const hogar = new Hogar({ scene, world, data, interiors, casas, toast, sound, wallet: missions, needs, dayNight, saved: saved?.hogar }); hogar.onChange = () => save();
  // (3.2.51, Darío) tu personaje: aspecto y ropa (Moda Valde); se rehace el muñeco del jugador con el aspecto elegido
  const putLook = (look) => { const old = player.mesh, m = makeCharacter({ look }); m.scale.setScalar(player.scale); m.position.copy(old.position); m.rotation.copy(old.rotation); m.visible = old.visible;
    scene.remove(old); scene.add(m); player.mesh = m; old.traverse(o => { if (o.isMesh) o.geometry?.dispose?.(); }); };
  const ropa = new Ropa({ wallet: missions, toast, sound, saved: saved?.ropa, onLook: putLook }); ropa.onChange = () => save();
  putLook(ropa.state.look);
  const consume = (id) => { const e = EAT[id]; if (!e) return; if (e[0]) needs.eat(e[0]); if (e[1]) needs.rest(e[1]); if (e[2]) needs.heal(e[2]); };
  locales.onConsume = consume; locales.needs = needs;
  locales.envioDests = (at, n) => jobs.pedidos(at, n); locales.jobBusy = () => jobs.active; locales.startEnvio = (o, pos) => jobs.envio(o, pos); // (3.3.48) envíos desde tu negocio
  locales.onChange = () => save(); locales.getCar = () => driving; locales.onTaller = (car, o) => taller.show(car, o); locales.onPay = (it, amt, what) => mundo.push({ op: 'pay', pid: it.id, amt, what }); locales.onShop = (r, o) => caza.shop(r, null, o); locales.onDrop = (it) => mundo.push({ op: 'drop', pid: it.id }); locales.onSale = (it, price) => mundo.push({ op: 'sell', pid: it.id, price }); locales.onBuySale = mundo.on ? (it, price) => mundo.now({ op: 'buy', pid: it.id, price }) : null; locales.onCan = () => { if ((shops.cans || 0) >= 3) return false; shops.cans = (shops.cans || 0) + 1; save(); return true; }; /* (2.3) servicios de los negocios */ locales.camera = camera; locales.canvas = renderer.domElement; locales.input = input; /* (2.2) vista cenital */
  locales.buyRemote = casas.buyRemote; locales.onClaim = (it) => { mundo.push({ op: 'buy', pid: it.id }); locales.pushLook(it); }; locales.onLook = (it, l) => mundo.push({ op: 'look', pid: it.id, l }); /* (2.1) la reforma, para que la vean todos */ // (1.82) también se venden una sola vez
  if (outer) locales.loadFar(base + 'locales.json?v=' + VERSION); // (3.3.12) locales en venta en todos los pueblos del mapa grande
  const offerEl = document.getElementById('offer'), offerUI = { no: new Set(), id: null, declined: false, accept: false, reject: false, txt: null }; let curOffer = null;
  for (const [sel, k] of [['.yes', 'accept'], ['.no', 'reject']]) { const b = offerEl.querySelector(sel); const f = (e) => { e.preventDefault(); e.stopPropagation(); offerUI[k] = true; }; b.addEventListener('click', f); b.addEventListener('touchstart', f, { passive: false }); }
  const wpInfo = document.createElement('div'); wpInfo.id = 'wpinfo'; wpInfo.style.display = 'none'; document.body.appendChild(wpInfo);
  const fade = document.getElementById('fade'), wxEl = document.getElementById('wx'), minimapEl = document.getElementById('minimap');
  wxEl.textContent = weather.label;
  wxEl.addEventListener('click', () => { const f = weather.forecast; toast(f.title, f.sub); });
  // dónde estaba el jugador: si el móvil cierra el juego en segundo plano (Android lo hace para liberar memoria), al volver
  // se sigue en el mismo sitio y en el mismo coche en vez de empezar de cero
  const saveResume = () => {
    if (interiors.inside || window.__valdeFrozen || window.__valdeNoResume) return;
    const o = driving?.boat ? null : driving || flying, p = o ? o.pos : driving?.boat ? { x: driving.shore[0], z: driving.shore[1] } : player.pos, h = o ? o.heading : player.heading;
    if (![p.x, p.z, h].every(Number.isFinite)) return;
    const car = driving && !driving.boat && !driving.racer && !driving.police ? { kind: driving.kind, color: driving.color, owned: !!driving.owned } : null;
    try { localStorage.setItem('valde.resume', JSON.stringify({ t: Date.now(), x: +p.x.toFixed(1), z: +p.z.toFixed(1), h: +(h || 0).toFixed(2), car })); } catch (_) {}
  };
  const save = () => { saveResume(); return writeSave({
    money: missions.money, best: missions.best, hour: dayNight.hour, day: dayNight.day, weather: weather.kind, records: race.records, garrafas: shops.cans, deposito: deposito.list,
    owned: cars.filter(c => c.owned).map(c => ({ vid: c.shared || c.vid0 || undefined, radio: c.radio ?? undefined, kind: c.kind, color: c.color, x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), h: +c.heading.toFixed(2), fuel: +c.fuel.toFixed(3), health: Math.round(c.health), pp: c.papeles ? 1 : 0, tune: c.tune || 0, deco: c.deco || null })),
    casas: casas.state, locales: locales.state, needs: needs.state, hogar: hogar.state, retos: retos.state, granja: granja.state, ropa: ropa.state,
 
  }); };
  race.onRecord = save; shops.onBuy = save;
  shops.onRepair = (c) => { if (c === driving) { c.mesh.add(headlight); } };
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); ranking.push(true, true); } });
  // al volver a la app, el móvil a veces ha tirado el contexto gráfico (texturas en blanco o que no vuelven): si sigue
  // perdido o se recuperó, se guarda y se recarga; la partida sigue en el mismo sitio (valde.resume)
  { let lostAt = 0, wasLost = false; const reload = () => { save(); location.reload(); };
    canvas.addEventListener('webglcontextlost', () => { lostAt = performance.now(); wasLost = true; });
    canvas.addEventListener('webglcontextrestored', () => { lostAt = 0; if (!document.hidden) setTimeout(reload, 300); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) return;
      if (wasLost || renderer.getContext().isContextLost()) setTimeout(() => { if (lostAt || wasLost || renderer.getContext().isContextLost()) reload(); }, 1500); });
  } // con cuenta, la partida también al servidor
  let moneySaved = missions.money, saveT = 10, lastHour = Math.floor(dayNight.hour), toll = null;
  // (3.3.27) en el centro de competición: si vienes andando, te prestan un deportivo para la prueba
  race.driver = () => driving;
  race.lend = () => {
    if (driving || flying || riding || interiors.inside) return null;
    const c = spawnVehicle('sport', 0xd8262c, player.pos.x, player.pos.z, player.heading || 0); c.lent = true;
    driving = c; c.driver = true; c.ai = null; c.alarmDone = true; c.mesh.add(headlight); player.enterCar(c);
    if (c.mesh.userData.rider) c.mesh.userData.rider.visible = true;
    return c;
  };
  race.onStart = (c) => { camState.yaw = c.heading + Math.PI; camState.pitch = 0.18; camera.position.set(c.pos.x - Math.sin(c.heading) * 7, c.pos.y + 3, c.pos.z - Math.cos(c.heading) * 7); };
  missions.busy = () => race.active || jobs.active || !!interiors.inside;
  race.busy = () => missions.state === 'deliver' || jobs.active || !!interiors.inside;
  jobs.busy = () => race.active || missions.state === 'deliver' || !!interiors.inside;
  clockEl.textContent = dayNight.clock;
  // (3.1.14) el sonido arranca y se reanuda con cualquier gesto, también los que los botones táctiles se quedan
  // (captura, antes que su stopPropagation) y en los que el navegador sí deja sonar (touchend, click); antes solo
  // el primer keydown/touchstart/mousedown, y si ese no valía (o se jugaba con mando) no se oía nada hasta la radio
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) {} // iPhone en silencio
  const wakeAudio = () => { engine.start(); const c = engine.ctx; if (c && c.state !== 'running' && !(() => { try { return paused; } catch (_) { return false; } })()) c.resume?.().catch?.(() => {}); };
  for (const ev of ['keydown', 'touchstart', 'touchend', 'mousedown', 'pointerup', 'click']) addEventListener(ev, wakeAudio, { capture: true, passive: true });
  const camState = { yaw: player.heading + Math.PI, pitch: 0.25, dist: 4.6, pos: new THREE.Vector3() };
  trip = trip0();
  const trenO = { rail, colliders, player, camState, terrain, outer, dayNight, toast, sound, wallet: missions, placeEl: document.getElementById('place'), touch: () => input.touch };
  window.__crashEv?.('init: trenes');
  const tren = rail ? new Trenes([rail.regT ? new Tren(trenO) : null, new Ave(trenO)]) : null; // (3.1.9) el regional y (3.3.5) el AVE Zamora – Sanabria AV
  camera.position.copy(player.pos).add(new THREE.Vector3(0, 3, -6));

  const placeEl = document.getElementById('place'); placeEl.textContent = data.title;
  // (3.3.59) los cuartos de bares, tiendas y casas están todos juntos junto a Valde (el pueblo más cercano es Villar de Farfón):
  // estando en uno, para el nombre del pueblo, el mapa y el registro cuenta su puerta, aunque la puerta aún no te haya «metido» o ya te haya soltado
  const roomDoor = (x, z) => interiors.inside?.door || (interiors.inRoom(x, z) ? (interiors.away || interiors.last)?.door || data.plaza?.start || data.spawn : null);
  // (3.3.37) la pantalla de carga se quita cuando están hechas las casas de alrededor (en las ciudades de fuera del
  // cuadrado de 22 km vienen de otro fichero: antes se empezaba en una explanada con solo la carretera)
  const reveal = async () => {
    if (outer) { progress(0.99, 'Cargando edificios de la zona…'); await paint(); try { await outer.ready(player.pos, dayNight.far); } catch (e) { console.error(e); } }
    loading.classList.add('done');
  };
  // salida: se elige el pueblo donde empezar (con un coche aparcado al lado)
  const startAt = (v) => {
    if (!v.main) {
      const n = v.node, nb = region.neighbor(n), [x, z] = region.nodePos(n), [x2, z2] = region.nodePos(nb);
      const h = Math.atan2(x2 - x, z2 - z), sx = Math.cos(h), sz = -Math.sin(h); // a la derecha de la calle
      const cx = x + sx * 2, cz = z + sz * 2, px = x - sx * 2.5, pz = z - sz * 2.5;
      player.pos.set(px, terrain.height(px, pz), pz); player.heading = h; // (3.3.37) lo de alrededor lo hace reveal(), por partes
      const c = spawnVehicle(Math.random() < 0.3 ? 'suv' : 'sedan', palette[Math.random() * palette.length | 0], cx, cz, h); c.home = [cx, cz, h]; c.starter = true;
      camState.yaw = h + Math.PI; camera.position.copy(player.pos).add(new THREE.Vector3(-Math.sin(h) * 6, 3, -Math.cos(h) * 6));
      placeEl.textContent = v.name;
    }
    reveal(); window.__crashEv?.('empieza en ' + v.name);
    try { localStorage.setItem('valde.start', v.name); } catch (_) {}
  };
  const menu = document.getElementById('maps');
  // vuelta tras cerrarse en segundo plano (o recargar) hace menos de 30 min: se sigue donde estaba
  const resume = (() => { try { const r = JSON.parse(localStorage.getItem('valde.resume') || 'null'); return r && Date.now() - r.t < 30 * 60e3 && Number.isFinite(r.x) && Number.isFinite(r.z) && (outer ? outer.inside(r.x, r.z) : Math.max(Math.abs(r.x), Math.abs(r.z)) < 23000) ? r : null; } catch (_) { return null; } })();
  // (1.48) al empezar, tus coches que se quedaron en la calle aparecen en tu garaje si tienes uno con sitio (menos el que
  // llevabas si la partida sigue donde la dejaste)
  if (!mundo.on) { let n = 0, where = null; // (1.82) con mundo compartido se quedan en la calle, donde los dejaste, para todos
    for (const c of cars.filter(k => k.owned)) {
      if (resume?.car?.owned && Math.hypot(c.pos.x - resume.x, c.pos.z - resume.z) < 8) continue;
      const p = casas.store(c); if (!p) break; scene.remove(c.mesh); cars.splice(cars.indexOf(c), 1); n++; where = p; // (releaseCar aún no puede: el fuego no está listo)
    }
    if (n) { setTimeout(() => toast('🏠 Tus coches', n > 1 ? `${n} coches tuyos están en tus garajes` : `Tu coche está en tu garaje (${where.name})`), 2500); save(); } }
  // ?ir=x,z[,rumbo]: empieza a pie en ese sitio (lo usan los enlaces «Ver en el juego» de los reportes de fallos)
  window.__crashEv?.('init: colocar jugador');
  const ir = (new URLSearchParams(location.search).get('ir') || '').split(',').map(Number);
  if (ir.length >= 2 && ir.every(Number.isFinite) && (outer ? outer.inside(ir[0], ir[1]) : Math.max(Math.abs(ir[0]), Math.abs(ir[1])) < 23000)) {
    const [x, z, h = 0] = ir;
    player.pos.set(x, terrain.height(x, z), z); player.heading = h;
    outer?.prime(player.pos, dayNight.far);
    player.pos.y = terrain.height(x, z) + 0.5;
    camState.yaw = h + Math.PI; camera.position.copy(player.pos).add(new THREE.Vector3(-Math.sin(h) * 6, 3, -Math.cos(h) * 6));
    reveal();
  } else if (resume) {
    const { x, z, h = 0 } = resume;
    player.pos.set(x, terrain.height(x, z), z); player.heading = h;
    outer?.prime(player.pos, dayNight.far);
    player.pos.y = terrain.height(x, z) + 0.5;
    if (resume.car) {
      let c = resume.car.owned ? cars.find(k => k.owned && k.kind === resume.car.kind && Math.hypot(k.pos.x - x, k.pos.z - z) < 8) : null;
      if (!c) c = spawnVehicle(resume.car.kind || 'sedan', resume.car.color ?? palette[0], x, z, h);
      driving = c; c.driver = true; c.ai = null; c.alarmDone = true; c.mesh.add(headlight); player.enterCar(c);
      if (c.mesh.userData.rider) c.mesh.userData.rider.visible = true;
    }
    camState.yaw = h + Math.PI; camera.position.copy(player.pos).add(new THREE.Vector3(-Math.sin(h) * 6, 3, -Math.cos(h) * 6));
    reveal();
    setTimeout(() => toast('▶ Partida', 'Sigues donde lo dejaste'), 1500);
  } else if (region && salida?.name) { // (3.3.37) elegido antes de cargar
    const v = region.villages.find(q => q.name === salida.name && Math.hypot(q.c[0] - salida.x, q.c[1] - salida.z) < 50) || region.villageAt(salida.x, salida.z, Infinity) || region.villages[0];
    startAt(v);
  } else if (region && region.villages.length > 1) {
    let last = null; try { last = localStorage.getItem('valde.start'); } catch (_) {}
    const home = region.villages.find(v => v.main), list = [...region.villages].sort((a, b) => (!!b.main - !!a.main) || (!!b.town - !!a.town) || (!!b.big - !!a.big) || a.name.localeCompare(b.name, 'es'));
    document.querySelector('#loading .track').style.display = 'none';
    // (3.3.1, Darío) con el mapa grande, se elige en un mapa por comarcas; la lista queda si el mapa no carga
    const aviso = document.getElementById('aviso'); if (aviso) aviso.querySelector('.n').textContent = region.villages.length;
    const showList = () => {
    menu.innerHTML = ''; menu.classList.add('starts'); menu.hidden = false;
    document.getElementById('lmsg').textContent = '¿En qué pueblo empiezas?';
    list.forEach(v => {
      const b = document.createElement('button'), km = Math.hypot(v.c[0] - home.c[0], v.c[1] - home.c[1]) / 1000;
      b.innerHTML = `<b></b><span>${v.main ? 'principal' : `${km.toFixed(1).replace('.', ',')} km${v.big ? '' : ' · aldea'}`}</span>`;
      b.querySelector('b').textContent = v.name; if (v.name === last) b.classList.add('last');
      b.addEventListener('click', () => { menu.hidden = true; startAt(v); });
      menu.appendChild(b);
    });
    // el último pueblo elegido queda a la vista
    menu.querySelector('.last')?.scrollIntoView({ block: 'center', inline: 'nearest' });
    };
    document.getElementById('lmsg').textContent = 'Preparando el mapa…';
    (outer ? fetch(import.meta.env.BASE_URL + 'world/' + (data.id || 'valde') + '/mapa.json?v=' + VERSION).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null)).then(mapa => {
      if (!mapa) return showList();
      try {
        document.getElementById('lmsg').textContent = '';
        loading.classList.add('picking');
        new MapaSalida({ parent: loading, mapa, villages: region.villages, home, last, inside: (x, z) => outer.inside(x, z), onPick: v => { loading.classList.remove('picking'); startAt(v); } });
      } catch (e) { console.error(e); loading.classList.remove('picking'); document.getElementById('msal')?.remove(); showList(); }
    });
  } else loading.classList.add('done');
  ranking.ask().then(() => showNews()); watchUpdates(); // nombre para el ranking, la primera vez; luego, las novedades
  if (outer && Math.max(Math.abs(player.pos.x), Math.abs(player.pos.z)) > 1500) outer.prime(player.pos, dayNight.far);
  if (data.style === 'urban') { scene.fog.color.set(0xc4ccd4); su.turbidity.value = 7; sun.intensity = 2.2; }
  document.getElementById('help').classList.add('show');
  setTimeout(() => document.getElementById('help').classList.remove('show'), 9000);

  window.__crashEv?.('init: bucle');
  const clock = new THREE.Clock(); const farHidden = [];
  const farStatic = airfields.flatMap(f => (f.objs || []).map(m => ({ mesh: m, c: new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()), D: isMobile ? 1400 : 2000 })));
  let cabOn = null; const tmp = new THREE.Vector3(); let frameNo = 0; const edgeOk = { m: null, x: 0, z: 0 }; // (3.3) último sitio dentro del mapa
  function step() {
    const rawDt = rafDt, dt = Math.min(0.05, rawDt); // tiempo entre fotogramas según la pantalla (más regular que el reloj)
    // calidad automática: si en 2 s la media baja de ~40 fps, menos resolución (y al final sin sombras)
    perf.t += rawDt; perf.n++;
    if (perf.t > 2 && quality === 'auto') {
      const fps = perf.n / perf.t; perf.t = 0; perf.n = 0;
      if (fps < 40 && ao.on) { ao.on = false; window.__crashEv?.('auto: sin oclusión ambiental'); } // (3.3.76) lo primero que se quita
      else if (fps < 30 && ao.bloomOn) { ao.bloomOn = false; ao.dispose(); window.__crashEv?.('auto: sin brillo de luces'); } // (3.3.86)
      else if (fps < 40 && prScale > 0.6) { prScale = Math.max(0.6, prScale - 0.15); renderer.setPixelRatio(pixelRatio()); renderer.setSize(innerWidth, innerHeight); }
      else if (fps < 30 && renderer.shadowMap.enabled && prScale <= 0.6) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
      else if (fps < 24 && !renderer.shadowMap.enabled && !lite) { setLite(true); window.__crashEv?.('auto: modo ligero'); } // (3.1.7) y si aún va lento, modo ligero
    }
    input.padYaw = !!flying; // (3.1.8) volando con mando, el stick derecho es del aparato (giro), no de la cámara
    const look = input.consumeLook();
    if (input.wasPressed('KeyY', 'pad:chat')) chat.toggle(); // (1.94) chat: Y, el botón 💬 o la pausa
    chat.update(dt); actividad.update(dt); // con la ventana abierta se queda con los botones del mando (frases rápidas)
    if (input.wasPressed('KeyC', 'pad:up') || photo.wantToggle) { photo.wantToggle = false; photo.toggle(player, camState, driving || flying ? 'Bájate del vehículo para sacar la cámara' : null); }
    if (photo.active) { photo.handle(input, dt); look.dx /= photo.zoom; look.dy /= photo.zoom; }
    else if (caza.mode === 'hunt' && caza._z) { const k = caza.mag * 0.7; look.dx /= k; look.dy /= k; } // (1.75) con el visor a 4x u 8x la mira se mueve más despacio
    if (input.wasPressed('KeyB')) droneToggle();
    videoRec.show(drone.active); if (drone.active && input.wasPressed('KeyG')) videoRec.toggle();
    const fpFoot = (fp || photo.view || drone.active) && !driving && !flying;
    camState.yaw -= look.dx * 0.0035; camState.pitch = THREE.MathUtils.clamp(camState.pitch + look.dy * 0.0025, drone.active && (fp || photo.view) ? 0 : fpFoot ? -1.3 : -0.25, drone.active && (fp || photo.view) ? 1.5 : fpFoot ? 1.3 : 1.2); // la cámara del dron: del frente hacia abajo
    // vista en primera persona (V, el botón 👁 o el stick derecho pulsado): en coche y avioneta se mira desde el asiento
    if (input.wasPressed('KeyV', 'btn:view')) setView(!fp);
    if (input.wasPressed('ControlLeft', 'ControlRight', 'btn:crouch', 'pad:ls')) { // (1.99, Darío) agacharse para cazar mejor
      if (driving || flying || drone.active) player.crouch = false;
      else { player.crouch = !player.crouch; if (player.crouch && !crouchTold) { crouchTold = true; toast('🧎 Agachado', 'Andas despacio y los animales te ven mucho más tarde. Ctrl, 🧎 o clic en el stick izquierdo para levantarte (saltar también)'); } }
    }
    if ((driving || flying) && player.crouch) player.crouch = false;
    if (fp && (driving || flying || rideR())) { // (3.2.46) también de copiloto
      fpLook.yaw = THREE.MathUtils.clamp(fpLook.yaw - look.dx * 0.0035, -2.4, 2.4); fpLook.pitch = THREE.MathUtils.clamp(fpLook.pitch - look.dy * 0.0025, -0.9, 0.7);
      if (Math.abs(look.dx) + Math.abs(look.dy) < 0.5 && Math.abs((driving || flying)?.speed ?? rideR().v) > 3) { const k = Math.exp(-dt * 1.5); fpLook.yaw *= k; fpLook.pitch *= k; } // al moverse la mirada vuelve al frente
    }

    hudMenu.update(dt);
    caza.update(dt, { player, driving, flying, busy: photo.active || drone.active || !!interiors.inside || !!trip?.hidden, yaw: camState.yaw, night: dayNight.n, hour: dayNight.hour, rain: weather.cur.rain, fp, setView }); caza.night = dayNight.n;
    if (caza.kick > 0.9) shake = Math.max(shake, 0.25);
    // subir/bajar del coche
    // tareas: al llegar a un círculo se ofrece y hay que aceptarla (E / Intro / botón Sí) o rechazarla (N / Esc / No)
    const tripLock = trip.update(dt);
    tren?.look(player, !!(driving || flying || drone.active || photo.active || interiors.inside || tripLock));
    photo.droneMode = drone.active;
    const pressE = !locales.top && (!tripLock && input.wasPressed('KeyE', 'KeyF', 'Enter') || (!tripLock && !caza.lock && input.wasPressed('btn:action'))); /* (2.2) en la vista cenital E termina */ // (1.75) con un pez picado, A sirve para clavarlo
    if (riding && !rideR()) alight(['🚪 Te has bajado', 'El conductor se ha ido']);
    else if (riding && rideR().m !== riding.m) alight(['🚪 Te has bajado', `${riding.name} ha dejado ${RIDE[riding.m][1]}`]);
    if (riding && pressE) { const r = rideR(), air = riding.m !== 'coche', up = air && r.pos.y - rideGround(r.pos.x, r.pos.z) > 2.5; // (3.2.46) en el aire no se baja nadie
      if (up) toast(`${rideIco(riding.m)} En el aire`, `Espera a que ${riding.name} aterrice para bajarte`); else if (r.v > (air ? 3 : 4)) toast(`${rideIco(riding.m)} En marcha`, `Espera a que ${riding.name} pare para bajarte`); else alight(); }
    else if (tren?.riding && pressE) tren.alight(); // (3.1.9) en el tren: E / 🚪 baja en la estación
    else if (tren?.here && pressE && !curOffer && tren.use(player)) { /* subir al regional o esperarlo */ }
    else if (locales.placing && pressE) locales.drop(); // (1.81) dejar la pieza que estás colocando en tu negocio
    else if (curOffer && (offerUI.accept || pressE && !offerUI.declined && !interiors.hint)) { /* (2.9.8) en la barra o el mostrador el botón abre la carta; la oferta de arriba solo con «Sí» */ const o = curOffer; offerUI.declined = true; o.go(); }
    else if (curOffer && (offerUI.reject || input.wasPressed('KeyN', 'Escape'))) offerUI.declined = true;
    else if (pressE && !drone.active) { // (3.3.95) con el dron en el aire, E no hace nada de lo del suelo (subir a un coche…)
      if (flying) {
        if (bombero.release()) { /* (1.87) en vuelo con agua: E / 💧 / A abre la compuerta */ }
        else if (flying.canExit) { flying.engine = false; player.exitCar(flying); parkCraft(flying); flying = null; camState.yaw = player.heading + Math.PI; }
        else toast(flying.heli ? '🚁 En el aire' : '✈ En marcha', flying.heli ? 'Aterriza para bajarte' : 'Para la avioneta en tierra para bajarte');
      }
      else if (!driving && nearPlane()) {
        flying = nearPlane(); flying.engine = true; player.enterCar(flying); takeCraft(flying); flying.actUp = false;
        if (flying.heli) toast('🚁 Helicóptero', 'Arrancando el rotor… ' + (input.touch ? 'cuando coja vueltas, mantén ▲ para subir' : input.pad ? 'cuando coja vueltas, gatillo derecho para subir' : 'cuando coja vueltas, mantén Shift para subir'));
        else toast(flying.hidro ? '✈ Hidroavión de bomberos' : '✈ Avioneta', flying.hidro ? 'Despega por la pista; en un embalse puedes posarte en el agua y cargar el depósito (encargos de bombero en el círculo amarillo)' : input.touch ? 'Joystick arriba para acelerar por la pista y despegar' : 'W o ↑ para acelerar por la pista y despegar');
      }
      else if (!driving && nearBoat()) {
        const b = nearBoat(); driving = b; b.driver = true; player.enterCar(b); b.mesh.userData.rider.visible = true; camState.yaw = b.heading + Math.PI; camState.pitch = 0.18;
        b.onBump = () => { sound('fail'); shake = Math.max(shake, 0.4); };
        toast('🚤 Lancha', input.touch ? 'Joystick arriba para acelerar. Para bajarte, arrímate a la orilla' : 'W o ↑ para acelerar. Para bajarte, arrímate a la orilla y pulsa E');
      }
      else if (driving?.boat) {
        const b = driving, ex = Math.abs(b.speed) < 2.5 ? b.exitPoint() : null;
        if (Math.abs(b.speed) >= 2.5) toast('🚤 En marcha', 'Para la lancha para bajarte');
        else if (!ex) toast('🚤 Lancha', 'Arrima la lancha a la orilla o al embarcadero para bajarte');
        else { b.driver = false; b.leftAt = performance.now(); b.mesh.userData.rider.visible = false; player.inCar = null; player.mesh.visible = true; player.pos.set(ex[0], terrain.height(ex[0], ex[1]), ex[1]); player.heading = b.heading; player.speed = 0; driving = null; camState.yaw = Math.atan2(player.pos.x - b.pos.x, player.pos.z - b.pos.z) + Math.PI; }
      }
      else if (driving) {
        if (driving.mesh.userData.rider) driving.mesh.userData.rider.visible = false;
        driving.driver = false; player.exitCar(driving); shareCar(driving); driving = null; scene.add(headlight);
      }
      else if (interiors.inside?.own && interiors.hint) locales.menu(interiors.inside); // (3.3.45) comprar algo o editar el local
      else if (interiors.inside?.In && interiors.hint) {
        const r = interiors.inside, bar = r.kind === 'bar', title = `${r.icon} ${r.name}`;
        // (3.0 + 2.9.8) la carta: se elige qué tomar o comprar; en el negocio de otro jugador con equipo, su carta (y cobra él); al final, «Adquirir el local»
        const smallBuy = () => { if (r.other && locales.hasServ(r.other)) locales.servBox(r.other); else showCarta(r, { wallet: missions, needs, toast, sound, sale: locales.saleFor(r) }); };
        if (r.tipo === 'ropa') ropa.show(true);
        else if (r.tipo === 'foto') fotoShop.show();
        else if (r.other && r.tipo === 'armeria') { const sale = locales.saleFor(r); if (sale) showCarta(r, { wallet: missions, needs, toast, sound, sale, items: [] }); else toast(title, 'Esta armería aún no tiene género a la venta'); } /* (2.3) la de otro jugador vende según su equipo */
        else { const rest = () => { if (['carniceria', 'restaurante', 'tienda', 'armeria'].includes(r.tipo) && (r.tipo === 'armeria' || caza.s.items.length)) caza.shop(r, r.tipo === 'armeria' ? null : smallBuy, { sale: locales.saleFor(r) }); /* (1.64) vender la caza y la pesca */ else smallBuy(); };
          if (granja.buysFrom(r.tipo)) granja.sellTo(r, rest); else rest(); } // (3.3.51) si llevas grano o leña que usan, te lo compran
      }
      else if (caza.tryPick()) { save(); }
      else if (casas.tryUse(player, spawnVehicle, cars)) { save(); }
      else if (!shops.tryBuy(player)) {
        let best = null, bd = 4.5;
        for (const c of cars) { if (c.racer || c.police && Math.abs(c.speed) > 1.5 || c.forSale || c.burnt) continue; /* (3.2.48) un coche patrulla parado también se puede robar */ const d = c.pos.distanceTo(player.pos) - 2.2 * (1 - c.s); if (d < bd) { bd = d; best = c; } }
        const ride = online.rideOffer(player.pos, rideGround); // (3.2) el coche de otro jugador, si está más cerca que los demás (3.2.46: o su avioneta o helicóptero)
        if (ride && (!best || ride.m !== 'coche' || Math.hypot(ride.pos.x - player.pos.x, ride.pos.z - player.pos.z) - 1 < bd)) {
          riding = { id: ride.id, name: ride.name, m: ride.m }; player.mesh.visible = false; player.speed = 0; camState.yaw = new THREE.Euler().setFromQuaternion(ride.mesh.quaternion, 'YXZ').y + Math.PI; camState.pitch = 0.18;
          toast(`${rideIco(ride.m)} De copiloto con ${ride.name}`, (input.touch ? 'Pulsa 🚪 para bajarte cuando ' : 'E para bajarte cuando ') + (ride.m === 'coche' ? 'pare' : 'aterrice y pare')); sound('ok');
          best = null;
        }
        if (best?.puppet) { // (3.2) uno del tráfico que mueve otro jugador: ahora es tuyo y él deja de moverlo
          npc.took(best); best.puppet = best.puppetOff = false;
          if (best.extraOf) { npc.extraCars.delete(best.extraOf); best.extraOf = null; } else detach(best);
        }
        if (best) {
          if (best.police) police.steal(best); else alarms.enter(best); // (3.2.48, Darío)
          driving = best; best.driver = true; best.ai = null; best.mesh.add(headlight); player.enterCar(best); camState.yaw = best.heading + Math.PI; camState.pitch = 0.18;
          if (best.mesh.userData.rider) best.mesh.userData.rider.visible = true;
          takeCar(best);
        }
      }
    }
    offerUI.accept = offerUI.reject = false;
    { const rv = driving || flying; // (1.92) la emisora va con el vehículo: al subir, la que tenía; mientras vas, la que pones
      if (rv && rv !== radioVeh) radio.useCar(rv.radio); radioVeh = rv; }
    radio.setDriving(!!driving || !!flying); // también suena en la avioneta
    if (radioVeh) radioVeh.radio = radio.current;
    if (driving || flying) radioCar = driving || flying; else if (radioCar) { const q = radioCar.pos; radio.outside(Math.hypot(player.pos.x - q.x, player.pos.y - q.y, player.pos.z - q.z)); }
    if ((driving || flying) && input.wasPressed('pad:left', 'pad:right')) radio.step(input.wasPressed('pad:right') ? 1 : -1); // cruceta del mando: emisora anterior / siguiente
    // (3.3.82, Darío) comprar terreno: K, el botón 🏷️ o mantener A del mando un segundo (no la acción normal)
    if (granja.buyable) { if (input.wasPressed('KeyK')) granja.buyNow(); const aH = input.pad && input.padPrev?.[input.binds?.action]; buyHold = aH ? buyHold + dt : 0; if (buyHold > 1) { buyHold = -99; granja.buyNow(); } } else buyHold = 0;
    if (input.wasPressed('KeyR', 'btn:radio')) { if (driving || flying) radio.toggle(); else if (caza.hasRec) caza.wantCall = true; /* (3.3.42) a pie: reclamo */ else toast('📻 Radio', 'Súbete a un coche o a la avioneta para poner la radio'); }
    // (1.93) llamar al eléctrico: L, ▼ de la cruceta, el botón 📲 o el menú de pausa
    if (input.wasPressed('btn:ev') || llamada.want || (!driving && !flying && !photo.active && input.wasPressed('KeyL', 'pad:down'))) { llamada.want = false; llamada.call({ player, driving, flying, inside: interiors.inside || trip?.hidden }); }
    if (driving && !driving.spec?.ev && input.wasPressed('KeyQ', 'btn:gear')) driving.gear = driving.gear % 3 + 1;
    const rbodies = npc.guest ? [] : remoteBodies();
    world.obstacles = driving || riding ? [...cars, ...walkers, ...rbodies] : [...cars, ...walkers, player, ...rbodies];
    if (tripLock) { /* va en el taxi: lo mueve trip */ }
    else if (tren?.riding) { /* va en el tren: lo mueve tren.update */ }
    else if (riding) { const r = rideR(); if (r) player.pos.copy(r.mesh.position); player.speed = 0; player.mesh.visible = false; } // (3.2) de copiloto
    else if (flying) {
      gusts(flying, dt);
      if (flying.update(dt, input, toast) === 'crash') { if (mundo.on) { flying.sharedMoved = false; flying.goneAt = performance.now(); flying.goneTries = 0; mundo.push({ op: 'gone', vid: flying.vid }); } flying.engine = false; player.exitCar(flying); const ex = flying.f.exit; player.pos.set(ex.x, terrain.height(ex.x, ex.z), ex.z); flying = null; sound('fail'); }
      else player.pos.copy(flying.pos);
    }
    else if (driving && granja.auto?.car === driving) granja.drive(dt, input); // (3.3.47) el tractor con GPS en tu finca
    else if (driving) driving.update(dt, caza.lock && driving.boat ? null : input, camState.yaw);
    else if (drone.active) {
      player.update(dt, photo.still, camState.yaw); if (photo.active) photo.pose(player, camState);
      const k = input.keys, b = input.buttons, pd = input.pad, ax = photo.active ? photo.walk(input).axes() : input.axes();
      // mando: gatillo derecho sube, izquierdo baja (también en modo foto; allí el zoom va en RB / LB)
      const trig = (pd?.rt || 0) - (pd?.lt || 0);
      const up = Math.max(-1, Math.min(1, photo.active ? trig : (k.has('Space') || k.has('PageUp') || b.jump || b.dup ? 1 : 0) - (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('PageDown') || b.run || b.ddown ? 1 : 0) + trig));
      drone.update(dt, photo.active ? { x: ax.x * 2, y: ax.y * 2 } : ax, up, camState.yaw);
    }
    else { player.update(dt, caza.lock || locales.top || ropa.open ? photo.still : photo.active ? photo.walk(input) : input, camState.yaw); if (photo.active) photo.pose(player, camState); }
    if (!drone.active) drone.idle(dt, player.pos);
    molinos.update(dt, dayNight.n, camera);
    for (const b of boats) if (b !== driving && (b.speed || b.pos.distanceToSquared(player.pos) < 9e4)) b.update(dt, null);
    if ((frameNo & 63) === 0) for (const b of boats) if (b !== driving && !b.docked && performance.now() - (b.leftAt || 0) > 180e3 && b.pos.distanceTo(player.pos) > 200) b.dock(); // dejada por ahí: a los 3 minutos, de vuelta al embarcadero
    if ((frameNo & 63) === 9 && shops.yard) { const now = performance.now(); // (1.98) en el concesionario no se aparca: un coche dejado allí 5 min desaparece
      for (const c of [...cars]) if (c !== driving && !c.forSale && !c.police && !c.racer && !c.auto && shops.inYard(c.pos.x, c.pos.z)) {
        if (!c.yardAt) c.yardAt = now; else if (now - c.yardAt > 300e3 && c.pos.distanceTo(player.pos) > 15) { c.yardAt = 0; if (c.owned) toDeposit?.(c, 'concesionario'); else releaseCar(c); }
      } else c.yardAt = 0;
    }
    if ((frameNo & 127) === 5) for (const o of [...planes, ...helis]) if (o !== flying && o.leftAt && performance.now() - o.leftAt > 1200e3 && o.pos.distanceTo(player.pos) > 150) {
      const home = o.heli ? o.f.heliPark : o.hidro && o.f.parkH || o.f.park; o.leftAt = 0; // (1.98) abandonada más de 1 hora: vuelve sola a su hangar
      if (home && Math.hypot(o.pos.x - home.x, o.pos.z - home.z) > 20) { o.reset(); o.update(0, null); if (mundo.on && o.sharedMoved) { o.sharedMoved = false; mundo.push({ op: 'gone', vid: o.vid }); } }
    }
    for (const pl of planes) if (pl !== flying && (pl.engine || pl.pos.distanceToSquared(player.pos) < 2.25e6 || pl.mesh.position.distanceToSquared(pl.pos) > 0.25)) pl.update(0, null); // la hélice y la postura cuando está aparcada
    for (const h of helis) if (h !== flying && (h.rpm > 0 || h.pos.distanceToSquared(player.pos) < 2.25e6 || h.mesh.position.distanceToSquared(h.pos) > 0.25)) h.update(dt, null); // el rotor se para poco a poco
    llamada.update(dt, { player, driving, obstacles: world.obstacles });
    { const r = aeroDanos.update(dt, { crafts, cars, boats, driving, flying, player, toast, golpe: v => engine.golpe(v) }); if (r && r.o === flying) r.o.pendingCrash = r.why; } // (3.3.64) choques de coches y aparatos entre sí
    for (const c of cars) if (c !== driving && !c.police && !c.puppet) { // (3.2) puppet: lo mueve el juego de otro jugador
      c.update(dt, c.auto || null); // (1.93) el eléctrico que viene solo lo lleva su piloto automático
      // los coches que llegan a un callejón sin salida o al borde del mapa reaparecen lejos del jugador
      if (c.ai?.f?.deadEnd && c.pos.distanceTo(player.inCar ? player.inCar.pos : player.pos) > 180) aiSpawn(c); // (1.43) antes a 90 m: se veía desaparecer
    }
    // coche con avería grave: a los 10 s explota (sale el conductor despedido si sigue dentro)
    for (const c of cars) {
      if (c.burnt) { // calcinado: a los pocos segundos se lo llevan y vuelve nuevo a su sitio del pueblo
        c.burnT = (c.burnT || 0) + dt;
        if (c.burnT > 7 && c !== driving && c.shared) { const mine = c.owned; unshare(c, true, !mine); if (!mine && !c.home && !c.aiRespawn && !c.aiKind) { dropCar(c); continue; } } // destrozado para todos
        if (c.burnT > 7 && c !== driving && tow(c, 'boom')) continue;
        if (c.burnT > 7 && c !== driving && c.owned && !c.otherOwner && deposito.site) { const h = c.health; c.health = 35; deposito.add(c, 'siniestro'); c.health = h; c.owned = false; releaseCar(c); save(); continue; } // (3.2.56, Darío: «desaparecen los vehículos comprados y siniestrados») sin sitio en el garaje: al depósito, gratis; antes volvía nuevo a su sitio o se quedaba allí y lo perdías de vista
        if (c.burnT > 7 && c !== driving) { c.burnT = 0; c.warned = false; c.alarmDone = false; if (!c.owned) c.color = palette[Math.random() * palette.length | 0]; c.repair(); c.fuel = 1; c.speed = 0; if (c.home) c.place(...c.home); else if (c.aiRespawn) c.aiRespawn(); else if (c.aiKind) aiSpawn(c); }
        continue;
      }
      if (!c.wrecked) { c.wreckT = 0; setFire(c, 0); continue; }
      c.wreckT = (c.wreckT || 0) + dt;
      if (c === driving && c.wreckT > 0.2 && !c.warned) { c.warned = true; toast('🔥 ¡El motor está echando humo!', 'Sal del coche: en unos segundos arde y explota'); }
      if (c.wreckT > 5) { if (c === driving && !c.fireWarn) { c.fireWarn = true; toast('🔥 ¡Fuego!', '¡Sal ya, que explota!'); } setFire(c, Math.min(1, (c.wreckT - 5) / 4), dt); }
      if (c.wreckT >= 10) { setFire(c, 0); c.fireWarn = false; explode(c); }
    }
    for (const c of burning) if (!c.mesh.parent || !c.mesh.visible || !cars.includes(c)) setFire(c, 0);
    updateBlasts(dt);
    const focus = flying ? flying.pos : driving ? driving.pos : player.pos;
    // coches dañados abandonados: a los 5 minutos sin nadie al volante desaparecen y sale uno nuevo
    // (en su sitio si estaba aparcado, o en otra calle si era del tráfico), siempre lejos de la vista
    if ((frameNo & 15) === 0) for (const c of cars) {
      if (c === driving) c.usedAt = performance.now();
      if ((c.shared && c !== driving && !c.owned) || c.auto || c.puppet) { c.idleT = 0; continue; } // (1.82) dejado en la calle para todos: ahí sigue
      if (c.owned && c !== driving && casas.room()) { // tuyo y con garaje: a los 10 minutos tirado lejos, a tu garaje
        c.idleT = (c.idleT || 0) + dt * 16; if (c.idleT > 180 && c.pos.distanceTo(focus) > 150) tow(c, 'grua'); continue; // (1.48) a los 3 minutos, antes 10
      }
      if (c.owned && c !== driving) { // (1.99) tuyo, sin garaje y tirado fuera de los pueblos (carretera, monte) 20 min: al depósito
        if (police.inTown(c.pos.x, c.pos.z)) { c.idleT = 0; continue; }
        c.idleT = (c.idleT || 0) + dt * 16; if (c.idleT > DEPOSIT_AFTER && c.pos.distanceTo(focus) > 150) toDeposit(c, 'abandono'); continue;
      }
      // (1.99) uno que no es de nadie, que cogiste y dejaste tirado sin daños: a los 10 minutos vuelve a su sitio
      if (c !== driving && !c.owned && c.health >= 100 && c.usedAt && !c.forSale && !c.police && !c.racer && performance.now() - c.usedAt > 600e3 && c.pos.distanceTo(focus) > 120) {
        c.usedAt = 0; c.idleT = 0; c.alarmDone = false; c.fuel = 1; c.speed = 0; if (c.home) c.place(...c.home); else if (c.aiRespawn) c.aiRespawn(); else if (c.aiKind) aiSpawn(c); continue;
      }
      if (c === driving || c.police || c.forSale || c.racer || c.health >= 100) { c.idleT = 0; continue; }
      c.idleT = (c.idleT || 0) + dt * 16;
      if (c.idleT < 300 || c.pos.distanceTo(focus) < 70 || (c.home && Math.hypot(c.home[0] - focus.x, c.home[1] - focus.z) < 70)) continue;
      c.idleT = 0; c.alarmDone = false; if (!c.owned) c.color = palette[Math.random() * palette.length | 0];
      c.repair(); c.fuel = 1; c.speed = 0;
      if (c.home) c.place(...c.home); else if (c.aiRespawn) c.aiRespawn(); else if (c.aiKind) aiSpawn(c);
    }
    regionTraffic?.update(focus, driving); rodadas.update(dt, cars, focus); colabora?.update(dt);
    { const wc = rbodies.length ? [...cars, ...rbodies] : cars; for (const w of walkers) if (!w.puppet) w.update(dt, wc, player, focus); }
    npc.update(dt, { me: focus, driving, player, focus });

    // cámara en tercera persona con seguimiento suave
    // (1.50) suelo de la cámara: el tablero de un puente solo cuenta si el coche/persona va por él; si pasa por debajo,
    // la cámara se queda abajo con él (antes subía al tablero) y además no atraviesa el puente por encima
    function camGround(p, t) {
      const tn = terrain.tunnelAt?.(t.x, t.z, t.y + 0.5); // (3.3.16) dentro de un túnel: la cámara no sale de la bóveda
      if (tn) { const l = (p.x - t.x) * tn.nx + (p.z - t.z) * tn.nz + tn.lat, lc = Math.max(-tn.hw + 0.6, Math.min(tn.hw - 0.6, l)); p.x += (lc - l) * tn.nx; p.z += (lc - l) * tn.nz; p.y = Math.max(tn.y + 0.6, Math.min(p.y, tn.top - 1.2 - Math.max(0, Math.abs(lc) - 2.5) * 0.9)); return; }
      const gy = terrain.height(p.x, p.z, t.y + 1) + 0.6; if (p.y < gy) p.y = gy;
      const top = terrain.height(p.x, p.z);
      if (top > t.y + 2.5) p.y = Math.max(gy, Math.min(p.y, top - 1.6)); // hay un puente encima: la cámara por debajo del tablero
    }
    const rideM = rideR()?.mesh, cs0 = data.carScale || 1; // (3.2) de copiloto: la cámara como si condujeras
    const target = flying ? flying.pos : driving ? driving.pos : rideM ? rideM.position : drone.active ? drone.pos : player.pos;
    const rideAir = rideM && riding.m !== 'coche'; // (3.2.46) de copiloto en avioneta o helicóptero: la cámara más lejos, como al pilotar
    const dist = driving ? 3 + 5.5 * driving.s : rideAir ? (riding.m === 'avion' ? 13 : 12) : rideM ? 3 + 5.5 * cs0 : drone.active ? 3.2 : interiors.inside ? 2.6 : camState.dist, height = driving ? 0.6 + driving.s : rideAir ? 2.6 : rideM ? 0.6 + cs0 : drone.active ? 0.4 : 1.55 * world.personScale;
    if ((driving || rideM) && Math.abs(look.dx) < 0.5) { // la cámara vuelve detrás del coche
      const hd0 = driving ? driving.heading : new THREE.Euler().setFromQuaternion(rideM.quaternion, 'YXZ').y, sp0 = driving ? driving.speed : rideR().v;
      let d = (hd0 + Math.PI) - camState.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      camState.yaw += d * Math.min(1, dt * 2.5 * Math.min(1, Math.abs(sp0) / 3));
    }
    if (!flying) {
    const cp = Math.cos(camState.pitch);
    tmp.set(Math.sin(camState.yaw) * cp * dist, Math.sin(camState.pitch) * dist + height, Math.cos(camState.yaw) * cp * dist).add(target);
    if (drone.active) { // dron: a distancia fija y sin tirones; las paredes solo cuentan si va a la altura de las casas, y se acerca suave
      const hit = target.y - terrain.height(target.x, target.z) < 12 ? colliders.raycast(target.x, target.z, tmp.x, tmp.z) : 1;
      const want = hit < 1 ? Math.max(0.15, hit - 0.4 / dist) : 1; camState.dk = (camState.dk ?? 1) + (want - (camState.dk ?? 1)) * (1 - Math.exp(-dt * (want < camState.dk ? 10 : 3)));
      tmp.x = target.x + (tmp.x - target.x) * camState.dk; tmp.z = target.z + (tmp.z - target.z) * camState.dk;
      camGround(tmp, target);
      camera.position.copy(tmp);
    } else {
    camState.dk = 1;
    const hitT = rideAir && target.y - terrain.height(target.x, target.z) > 8 ? 1 : colliders.raycast(target.x, target.z, tmp.x, tmp.z); // (3.2.46) volando, las casas de abajo no acercan la cámara
    if (hitT < 1) { const k = Math.max(0.05, hitT - 0.4 / dist); tmp.x = target.x + (tmp.x - target.x) * k; tmp.z = target.z + (tmp.z - target.z) * k; }
    camGround(tmp, target);
    camera.position.lerp(tmp, hitT < 1 ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 12));
    }
    camera.lookAt(target.x, target.y + height, target.z);
    } else { // avioneta: detrás y por encima, a distancia fija; solo la dirección se suaviza (sin acercarse y alejarse)
      const fw = flying.forward(new THREE.Vector3()); fw.y *= 0.5; fw.normalize();
      const sf = camState.fw || (camState.fw = fw.clone()); sf.lerp(fw, 1 - Math.exp(-dt * 3)).normalize();
      tmp.copy(flying.pos).addScaledVector(sf, -15); tmp.y += 4.5;
      const gy2 = terrain.height(tmp.x, tmp.z) + 1.5; camState.fy = Math.max(gy2, tmp.y); tmp.y = camState.fy;
      camera.position.copy(tmp); camera.lookAt(flying.pos.x + sf.x * 20, flying.pos.y + 2 + sf.y * 20, flying.pos.z + sf.z * 20);
    }
    if (!flying) camState.fw = null;
    if (!player.inCar && !trip.hidden && !tren?.riding && !riding) player.mesh.visible = !fp || drone.active; // desde el dron te ves a ti mismo
    camera.up.set(0, 1, 0);
    if (fp) {
      const veh = flying || driving || (rideM ? { mesh: rideM, copi: true } : null); // (3.2.46) de copiloto: en el asiento de al lado
      if (veh) {
        const m = veh.mesh, u = m.userData; if ((driving || veh.copi && riding.m === 'coche') && !u.cabin) makeCabin(m);
        const vsp = Math.abs(driving ? driving.speed : rideR()?.v || 0);
        if (u.wheelMesh) u.wheelMesh.rotation.z = -(driving?.steer || 0) * 3; if (u.needle0) u.needle0.rotation.z = 2.2 - Math.min(4.4, vsp * 3.6 / 180 * 4.4);
        if (u.needle1) { const sp0 = driving?.spec, top = sp0 ? (driving.gear === 1 ? sp0.g1[1] : driving.gear === 2 ? sp0.g2[1] : sp0.g3[1]) : 30; // (3.2.49) cuentarrevoluciones según la marcha
          camState.rpm = (camState.rpm ?? 0.12) + ((0.12 + 0.8 * Math.min(1, vsp / top) + (driving && input.axes?.().y > 0 ? 0.05 : 0)) - (camState.rpm ?? 0.12)) * Math.min(1, dt * 6); u.needle1.rotation.z = 2.2 - camState.rpm * 4.4 * 6.5 / 7; }
        if (flying && u.prop) { u.prop.visible = false; u.disc.visible = false; } // (1.41) desde la cabina la hélice girando no se ve
        m.updateMatrixWorld(true); const sp = u.seat || [0, 1.4, 0];
        // (3.2.49) la cabeza se mueve con el coche: se inclina hacia fuera en las curvas, va hacia atrás al acelerar y hacia
        // delante al frenar, y vibra un poco con la velocidad y en los baches
        let hx = 0, hy = 0, hz = 0;
        if (driving && !driving.boat) { const H = camState.head ||= { h: driving.heading, v: driving.speed, lat: 0, lon: 0 };
          let dh = driving.heading - H.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); const yr = dh / Math.max(dt, 1e-3), ac = (driving.speed - H.v) / Math.max(dt, 1e-3); H.h = driving.heading; H.v = driving.speed;
          const kk = Math.min(1, dt * 5); H.lat += (THREE.MathUtils.clamp(yr * driving.speed * 0.006, -0.06, 0.06) - H.lat) * kk; H.lon += (THREE.MathUtils.clamp(-ac * 0.006, -0.05, 0.05) - H.lon) * kk;
          hx = H.lat; hz = H.lon; hy = Math.sin(performance.now() * 0.045) * 0.0025 * Math.min(1, vsp / 25); } else camState.head = null;
        camera.position.set((veh.copi ? -(Math.abs(sp[0]) || 0.35) : sp[0]) + hx, sp[1] + hy, sp[2] + hz); m.localToWorld(camera.position);
        const cp2 = Math.cos(fpLook.pitch); tmp.set(Math.sin(fpLook.yaw) * cp2, Math.sin(fpLook.pitch), Math.cos(fpLook.yaw) * cp2).transformDirection(m.matrixWorld);
        camera.up.set(0, 1, 0).transformDirection(m.matrixWorld);
        camera.lookAt(camera.position.x + tmp.x, camera.position.y + tmp.y, camera.position.z + tmp.z);
        if (u.mirror && !lite && !isMobile && (frameNo & 1)) mirrorRender(m, u.mirror); // (3.2.49) el retrovisor refleja lo de detrás
      } else {
        const cp2 = Math.cos(camState.pitch), eye = (player.mesh.userData.eye || 1.75) * player.scale;
        tmp.set(-Math.sin(camState.yaw) * cp2, -Math.sin(camState.pitch), -Math.cos(camState.yaw) * cp2);
        camera.position.set(player.pos.x + tmp.x * 0.12, player.pos.y + eye, player.pos.z + tmp.z * 0.12);
        camera.lookAt(camera.position.x + tmp.x, camera.position.y + tmp.y, camera.position.z + tmp.z);
      }
    }
    { // (3.3.87, Darío) el interior del coche solo se ve desde dentro: al pasar a la vista de fuera los asientos y el volante
      // (que se pinta siempre por encima) asomaban por la carrocería. Se esconde en cuanto no estás en primera persona en ese coche
      const vm = fp ? (flying || driving)?.mesh || rideM : null, cn = vm?.userData?.cabin?.isObject3D ? vm.userData.cabin : null;
      if (cabOn && cabOn !== cn) cabOn.visible = false; if (cn) cn.visible = true; cabOn = cn;
    }
    const droneCam = drone.active && (photo.active || photo.view || fp);
    drone.mesh.visible = !!((drone.active && !droneCam) || drone.parked);
    if (drone.active && fp && !photo.view) { // vista 👁 con el dron: su cámara, debajo, mirando al frente y hacia abajo
      tmp.set(-Math.sin(camState.yaw) * Math.cos(camState.pitch), -Math.sin(camState.pitch), -Math.cos(camState.yaw) * Math.cos(camState.pitch));
      camera.position.set(drone.pos.x, drone.pos.y - 0.2, drone.pos.z); camera.up.set(0, 1, 0);
      camera.lookAt(camera.position.x + tmp.x, camera.position.y + tmp.y, camera.position.z + tmp.z);
    }
    if (photo.view) { photo.applyCamera(camera, player, camState, tmp, drone.active ? drone : null); photo.dark = dayNight.n; camera.updateMatrixWorld(); photo.drawMarks(camera, animalTargets()); } else if (photo.nv) photo.drawMarks(camera, []);
    if (photo.active) camera.layers.disable(MARK_LAYER); else camera.layers.enable(MARK_LAYER);
    { // (1.41) vibración al chocar o con una explosión cerca: el móvil (Android) y el mando, si la tienen
      const hp = driving && !driving.burnt ? driving.health : null, hit = hp !== null && vib.car === driving ? vib.hp - hp : 0;
      if (hit > 0.8) rumble(Math.min(1, 0.25 + hit / 25), Math.min(400, 60 + hit * 12));
      if (shake > vib.shake + 0.15) rumble(Math.min(1, shake), 120 + shake * 300);
      vib.car = driving; vib.hp = hp; vib.shake = shake;
    }
    if (shake > 0.01 && !photo.view) { camera.position.x += (Math.random() - 0.5) * shake * 0.6; camera.position.y += (Math.random() - 0.5) * shake * 0.6; shake *= Math.exp(-dt * 4); }
    if (ropa.open && (ropa.shop && !interiors.inside || player.inCar || driving || flying)) ropa.close();
    const fc = window.__game?.freeCam; if (fc) { camera.position.set(...fc.pos); camera.lookAt(...fc.look); }
    else if (ropa.open && !player.inCar && !driving && !flying) { /* (3.2.51) el editor: la cámara delante de ti, tú a la izquierda del panel */
      const h = player.heading, sc = player.scale, d = 2.6 * sc, sx = Math.cos(h), sz = -Math.sin(h);
      camera.position.set(player.pos.x + Math.sin(h) * d - sx * 0.55 * sc, player.pos.y + 1.25 * sc, player.pos.z + Math.cos(h) * d - sz * 0.55 * sc);
      camera.lookAt(player.pos.x - sx * 0.55 * sc, player.pos.y + 0.95 * sc, player.pos.z - sz * 0.55 * sc); }
    sky.position.copy(camera.position); // el cielo va con la cámara (el mapa mide 20 km)

    trees.update(target, dayNight.far); trees.rocks?.userData.update?.(target, dayNight.far); trees.setos?.userData.update?.(target, dayNight.far); // (1.91) solo las zonas cercanas
    if (outer) {
      // (3.3.37, Darío: al salir de un local no había edificios) dentro de un bar o tienda el cuarto está en otro sitio del
      // mapa (junto a Valde): lo de fuera se sigue cargando alrededor de la puerta, no del cuarto, y no se tira al entrar
      const dr0 = interiors.inside?.door, focus = dr0 ? (focusV.set(dr0[0], 0, dr0[1]), focusV) : target;
      outer.update(focus, dayNight.far); senales?.update(focus);
      if ((frameNo & 15) === 0) { const b = !dr0 && outer.busyNear(focus); if (b !== cargaZ.on) { cargaZ.on = b; cargaZ.el.classList.toggle('on', b); } } // (3.3.37) aviso mientras faltan edificios cerca comercios?.update(focus); locales.tick(focus);
      // borde del mundo: 10 km desde el pueblo
      // (3.3) el mapa acaba en la caja y en la raya con Portugal: se vuelve al último sitio bueno
      const mover = driving || player, p = mover.pos;
      if (!flying && !interiors.inside && !interiors.moving && !interiors.inRoom(p.x, p.z)) { // (3.3.37) los cuartos de dentro están junto a Valde: en la versión ligera pueden caer fuera del círculo
        if (outer.inside(p.x, p.z, 60)) { (edgeOk.m === mover ? edgeOk : Object.assign(edgeOk, { m: mover })).x = p.x; edgeOk.z = p.z; }
        else {
          if (edgeOk.m === mover) { p.x = edgeOk.x; p.z = edgeOk.z; } else { const k = Math.hypot(p.x, p.z) || 1; p.x -= p.x / k * 3; p.z -= p.z / k * 3; }
          if (driving) driving.speed *= -0.3;
          if ((frameNo & 63) === 0) toast('Fin del mapa', outer.reducido && outer.inside(p.x, p.z, 0, true) ? `Versión ligera: se puede ir hasta ${outer.reducido.R / 1000} km del pueblo de salida. Para ir más lejos: Pausa → «Empezar en otro pueblo»` : outer.inside(p.x, p.z, -400) ? 'Aquí empieza Portugal: el mapa acaba en la raya' : 'Hasta aquí llega el mapa');
        }
      }
      // en el agua el coche se hunde y frena
      if (driving && !driving.boat && (frameNo & 3) === 0) { const wy = outer.waterAt(p.x, p.z); if (wy != null && p.y < wy + 0.3) { driving.speed *= 0.7; if (Math.abs(driving.speed) < 0.5 && (frameNo & 127) === 0) toast('¡Al agua!', 'Los coches no flotan: sal marcha atrás'); } }
      if ((frameNo & 31) === 0) { // el pueblo más cercano; fuera del casco, con la distancia
        // dentro de un bar o tienda el cuarto está en otro sitio del mapa: cuenta el pueblo de la puerta
        // (3.3.59, Darío) también en el instante de salir (la puerta ya te ha soltado pero sigues en el cuarto): antes salía «Villar de Farfón»
        const dr = roomDoor(target.x, target.z), tx = dr ? dr[0] : target.x, tz = dr ? dr[1] : target.z;
        const v = region?.villageAt(tx, tz, Infinity), d = v ? Math.hypot(v.c[0] - tx, v.c[1] - tz) : 0;
        const nm = !v ? (outer.placeName(tx, tz) || data.title) : d < 650 ? v.name : `${v.name} · ${(d / 1000).toFixed(1).replace('.', ',')} km`;
        if (placeEl.textContent !== nm) placeEl.textContent = nm;
        // (3.3.39, Darío) registro de actividad: dónde empieza y los pueblos por los que va pasando
        actPlace = v ? (d < 650 ? v.name : 'cerca de ' + v.name) : (outer.placeName(tx, tz) || '');
        if (actVill === undefined) { actVill = v && d < 650 ? v.name : null; actLog('entra', actPlace); }
        else if (v && d < 650 && v.name !== actVill && !trip?.lock) {
          actVill = v.name; const how = flying ? (flying.heli ? 'en helicóptero' : 'en avioneta') : driving ? (driving.boat ? 'en lancha' : `en ${driving.spec?.name === 'Moto' ? 'moto' : (driving.spec?.name || 'coche').toLowerCase()}`) : riding ? 'de copiloto' : 'a pie';
          actLog('llega', `${v.name}|${how}`);
        }
      }
      // (3.3.39) despegues (una vez por subida)
      if (flying && !flying.onGround && !flying.actUp) { flying.actUp = true; actLog('vuelo', flying.heli ? 'helicóptero' : flying.hidro ? 'el hidroavión de bomberos' : 'avioneta'); }
      // (3.3.39) accidentes: un golpe fuerte con el coche en el que vas
      if (driving && !driving.boat) { const hp = driving.health ?? 100; if (crashCar === driving && crashHp - hp >= 15 && !driving.burnt) actLog('choque', driving.spec?.kind === 'police' || driving.kind === 'police' ? 'un coche de la Guardia Civil' : 'su ' + (driving.spec?.name || 'coche').toLowerCase()); crashCar = driving; crashHp = hp; } else crashCar = null;
    }
    dayNight.cloud = weather.cur.cloud; dayNight.update(dt, target);
    weather.inside = !!interiors.inside;
    indoorLight.intensity = interiors.inside ? 1.4 : 0;
    weather.update(dt, interiors.inside ? new THREE.Vector3(0, -999, 0) : camera.position, dayNight, sun, hemi, sky);
    updateReflejos(dt, { night: dayNight.n, cloud: weather.cur.cloud, wet: weather.U.wet.value, inside: !!interiors.inside });
    world.grip = weather.grip; world.snow = Math.max(weather.U.snow.value, weather.ice * 0.85); world.aqua = weather.aqua; // la nieve cuajada y el hielo hacen patinar
    weather.splash(dt, cars, camera.position); if (molinos) molinos.wind = weather.wind.speed;
    for (const c of cars) if (c === driving || (c.ai && c.pos.distanceToSquared(target) < 3600)) c.wipers(dt, weather.raining);
    animals.update(dt, target, cars, dayNight);
    { const m = !driving && !flying ? onMirador(player.pos) : null; wildlife.hidden = !!m;
      const near = MIRADORES.find(q => q.base && Math.hypot(player.pos.x - q.x, player.pos.z - q.z) < 18);
      if (near && miradorHint !== near) { miradorHint = near; toast('🔭 ' + near.name, 'Sube por la escalera: desde arriba los animales no te ven y se acercan más'); } else if (!near) miradorHint = null; }
    wildlife.update(dt, target, dayNight.hour, cars, dayNight.n); album.update(dt); fly.update(dt, flying?.heli ? null : flying, race.active || jobs.active || fumiga.active || bombero.active); fumiga.update(dt, flying?.heli ? null : flying, race.active || jobs.active || fly.active || bombero.active, drone); bombero.update(dt, flying, race.active || jobs.active || fly.active || fumiga.active);
    campos.update(dt, target, 0.25 + Math.min(1.2, (+weather.wind?.speed || 3) / 8)); // se mueven más con más viento
    // faros encendidos de 19:00 a 8:00; alumbran más cuanto más oscuro está
    const nf = dayNight.lightsOn, beamK = nf * (0.25 + 0.75 * Math.min(1, dayNight.dark * 1.4));
    for (const c of cars) c.setLights(c.ai || c.puppet || c === driving ? nf : 0, c === driving ? input.brake || (input.axes().y < 0 && driving.speed > 0.5) : (c.ai || c.puppet) && c.speed < 1);
    alarms.update(dt, _lis);
    headlight.intensity = driving ? 700 * beamK : 0; nearBeam.intensity = driving ? 160 * beamK : 0;
    missions.update(dt, target);
    race.update(dt, driving, target);
    jobs.update(dt, target, driving, flying); jobs.tick(dt);
    police.update(dt, target, driving, center, !!interiors.inside);
    speedTraps.update(dt, target, driving);
    const depHint = deposito.update(dt, player, driving); const shopHint0 = shops.update(dt, driving, player) || depHint || casas.update(dt, driving, player) || taller.update(dt, driving) || retos.update(dt, driving, player); const aire = drone.active || !!flying; /* (3.3.95, Darío) volando dron, avioneta o helicóptero no sale nada de lo del suelo */ granja.droneOn = aire; const farmHint = granja.update(dt, driving, player), shopHint = aire ? '' : shopHint0 || (!driving && nearPlane() ? '' : farmHint); /* (3.3.97) junto a la avioneta manda «subir», no el precio de la parcela */ /* (3.3.47) siempre: el tractor con GPS y los árboles que caen */
    plaza.update(dt, dayNight, target, toast);
    locales.update(dt, driving || flying, player, dayNight, input); hogar.update(dt, player, dayNight);
    { const f = needs.update(dt, { running: !driving && !flying && !!input.run }); player.tired = needs.tired;
      if (f === 'faint' && (driving || flying)) needs.life = 5; // al volante no te desmayas: aguantas con lo justo
      else if (f === 'faint') { actLog('desmayo'); fade.classList.add('on'); interiors.inside = null; const [x, z] = data.plaza?.start || data.spawn, fee = Math.min(missions.money, 50); missions.money -= fee;
        setTimeout(() => { player.pos.set(x, terrain.height(x, z), z); fade.classList.remove('on'); toast('🚑 Te has desmayado', `Sin comer ni descansar no se aguanta. Te han llevado al centro de salud${fee ? ` (traslado: ${fee} €)` : ''}. Come algo y descansa`); sound('fail'); save(); }, 900); } }
    // puertas del bar y de la iglesia
    const door = doorReq || interiors.update(dt, player, driving, input, flying); doorReq = null;
    if (door) {
      fade.classList.add('on');
      setTimeout(() => {
        if (door.lost) { const [x, z] = data.plaza?.start || data.spawn; player.pos.set(x, terrain.height(x, z), z); toast('🚪 Fuera', 'Te hemos sacado a la calle'); }
        else if (door.enter && (driving || flying)) { interiors.inside = null; } // (1.96) se subió a algo justo al cruzar la puerta
        else if (door.enter) { const r = door.enter; locales.enter(r); hogar.enter(r); if (r.own) setTimeout(() => { if (interiors.inside === r) locales.menu(r); }, 400); /* (3.3.45, Darío) al entrar en tu negocio */ player.pos.set(r.spawn[0], 0, r.spawn[1] - 2); player.heading = Math.PI; toast(`${r.icon} ${r.name}`, 'Sal por la puerta del fondo (círculo blanco)'); }
        else if (!driving && !flying) { const r = door.exit, [x, z, a] = r.door; player.pos.set(x + Math.sin(a) * 1.6, 0, z + Math.cos(a) * 1.6); player.pos.y = terrain.height(player.pos.x, player.pos.z); player.heading = a; }
        camState.yaw = player.heading + Math.PI; camera.position.set(player.pos.x - Math.sin(player.heading) * 3, player.pos.y + 2, player.pos.z - Math.cos(player.heading) * 3);
        minimapEl.style.visibility = 'visible'; // (3.2.57, Darío) dentro también: con él se abre la pausa en el móvil (el mapa te pone en la puerta)
        setTimeout(() => fade.classList.remove('on'), 150);
      }, 360);
    }
    else if (!interiors.inside && minimapEl.style.visibility === 'hidden') minimapEl.style.visibility = 'visible'; // (1.96) estado de dentro olvidado
    // campanadas a las horas en punto: tantas como la hora (de 1 a 12)
    const hNow = Math.floor(dayNight.hour);
    if (hNow !== lastHour) { lastHour = hNow; if (bellTower && engine.ctx) toll = { n: hNow % 12 || 12, k: 0, t: 0 }; }
    if (toll && bellTower) {
      toll.t -= dt;
      if (toll.t <= 0 && toll.k < toll.n) { const d = Math.hypot(target.x - bellTower.x, target.z - bellTower.z); if (d < 700) engine.bell(196, (interiors.inside ? 0.12 : 0.4) / (1 + (d / 90) ** 2)); toll.k++; toll.t = 3.2; }
      if (toll.k >= toll.n) toll = null;
    }
    camera.getWorldDirection(_lisDir); { const l = Math.hypot(_lisDir.x, _lisDir.z) || 1; _lis.x = camera.position.x; _lis.y = camera.position.y; _lis.z = camera.position.z; _lis.fx = _lisDir.x / l; _lis.fz = _lisDir.z / l; }
    online.update(dt, meState());
    mundo.update(dt, flying?.vid ? { vid: flying.vid, obj: flying } : driving?.shared ? { vid: driving.shared, obj: driving } : null);
    if (missions.money !== rankMoney) { ranking.earn(missions.money - rankMoney); rankMoney = missions.money; } ranking.update();
    ambient.update(dt, { lis: _lis, animals, cabin: driving || flying ? 1 : 0, day: 1 - dayNight.n, night: dayNight.n, rain: interiors.inside ? 0 : weather.cur.rain, wind: interiors.inside ? 0 : Math.max(weather.cur.snow, weather.cur.fog * 0.5, Math.min(1, Math.max(0, weather.wind.speed - 4) / 14)), siren: police.siren, music: plaza.musicLevel, inside: !!interiors.inside , hour: dayNight.hour, open: !!outer && Math.hypot(target.x - (data.plaza?.start || data.spawn)[0], target.z - (data.plaza?.start || data.spawn)[1]) > 500 && !(region?.villageAt(target.x, target.z, 450)), edge: Math.hypot(target.x - (data.plaza?.start || data.spawn)[0], target.z - (data.plaza?.start || data.spawn)[1]) > 250 });
    if (rail) { // el AVE: sale cada dos horas en cada sentido
      rail.update(dt, dayNight.hour, target, dayNight.n, cars, driving); tren?.update(dt); if (tren?.riding) tren.camera(camera, camState, terrain, fp, (player.mesh.userData.eye || 1.75) * player.scale); /* (3.1.9) ya con el tren en su sitio de este fotograma */ trainSound.update(rail, driving || flying || tren?.riding ? 1 : 0);
      railHitCd -= dt;
      for (const c of cars) if (c.trainHit > 0) c.trainHit -= dt;
      for (const { car: c, h, side } of rail.carHits) { // coche vacío arrollado: sale despedido a un lado y queda destrozado
        const px = c.pos.x + Math.cos(h) * side * 7, pz = c.pos.z - Math.sin(h) * side * 7;
        c.health = 0; c.speed = 0; c.pos.x = px; c.pos.z = pz; c.pos.y = terrain.height(px, pz, c.pos.y + 1); c.heading += (Math.random() - 0.5) * 2.5;
        const dd = Math.hypot(px - target.x, pz - target.z);
        if (dd < 120) { engine.boom?.(dd * 2); shake = Math.max(shake, Math.max(0, 0.6 - dd / 150)); if (dd < 60) toast('🚄 ¡El tren se ha llevado un coche!', 'Un coche se había quedado en la vía'); }
      }
      if (rail.hit && !flying && railHitCd <= 0) {
        railHitCd = 3; // un solo golpe: luego ya vas por los aires
        const h = rail.hit, side = Math.sign((target.x - h.x) * Math.cos(h.h) - (target.z - h.z) * Math.sin(h.h)) || 1;
        const px = h.x + Math.cos(h.h) * side * 6, pz = h.z - Math.sin(h.h) * side * 6;
        if (driving) { const c = driving; c.health = 0; c.speed = 0; c.pos.x = px; c.pos.z = pz; c.pos.y = terrain.height(px, pz, c.pos.y + 1); toast('🚄 ¡Te ha arrollado el tren!', 'El AVE no frena: cruza la vía por los pasos'); }
        else { const dx = Math.sin(h.h), dz = Math.cos(h.h), sx = Math.cos(h.h) * side, sz = -Math.sin(h.h) * side; player.pos.x += sx * 1.2; player.pos.z += sz * 1.2; player.launch(dx, dz, sx, sz); toast('🚄 ¡Te ha arrollado el tren!', 'No andes por la vía del AVE'); }
        shake = Math.max(shake, 1); sound('fail');
      }
    }
    // (3.2.40) el dinero se guarda al momento (1 s) cuando cambia: si el móvil cierra el juego no se pierde lo último que se ganó
    if (missions.money !== moneySaved) { moneySaved = missions.money; saveT = Math.min(saveT, 1); }
    if ((saveT -= dt) <= 0) { saveT = 10; save(); }
    // campanas: repican al pasar junto a la iglesia (como mucho una vez cada minuto y medio)
    if (bellTower) {
      const bd = Math.hypot(target.x - bellTower.x, target.z - bellTower.z);
      bellTimer -= dt;
      if (bd < 32 && bellTimer <= 0 && !bellRing && engine.ctx) { bellRing = { t: 0, next: 0, k: 0 }; bellTimer = 90; }
      if (bellRing) {
        bellRing.t += dt;
        // toque a misa: una sola campana que voltea y da un golpe en cada vaivén (sin melodía)
        if (bellRing.t >= bellRing.next && bellRing.k < 8) {
          const vol = (bellRing.k % 2 ? 0.3 : 0.38) / (1 + bd / 25);
          engine.bell(233, vol);
          bellRing.k++; bellRing.next += 1.25 + Math.random() * 0.1;
        }
        bellTower.bells.forEach((b, i) => { b.rotation.x = Math.sin(bellRing.t * 3.7 + i * 1.3) * 0.9 * Math.min(1, (11 - bellRing.t) / 2); });
        if (bellRing.t > 11) { bellRing = null; bellTower.bells.forEach(b => (b.rotation.x = 0)); }
      }
    }
    // la sombra sigue al jugador
    placeSun(sun, target, dayNight.light, camera); // (3.3.78) adelantada hacia donde miras y sin temblar al moverte

    planeSound.update(!!flying && !flying.heli, flying ? flying.throttle : 0, flying ? Math.abs(flying.speed) : 0);
    { const h = flying?.heli ? flying : helis.find(x => x.rpm > 0.02 && x.pos.distanceToSquared(player.pos) < 4e4); heliSound.update(!!h?.engine, h ? h.rpm * (h === flying ? 1 : 0.6) : 0, h ? h.throttle : 0, h ? Math.abs(h.speed) : 0); }
    if (flying) engine.update(false, 0, 0, 1);
    else engine.update(!!driving, driving ? driving.speed : 0, driving ? input.axes().y : 0, driving ? driving.gear : 1, !!driving?.spec?.ev);
    // (1.47) varias ofertas a la vez (fumigar o prueba de vuelo): la que rechazas deja paso a la siguiente
    const offers = (aire ? [bombero.offer, fumiga.offer, fly.offer] /* (3.3.95) en el aire solo los encargos de vuelo */ : [race.offer, deposito.offer, jobs.offer, bombero.offer, fumiga.offer, fly.offer, missions.offer, shops.offer, ...casas.offers, ...locales.offers, ...hogar.offers, taller.offer, ...granja.offers, granja.offer]).filter(Boolean);
    for (const id of offerUI.no) if (!offers.some(o => o.id === id)) offerUI.no.delete(id);
    if (offerUI.declined && offerUI.id) offerUI.no.add(offerUI.id);
    const offer = offers.find(o => !offerUI.no.has(o.id)) || null;
    if ((offer?.id || null) !== offerUI.id) { offerUI.id = offer?.id || null; offerUI.declined = false; }
    curOffer = offer && !offerUI.declined && !riding ? offer : null;
    const oTxt = curOffer ? curOffer.text : '';
    if (offerUI.txt !== oTxt) { offerUI.txt = oTxt; offerEl.classList.toggle('on', !!curOffer); offerEl.querySelector('span').textContent = oTxt; }
    if (waypoint && (frameNo & 15) === 0) {
      const w = waypoint, rt = w.route;
      if (Math.hypot(w.at[0] - target.x, w.at[1] - target.z) < 25) { waypoint = null; bigmap.way = null; toast('📍 Has llegado', 'Destino alcanzado'); sound('ok'); }
      else if (rt) { let cut = 0; for (let i = 0; i < Math.min(rt.length, 30); i++) if (Math.hypot(rt[i][0] - target.x, rt[i][1] - target.z) < 30) cut = i; if (cut) rt.splice(0, cut); }
      if (waypoint && !flying) rerouteIfOff(waypoint, 'route', region, target.x, target.z, w.at, toast);
    }
    // flecha guía y pilar del destino
    {
      const g = race.target ? [race.target, null, 0x3aa0e2] : jobs.target && jobs.active ? [jobs.target, jobs.route, 0x47d16c] : missions.state === 'deliver' && missions.target ? [missions.target, null, 0x47d16c] : fly.target ? [fly.target, null, 0xf5c542] : fumiga.target ? [fumiga.target, null, 0xf5c542] : bombero.target ? [[bombero.target.x, bombero.target.z], null, bombero.target === bombero.water ? 0x3aa0e2 : 0xff5a2a] : waypoint ? [waypoint.at, waypoint.route, 0xd64fd8] : null;
      const gOn = !!g && !photo.active && !interiors.inside;
      if (guide.hidden === gOn) guide.hidden = !gOn;
      if (gOn) {
        const [ax, az] = guideAim(flying ? null : g[1], g[0], target.x, target.z);
        // flecha en lo alto de la pantalla, girada según hacia dónde mira la cámara
        camera.getWorldDirection(_gDir); const fl = Math.hypot(_gDir.x, _gDir.z) || 1, fx = _gDir.x / fl, fz = _gDir.z / fl, dx = ax - target.x, dz = az - target.z;
        const ang = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz), col = '#' + g[2].toString(16).padStart(6, '0');
        guide.style.transform = `translateX(-50%) rotate(${ang.toFixed(3)}rad)`;
        if (guide.dataset.c !== col) { guide.dataset.c = col; guide.style.color = col; }
      }
      wayPillar.visible = !!waypoint && !photo.active;
      if (waypoint && (wayPillar.userData.at !== waypoint.at)) { wayPillar.userData.at = waypoint.at; wayPillar.position.set(waypoint.at[0], terrain.height(waypoint.at[0], waypoint.at[1]), waypoint.at[1]); }
    }
    const hd = flying ? flying.heading : driving ? driving.heading : player.heading;
    // (2.1, Darío) bajo el minimapa: distancia y tiempo hasta el destino (por la ruta, o en línea recta volando)
    if ((frameNo & 15) === 3) {
      const t = mapState?.target, el = wpInfo;
      if (!t || interiors.inside) { if (el.style.display !== 'none') el.style.display = 'none'; }
      else {
        let d = 0; const R = !flying && mapState.route && mapState.route.length > 1 ? mapState.route : null;
        if (R) { let bi = 0, bd = Infinity; R.forEach((q, i) => { const k = Math.hypot(q[0] - target.x, q[1] - target.z); if (k < bd) { bd = k; bi = i; } }); d = bd; for (let i = bi; i < R.length - 1; i++) d += Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]); const e = R.at(-1); d += Math.hypot(t[0] - e[0], t[1] - e[1]); }
        else d = Math.hypot(t[0] - target.x, t[1] - target.z);
        const v0 = flying ? (flying.heli ? 30 : 45) : driving ? (driving.boat ? 10 : 15) : 1.8, sp = Math.max(v0, Math.abs((flying || driving)?.speed || 0)), sec = d / sp;
        const dt_ = d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`, tt = sec < 60 ? `${Math.max(1, Math.round(sec))} s` : sec < 3600 ? `${Math.round(sec / 60)} min` : `${Math.floor(sec / 3600)} h ${Math.round(sec % 3600 / 60)} min`;
        const txt = `📍 ${dt_} · ${tt}`; if (el.textContent !== txt) el.textContent = txt; if (el.style.display !== 'block') el.style.display = 'block';
        const c = mapState.targetColor || '#f5c542'; if (el.dataset.c !== c) { el.dataset.c = c; el.style.borderColor = c; }
      }
    }
    const airLine = () => { const t = race.target || jobs.target || missions.target || fly.target || fumiga.target || (bombero.target && [bombero.target.x, bombero.target.z]) || waypoint?.at; return t ? [t] : null; };
    const inDoor = roomDoor(target.x, target.z); // (3.1.3) dentro de un bar o tienda, el mapa te pone en su puerta (el cuarto está en otro sitio del mapa)
    if ((frameNo++ & 1) === 0) minimap.draw(inDoor ? inDoor[0] : target.x, inDoor ? inDoor[1] : target.z, hd, flying ? flying.heading + Math.PI : driving ? driving.heading + Math.PI : camState.yaw, cars, driving, mapState = { areas: granja.areas, px: inDoor ? inDoor[0] : target.x, pz: inDoor ? inDoor[1] : target.z, heading: hd, walkers, others: online.dots, flags: [...race.starts, ...jobs.flags, ...shops.flags, ...deposito.flags, ...casas.flags, ...locales.flags, ...taller.flags, ...retos.flags, ...granja.flags, ...interiors.flags, ...planes.filter(pl => !pl.hidro).map(pl => [pl.f.park.x, pl.f.park.z, 'air', '✈️ Aeródromo' + (pl.f.name ? ' de ' + pl.f.name : '') + ': avioneta y helicóptero']), ...boats.map(b => [b.home[0], b.home[1], 'lancha', '🚤 Lancha']), ...MIRADORES.map(m => [m.x, m.z, 'mirador', '🔭 ' + m.name]), ...llamada.flags], target: race.target || jobs.target || missions.target || fly.target || fumiga.target || (bombero.target && [bombero.target.x, bombero.target.z]) || waypoint?.at, route: flying ? airLine() : race.route || jobs.route || granja.route || waypoint?.route || llamada.route /* (1.98) volando, línea recta al destino */, targetColor: race.target ? '#3aa0e2' : bombero.active && !fly.target && !fumiga.target ? bombero.targetColor : jobs.active || missions.state === 'deliver' ? '#47d16c' : !missions.target && waypoint ? '#d64fd8' : '#f5c542' });
    if (!photo.view) camera.fov += ((caza.fov ?? (fp ? 72 : 60) + (driving && !fp ? Math.min(15, Math.abs(driving.speed) * 0.5) : 0)) - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
    if (driving) { const g = driving.spec?.ev ? '⚡' : String(driving.gear); if (gearBtn.dataset.g !== g) { gearBtn.dataset.g = g; gearBtn.textContent = g; } }
    if (evBtn) { const off = !(!driving && !flying && llamada.has()); if (evBtn.classList.contains('off') !== off) evBtn.classList.toggle('off', off); }
    const modeTxt = flying?.heli ? `🚁 ${Math.round(flying.altitude)} m · rotor ${Math.round(flying.rpm * 100)} %${flying.health < 99.5 ? ` · daños ${Math.round(100 - flying.health)} %${(z => z ? ` (${z.name.replace(/^(el|la) /, '')})` : '')(peorZona(flying))}` : ''}` : flying ? `✈ ${Math.round(flying.altitude)} m · gas ${Math.round(flying.throttle * 100)} %${flying.health < 99.5 ? ` · daños ${Math.round(100 - flying.health)} %${(z => z ? ` (${z.name.replace(/^(el|la) /, '')})` : '')(peorZona(flying))}` : ''}` : driving?.boat ? `🚤 Lancha · ${driving.gear}ª` : driving ? `${driving.spec?.ev ? '⚡' : driving.gear + 'ª'} · ${driving.wrecked ? 'averiado' : `daños ${Math.round(100 - driving.health)} %`} <span id="fuel"><i style="width:${Math.round(driving.fuel * 100)}%"></i></span>` : interiors.inside ? interiors.inside.name : drone.active ? `🛸 Dron · batería ${drone.batPct} %` : drone.parked ? `A pie · 🛸 ${drone.homing ? 'volviendo' : 'en espera'} ${drone.batPct} %` : 'A pie';
    if (hud.mode.innerHTML !== modeTxt) hud.mode.innerHTML = modeTxt;
    if ((frameNo & 15) === 0) { const w = weather.label; if (wxEl.textContent !== w) wxEl.textContent = w; }
    if ((frameNo & 15) === 0) clockEl.textContent = (dayNight.n > 0.5 ? '🌙 ' : '') + dayNight.clock;
    hud.speed.textContent = flying ? `${Math.round(Math.abs(flying.speed) * 3.6)} km/h` : driving ? `${Math.round(Math.abs(driving.speed) * 3.6)} km/h` : '';
    // (3.2.41) calle o carretera por la que vas y su velocidad máxima
    if (vias) { const car = driving && !driving.boat ? driving : null, kmh = car ? Math.abs(car.speed) * 3.6 : 0;
      vias.update(flying || (riding && riding.m !== 'coche') || interiors.inside || drone.active || (driving && !car) ? null : car ? { x: car.pos.x, z: car.pos.z, heading: car.heading, kmh, car: true } : { x: target.x, z: target.z, car: !!riding }, dt);
      guia?.update(car && !interiors.inside && !flying ? { x: car.pos.x, z: car.pos.z, heading: car.heading + (car.speed < -0.5 ? Math.PI : 0) } : null, mapState?.route, dt); } // (3.3) próximo cruce de la ruta
    const rideNear = !driving && !flying && !riding && (frameNo & 7) === 0 ? (rideCache = online.rideOffer(player.pos, rideGround)) : !driving && !flying && !riding ? rideCache : (rideCache = null);
    const near = !driving && (cars.some(c => !(c.police && Math.abs(c.speed) > 1.5) && !c.forSale && !c.burnt && c.pos.distanceTo(player.pos) < 4.5) || !!rideNear);
    // botón de acción: solo cuando hay algo que hacer, con el icono de lo que hace (🚪 vehículos, 🛒 comprar, 🍺 en el bar)
    const act = tren?.riding ? (tren.canAlight ? '🚪' : '') : riding ? '🚪' : tren?.act ? tren.act : flying ? (flying.onGround && flying.canExit ? '🚪' : bombero.canDrop ? '💧' : '') : driving ? (Math.abs(driving.speed) < (driving.boat ? 2.5 : 2) ? '🚪' : '') : drone.active ? '' : caza.acting ? '✋'
      : interiors.hint ? (interiors.inside?.kind === 'bar' ? '🍺' : '🛒') : shopHint?.startsWith('Comprar') ? '🛒' : shopHint?.startsWith('🏠 Comprar') || shopHint?.startsWith('🏠 Sacar') ? '🏠' : near || nearPlane() || (!driving && nearBoat()) ? '🚪' : '';
    const hintTxt = police.bustT > 0.3 ? '🚓 ¡Te están deteniendo! Escapa'
      : riding ? `${rideIco(riding.m)} De copiloto con ${riding.name}` : tren?.riding ? '' : (flying ? bombero.hint(input.touch) : '') || (aire ? '' : interiors.hint || caza.hint || shopHint || jobs.hint)
      || (driving && driving.fuel <= 0 ? 'Sin gasolina: bájate y busca otro vehículo' : '')
      || (aire ? '' : race.nearOnFoot ? 'Necesitas un coche para la carrera' : race.nearName && !race.active ? `🏆 ${race.nearName}` : '')
      || (flying && !flying.heli && flying.canExit && !flying.atJob && !fly.active && !fumiga.active && !bombero.active && flying.f?.job && Math.hypot(flying.pos.x - flying.f.job.x, flying.pos.z - flying.f.job.z) < 250 ? '✈️ Encargos (aros, fumigar, incendios): rueda hasta el círculo amarillo «ENCARGOS» junto al hangar' : '')
      || (flying?.heli ? (flying.onGround ? (!flying.ready ? `Arrancando el rotor… ${Math.round(flying.rpm * 100)} %` : input.touch ? 'Mantén ▲ para despegar · 🚪 para bajar' : input.pad ? 'Gatillo derecho para despegar' : 'Shift para despegar · E para bajar') : '') : '')
      || (flying && !flying.heli ? (flying.onGround ? (flying.canExit ? (input.touch ? 'Pulsa 🚪 para bajar · ▲ da gas para despegar' : input.pad ? 'Gatillo derecho: gas para despegar' : 'E para bajar · Shift da gas para despegar') : 'Rodando…') : '') : '')
      || (!driving && !flying && nearPlane() ? (input.touch ? `Pulsa 🚪 para subir ${craftName(nearPlane())}` : `E para subir ${craftName(nearPlane())}`) : '')
      || (!driving && !flying && !riding && rideNear ? (input.touch ? `Pulsa 🚪 para subir de copiloto con ${rideNear.name}` : `E para subir de copiloto con ${rideNear.name}`) : '') /* (3.2) */
      || (!driving && !flying ? (() => { const o = [...planes, ...helis].find(k => k.busyBy && k.pos.distanceTo(player.pos) < 9); return o ? `🔒 ${o.heli ? 'Este helicóptero' : 'Esta avioneta'} lo lleva ahora ${o.busyBy}` : ''; })() : '') /* (2.0.1) */
      || (!driving && nearBoat() ? (input.touch ? 'Pulsa 🚪 para subir a la lancha' : 'E para subir a la lancha') : '')
      || tren?.hint || (driving?.wrecked ? 'Coche averiado: bájate y coge otro' : driving ? (Math.abs(driving.speed) > 0.5 ? '' : input.touch ? 'Pulsa 🚪 para bajar' : 'E para bajar') : near ? (input.touch ? 'Pulsa 🚪 para subir' : 'E para subir') : '');
    // (2.9.8) «(E / 🚪)» pasa a ser lo que de verdad hay que pulsar: el icono del botón, la E o la A del mando
    const hintOut = (hintTxt || '').replace('(E / 🚪)', `(${input.pad ? 'A' : input.touch ? act || '🚪' : 'E'})`);
    if (hud.hint.textContent !== hintOut) hud.hint.textContent = hintOut;
    if (actBtn && actBtn.dataset.ic !== act) { actBtn.dataset.ic = act; actBtn.textContent = act; actBtn.classList.toggle('off', !act); }
    document.body.classList.toggle('driving', !!driving || !!flying);
    document.body.classList.toggle('aboard', !!tren?.riding || !!riding); // (3.3.8) en el tren o de copiloto: ni saltar, ni correr, ni agacharse
    document.body.classList.toggle('drone', drone.active);
    input.driving = !!driving;
    input.endFrame();
    if (photo.view) renderer.toneMappingExposure *= photo.expMul;
    else if (caza.nv) renderer.toneMappingExposure *= 1.2 + 3 * dayNight.n; /* (2.0) mira nocturna */
    if (!photo.view) { const f = caza.nv ? 'grayscale(1) sepia(1) hue-rotate(55deg) saturate(2.6) contrast(1.35)' : ''; if (renderer.domElement.style.filter !== f) renderer.domElement.style.filter = f; }
    if (caza.mode === 'hunt') { camera.updateMatrixWorld(); caza.drawMarks(camera, wildlife.targets()); }
    if (locales.top) locales.topCamera(camera); /* (2.2) colocar los muebles desde arriba */
    // (1.91, rendimiento) los vehículos lejanos (cada uno son decenas de piezas) no se dibujan en este fotograma;
    // solo se ocultan mientras se pinta, así no cambia nada de lo que el juego mira con mesh.visible
    const zk = photo.active ? Math.max(1, photo.zoom || 1) : 1, cp = camera.position, hid = farHidden; hid.length = 0;
    const cull = (o, D) => { const m = o.mesh; if (m && m.visible && o !== driving && o !== flying && m.position.distanceToSquared(cp) > D * D * zk * zk) { m.visible = false; hid.push(m); } };
    const lk = lite ? 0.55 : 1; for (const c of cars) cull(c, (isMobile ? 320 : 480) * lk);
    for (const b of boats) cull(b, isMobile ? 450 : 650);
    for (const pl of planes) cull(pl, (isMobile ? 700 : 1000) * lk);
    for (const h of helis) cull(h, (isMobile ? 700 : 1000) * lk);
    for (const o of farStatic) { const m = o.mesh; if (m.visible && o.c.distanceToSquared(cp) > o.D * o.D * zk * zk) { m.visible = false; hid.push(m); } } // pistas, mangas y helipuertos lejanos
    espejoPass(); /* (3.3.79) reflejo plano del agua y de la calzada mojada */
    ao.intensity = 1 - 0.55 * dayNight.n; // de noche la luz es de farolas y faros: rincones menos marcados
    { const nk = 1 - Math.min(1, Math.max(0, (dayNight.sunDir.y + 0.04) / 0.22)), dentro = !!interiors.inside || interiors.inRoom?.(camera.position.x, camera.position.z); ao.bloom.threshold = 1.6 + 1.6 * (1 - nk); ao.bloomK = dentro ? 0 : 0.12 + 0.2 * nk; } // (3.3.86) de día solo los destellos fuertes; de noche, farolas, faros y ventanas (3.3.93, Darío: cegaba; mucho más suave y nada en interiores)
    if (!ao.render()) renderer.render(scene, camera);
    tickSoltar();
    for (const m of hid) m.visible = true;
    if (photo.pending) photo.capture();
  }
  // un fallo en un fotograma no puede parar el juego: se apunta y se sigue con el siguiente
  // primera / tercera persona (se recuerda)
  let fp = false; try { fp = localStorage.getItem('valde.fp') === '1'; } catch (_) {}
  const fpLook = { yaw: 0, pitch: 0 };
  // (3.3.79) reflejo plano: el embalse que tienes debajo o delante (hasta 600 m en la dirección en que miras); si no hay
  // agua y la calzada está mojada, el suelo que pisas. En calidad baja (y en iPhone) no: se queda el reflejo aproximado
  const espejo = new Reflejo(renderer, { isMobile }); if (outer) espejo.hide.push(outer.waterMat);
  const reflD = new THREE.Vector3(), skyAt = new THREE.Vector3();
  let reflWet = false;
  // el embalse o laguna que tienes debajo o delante (para el reflejo plano y las cáusticas del fondo)
  let aguaY = null;
  const aguaCerca = () => {
    aguaY = null; if (!outer || interiors.inside) return;
    const cp = camera.position; camera.getWorldDirection(reflD); reflD.y = 0; const L = reflD.length() || 1; reflD.divideScalar(L);
    for (const d of [0, 25, 60, 120, 220, 380, 600]) { const wy = outer.waterAt(cp.x + reflD.x * d, cp.z + reflD.z * d); if (wy != null) { aguaY = wy; return; } }
  };
  const reflY = () => {
    reflWet = false; if (lite || interiors.inside || caza.nv) return null;
    const cp = camera.position;
    if (aguaY != null && cp.y > aguaY + 0.05 && cp.y - aguaY < 1500) return aguaY;
    if (weather.U.wet.value > 0.08 && weather.U.snow.value < 0.6) { const f = focusNow(); reflWet = true; return terrain.ground(f.x, f.z); }
    return null;
  };
  const espejoPass = () => {
    if (!window.__noRim) contornoFrame(camera, sun, hemi); else RIM.uRimC.value.setRGB(0, 0, 0); // (3.3.83) luz de contorno
    { nieblaFrame({ on: !interiors.inside && !window.__noNiebla, groundY: terrain.ground(camera.position.x, camera.position.z), sun, low: 1 - Math.min(1, Math.max(0, dayNight.sunDir.y) / 0.35), wet: weather.U.wet.value || 0 }); } // (3.3.85) niebla volumétrica
    aguaCerca(); // (3.3.81) cáusticas: con sol, no en calidad baja
    CU.uCauY.value = aguaY ?? -1e5; CU.uCauT.value = performance.now() / 1000 % 1000; CU.uCauK.value = aguaY == null || lite ? 0 : Math.min(1, sun.intensity / 2) * (1 - 0.7 * (weather.U.wet.value || 0));
    try {
      const y = reflY(); // en la calzada mojada solo cuenta lo cercano: menos lejos y a menos resolución
      espejo.render(scene, camera, y, { maxFar: reflWet ? 600 : isMobile ? 1500 : 2500, scale: reflWet ? 0.7 : 1,
        before: (C) => { skyAt.copy(sky.position); sky.position.copy(C.position); },
        after: () => { sky.position.copy(skyAt); } });
    } catch (e) { espejo.on = false; window.__crashEv?.('reflejo plano: ' + e.message); }
  };
  // (3.2.49) retrovisor interior: una cámara pequeña mirando hacia atrás pinta en una textura de 256×80 (en ordenador, cada 2 fotogramas)
  let mirrorRT = null, mirrorCam = null;
  const mirrorRender = (m, mesh) => {
    if (!mirrorRT) { mirrorRT = new THREE.WebGLRenderTarget(256, 80); mirrorRT.texture.colorSpace = THREE.SRGBColorSpace; mirrorRT.texture.wrapS = THREE.RepeatWrapping; mirrorRT.texture.repeat.x = -1; mirrorRT.texture.offset.x = 1; mirrorCam = new THREE.PerspectiveCamera(32, 256 / 80, 0.3, 350); }
    if (mesh.material.map !== mirrorRT.texture) { mesh.material = new THREE.MeshBasicMaterial({ map: mirrorRT.texture, toneMapped: false }); }
    mesh.getWorldPosition(mirrorCam.position); const f = (mirrorRender.f ||= new THREE.Vector3()).set(0, 0, -1).transformDirection(m.matrixWorld); mirrorCam.position.addScaledVector(f, 0.4);
    mirrorCam.lookAt(mirrorCam.position.x + f.x, mirrorCam.position.y + f.y - 0.04, mirrorCam.position.z + f.z);
    const au = renderer.shadowMap.autoUpdate, cab = m.userData.cabin; renderer.shadowMap.autoUpdate = false; if (cab) cab.visible = false;
    renderer.setRenderTarget(mirrorRT); renderer.render(scene, mirrorCam); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = au; if (cab) cab.visible = true;
  };
  const setView = (on) => {
    fp = on; fpLook.yaw = fpLook.pitch = 0; camera.near = on ? 0.05 : 0.3; camera.fov = on ? 72 : 60; camera.updateProjectionMatrix();
    if (on && !driving && !flying) camState.pitch = 0; else if (!on) camState.pitch = Math.max(camState.pitch, 0.15);
    try { localStorage.setItem('valde.fp', on ? '1' : '0'); } catch (_) {}
    const vb = document.getElementById('viewb'); if (vb) vb.textContent = on ? '🎥' : '👁';
    const mb = pauseEl?.querySelector?.('[data-p=view]'); if (mb) mb.textContent = on ? '🎥 Vista en tercera persona' : '👁 Vista en primera persona';
  };
  // explosiones: bola de fuego, destello, humo negro, onda que empuja y daña lo que hay cerca, y el coche queda calcinado
  const blasts = [], fireTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.25, '#ffd24a'); gr.addColorStop(0.55, '#ff6a10'); gr.addColorStop(1, 'rgba(120,20,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  function explode(c) {
    if ((c === driving || c.owned) && !c.otherOwner && !c.burnt) actLog('explota');
    c.burnt = true; c.speed = 0; c.wreckT = 0;
    const p = c.pos.clone(); p.y += 0.8 * c.s;
    const flash = blastLight; flash.position.copy(p); // siempre la misma luz: añadir una nueva recompila todos los shaders (el parón)
    const parts = [];
    for (let i = 0; i < 26; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, fog: false }));
      sp.position.copy(p); sp.userData.v = new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 8, (Math.random() - 0.5) * 9); sp.userData.t = -Math.random() * 0.15; scene.add(sp); parts.push(sp);
    }
    blasts.push({ flash, parts, t: 0, frames: 0, dist: null });
    // el coche queda negro y sin cristales brillantes
    const own = new Map(); // copia propia: los materiales se comparten (p. ej. la piel del piloto de la moto es la misma que la de todos los personajes; oscurecerla ponía a todos la tez negra)
    c.mesh.traverse(o => { if (o.material && !o.isSprite && !o.isLight) { const cp = q => { let k = own.get(q); if (!k) own.set(q, k = q.clone()); return k; }; o.material = Array.isArray(o.material) ? o.material.map(cp) : cp(o.material); const m = Array.isArray(o.material) ? o.material : [o.material]; for (const q of m) { if (q.color) q.color.multiplyScalar(0.12); if (q.emissive) q.emissive.set(0); q.roughness = 1; q.metalness = 0; if (q.clearcoat > 0) { q.clearcoat = 0.001; q.clearcoatRoughness = 1; } /* a 0 cambiaría el shader y se recompilaría (parón) */ } } });
    c.mesh.position.y += 0.05; c.mesh.rotation.z += (Math.random() - 0.5) * 0.15;
    // onda expansiva: daña y empuja los coches de alrededor; tira al jugador si está cerca
    for (const o of cars) if (o !== c) { const d = o.pos.distanceTo(c.pos); if (d < 9) { o.health = Math.max(0, o.health - (9 - d) * 14); o.speed += (Math.random() - 0.5) * 4; } }
    const me = flying ? flying.pos : driving && driving !== c ? driving.pos : player.pos, dist = me.distanceTo(c.pos);
    blasts[blasts.length - 1].dist = dist; // el estampido suena cuando la bola de fuego ya está en pantalla
    if (driving === c) { // estalla contigo dentro: sales despedido
      c.driver = false; player.exitCar(c); driving = null; scene.add(headlight);
      player.pos.set(c.pos.x + Math.cos(c.heading) * 3, c.pos.y, c.pos.z - Math.sin(c.heading) * 3);
      toast('💥 ¡BOOM!', 'El coche ha explotado contigo dentro. Por los pelos…'); sound('fail');
    } else if (dist < 12) toast('💥 ¡BOOM!', 'Un coche ha explotado a tu lado');
    shake = Math.max(shake, Math.max(0, 1 - dist / 60));
  }
  let shake = 0, railHitCd = 0;
  const vib = { car: null, hp: null, shake: 0, t: 0 };
  function rumble(k, ms) {
    const now = performance.now(); if (now - vib.t < 180) return; vib.t = now; ms = Math.round(ms);
    try { if (input.touch && navigator.vibrate) navigator.vibrate(ms); } catch {}
    try { for (const pad of navigator.getGamepads?.() || []) pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: Math.min(1, k * 1.3) })?.catch?.(() => {}); } catch {}
  }
  // luz del fogonazo y material del fuego, creados desde el principio para que la primera explosión no congele el juego
  const blastLight = new THREE.PointLight(0xff8a30, 0, 60, 1.6); blastLight.position.set(0, -500, 0); scene.add(blastLight);
  { const warm = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })); warm.position.set(0, 0, -1); warm.scale.setScalar(0.001); warm.frustumCulled = false; camera.add(warm); if (!camera.parent) scene.add(camera); }
  // llamas que salen del capó y crecen hasta la explosión
  const burning = new Set(); // coches con llamas: si el coche desaparece (policía que se va, rival de carrera) se apagan con él
  function setFire(c, k, dt = 0) {
    if (!k) { if (c.flames) { for (const f of c.flames) { scene.remove(f); f.material.dispose(); } c.flames = null; } burning.delete(c); return; }
    if (!c.flames) { burning.add(c); c.flames = []; for (let i = 0; i < 10; i++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); f.userData.t = i / 10; scene.add(f); c.flames.push(f); } }
    c.mesh.updateMatrixWorld(); const hood = new THREE.Vector3(0, 1.05, 1.3).applyMatrix4(c.mesh.matrixWorld);
    for (const f of c.flames) {
      const u = f.userData; u.t += dt * (1.6 + Math.random()); if (u.t >= 1) { u.t %= 1; u.ox = (Math.random() - 0.5) * 0.9 * c.s; u.oz = (Math.random() - 0.5) * 1.2 * c.s; }
      f.position.set(hood.x + (u.ox || 0), hood.y + u.t * (0.6 + 1.6 * k) * c.s, hood.z + (u.oz || 0));
      f.scale.setScalar((0.35 + 0.9 * k) * (1 - u.t * 0.6) * c.s * 1.5); f.material.opacity = (1 - u.t) * (0.5 + 0.5 * k);
      f.material.color.setRGB(1, 0.75 - u.t * 0.4, 0.4 - u.t * 0.35);
    }
  }
  function updateBlasts(dt) {
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i]; if (b.frames++ === 1 && b.dist !== null) engine.boom(b.dist);
      b.t += dt; if (b.frames === 1) b.t = 0; b.flash.intensity = 900 * Math.max(0, 1 - b.t / 0.6) * (0.8 + Math.random() * 0.4);
      for (const sp of b.parts) {
        const u = sp.userData; u.t += dt; if (u.t < 0) continue;
        sp.position.addScaledVector(u.v, dt); u.v.multiplyScalar(Math.exp(-dt * 2.2)); u.v.y += dt * 1.5;
        const k = Math.min(1, u.t / 1.6); sp.scale.setScalar(1.5 + k * 5);
        sp.material.opacity = Math.max(0, 1 - k); sp.material.color.setRGB(1 - k * 0.6, 1 - k * 0.85, 1 - k * 0.95);
        if (k > 0.55) sp.material.blending = THREE.NormalBlending;
      }
      if (b.t > 2) { if (!blasts.some(o => o !== b && o.flash === b.flash)) b.flash.intensity = 0; for (const sp of b.parts) { scene.remove(sp); sp.material.dispose(); } blasts.splice(i, 1); }
    }
  }
  let waypoint = null; // destino marcado en el mapa grande: punto morado y ruta por carretera en el minimapa
  // pilar luminoso en el destino marcado (se ve desde lejos) y flecha sobre el jugador hacia donde hay que ir
  const wayPillar = beam(0xd64fd8, true); wayPillar.scale.set(3, 10, 3); scene.add(wayPillar);
  const guide = document.createElement('div'); guide.id = 'guide'; guide.hidden = true;
  guide.innerHTML = '<svg viewBox="0 0 40 40" width="38" height="38"><path d="M20 3 L33 30 L20 23 L7 30 Z" fill="currentColor"/></svg>';
  document.body.appendChild(guide);
  const _gDir = new THREE.Vector3();
  // punto hacia el que apuntar: unos 40 m más adelante por la ruta, o directo al objetivo si no hay ruta
  const guideAim = (route, at, x, z) => {
    if (route?.length > 1) {
      let bi = 0, bd = Infinity; for (let i = 0; i < Math.min(route.length, 60); i++) { const d = Math.hypot(route[i][0] - x, route[i][1] - z); if (d < bd) { bd = d; bi = i; } }
      for (let i = bi; i < route.length; i++) if (Math.hypot(route[i][0] - x, route[i][1] - z) > 40) return route[i];
    }
    return at;
  };
  let errs = 0, paused = false, mapState = null, rafDt = 1 / 60, lastTs = 0, fpsToggle = null; const perf = { t: -3, n: 0 }; // los primeros segundos (carga) no cuentan
  // menú de pausa: mapa grande (se arrastra y se acerca) y opciones
  const pauseEl = document.createElement('div'); pauseEl.id = 'paused';
  pauseEl.innerHTML = `<canvas id="bigmap"></canvas><div class="pmenu"><b>PAUSA</b>
    <button data-p="go">▶ Seguir</button><div class="lastp" hidden></div><div class="zoom"><button data-p="in">＋</button><button data-p="out">－</button><button data-p="me">◎</button></div>
    <div class="qual"><span>Calidad</span><button data-q="auto">Auto</button><button data-q="alta">Alta</button><button data-q="media">Media</button><button data-q="baja">Baja</button></div>
    ${input.touch ? '<div class="qual tiltq"><span>📱 Giroscopio en vehículos (gira el móvil como un volante; en el aire, inclínalo para subir o bajar el morro)</span><button data-t="0">No</button><button data-t="0.7">Suave</button><button data-t="1">Normal</button><button data-t="1.4">Fuerte</button></div>' : ''}
    <button data-p="view">👁 Vista en primera persona</button><button data-p="full">⛶ Pantalla completa</button><button data-p="fps">Mostrar FPS</button><button data-p="binds">🎮 Botones del mando</button><div class="binds"></div>
    <button data-p="player">👤 Jugador: <span class="pname"></span></button><button data-p="ropa">🧍 Tu personaje: aspecto y ropa</button><button data-p="chat">💬 Chat con los conectados</button><button data-p="act">📣 Lo último en la comarca</button><button data-p="rank">🏆 Ranking</button><button data-p="album">📒 Álbum de animales</button><button data-p="almacen">📦 Tu almacén</button><button data-p="caza">🦌 Caza y pesca</button><button data-p="retos">🎯 Retos</button><button data-p="bug">🐞 Reportar fallo</button><button data-p="colab">🏘️ Ayuda a mejorar tu pueblo</button><button data-p="help">Controles</button><button data-p="guia">📖 Guía: todo lo que se puede hacer</button><button data-p="stuck">🆘 Estoy atascado: sácame a la calle</button><button data-p="trip">🚕 Desplazarme a otro pueblo</button><button data-p="restart">🗺️ Empezar en otro pueblo (vuelve al mapa de salida)</button><button data-p="sos">🚁 Llamar al 112: rescate en helicóptero</button><button data-p="ev">⚡ Llamar a mi coche eléctrico</button><button data-p="update">🔄 Buscar versión nueva</button><button data-p="exit">Salir del juego</button><p class="ver">Versión ${VERSION} · en desarrollo</p>
    <small>${input.touch ? 'Arrastra el mapa con el dedo; pellizca para acercar' : 'Arrastra el mapa; rueda para acercar · P para seguir'}<span class="padhint"><br>🎮 Stick: mover el mapa · RT/LT: acercar/alejar · A: marcar destino<br>🎮 Cruceta: moverte por el menú · A: elegir · B: seguir jugando</span></small></div>`;
  document.body.appendChild(pauseEl);
  const bigmap = new BigMap(pauseEl.querySelector('#bigmap'), minimap, region?.villages || []);
  bigmap.onPick = (x, z) => {
    const p = mapState; if (!p) return;
    if (waypoint && Math.hypot(waypoint.at[0] - x, waypoint.at[1] - z) * bigmap.k < 30) { waypoint = null; bigmap.way = null; bigmap.draw(); toast('📍 Destino quitado', ''); return; }
    const r = region?.route([p.px, p.pz], [x, z]);
    waypoint = { at: [x, z], route: r && r.length > 1 ? [...r, [x, z]] : null }; bigmap.way = waypoint.at; p.route = flying ? [[x, z]] : race.route || jobs.route || waypoint.route; bigmap.draw(); /* (2.1) volando, línea recta también al marcarlo */
    toast('📍 Destino marcado', `${(Math.hypot(x - p.px, z - p.pz) / 1000).toFixed(1).replace('.', ',')} km en línea recta · toca el punto otra vez para quitarlo`);
  };
  // quién ha jugado: los conectados ahora y los 5 últimos que se fueron («Paquito · hace 5 horas»)
  const drawLast = () => {
    const el = pauseEl.querySelector('.lastp'); if (!el) return;
    const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const now = [...online.remotes.values()].map(r => r.name), last = online.lastList.filter(([n]) => !now.includes(n));
    el.hidden = !now.length && !last.length;
    el.innerHTML = (now.length ? `<p><strong>🟢 Jugando ahora:</strong> ${now.map(esc).join(', ')}</p>` : '')
      + (last.length ? `<p><strong>👥 Últimos jugadores</strong></p>${last.map(([n, a]) => `<p><span>${esc(n)}</span> estuvo ${a}</p>`).join('')}` : '');
  };
  online.onLast = () => { if (paused) drawLast(); };
  const setPause = (p) => {
    paused = p; pauseEl.classList.toggle('on', p); if (p) chat.close(); radio.setPaused(p, document.hidden);
    if (p) { drawLast(); online.wantLast = true; online.t = 0; const pn = pauseEl.querySelector('.pname'); if (pn) pn.textContent = ranking.s.name || '—'; }
    if (p && mapState) bigmap.open(mapState);
    if (p) { document.exitPointerLock?.(); engine.ctx?.suspend?.(); } else { engine.ctx?.resume?.(); lastTs = 0; input.recentreTilt(); }
  };
  // calidad: auto se adapta sola; alta, media y baja fijan la resolución (y baja quita las sombras)
  const viewFar0 = dayNight.viewFar;
  const setLite = (on) => { lite = on; trees.lite = on; dayNight.viewFar = on ? Math.min(viewFar0, 1100) : viewFar0; };
  const setQuality = (q) => {
    if (q !== quality) window.__crashEv?.('calidad: ' + q);
    quality = q; try { localStorage.setItem('valde.quality', q); } catch (_) {}
    const eq = q === 'auto' ? autoLv : q; attempt.level(eq); // con «Auto» empieza en la que recomendó la prueba del aparato y de ahí baja sola si hace falta
    prScale = QSCALE[eq] || 1; renderer.setPixelRatio(pixelRatio()); renderer.setSize(innerWidth, innerHeight);
    setLite(eq === 'baja' || isIOS || !!salida?.reducido);
    espejo.on = eq !== 'baja' && (!isMobile || eq === 'alta'); // (3.3.79) reflejo plano: en el móvil solo con calidad alta
    ao.on = eq === 'alta' && !isMobile && !lite; ao.bloomOn = !isMobile && !lite && eq !== 'baja'; if (!ao.on && !ao.bloomOn) ao.dispose(); // (3.3.76) (3.3.86 brillo de las luces: en ordenador, media y alta)
    const sh = eq !== 'baja'; if (renderer.shadowMap.enabled !== sh) { renderer.shadowMap.enabled = sh; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    for (const b of pauseEl.querySelectorAll('[data-q]')) b.classList.toggle('on', b.dataset.q === q);
    renderer.render(scene, camera);
  };
  for (const b of pauseEl.querySelectorAll('[data-q]')) {
    b.addEventListener('click', () => setQuality(b.dataset.q));
  }
  if (isIOS) await new Promise(r => setTimeout(r, 600)); // (3.3.33) respiro antes del primer dibujo (por partes tardaba ~20 s en iPhone)
  window.__crashEv?.('init: primer dibujo (sube texturas a la tarjeta)');
  setQuality(quality);
  window.__crashEv?.('init: primer dibujo hecho');
  attempt.mark('juego'); setTimeout(() => attempt.ok(), 90000); // (3.3.36) para la prueba del aparato de la próxima vez
  // (3.3.21, Darío) giroscopio en vehículos: apagado o con tres sensibilidades
  const drawTilt = () => { for (const b of pauseEl.querySelectorAll('[data-t]')) b.classList.toggle('on', input.tiltOn ? +b.dataset.t === input.tiltSens : b.dataset.t === '0'); };
  for (const b of pauseEl.querySelectorAll('[data-t]')) b.addEventListener('click', async () => {
    const v = +b.dataset.t;
    if (!v) await input.setTilt(false);
    else { input.setTiltSens(v); if (!input.tiltOn && !await input.setTilt(true)) toast('📱 Giroscopio', 'El móvil no ha dado permiso para usar el sensor de movimiento'); else if (!input.tiltG) setTimeout(() => { if (!input.tiltG) toast('📱 Giroscopio', 'Este aparato no tiene sensor de movimiento o el navegador no lo deja usar'); }, 1500); else toast('📱 Giroscopio', 'Al subir a un vehículo, la postura del móvil en ese momento es el centro'); }
    drawTilt();
  });
  drawTilt();
  // reasignar botones del mando: se toca la acción y luego se pulsa el botón que se quiere
  const bindsEl = pauseEl.querySelector('.binds');
  const drawBinds = (wait) => {
    bindsEl.innerHTML = PAD_ACTS.map(([k, n]) => `<button data-b="${k}"><span>${n}</span><em>${wait === k ? 'pulsa…' : PAD_NAMES[input.binds[k]] ?? 'Botón ' + input.binds[k]}</em></button>`).join('') + '<button data-b="reset"><span>Restablecer</span></button>';
    for (const b of bindsEl.querySelectorAll('[data-b]')) {
      const go = () => {
        const k = b.dataset.b;
        if (k === 'reset') { input.capture = null; input.resetBinds(); drawBinds(); return; }
        input.capture = (i) => { input.setBind(k, i); drawBinds(); }; drawBinds(k);
        if (!input.pad) toast('🎮 Mando', 'Conecta el mando y pulsa un botón');
      };
      b.addEventListener('click', go);
    }
  };
  const pAct = (a) => {
    if (a === 'go') setPause(false);
    else if (a === 'in') bigmap.zoomBy(1.6); else if (a === 'out') bigmap.zoomBy(1 / 1.6);
    else if (a === 'me') { bigmap.cx = mapState.px; bigmap.cz = mapState.pz; bigmap.draw(); }
    else if (a === 'fps') fpsToggle?.();
    else if (a === 'view') { setView(!fp); setPause(false); }
    else if (a === 'full') { if (document.fullscreenElement) { window.__noAutoFull = true; document.exitFullscreen?.(); } else { window.__noAutoFull = false; window.__goFull?.(); } }
    else if (a === 'chat') { setPause(false); chat.open(); }
    else if (a === 'guia') { /* (3.2.1, Darío) guía del jugador: public/wiki.html, en otra pestaña */ const u = IN_APP ? 'https://valdesantamaria.com/gta-valde/wiki.html' : new URL('wiki.html', location.href).href; if (!window.open(u, '_blank')) location.href = u; }
    else if (a === 'act') actividad.show();
    else if (a === 'rank') ranking.show();
    else if (a === 'player') ranking.player();
    else if (a === 'bug') report.show();
    else if (a === 'colab') colabora.show();
    else if (a === 'album') album.show();
    else if (a === 'caza') caza.panel();
    else if (a === 'almacen') granja.showAlmacen(caza); // (3.3.51)
    else if (a === 'retos') retos.show();
    else if (a === 'ropa') { setPause(false); ropa.show(false); }
    else if (a === 'binds') { bindsEl.classList.toggle('on'); drawBinds(); }
    else if (a === 'help') { setPause(false); document.getElementById('help').classList.add('show'); setTimeout(() => document.getElementById('help').classList.remove('show'), 9000); }
    else if (a === 'ev') { setPause(false); llamada.want = true; }
    else if (a === 'stuck') { // (1.96) salida de emergencia: dentro de un local, por su puerta; fuera, al hueco libre más cercano
      setPause(false);
      if (driving || flying) toast('🆘 Atascado', 'Bájate del vehículo primero');
      else if (interiors.inside || interiors.inRoom(player.pos.x, player.pos.z)) doorReq = interiors.rescue();
      else { world.colliders.expel?.(player.pos, 0.35); player.pos.y = terrain.height(player.pos.x, player.pos.z); toast('🆘 Atascado', 'Te hemos movido al sitio libre más cercano'); }
    }
    else if (a === 'sos') { // (3.1.19, Darío) tirado lejos de todo: el helicóptero de rescate te lleva a un pueblo
      if (driving || flying) toast('🚁 112', 'Bájate del vehículo para que te recoja el helicóptero');
      else if (drone.active || drone.parked) toast('🚁 112', 'Recoge antes el dron: tráelo hasta ti o espera a que vuelva solo');
      else if (interiors.inside) toast('🚁 112', 'Sal a la calle para que te recoja el helicóptero');
      else if (trip.lock) toast('🚁 112', 'Ya vas de camino');
      else if (!region) toast('🚁 112', 'En este mapa no hay otros pueblos');
      else { setPause(false); trip.rescue(); actLog('rescate'); }
    }
    else if (a === 'trip') {
      if (driving || flying) toast('🚕 Taxi', 'Bájate del vehículo para llamar a un taxi');
      else if (drone.active || drone.parked) toast('🚕 Taxi', 'Recoge antes el dron: tráelo hasta ti o espera a que vuelva solo');
      else if (interiors.inside) toast('🚕 Taxi', 'Sal a la calle para llamar a un taxi');
      else if (trip.lock) toast('🚕 Taxi', 'Ya vas en el taxi');
      else if (!region) toast('🚕 Taxi', 'En este mapa no hay otros pueblos');
      else { setPause(false); trip.choose(); }
    }
    else if (a === 'restart') { window.__valdeNoResume = true; try { localStorage.removeItem('valde.resume'); } catch (_) {} location.reload(); } // reiniciar: al menú de salida
    else if (a === 'update') { // mira la versión publicada: si ya es la que tiene, solo lo dice; si hay una nueva, borra lo guardado y recarga
      toast('🔄 Buscando', 'Mirando si hay una versión nueva…');
      remoteVersion().then(rv => {
        if (rv && !isNewer(rv)) toast('✅ Al día', `Ya tienes la última versión (${VERSION})`);
        else if (rv && IN_APP) toast('🔄 Versión nueva', `Hay una versión más nueva (${rv}): instala el APK nuevo o juega en la web`);
        else if (IN_APP) toast('🔄 Sin conexión', 'No se ha podido comprobar la versión');
        else { toast('🔄 Actualizando', rv ? `Descargando la versión ${rv}…` : 'Descargando la última versión…'); refresh(); }
      });
    }
    else if (a === 'exit') { // en la app de Android se cierra; en el navegador se intenta cerrar la pestaña
      const app = window.Capacitor?.Plugins?.App; if (app?.exitApp) app.exitApp();
      else { // el navegador solo deja cerrar pestañas abiertas por una página: si no se cierra, se vuelve a la de los juegos o a la anterior
        window.close();
        setTimeout(() => {
          const ref = document.referrer && !document.referrer.startsWith(location.href.split('#')[0]) ? document.referrer : '';
          if (ref) location.href = ref;
          else if (/valdesantamaria\.com$/.test(location.hostname)) location.href = new URL('/juegos.php', location.href).href;
          else if (history.length > 1) history.back();
          else location.href = 'about:blank';
        }, 300);
      }
    }
  };
  // (2.9) invitación a colaborar en el plano del pueblo
  colabora = new Colabora({ touch: input.touch, toast, name: () => ranking.s.name, place: () => (placeEl.textContent || '').split(' · ')[0] });
  // reportar un fallo: dónde está el jugador y una captura pequeña de lo que se ve
  const report = new Report({
    touch: input.touch, name: () => ranking.s.name, toast,
    info: () => { const o = flying ? flying : driving ? driving : player, p = o.mesh?.position || o.pos;
      return { x: p.x, y: p.y, z: p.z, heading: o.heading || 0, place: placeEl.textContent, mode: flying?.heli ? 'heli' : flying ? 'avion' : driving ? 'coche' : 'pie', quality, fps: Math.round(1 / Math.max(rafDt, 1e-3)) }; },
    snap: () => {
      renderer.render(scene, camera);
      const cv = renderer.domElement, W = 720, H = Math.round(W * cv.height / cv.width), out = document.createElement('canvas');
      out.width = W; out.height = H; out.getContext('2d').drawImage(cv, 0, 0, W, H);
      return out.toDataURL('image/jpeg', 0.72);
    },
  });
  crashInfo = report.info; crashName = () => ranking.s.name; // (3.2.26) cierres inesperados (registro empezado al cargar)
  startSession({ account: () => ranking.session, pause: () => setPause(true) }); // (3.2.40) una partida, un solo sitio a la vez
  { const bb = document.getElementById('bugb'); if (bb) { const go = () => { document.exitPointerLock?.(); report.show(); }; bb.addEventListener('click', go); bb.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); go(); }, { passive: false }); } }
  for (const b of pauseEl.querySelectorAll('[data-p]')) {
    b.addEventListener('click', () => pAct(b.dataset.p));
  }
  // el menú se arrastra con el dedo desde cualquier sitio (también encima de un botón); un toque sin arrastrar pulsa el botón
  { const pm = pauseEl.querySelector('.pmenu'); let y0 = 0, s0 = 0, ly = 0, lt = 0, v = 0, moved = false, btn = null, raf = 0;
    pm.addEventListener('touchstart', e => { const t = e.touches[0]; cancelAnimationFrame(raf); y0 = ly = t.clientY; s0 = pm.scrollTop; lt = performance.now(); v = 0; moved = false; btn = e.target.closest('button'); btn?.classList.add('press'); }, { passive: true });
    pm.addEventListener('touchmove', e => {
      const t = e.touches[0], now = performance.now(); e.preventDefault();
      if (Math.abs(t.clientY - y0) > 8 && !moved) { moved = true; btn?.classList.remove('press'); }
      if (moved) { pm.scrollTop = s0 - (t.clientY - y0); v = 0.8 * v + 0.2 * (ly - t.clientY) / Math.max(1, now - lt); }
      ly = t.clientY; lt = now;
    }, { passive: false });
    pm.addEventListener('touchend', e => {
      btn?.classList.remove('press'); e.preventDefault(); // sin el clic que el navegador añadiría después
      if (!moved) { btn?.click(); return; }
      const glide = () => { if (Math.abs(v) < 0.02) return; pm.scrollTop += v * 16; v *= 0.94; raf = requestAnimationFrame(glide); }; glide(); // sigue un poco por la inercia
    }, { passive: false });
  }
  for (const ev of ['touchstart', 'touchmove', 'mousedown']) pauseEl.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  // tocar el minimapa abre el menú con el mapa grande
  minimapEl.style.pointerEvents = 'auto'; minimapEl.style.cursor = 'pointer';
  minimapEl.addEventListener('click', () => setPause(true));
  minimapEl.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); setPause(true); }, { passive: false });
  addEventListener('resize', () => { if (paused) { bigmap.resize(); bigmap.draw(); } });
  const pb = document.getElementById('pausebtn');
  pb.addEventListener('click', () => setPause(!paused));
  pb.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); setPause(!paused); }, { passive: false });
  // (3.1.16) con la pestaña o la app en segundo plano el navegador no da fotogramas: al volver, el reloj se pone al día
  // (en línea ya lo hace el servidor) y el tren en el que vas avanza lo que habría avanzado (hasta 10 min)
  let hiddenAt = 0;
  addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = performance.now(); if (!paused) setPause(true); else radio.setPaused(true, true); return; } // al cambiar de pestaña o de app
    const away = hiddenAt ? (performance.now() - hiddenAt) / 1000 : 0; hiddenAt = 0; if (away < 2) return;
    try { if (!dayNight.shared) for (let t = away; t > 0; t -= 1) dayNight.tick(Math.min(1, t)); weather.tick(away, dayNight);
      if (rail && tren?.riding) { rail.update(0, dayNight.hour, player.pos, dayNight.n, null, driving); tren.update(0); } // (3.3.38) los trenes van por el reloj: ya están donde tocan
    } catch (e) { console.error(e); }
  });
  // contador de FPS (se activa en el menú de pausa): fotogramas por segundo, el peor salto y lo que tarda el juego en cada uno
  const fpsEl = document.createElement('div'); fpsEl.id = 'fps'; document.body.appendChild(fpsEl);
  const fpsStat = { n: 0, t: 0, worst: 0, js: 0 };
  let gpu = ''; try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (_) {}
  const browser = (navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1]; const sysInfo = `${/; wv\)/.test(navigator.userAgent) || window.Capacitor ? 'App' : 'Navegador'} Chrome ${browser || '?'} · ${String(gpu).replace(/^ANGLE \(|\)$/g, '').slice(0, 60)}`;
  let showFps = false; try { showFps = localStorage.getItem('valde.fps') === '1'; } catch (_) {}
  const setFps = (on) => { showFps = on; fpsEl.style.display = on ? 'block' : 'none'; pauseEl.querySelector('[data-p=fps]').textContent = on ? 'Ocultar FPS' : 'Mostrar FPS'; try { localStorage.setItem('valde.fps', on ? '1' : '0'); } catch (_) {} };
  setFps(showFps); fpsToggle = () => setFps(!showFps);
  setView(fp);
  { const vb = document.getElementById('viewb'); if (vb) { vb.addEventListener('click', () => setView(!fp)); vb.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); setView(!fp); }, { passive: false }); } }
  // (3.2.57) dentro de un local o casa (el cuarto está lejos, fuera del mapa) los demás te ven y te sitúan en su puerta
  const doorO = new THREE.Object3D(); const doorObj = (d) => { doorO.position.set(d[0], terrain.height(d[0], d[1]), d[1]); doorO.rotation.set(0, d[2] || 0, 0); doorO.updateMatrixWorld(); return doorO; };
  const meState = () => { const rm = rideR()?.mesh; return rm && !flying && !driving ? { obj: rm, speed: rideR().v, mode: 'pasajero', kind: riding.id, color: 0 } /* (3.2) de copiloto */
    : { obj: flying ? flying.mesh : driving ? driving.mesh : interiors.inside ? doorObj(interiors.inside.door) : player.mesh, speed: flying ? flying.speed : driving ? driving.speed : player.speed, mode: flying?.heli ? 'heli' : flying ? 'avion' : driving ? 'coche' : 'pie', kind: driving ? driving.kind : flying ? undefined : ropa.code(), color: driving?.color }; };
  // en pausa el coche sigue rodando hasta pararse y la avioneta sigue volando con el gas que llevaba,
  // y los demás jugadores te siguen viendo moverte (no te quedas parado en el aire)
  // (3.1.16) pausar no para el mundo: la hora, el tiempo, los trenes (y el tuyo si vas dentro), el taxi y el tráfico de cerca siguen
  const pausedStep = (dt) => {
    dayNight.tick(dt); weather.tick(dt, dayNight);
    const tripLock = trip?.update(dt);
    const at = flying ? flying.pos : driving ? driving.pos : player.pos;
    if (rail) { rail.update(dt, dayNight.hour, at, dayNight.n, null, driving); tren?.update(dt); }
    for (const c of cars) if (c.ai && c !== driving && !c.police && !c.racer && c.pos.distanceToSquared(at) < 1.6e5) c.update(dt, c.auto || null); // a menos de 400 m
    if (tripLock || tren?.riding) { /* te lleva el taxi o el tren */ } else
    if (flying) {
      if (flying.update(dt, null, null) === 'crash') { if (mundo.on) { flying.sharedMoved = false; flying.goneAt = performance.now(); flying.goneTries = 0; mundo.push({ op: 'gone', vid: flying.vid }); } flying.engine = false; player.exitCar(flying); const ex = flying.f.exit; player.pos.set(ex.x, terrain.height(ex.x, ex.z), ex.z); flying = null; }
      else player.pos.copy(flying.pos);
    } else if (driving && driving.speed) driving.update(dt, null);
    online.update(dt, meState()); chat.update(dt); actividad.update(dt); npc.update(dt, { me: at, driving, player, focus: at });
    mundo.update(dt, flying?.vid ? { vid: flying.vid, obj: flying } : driving?.shared ? { vid: driving.shared, obj: driving } : null);
    // el mapa de pausa se va actualizando: los demás jugadores (y tú, si sigues rodando o volando) en tiempo real
    if ((mapT += dt) > 0.25 && bigmap.s) {
      mapT = 0; const o = meState().obj.position, s = bigmap.s;
      s.others = online.dots; const dr = interiors.inside?.door; s.px = dr ? dr[0] : o.x; s.pz = dr ? dr[1] : o.z; s.heading = flying ? flying.heading : driving ? driving.heading : player.heading;
      if (online.count || driving?.speed || flying) bigmap.draw();
    }
  };
  let mapT = 0, audioT = 1;
  function frame(ts) {
    if (ts !== undefined) { rafDt = lastTs ? Math.max(0.001, (ts - lastTs) / 1000) : 1 / 60; lastTs = ts; }
    input.pollPad();
    input.pollTilt(!!driving || !!flying);
    if ((audioT -= rafDt) < 0) { audioT = 1; if (!paused && engine.ctx?.state !== 'running' && (navigator.userActivation?.hasBeenActive ?? true)) wakeAudio(); } // (3.1.14) con mando no hay gestos
    if (input.wasPressed('KeyP')) setPause(!paused);
    if (paused) {
      try { pausedStep(Math.min(rafDt, 0.1)); } catch (e) { if (errs++ < 5) console.error(e); }
      // mando en el mapa: sticks mueven, gatillos acercan / alejan, A marca destino en la mirilla, R3/L3 vuelve a ti
      if (input.pad && !input.capture && !document.querySelector('#rankbox, #namebox')) {
        bigmap.padStep(input.pad, Math.min(rafDt, 0.1));
        if (input.wasPressed('btn:action') && bigmap.aim) { const h = bigmap.pickAt(bigmap.W / 2, bigmap.H / 2, 22); bigmap.onPick(h ? h.x : bigmap.cx, h ? h.z : bigmap.cz); }
        if (input.wasPressed('btn:view') && mapState) { bigmap.cx = mapState.px; bigmap.cz = mapState.pz; bigmap.draw(); }
      } input.endFrame(); input.consumeLook(); requestAnimationFrame(frame); return; }
    const t0 = performance.now();
    try { step(); } catch (e) { if (errs++ < 5) console.error(e); try { input.endFrame(); } catch (_) {} }
    if (showFps) {
      const f = fpsStat; f.n++; f.t += rafDt; f.worst = Math.max(f.worst, rafDt); f.js += performance.now() - t0;
      if (f.t >= 1) { fpsEl.textContent = `${Math.round(f.n / f.t)} fps · peor ${Math.round(f.worst * 1000)} ms · juego ${(f.js / f.n).toFixed(1)} ms · ${renderer.domElement.width}×${renderer.domElement.height}\n${sysInfo}`; f.n = f.t = f.worst = f.js = 0; }
    }
    requestAnimationFrame(frame);
  }
  if (outer) setTimeout(() => outer.releaseOld(player.pos, outer.data.raw).catch(e => console.error(e)), 4000); // (3.3.60) soltar las casas y encinas lejanas
  window.__game = { ao, espejo, cau: CU, rim: RIM, parcelas, aeroDanos, crafts, comercios, senales, guia, actividad, actLog, ropa, vias, negocios, tren, camState, colabora, needs, hogar, rodadas, chat, llamada, trees, locales, campos, fumiga, bombero, granja, radio, caza, alarms, speedTraps, videoRec, casas, taller, retos, get trip() { return trip; }, drone, fotoShop, wildlife, album, fly, minimap, get bigmap() { return bigmap; }, online, ranking, photo, rail, region, regionTraffic, plane, planes, helis, boats, ambient, engine, get flying() { return flying; }, data, outer, weather, police, shops, jobs, plaza, interiors, save, animals, player, cars, walkers, race, camera, scene, renderer, terrain, dayNight, missions, get driving() { return driving; }, get riding() { return riding; }, npc, mundo, sharedCars: shared, input, explode, deposito };
  frame();
}).catch(e => { console.error(e); document.getElementById('lmsg').textContent = 'Error cargando: ' + e.message; });

// en la web publicada (GitHub Pages) se instala como app desde Chrome y guarda los ficheros para cargar rápido
if ('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('./sw.js?v=' + __BUILD__, { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(pixelRatio()); renderer.setSize(innerWidth, innerHeight); });

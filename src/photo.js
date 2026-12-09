import * as THREE from 'three';

// Modo foto: el personaje saca una cámara, se mira por el visor (zoom, inclinación, formato, filtro, exposición,
// cuadrícula) y cada foto se hace a alta resolución y se descarga al móvil u ordenador.
const FORMATS = [['Pantalla', 0], ['16:9', 16 / 9], ['3:2', 1.5], ['4:3', 4 / 3], ['1:1', 1], ['4:5', 0.8], ['9:16', 9 / 16]];
const FILTERS = [['Normal', 'none'], ['Blanco y negro', 'grayscale(1) contrast(1.12)'], ['Sepia', 'sepia(0.85) contrast(1.05)'],
  ['Cálido', 'sepia(0.22) saturate(1.2) hue-rotate(-6deg)'], ['Frío', 'saturate(0.9) hue-rotate(10deg) brightness(1.03)'], ['Vivo', 'saturate(1.45) contrast(1.1)']];
const NV_FILTER = 'grayscale(1) sepia(1) hue-rotate(55deg) saturate(2.6) contrast(1.35)';
const ZMIN = 1, ZMAX = 20, BASE_FOV = 60, RAISE = 0.45; // segundos que tarda en llevarse la cámara a la cara

const CSS = `
body.photo #stick { left: 50%; transform: translateX(-50%); width: 104px; height: 104px; bottom: max(14px, env(safe-area-inset-bottom)); opacity: .8; }
body.photo #hud, body.photo #minimap, body.photo #mission, body.photo #pedals, body.photo #btns, body.photo #place, body.photo #help, body.photo #offer, body.photo #fps,
body.photo #radio, body.photo #pausebtn, body.photo #fs, body.photo #paused { display: none !important; }
#photo { position: fixed; inset: 0; z-index: 6; pointer-events: none; display: none; font: 600 13px Valde, system-ui, sans-serif; color: #fff; user-select: none; -webkit-user-select: none; }
#photo.on { display: block; }
#photo .mask { position: absolute; background: #000000b8; transition: all .2s; }
#photo .frame { position: absolute; transition: all .2s; }
#photo .frame i { position: absolute; width: 26px; height: 26px; border: 0 solid #ffffffd0; }
#photo .frame i:nth-child(1) { left: 10px; top: 10px; border-left-width: 2px; border-top-width: 2px; }
#photo .frame i:nth-child(2) { right: 10px; top: 10px; border-right-width: 2px; border-top-width: 2px; }
#photo .frame i:nth-child(3) { left: 10px; bottom: 10px; border-left-width: 2px; border-bottom-width: 2px; }
#photo .frame i:nth-child(4) { right: 10px; bottom: 10px; border-right-width: 2px; border-bottom-width: 2px; }
#photo .grid { position: absolute; inset: 0; display: none; background:
  linear-gradient(to right, transparent calc(33.33% - .5px), #ffffff70 calc(33.33% - .5px), #ffffff70 calc(33.33% + .5px), transparent calc(33.33% + .5px), transparent calc(66.66% - .5px), #ffffff70 calc(66.66% - .5px), #ffffff70 calc(66.66% + .5px), transparent calc(66.66% + .5px)),
  linear-gradient(to bottom, transparent calc(33.33% - .5px), #ffffff70 calc(33.33% - .5px), #ffffff70 calc(33.33% + .5px), transparent calc(33.33% + .5px), transparent calc(66.66% - .5px), #ffffff70 calc(66.66% - .5px), #ffffff70 calc(66.66% + .5px), transparent calc(66.66% + .5px)); }
#photo.grid .grid { display: block; }
#photo .focus { position: absolute; left: 50%; top: 50%; width: 54px; height: 40px; margin: -20px 0 0 -27px; border: 1.5px solid #ffffffb0; border-radius: 4px; }
#photo .level { position: absolute; left: 50%; top: 50%; width: 120px; height: 0; margin-left: -60px; border-top: 1.5px solid #f5c542c0; }
#photo .info { position: absolute; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); background: #0009; padding: 5px 12px; border-radius: 14px; white-space: nowrap; text-shadow: 0 1px 2px #000; }
#photo .info b { color: #f5c542; }
#photo .keys { position: absolute; bottom: max(10px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); background: #0008; padding: 5px 12px; border-radius: 12px; font-size: 12px; opacity: .85; white-space: nowrap; }
body.touch #photo .keys { display: none; }
#photo .bar { position: absolute; left: max(12px, env(safe-area-inset-left)); top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 8px; pointer-events: auto; }
#photo button { pointer-events: auto; border: 2px solid #ffffff80; background: #0007; color: #fff; border-radius: 12px; min-width: 46px; height: 42px; font: 700 15px Valde, system-ui, sans-serif; cursor: pointer; padding: 0 8px; touch-action: none; }
#photo button.on { background: #f5c542; color: #1a1306; border-color: #f5c542; }
#photo .shoot { position: absolute; right: max(18px, env(safe-area-inset-right)); top: 50%; transform: translateY(-50%); width: 74px; height: 74px; border-radius: 50%; border: 4px solid #fff; background: #ffffff30; padding: 0; }
#photo .shoot::after { content: ''; position: absolute; inset: 7px; border-radius: 50%; background: #fff; }
#photo .shoot:active::after { background: #f5c542; }
#photo .zoom { position: absolute; right: max(22px, env(safe-area-inset-right)); top: calc(50% + 52px); bottom: max(70px, calc(env(safe-area-inset-bottom) + 60px)); width: 66px; display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: auto; }
#photo .zoom button { width: 46px; height: 38px; }
#photo .zoom input { flex: 1; writing-mode: vertical-lr; direction: rtl; width: 30px; min-height: 60px; accent-color: #f5c542; touch-action: none; }
@media (max-height: 560px) { #photo .bar { display: grid; grid-template-columns: repeat(2, auto); gap: 6px; } }
#photo .exit { position: absolute; left: max(12px, env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); }
#photo .thumb { position: absolute; right: max(18px, env(safe-area-inset-right)); top: max(10px, env(safe-area-inset-top)); width: 74px; height: 54px; border-radius: 8px; border: 2px solid #fff; background: #000 center / cover no-repeat; pointer-events: auto; display: none; cursor: pointer; }
#photo .thumb.on { display: block; }
#photo button.lock { opacity: .45; }
#photo .nvm { position: absolute; inset: 0; width: 100%; height: 100%; display: none; }
#photo.nv .nvm { display: block; }
#photo .flash { position: absolute; inset: 0; background: #fff; opacity: 0; transition: opacity .35s; }
#photo .flash.on { opacity: .85; transition: none; }
#photo .view { position: absolute; inset: 0; background: #000d; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 10px; pointer-events: auto; padding: 16px; }
#photo .view.on { display: flex; }
#photo .view img { max-width: 100%; max-height: calc(100% - 70px); border-radius: 6px; box-shadow: 0 4px 20px #000; -webkit-touch-callout: default; user-select: auto; -webkit-user-select: auto; }
#photo .view div { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
#photo .view small { opacity: .75; text-align: center; }
#photob { display: inline-block; font: 700 15px/1.2 Valde, system-ui, sans-serif; pointer-events: auto; cursor: pointer; background: #00000059; padding: 3px 8px; border-radius: 12px; margin-bottom: 4px; }
`;

export class PhotoMode {
  constructor({ renderer, scene, camera, toast, engine, isMobile }) {
    Object.assign(this, { renderer, scene, camera, toast, engine, isMobile });
    this.active = false; this.t = 0; this.zoom = 1; this.roll = 0; this.ev = 0; this.fmt = 0; this.filter = 0; this.grid = true; this.pending = false; this.count = 0;
    this.still = { axes: () => ({ x: 0, y: 0 }), run: false, brake: false, wasPressed: () => false };
    this.lastUrl = null; this.lastBlob = null; this.lastName = '';
    // equipo comprado en la tienda de fotos (FotoShop lo sustituye por el suyo): sin nada, zoom 2× y sin flash ni visor
    this.gear = { zoom: 2, nv: false, flash: false }; this.flashOn = false;
    this.flashLight = new THREE.PointLight(0xffffff, 0, 45, 2); scene.add(this.flashLight); // siempre en la escena (apagada) para no recompilar
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'photo';
    el.innerHTML = `<div class="mask m0"></div><div class="mask m1"></div><div class="mask m2"></div><div class="mask m3"></div>
      <div class="frame"><i></i><i></i><i></i><i></i><div class="grid"></div></div><div class="level"></div><div class="focus"></div>
      <div class="info"></div><div class="keys">WASD: andar · Ratón: encuadrar · rueda o +/−: zoom · Q/E: inclinar · ↑/↓: luz · G: cuadrícula · Z: formato · X: filtro · V: visión nocturna · F: flash · clic, Espacio o Intro: foto · C: guardar la cámara</div>
      <button class="exit" data-a="exit" title="Guardar la cámara (C)">✕</button>
      <div class="bar"><button data-a="grid" title="Cuadrícula (G)">▦</button><button data-a="fmt" title="Formato (Z)">⬚</button><button data-a="filter" title="Filtro (X)">🎨</button><button data-a="nv" title="Visión nocturna (V)">🌙</button><button data-a="flash" title="Flash (F)">⚡</button>
        <button data-a="ev-" title="Menos luz (↓)">☀−</button><button data-a="ev+" title="Más luz (↑)">☀+</button><button data-a="rl" title="Inclinar (Q)">⟲</button><button data-a="rr" title="Inclinar (E)">⟳</button><button data-a="level" title="Enderezar">⊟</button></div>
      <button class="shoot" data-a="shoot" title="Hacer la foto"></button>
      <div class="zoom"><button data-a="z+">＋</button><input type="range" min="0" max="1000" value="0"><button data-a="z-">－</button></div>
      <canvas class="nvm"></canvas><div class="thumb" title="Ver la última foto"></div><div class="flash"></div>
      <div class="view"><img alt="Última foto"><small></small><div><button data-a="save">⬇ Descargar</button><button data-a="share">↗ Compartir</button><button data-a="close">Seguir</button></div></div>`;
    document.body.appendChild(el);
    this.slider = el.querySelector('.zoom input');
    this.slider.addEventListener('input', () => { this.zoom = ZMIN * (this.zMax / ZMIN) ** (this.slider.value / 1000); this.ui(); });
    this.hold = {};
    for (const b of el.querySelectorAll('button[data-a]')) {
      const a = b.dataset.a, repeat = ['rl', 'rr', 'z+', 'z-', 'ev-', 'ev+'].includes(a);
      const down = (e) => { e.preventDefault(); e.stopPropagation(); if (repeat) this.hold[a] = 0; else this.act(a); };
      const up = (e) => { if (repeat && this.hold[a] !== undefined) { if (this.hold[a] < 0.25) this.act(a); delete this.hold[a]; } e.preventDefault?.(); };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    }
    for (const sel of ['.zoom input', '.view', '.thumb']) for (const ev of ['touchstart', 'mousedown']) el.querySelector(sel).addEventListener(ev, e => e.stopPropagation(), { passive: true });
    el.querySelector('.thumb').addEventListener('pointerdown', e => { e.preventDefault(); this.openView(); });
    // ratón: con el puntero capturado, clic = foto; rueda = zoom
    const cv = renderer.domElement;
    cv.addEventListener('mousedown', e => { if (this.view && e.button === 0 && document.pointerLockElement === cv) this.shoot(); });
    addEventListener('wheel', e => { if (!this.view) return; this.setZoom(this.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }, { passive: true });
    // pellizco con dos dedos: zoom (y mientras tanto no se gira la cámara)
    let pinch = null;
    cv.addEventListener('touchstart', e => { if (this.view && e.touches.length === 2) { pinch = { d: dist(e.touches), z: this.zoom }; this.input && (this.input.lookBlock = true); } }, { passive: true });
    cv.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) this.setZoom(pinch.z * dist(e.touches) / pinch.d); }, { passive: true });
    const endPinch = e => { if (pinch && e.touches.length < 2) { pinch = null; if (this.input) this.input.lookBlock = false; } };
    cv.addEventListener('touchend', endPinch); cv.addEventListener('touchcancel', endPinch);
    // la cámara que lleva el personaje en las manos
    const body = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.5, metalness: 0.3 }), glass = new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.05, metalness: 0.9 });
    const g = this.prop = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.06), body); g.add(box);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.08, 0.07), body); grip.position.set(0.055, -0.003, 0.012); g.add(grip);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.07, 16), body); lens.rotation.x = Math.PI / 2; lens.position.set(-0.012, 0, 0.06); g.add(lens);
    const front = new THREE.Mesh(new THREE.CircleGeometry(0.025, 16), glass); front.position.set(-0.012, 0, 0.0955); g.add(front);
    const hump = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.045), body); hump.position.set(-0.012, 0.052, 0); g.add(hump);
    g.visible = false;
    const sb = document.getElementById('photob');
    if (sb) { const f = (e) => { e.preventDefault(); e.stopPropagation(); this.wantToggle = true; }; sb.addEventListener('click', f); sb.addEventListener('touchstart', f, { passive: false }); }
  }
  get view() { return this.active && this.t >= RAISE; }
  get fov() { return 2 * Math.atan(Math.tan(BASE_FOV * Math.PI / 360) / this.zoom) * 180 / Math.PI; }
  get zMax() { return Math.min(ZMAX, this.gear?.zoom || 2); }
  setZoom(z) {
    if (z > this.zMax + 0.01 && this.zoom >= this.zMax - 0.01 && !this._zt) { this._zt = 1; setTimeout(() => this._zt = 0, 6000); this.toast('🔭 Zoom al máximo', this.zMax < ZMAX ? 'Para acercar más compra un teleobjetivo en la tienda de fotos de Villardeciervos' : 'Ya tienes el mayor teleobjetivo'); }
    this.zoom = Math.max(ZMIN, Math.min(this.zMax, z)); this.slider.value = Math.round(1000 * Math.log(this.zoom / ZMIN) / Math.log(this.zMax / ZMIN)); this.ui();
  }
  // entrar / salir (solo a pie)
  toggle(player, camState, busy) {
    if (!this.active && busy) { this.toast('📷 Modo foto', busy); return; }
    this.active = !this.active; this.t = 0; this.closeView();
    if (this.active) {
      if (!this.prop.parent) player.mesh.add(this.prop);
      this.prop.visible = true; this.savedPitch = camState.pitch; camState.pitch = 0; this.near0 = this.camera.near; document.body.classList.add('photo');
      this.toast('📷 Modo foto', this.input?.touch ? 'Arrastra para encuadrar · pellizca o usa la barra para el zoom · el botón blanco hace la foto' : 'Clic o Espacio: foto · rueda: zoom · C para guardar la cámara');
    } else {
      this.prop.visible = false; this.el.classList.remove('on'); document.body.classList.remove('photo');
      camState.pitch = Math.max(this.savedPitch ?? 0.25, 0.15); this.roll = 0; this.renderer.domElement.style.filter = ''; if (this.near0) { this.camera.near = this.near0; this.camera.updateProjectionMatrix(); }
      if (this.input) this.input.lookBlock = false;
    }
  }
  act(a) {
    if (a === 'exit') this.wantToggle = true;
    else if (a === 'shoot') this.shoot();
    else if (a === 'grid') this.grid = !this.grid;
    else if (a === 'fmt') this.fmt = (this.fmt + 1) % FORMATS.length;
    else if (a === 'filter') this.filter = (this.filter + 1) % FILTERS.length;
    else if (a === 'nv') { if (!this.gear?.nv) { this.nv = false; this.toast('🌙 Visor nocturno', 'No tienes visor nocturno. Se compra en la tienda de fotos de Villardeciervos'); } else { this.nv = !this.nv; if (this.nv) this.toast('🌙 Visión nocturna', 'Se ve en la oscuridad y los animales cercanos salen marcados'); } }
    else if (a === 'flash') { if (!this.gear?.flash) { this.flashOn = false; this.toast('⚡ Flash', 'No tienes flash. Se compra en la tienda de fotos de Villardeciervos'); } else { this.flashOn = !this.flashOn; this.toast('⚡ Flash', this.flashOn ? 'Encendido: ilumina lo que tengas a menos de 25 m' : 'Apagado'); } }
    else if (a === 'ev-') this.ev = Math.max(-2, Math.round((this.ev - 0.33) * 3) / 3);
    else if (a === 'ev+') this.ev = Math.min(2, Math.round((this.ev + 0.33) * 3) / 3);
    else if (a === 'rl') this.roll = Math.max(-0.6, this.roll - 0.035);
    else if (a === 'rr') this.roll = Math.min(0.6, this.roll + 0.035);
    else if (a === 'level') this.roll = 0;
    else if (a === 'z+') this.setZoom(this.zoom * 1.25);
    else if (a === 'z-') this.setZoom(this.zoom / 1.25);
    else if (a === 'save') this.download();
    else if (a === 'share') this.share();
    else if (a === 'close') this.closeView();
    this.ui();
  }
  // teclas y mando del modo foto; se comen las pulsaciones para que no suban al coche, cambien la hora, etc.
  handle(input, dt) {
    this.input = input; const k = input.keys, P = input.pressed;
    this.t += dt;
    if (!this.view) { for (const c of [...P]) if (c !== 'KeyC' && c !== 'pad:up' && c !== 'KeyP') P.delete(c); return; }
    if (!this.el.classList.contains('on')) { this.el.classList.add('on'); this.ui(); }
    if (this.viewOpen) { if (input.wasPressed('Escape', 'Enter', 'Space', 'btn:jump', 'btn:action', 'KeyN')) this.closeView(); }
    else {
      if (input.wasPressed('Space', 'Enter', 'NumpadEnter', 'btn:action')) this.shoot();
      if (input.wasPressed('KeyG', 'btn:gear')) this.act('grid');
      if (input.wasPressed('KeyZ', 'KeyN')) this.act('fmt');
      if (input.wasPressed('KeyX', 'btn:radio')) this.act('filter');
      if (input.wasPressed('KeyV')) this.act('nv');
      if (input.wasPressed('KeyF')) this.act('flash');
      if (input.wasPressed('ArrowUp')) this.act('ev+');
      if (input.wasPressed('ArrowDown')) this.act('ev-');
      if (input.wasPressed('pad:down', 'KeyL')) this.act('level');
      if (input.wasPressed('btn:jump', 'Escape')) this.wantToggle = true;
    }
    const roll = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    if (roll) { this.roll = Math.max(-0.6, Math.min(0.6, this.roll + roll * dt * 0.5)); this.ui(); }
    const p = input.pad; if (p) {
      // con el dron los gatillos lo suben y bajan: el zoom va en los botones superiores (RB acerca, LB aleja)
      const z = (this.droneMode ? 0 : (p.rt || 0) - (p.lt || 0)) + (p.rb ? 1 : 0) - (p.lb ? 1 : 0); if (Math.abs(z) > 0.05) this.setZoom(this.zoom * Math.exp(z * dt * 1.6));
    }
    if (input.wasPressed('pad:left')) this.act('rl'); if (input.wasPressed('pad:right')) this.act('rr');
    const zk = (k.has('Equal') || k.has('NumpadAdd') ? 1 : 0) - (k.has('Minus') || k.has('NumpadSubtract') ? 1 : 0); if (zk) this.setZoom(this.zoom * Math.exp(zk * dt * 1.6));
    // botones mantenidos (zoom, inclinación, luz)
    for (const a in this.hold) {
      this.hold[a] += dt; if (this.hold[a] < 0.25) continue;
      if (a === 'z+' || a === 'z-') this.setZoom(this.zoom * Math.exp((a === 'z+' ? 1 : -1) * dt * 1.6));
      else if (a === 'rl' || a === 'rr') { this.roll = Math.max(-0.6, Math.min(0.6, this.roll + (a === 'rr' ? 1 : -1) * dt * 0.5)); this.ui(); }
      else if ((this.hold[a] % 0.3) < dt) this.act(a);
    }
    for (const c of [...P]) if (c !== 'KeyC' && c !== 'pad:up' && c !== 'KeyP') P.delete(c);
  }
  // postura: el personaje mira hacia donde apunta la cámara y la sostiene delante de la cara
  // andar despacio mientras se encuadra, para acercarse al animal (WASD, joystick o stick izquierdo; las flechas son la luz)
  walk(input) {
    if (!this.view || this.viewOpen) return this.still;
    const k = input.keys, p = input.pad, x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + input.move.x + (p ? p.lx : 0), y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) + input.move.y + (p ? p.ly : 0);
    const c = v => Math.max(-1, Math.min(1, v)) * 0.45;
    return { ...this.still, axes: () => ({ x: c(x), y: c(y) }) };
  }
  pose(player, camState) {
    player.heading = camState.yaw + Math.PI; player.mesh.rotation.y = player.heading;
    const p = player.mesh.userData.parts, k = Math.min(1, this.t / RAISE), e = k * k * (3 - 2 * k);
    if (p?.lShoulder) {
      const pitch = this.view ? THREE.MathUtils.clamp(camState.pitch, -0.8, 0.8) : 0;
      p.lShoulder.rotation.x = p.rShoulder.rotation.x = THREE.MathUtils.lerp(p.lShoulder.rotation.x, -1.25 + pitch * 0.6, e);
      p.lShoulder.rotation.z = -0.08 + 0.42 * e; p.rShoulder.rotation.z = 0.08 - 0.42 * e;
      p.lElbow.rotation.x = p.rElbow.rotation.x = -1.45 * e;
      if (p.head) p.head.rotation.x = pitch * 0.5 * e;
    }
    const eye = player.mesh.userData.eye || 1.75;
    this.prop.position.set(0, THREE.MathUtils.lerp(eye - 0.45, eye - 0.06, e), THREE.MathUtils.lerp(0.25, 0.2, e));
    this.prop.rotation.set(this.view ? camState.pitch : 0.3 * (1 - e), 0, 0);
  }
  // cámara del visor: a la altura de los ojos, con zoom e inclinación
  applyCamera(camera, player, camState, tmp, drone) {
    const cp = Math.cos(camState.pitch), eye = (player.mesh.userData.eye || 1.75) * player.scale;
    tmp.set(-Math.sin(camState.yaw) * cp, -Math.sin(camState.pitch), -Math.cos(camState.yaw) * cp);
    if (drone) camera.position.set(drone.pos.x, drone.pos.y - 0.2, drone.pos.z); // la cámara del dron, colgada debajo
    else camera.position.set(player.pos.x + tmp.x * 0.3, player.pos.y + eye, player.pos.z + tmp.z * 0.3);
    camera.up.set(0, 1, 0); camera.lookAt(camera.position.x + tmp.x, camera.position.y + tmp.y, camera.position.z + tmp.z);
    camera.rotateZ(-this.roll);
    camera.fov = this.fov; camera.near = 0.1; camera.updateProjectionMatrix();
    if (!drone) player.mesh.visible = false;
  }
  // visión nocturna: mucha más ganancia cuanto más oscuro (dark 0..1 lo pone el juego) y la imagen en verde
  get expMul() { return 2 ** this.ev * (this.nv ? 1.2 + 3 * (this.dark || 0) : 1); }
  get css() { return this.nv ? NV_FILTER : FILTERS[this.filter][1]; }
  // marcas sobre los animales en visión nocturna: recuadro y distancia
  drawMarks(cam, targets) {
    const cv = this.el.querySelector('.nvm'); this.el.classList.toggle('nv', !!(this.view && this.nv));
    if (!this.view || !this.nv) return;
    const W = innerWidth, H = innerHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    const v = new THREE.Vector3(), cp = cam.position, tanH = Math.tan(cam.fov * Math.PI / 360);
    g.lineWidth = 2.5; g.font = '700 12px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 3; const labels = [];
    for (const t of targets) {
      v.copy(t.pos); v.y += t.size * 0.4; const d = v.distanceTo(cp); if (d > 350) continue;
      v.project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, s = Math.max(14, t.size / (2 * d * tanH) * H * 0.75), a = Math.max(0.35, 1 - d / 350);
      g.strokeStyle = `rgba(255,240,90,${a})`; g.fillStyle = g.strokeStyle;
      const c = s * 0.35; // esquinas del recuadro
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(x + sx * s, y + sy * (s - c)); g.lineTo(x + sx * s, y + sy * s); g.lineTo(x + sx * (s - c), y + sy * s); g.stroke(); }
      if (!labels.some(([lx, ly]) => Math.abs(lx - x) < 60 && Math.abs(ly - y) < 30)) { labels.push([x, y]); g.fillText(`${Math.round(d)} m`, x, y + s + 14); }
    }
  }
  // recuadro del formato elegido dentro de la pantalla
  rect() {
    const W = innerWidth, H = innerHeight, f = FORMATS[this.fmt][1] || W / H;
    let w = W, h = W / f; if (h > H) { h = H; w = H * f; }
    return { x: (W - w) / 2, y: (H - h) / 2, w, h, f };
  }
  ui() {
    const el = this.el; if (!el.classList.contains('on')) return;
    const r = this.rect(), W = innerWidth, H = innerHeight, m = el.querySelectorAll('.mask');
    const set = (e, x, y, w, h) => { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = Math.max(0, w) + 'px'; e.style.height = Math.max(0, h) + 'px'; };
    set(m[0], 0, 0, W, r.y); set(m[1], 0, r.y + r.h, W, H - r.y - r.h); set(m[2], 0, r.y, r.x, r.h); set(m[3], r.x + r.w, r.y, W - r.x - r.w, r.h);
    set(el.querySelector('.frame'), r.x, r.y, r.w, r.h);
    el.classList.toggle('grid', this.grid);
    el.querySelector('.level').style.transform = `rotate(${(-this.roll * 180 / Math.PI).toFixed(1)}deg)`;
    el.querySelector('.level').style.display = Math.abs(this.roll) > 0.004 ? 'block' : 'none';
    el.querySelector('[data-a=grid]').classList.toggle('on', this.grid);
    el.querySelector('[data-a=filter]').classList.toggle('on', this.filter > 0);
    const ev = this.ev === 0 ? '0' : (this.ev > 0 ? '+' : '−') + Math.abs(this.ev).toFixed(1).replace('.', ',');
    el.querySelector('.info').innerHTML = `📷 <b>${this.zoom.toFixed(1).replace('.', ',')}×</b> · ${FORMATS[this.fmt][0]} · ${this.nv ? '🌙 Visión nocturna' : FILTERS[this.filter][0]}${this.flashOn ? ' · ⚡ flash' : ''} · luz ${ev}${Math.abs(this.roll) > 0.004 ? ` · ${Math.round(-this.roll * 180 / Math.PI)}°` : ''}${this.count ? ` · ${this.count} foto${this.count > 1 ? 's' : ''}` : ''}`;
    // el filtro se ve ya en el visor
    this.renderer.domElement.style.filter = this.view ? this.css : '';
    el.querySelector('[data-a=nv]').classList.toggle('on', !!this.nv); el.querySelector('[data-a=nv]').classList.toggle('lock', !this.gear?.nv);
    el.querySelector('[data-a=flash]').classList.toggle('on', !!this.flashOn); el.querySelector('[data-a=flash]').classList.toggle('lock', !this.gear?.flash);
  }
  shoot() { if (!this.view || this.pending) return; this.pending = true; }
  // la foto: se vuelve a dibujar la escena a alta resolución, solo el recuadro, con el filtro, y se guarda en JPEG
  capture() {
    this.pending = false;
    const R = this.renderer, cam = this.camera, cv = R.domElement, r = this.rect();
    const size = R.getSize(new THREE.Vector2()), pr = R.getPixelRatio(), aspect0 = cam.aspect, fov0 = cam.fov;
    const maxDim = Math.min(R.capabilities.maxTextureSize || 4096, 8192), long = Math.min(maxDim, this.isMobile ? 3072 : 4096);
    const W = Math.round(r.f >= 1 ? long : long * r.f), H = Math.round(r.f >= 1 ? long / r.f : long);
    // el recuadro recorta la pantalla: el ángulo vertical de la foto es el que se ve dentro del recuadro
    const screenA = size.x / size.y, vfov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * (r.h / size.y)) * 180 / Math.PI;
    let blobUrl = null;
    try {
      R.setPixelRatio(1); R.setSize(W, H, false); cam.aspect = W / H; cam.fov = vfov; cam.updateProjectionMatrix();
      const fl = this.flashOn && this.gear?.flash; if (fl) { cam.getWorldPosition(this.flashLight.position); this.flashLight.intensity = 120; }
      R.render(this.scene, cam); this.flashLight.intensity = 0;
      const out = document.createElement('canvas'); out.width = W; out.height = H;
      const g = out.getContext('2d'); g.filter = this.css; g.drawImage(cv, 0, 0, W, H);
      try { this.onShot?.(cam, out); } catch (e) { console.error(e); } // álbum de animales
      this.flash(); this.click();
      const name = 'valde-' + stamp() + '.jpg';
      out.toBlob(b => { if (!b) { this.toast('📷 Foto', 'No se ha podido guardar la foto'); return; } this.kept(b, name); }, 'image/jpeg', 0.93);
      void screenA; void blobUrl;
    } catch (e) { console.error(e); this.toast('📷 Foto', 'No se ha podido hacer la foto'); }
    finally { R.setPixelRatio(pr); R.setSize(size.x, size.y, false); cam.aspect = aspect0; cam.fov = fov0; cam.updateProjectionMatrix(); R.render(this.scene, cam); }
  }
  kept(blob, name) {
    if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
    this.lastBlob = blob; this.lastName = name; this.lastUrl = URL.createObjectURL(blob); this.count++;
    const th = this.el.querySelector('.thumb'); th.style.backgroundImage = `url("${this.lastUrl}")`; th.classList.add('on');
    this.ui(); this.download(true);
  }
  // descarga directa: en el navegador va a Descargas; en la app de Android, a Documentos/GTA Valde
  async download(auto = false) {
    const blob = this.lastBlob, name = this.lastName; if (!blob) return;
    const fs = window.Capacitor?.Plugins?.Filesystem;
    if (fs) {
      try {
        const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });
        await fs.writeFile({ path: 'GTA Valde/' + name, data, directory: 'DOCUMENTS', recursive: true });
        this.toast('📷 Foto guardada', 'En el móvil: Documentos › GTA Valde › ' + name); return;
      } catch (e) { console.warn(e); if (auto) { this.toast('📷 Foto hecha', 'Toca la miniatura para guardarla'); return; } }
    }
    // dentro de claude.ai el visor no deja descargar con <a download>: hay que pedirlo con la capacidad downloads
    const dl = window.claude?.use ? await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 1500))]) : null;
    if (dl) {
      try {
        await dl.save({ filename: name, data: blob });
        this.toast('📷 Foto guardada', `${name} · ${this.sizeTxt(blob)} en Descargas`);
      } catch (e) { this.toast('📷 Foto hecha', e?.code === 'declined' ? 'No guardada: toca la miniatura y Descargar' : 'Toca la miniatura para verla y guardarla'); }
      return;
    }
    try {
      const a = document.createElement('a'); a.href = this.lastUrl; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      this.toast('📷 Foto guardada', `${name} · ${this.sizeTxt(blob)} en Descargas (toca la miniatura para verla)`);
    } catch (_) { this.toast('📷 Foto hecha', 'Toca la miniatura para verla y guardarla'); }
  }
  async share() {
    const b = this.lastBlob; if (!b) return;
    const f = new File([b], this.lastName, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: 'GTA Valde' }); } catch (_) {} }
    else this.toast('↗ Compartir', 'Este navegador no deja compartir: usa Descargar o mantén pulsada la foto');
  }
  sizeTxt(b) { return b.size > 1e6 ? (b.size / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.round(b.size / 1e3) + ' kB'; }
  openView() {
    if (!this.lastUrl) return; const v = this.el.querySelector('.view'); v.querySelector('img').src = this.lastUrl;
    v.querySelector('small').textContent = `${this.lastName} · ${this.sizeTxt(this.lastBlob)} · mantén pulsada la foto para guardarla en la galería`;
    v.classList.add('on'); this.viewOpen = true; document.exitPointerLock?.();
  }
  closeView() { this.el.querySelector('.view')?.classList.remove('on'); this.viewOpen = false; }
  flash() { const f = this.el.querySelector('.flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 70); }
  // sonido del obturador: chasquido doble de cortinilla
  click() {
    const ctx = this.engine?.ctx; if (!ctx) return; const t = ctx.currentTime;
    for (const [dt, v, f] of [[0, 0.5, 3200], [0.075, 0.35, 2200]]) {
      const n = Math.floor(ctx.sampleRate * 0.03), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.18));
      const s = ctx.createBufferSource(); s.buffer = b; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.value = v; s.connect(bp); bp.connect(g); g.connect(ctx.destination); s.start(t + dt);
    }
  }
}
const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

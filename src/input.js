// botones del mando por acción (numeración estándar); se pueden cambiar en el menú de pausa
export const PAD_DEFAULT = { action: 0, jump: 1, gear: 2, radio: 3, run: 4, pause: 9, no: 8, gas: 7, rev: 6, view: 11 };
export const PAD_ACTS = [['action', 'Subir / bajar · aceptar'], ['jump', 'Saltar · freno'], ['gas', 'Acelerar'], ['rev', 'Frenar / marcha atrás'], ['run', 'Correr · turbo'], ['gear', 'Marcha corta / larga'], ['radio', 'Radio'], ['pause', 'Pausa'], ['no', 'Rechazar'], ['view', 'Vista 1ª / 3ª persona']];
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'];
// Entrada unificada: teclado + ratón en ordenador, joystick y botones táctiles en móvil.
export class Input {
  constructor(dom) {
    this.keys = new Set();
    this.move = { x: 0, y: 0 };      // joystick táctil (-1..1)
    this.look = { dx: 0, dy: 0 };    // giro de cámara acumulado
    this.buttons = { run: false, action: false, brake: false, jump: false, left: false, right: false, gas: false, rev: false };
    this.pressed = new Set();        // pulsaciones de un solo frame
    this.touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches); // un portátil con pantalla táctil pero con ratón es PC

    addEventListener('keydown', e => {
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    // Ratón: arrastrar para girar la cámara (o bloqueo de puntero al hacer clic)
    dom.addEventListener('click', () => { if (!this.touch && document.pointerLockElement !== dom) dom.requestPointerLock?.(); });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement === dom) { this.look.dx += e.movementX; this.look.dy += e.movementY; }
    });

    if (this.touch) this.#setupTouch(dom);
    // mando (Bluetooth, USB o los móviles con mando acoplado tipo Backbone/Kishi): se usa directamente, sin mapear
    this.pad = null; this.padPrev = [];
    this.padOn = false; // getGamepads solo se consulta cuando ya se ha visto un mando (en el visor de Android cuesta)
    addEventListener('gamepadconnected', () => { this.padOn = true; document.body.classList.add('pad'); });
    this.binds = { ...PAD_DEFAULT };
    try { Object.assign(this.binds, JSON.parse(localStorage.getItem('valde.pad') || '{}')); } catch (_) {}
    this.capture = null; // función que recibe el siguiente botón pulsado (para reasignar)
  }
  setBind(act, i) {
    for (const k in this.binds) if (this.binds[k] === i) this.binds[k] = this.binds[act]; // se intercambian si el botón ya estaba usado
    this.binds[act] = i; try { localStorage.setItem('valde.pad', JSON.stringify(this.binds)); } catch (_) {}
  }
  resetBinds() { this.binds = { ...PAD_DEFAULT }; try { localStorage.removeItem('valde.pad'); } catch (_) {} }

  // lectura del mando una vez por fotograma (distribución estándar: A abajo, B derecha, X izquierda, Y arriba)
  pollPad() {
    if (!this.padOn) return;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const g = pads.find(p => p.mapping === 'standard') || pads[0];
    if (!g) { if (this.pad) { this.pad = null; document.body.classList.remove('pad'); } return; }
    const dz = v => Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85; // zona muerta del stick
    const B = i => g.buttons[i]?.pressed || false, V = i => g.buttons[i]?.value || 0;
    // reasignando: el primer botón que se pulse se lo queda la acción elegida
    if (this.capture) {
      for (let i = 0; i < g.buttons.length; i++) { const on = B(i); if (on && !this.padPrev[i]) { const f = this.capture; this.capture = null; f(i); } this.padPrev[i] = on; }
      this.pad = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, run: false, brake: false, lb: false, rb: false }; return;
    }
    const k = this.binds;
    // (3.0) con un menú abierto, el mando es del menú (padnav.js): el juego no ve esas pulsaciones
    const sw = this.nav?.step(g);
    if (sw === 'all') {
      for (let i = 0; i < g.buttons.length; i++) { const on = B(i); if (on && !this.padPrev[i] && i === k.pause) this.pressed.add('KeyP'); this.padPrev[i] = on; }
      this.pad = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0, lt: 0, run: false, brake: false, lb: false, rb: false }; document.body.classList.add('pad'); return;
    }
    const p = this.pad = { lx: dz(g.axes[0] || 0), ly: -dz(g.axes[1] || 0), rx: dz(g.axes[2] || 0), ry: dz(g.axes[3] || 0), rt: V(k.gas), lt: V(k.rev), run: B(k.run), brake: B(k.jump), lb: B(4), rb: B(5) }; // lb / rb: botones superiores (zoom del dron en modo foto)
    document.body.classList.add('pad');
    // cámara con el stick derecho
    this.look.dx += this.padYaw ? 0 : p.rx * 16; this.look.dy += p.ry * 12; // (3.1.8) pilotando, el stick derecho gira el aparato (main.js pone padYaw)
    // pulsaciones: A acción (subir/bajar, aceptar), B saltar, X marcha, Y radio, Start pausa, Select rechazar, cruceta ◀ ▶ emisora
    const map = { [k.action]: 'btn:action', [k.jump]: 'btn:jump', [k.gear]: 'btn:gear', [k.radio]: 'btn:radio', [k.pause]: 'KeyP', [k.no]: 'KeyN', [k.view]: 'btn:view', 14: 'pad:left', 15: 'pad:right', 12: 'pad:up', 13: 'pad:down', 10: 'pad:ls' }; // (1.99) clic en el stick izquierdo: agacharse
    for (let i = 0; i < g.buttons.length; i++) { const on = B(i); if (on && !this.padPrev[i] && map[i] && !sw?.has(i)) this.pressed.add(map[i]); this.padPrev[i] = on; }
    // (1.94) mantener Select (el botón de rechazar) medio segundo abre el chat
    const now = performance.now();
    if (B(k.no)) { this.noAt ||= now; if (!this.noFired && now - this.noAt > 550) { this.noFired = true; this.pressed.add('pad:chat'); } }
    else { this.noAt = 0; this.noFired = false; }
  }

  #setupTouch(dom) {
    document.body.classList.add('touch');
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const R = 55;
    stick.addEventListener('touchstart', e => {
      const t = e.changedTouches[0]; stickId = t.identifier;
      const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2;
      this.#stickMove(t, sx, sy, R, knob); e.preventDefault();
    }, { passive: false });
    dom.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
      e.preventDefault();
    }, { passive: false });
    addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) this.#stickMove(t, sx, sy, R, knob);
        else if (t.identifier === lookId && !this.lookBlock) { this.look.dx += (t.clientX - lx) * 1.6; this.look.dy += (t.clientY - ly) * 1.6; lx = t.clientX; ly = t.clientY; }
      }
      if (!e.target.closest?.('#maps, #radio, #rankbox, #newsbox')) e.preventDefault(); // la lista de pueblos de salida sí se desplaza con el dedo
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.move.x = this.move.y = 0; knob.style.transform = ''; }
        if (t.identifier === lookId) lookId = null;
      }
    };
    addEventListener('touchend', end); addEventListener('touchcancel', end);

    for (const b of document.querySelectorAll('[data-btn]')) {
      const name = b.dataset.btn;
      b.addEventListener('touchstart', e => { this.buttons[name] = true; this.pressed.add('btn:' + name); b.classList.add('on'); e.preventDefault(); e.stopPropagation(); }, { passive: false });
      const up = e => { this.buttons[name] = false; b.classList.remove('on'); e.preventDefault(); };
      b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    }
  }

  #stickMove(t, sx, sy, R, knob) {
    let dx = t.clientX - sx, dy = t.clientY - sy;
    const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.move.x = dx / R; this.move.y = -dy / R;
  }

  // Ejes combinados teclado + joystick
  axes() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    x += this.move.x; y += this.driving ? 0 : this.move.y; // en coche el joystick solo es el volante
    const p = this.pad; if (p) { x += p.lx; y += this.driving ? p.rt - p.lt : p.ly; } // en coche: gatillo derecho acelera, izquierdo frena / marcha atrás
    const b = this.buttons; x += (b.right ? 1 : 0) - (b.left ? 1 : 0); y += (b.gas ? 1 : 0) - (b.rev ? 1 : 0);
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }
  get run() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.buttons.run || !!this.pad?.run || Math.hypot(this.pad?.lx || 0, this.pad?.ly || 0) > 0.95 || Math.hypot(this.move.x, this.move.y) > 0.95; }
  get brake() { return this.keys.has('Space') || this.buttons.brake || this.buttons.jump || !!this.pad?.brake; }
  wasPressed(...codes) { return codes.some(c => this.pressed.has(c)); }
  consumeLook() { const l = { ...this.look }; this.look.dx = this.look.dy = 0; return l; }
  endFrame() { this.pressed.clear(); }
}

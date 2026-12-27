// Mandos: teclado (flechas o WASD), ratón para mirar, mando (Xbox/PlayStation, mapeo estándar) y pantalla táctil.
// Todo acaba en el mismo estado: mover (x, y en -1..1), mirar (giro de cámara), correr, saltar.

const MUERTA = 0.18; // zona muerta de los sticks

export class Controles {
  constructor(lienzo) {
    this.teclas = new Set();
    this.mover = { x: 0, y: 0 }; this.mirar = { x: 0, y: 0 }; // mirar: radianes acumulados desde el último leer()
    this.correr = false; this.saltar = false; this.mando = false; this.tactil = false;
    this.raton = { x: 0, y: 0 };
    addEventListener('keydown', e => { this.teclas.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); });
    addEventListener('keyup', e => this.teclas.delete(e.code));
    addEventListener('blur', () => this.teclas.clear());
    // ratón: clic para capturarlo (como en los juegos de PC); también vale arrastrar sin capturar
    lienzo.addEventListener('click', () => { if (!this.tactil && document.pointerLockElement !== lienzo) lienzo.requestPointerLock?.(); });
    let arr = null;
    lienzo.addEventListener('mousedown', e => { arr = { x: e.clientX, y: e.clientY }; });
    addEventListener('mouseup', () => { arr = null; });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement === lienzo) { this.raton.x += e.movementX; this.raton.y += e.movementY; }
      else if (arr) { this.raton.x += e.clientX - arr.x; this.raton.y += e.clientY - arr.y; arr = { x: e.clientX, y: e.clientY }; }
    });
    this.tactilInit();
  }

  // táctil: media pantalla izquierda = joystick, derecha = mirar, botón de saltar
  tactilInit() {
    const joy = document.getElementById('joy'), bola = joy?.querySelector('i'), btnSalto = document.getElementById('bsalto');
    const dedos = new Map(); this.tm = { x: 0, y: 0 };
    const ini = e => {
      this.tactil = true; document.body.classList.add('tactil');
      for (const t of e.changedTouches) {
        if (t.target === btnSalto) { this.saltoTactil = true; continue; }
        const izq = t.clientX < innerWidth * 0.45;
        dedos.set(t.identifier, { izq, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY });
        if (izq && joy) { joy.style.left = t.clientX + 'px'; joy.style.top = t.clientY + 'px'; joy.classList.add('on'); }
      }
      e.preventDefault();
    };
    const mov = e => {
      for (const t of e.changedTouches) {
        const d = dedos.get(t.identifier); if (!d) continue;
        if (d.izq) {
          let dx = (t.clientX - d.x0) / 55, dy = (t.clientY - d.y0) / 55; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
          this.tm = { x: dx, y: -dy }; if (bola) bola.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
        } else { this.raton.x += (t.clientX - d.x) * 1.6; this.raton.y += (t.clientY - d.y) * 1.6; }
        d.x = t.clientX; d.y = t.clientY;
      }
      e.preventDefault();
    };
    const fin = e => {
      for (const t of e.changedTouches) {
        const d = dedos.get(t.identifier); dedos.delete(t.identifier);
        if (d?.izq) { this.tm = { x: 0, y: 0 }; joy?.classList.remove('on'); if (bola) bola.style.transform = ''; }
      }
    };
    addEventListener('touchstart', ini, { passive: false }); addEventListener('touchmove', mov, { passive: false });
    addEventListener('touchend', fin); addEventListener('touchcancel', fin);
  }

  // se llama una vez por fotograma
  leer(dt) {
    const k = this.teclas, t = c => k.has(c);
    let x = (t('KeyD') || t('ArrowRight') ? 1 : 0) - (t('KeyA') || t('ArrowLeft') ? 1 : 0);
    let y = (t('KeyW') || t('ArrowUp') ? 1 : 0) - (t('KeyS') || t('ArrowDown') ? 1 : 0);
    let correr = t('ShiftLeft') || t('ShiftRight'), saltar = t('Space');
    let mx = this.raton.x * 0.0035, my = this.raton.y * 0.0035; this.raton.x = this.raton.y = 0;
    if (this.tm) { x += this.tm.x; y += this.tm.y; if (Math.hypot(this.tm.x, this.tm.y) > 0.92) correr = true; }
    if (this.saltoTactil) { saltar = true; this.saltoTactil = false; }
    // mando: stick izquierdo mueve, derecho mira, A salta, B / gatillo derecho / pulsar stick corre
    for (const p of navigator.getGamepads?.() || []) {
      if (!p || !p.connected) continue;
      const ax = i => { const v = p.axes[i] || 0; return Math.abs(v) < MUERTA ? 0 : (v - Math.sign(v) * MUERTA) / (1 - MUERTA); };
      const b = i => !!p.buttons[i]?.pressed;
      if (ax(0) || ax(1) || ax(2) || ax(3) || p.buttons.some(q => q.pressed)) this.mando = true;
      x += ax(0); y -= ax(1);
      mx += ax(2) * 2.6 * dt; my += ax(3) * 1.8 * dt;
      if (b(0)) saltar = true;
      if (b(1) || b(7) || b(10)) correr = true;
      // cruceta como flechas
      if (b(12)) y += 1; if (b(13)) y -= 1; if (b(14)) x -= 1; if (b(15)) x += 1;
    }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    this.mover = { x, y }; this.mirar = { x: mx, y: my }; this.correr = correr; this.saltar = saltar;
    return this;
  }
}

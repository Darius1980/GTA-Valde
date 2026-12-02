// Mundo compartido (1.82, pedido de Darío): las casas, locales y garajes se venden una sola vez (los demás ven de
// quién es cada una) y los vehículos que deja un jugador en la calle (coches, avionetas y helicópteros) los ven
// todos donde los dejó y los puede coger cualquiera. Va con mundo.php, al lado de ranking.php y presencia.php.
// Sin servidor (dentro de claude.ai, o sin conexión) el juego sigue como antes: todo es solo tuyo.
const EVERY = 3, HOLD_EVERY = 10;
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

export class Mundo {
  constructor({ ranking }) {
    this.ranking = ranking;
    this.url = ranking.srv ? ranking.srv.replace(/ranking\.php$/, 'mundo.php') : null;
    this.ver = 0; this.p = {}; this.v = {}; this.wr = []; this.q = []; this.waits = [];
    this.t = 0; this.last = performance.now() / 1000 - 1.5; this.busy = false; this.fails = 0; this.ready = false; this.holdT = 0;
  }
  get on() { return !!this.url && !!this.ranking.cred; }
  get me() { return this.ranking.cred?.id || ''; }
  static vid() { return rid(); }
  // operación para el próximo aviso; now() la manda ya y espera la respuesta
  push(op) { if (this.on) { this.q.push(op); this.t = Math.min(this.t, 0.15); } }
  now(op, ms = 12000) {
    if (!this.on) return Promise.resolve({ off: 1 });
    return new Promise(res => {
      const w = { op, res, done: false }; this.waits.push(w); this.q.push(op); this.t = 0;
      setTimeout(() => { if (!w.done) { w.done = true; this.q = this.q.filter(o => o !== op); res({ error: 'sin conexión' }); } }, ms); // si no ha salido, ya no sale
    });
  }
  update(dt, holding) {
    if (!this.on || !this.ranking.name) return;
    const now = performance.now() / 1000; dt = Math.min(5, now - this.last); this.last = now; // reloj real (con pocos fotogramas el dt va recortado)
    this.t -= dt; this.holdT -= dt;
    // mientras llevo uno de los compartidos, cada 10 s digo dónde va (si cierro el juego, a los 90 s queda libre ahí)
    if (holding?.vid && this.holdT <= 0) { this.holdT = HOLD_EVERY; const o = holding.obj; this.q.push({ op: 'hold', vid: holding.vid, x: +o.pos.x.toFixed(2), y: +o.pos.y.toFixed(2), z: +o.pos.z.toFixed(2), h: +o.heading.toFixed(3) }); }
    if (this.t <= 0 && !this.busy) { this.t = this.fails > 3 ? 20 : EVERY; this.#sync(); }
  }
  async #sync() {
    this.busy = true;
    const ops = this.q.splice(0, 12), waits = this.waits.filter(w => ops.includes(w.op));
    const c = this.ranking.cred;
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, key: c.key, name: this.ranking.name, ver: this.ver, ops }), signal: ctl.signal }).finally(() => clearTimeout(to));
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(); this.fails = 0;
      ops.forEach((op, i) => { const w = waits.find(w => w.op === op); if (w && !w.done) { w.done = true; w.res(j.res?.[i] || {}); } });
      this.waits = this.waits.filter(w => !w.done);
      this.wr = Array.isArray(j.wr) ? j.wr : [];
      const fresh = j.p && j.v; if (fresh) { this.p = j.p; this.v = j.v; }
      this.ver = j.ver || this.ver; this.cash = j.cash | 0;
      const first = !this.ready; this.ready = true;
      this.onState?.({ first, fresh, res: j.res || [], ops });
    } catch (_) {
      this.fails++;
      // las que había que esperar fallan; el resto (aparcar, soltar...) se vuelve a intentar
      for (const w of waits) if (!w.done) { w.done = true; w.res({ error: 'sin conexión' }); }
      this.waits = this.waits.filter(w => !w.done);
      const keep = ops.filter(op => !waits.some(w => w.op === op) && op.op !== 'hold');
      this.q.unshift(...keep.slice(-10));
    }
    this.busy = false;
  }
}

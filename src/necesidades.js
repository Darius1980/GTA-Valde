// (2.0, Darío) comer y descansar: hambre, energía y vida van bajando poco a poco. Se come en bares, restaurantes,
// panaderías y tiendas (o en tu casa) y se descansa durmiendo en tu cama o con un café. Sin comer ni descansar baja la
// vida y, si llega a cero, te desmayas: te llevan al centro de salud y te cobran el traslado.
const FOOD_S = 120 * 60, ENERGY_S = 90 * 60; // (3.1.6, Darío: duran el doble) segundos de juego (reales) de lleno a vacío
const KEY = 'valde.needs';

export class Necesidades {
  constructor({ saved, toast, sound }) {
    Object.assign(this, { toast, sound });
    let s = saved; if (!s) { try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {} }
    this.food = s?.food ?? 85; this.energy = s?.energy ?? 90; this.life = s?.life ?? 100; this.warned = {};
    const el = this.el = document.createElement('div'); el.id = 'needs';
    el.innerHTML = '<span title="Hambre"><i>🍞</i><b><em></em></b></span><span title="Energía"><i>⚡</i><b><em></em></b></span><span title="Vida"><i>❤️</i><b><em></em></b></span>';
    const st = document.createElement('style');
    st.textContent = `#needs{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:2px 8px;margin:2px 0;pointer-events:none}
#needs span{display:flex;align-items:center;gap:4px;font:12px Valde, system-ui, sans-serif}#needs i{font-style:normal;width:16px;text-align:center}
#needs b{display:block;width:40px;height:7px;border-radius:4px;background:#0006;overflow:hidden;box-shadow:0 0 0 1px #0004}#needs em{display:block;height:100%;border-radius:4px;background:#47d16c;transition:width .4s}
#needs .low em{background:#e2a23a}#needs .crit em{background:#e2453a;animation:needsBlink 1s infinite}@keyframes needsBlink{50%{opacity:.4}}
body.photo #needs,body.drone #needs{display:none}`;
    document.head.appendChild(st); const money = document.getElementById('money'); if (money) money.after(el); else document.body.appendChild(el);
    this.bars = [...el.querySelectorAll('span')]; this.t = 0; this.draw();
  }
  get state() { return { food: Math.round(this.food), energy: Math.round(this.energy), life: Math.round(this.life) }; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} }
  // comer (f) y descansar (e), en puntos de 0 a 100
  eat(f) { this.food = Math.min(100, this.food + f); this.warned.food = false; this.draw(); this.save(); }
  rest(e) { this.energy = Math.min(100, this.energy + e); this.warned.energy = false; this.draw(); this.save(); }
  hurt(l) { this.life = Math.max(0, this.life - l); this.draw(); this.save(); } // (3.2.57) atropellos
  heal(l) { this.life = Math.min(100, this.life + l); this.draw(); this.save(); }
  // ¿puede correr? (sin energía, no)
  get tired() { return this.energy < 8; }
  update(dt, { running, paused, inside }) {
    if (paused) return null;
    this.food = Math.max(0, this.food - dt * 100 / FOOD_S);
    this.energy = Math.max(0, this.energy - dt * 100 / ENERGY_S * (running ? 1.8 : 1));
    if (this.food <= 0 || this.energy <= 0) this.life = Math.max(0, this.life - dt * (this.food <= 0 && this.energy <= 0 ? 0.25 : 0.125));
    else if (this.food > 45 && this.energy > 30) this.life = Math.min(100, this.life + dt * 0.08);
    const warn = (k, v, title, txt) => { if (v < 18 && !this.warned[k]) { this.warned[k] = true; this.toast(title, txt); this.sound?.('fail'); } };
    warn('food', this.food, '🍞 Tienes hambre', 'Come algo en un bar, un restaurante, una panadería o una tienda (o en tu casa, si tienes)');
    warn('energy', this.energy, '⚡ Estás cansado', 'Tómate un café o duerme en tu cama. Sin energía no puedes correr');
    if ((this.t += dt) > 0.5) { this.t = 0; this.draw(); }
    if ((this.st = (this.st || 0) + dt) > 20) { this.st = 0; this.save(); }
    if (this.life <= 0) { // desmayo
      this.food = Math.max(this.food, 45); this.energy = Math.max(this.energy, 50); this.life = 55; this.warned = {}; this.save(); this.draw();
      return 'faint';
    }
    return null;
  }
  draw() {
    [this.food, this.energy, this.life].forEach((v, i) => { const s = this.bars[i]; s.querySelector('em').style.width = Math.round(v) + '%'; s.className = v < 15 ? 'crit' : v < 35 ? 'low' : ''; });
  }
}

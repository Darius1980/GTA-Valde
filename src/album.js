// Álbum de animales: cada foto del modo foto mira qué animales salen bien encuadrados (cerca, grandes y sin una
// casa delante). El primero de cada especie queda "capturado" en el álbum con su foto en miniatura y da dinero.
// Además hay encargos: el periódico paga por la foto de un animal concreto.
import * as THREE from 'three';
import { SPECIES } from './wildlife.js';
import { act } from './actividad.js';

const KEY = 'valde.album';
export const ALL = {
  gato: { name: 'Gato', icon: '🐈', hint: 'Por las calles del pueblo.' },
  perro: { name: 'Perro', icon: '🐕', hint: 'Por las calles, o el del pastor junto al rebaño.' },
  gallina: { name: 'Gallina', icon: '🐔', hint: 'Junto a los corrales de las afueras.' },
  oveja: { name: 'Oveja', icon: '🐑', hint: 'El rebaño pasta en una ladera, con su pastor.' },
  ciervo: { name: 'Ciervo', icon: '🦌', hint: 'Al atardecer, junto a la carretera de entrada a Val de Santa María.' },
  ...Object.fromEntries(Object.entries(SPECIES).map(([k, s]) => [k, { name: s.name, icon: s.icon, hint: s.hint }])),
};
export const PAY = { gato: 20, perro: 20, gallina: 20, oveja: 30, ciervo: 80, lobo: 200, zorro: 90, jabali: 90, corzo: 80, conejo: 60, buitre: 120, venado: 130, liebre: 70, perdiz: 60, tejon: 140, gatomontes: 250, aguila: 180 };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Album {
  constructor({ toast, pay, sound, colliders }) {
    Object.assign(this, { toast, pay, sound, colliders });
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    this.d = Object.assign({ got: {}, req: null, done: 0, roll: [] }, d && typeof d === 'object' ? d : {});
    this.reqT = this.d.req ? 0 : 20;
    this.last = {}; // última foto de cada animal en esta partida, para poder cambiar la del álbum // el primer encargo llega a los pocos segundos
  }
  // carrete: fotos de animales para vender en la tienda de fotos ({k, q}: animal y calidad de 0 a 1)
  get roll() { return Array.isArray(this.d.roll) ? this.d.roll : (this.d.roll = []); }
  set roll(v) { this.d.roll = v; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (_) {} }
  get count() { return Object.keys(this.d.got).length; }
  get total() { return Object.keys(ALL).length; }
  // línea de la misión en pantalla
  // (3.3.8) en el botón 📋 Encargos en vez de en la línea de la misión
  encargo() { const r = this.d.req, a = r && ALL[r.k]; return a ? { id: 'foto:' + r.k, icon: '📸', title: `Foto de ${a.icon} ${a.name.toLowerCase()} para el periódico`, sub: a.hint, pay: r.pay } : null; }
  line() { const r = this.d.req; return r ? `📸 Encargo: foto de ${ALL[r.k].icon} <b>${ALL[r.k].name.toLowerCase()}</b> · ${r.pay} €` : ''; }
  update(dt) {
    if (this.d.req) return;
    this.reqT -= dt;
    if (this.reqT <= 0) {
      // un animal que aún no tienes, si queda alguno; si no, cualquiera de los salvajes
      const wild = Object.keys(SPECIES), miss = Object.keys(ALL).filter(k => !this.d.got[k]), pool = miss.length ? miss : wild;
      const k = pool[Math.random() * pool.length | 0], pay = Math.round((PAY[k] * 1.5 + 30) / 10) * 10;
      this.d.req = { k, pay }; this.save();
      this.toast(`📸 Encargo del periódico: ${ALL[k].name}`, `Pagan ${pay} € por una buena foto. ${ALL[k].hint}`);
    }
  }
  // tras sacar una foto: cam es la cámara con la que se ha hecho, canvas la foto, targets lo que hay en el mundo
  check(cam, canvas, targets) {
    const ctx = this.ctx?.() || {}, dark = (ctx.dark || 0) > 0.55 && !ctx.nv; let tooDark = 0; // de noche hace falta visor o flash (de cerca)
    const seen = new Map(), v = new THREE.Vector3(), cp = cam.getWorldPosition(new THREE.Vector3()), tanH = Math.tan(cam.fov * Math.PI / 360);
    for (const t of targets) {
      v.copy(t.pos); v.y += t.size * 0.4;
      const d = v.distanceTo(cp); if (d > 400) continue;
      const frac = t.size / (2 * d * tanH); if (frac < 0.05) continue; // demasiado pequeño en la foto
      const ndc = v.clone().project(cam); if (Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95 || ndc.z > 1) continue;
      if (dark && !(ctx.flash && d < 25)) { tooDark++; continue; }
      if (this.colliders && this.colliders.raycast(cp.x, cp.z, v.x, v.z) < Math.max(0, 1 - 1.5 / d) && v.y - cp.y < 20) continue; // una casa delante
      const s = (1 - Math.hypot(ndc.x, ndc.y) * 0.4) * Math.min(1, frac * 4);
      if (!seen.has(t.kind) || seen.get(t.kind) < s) seen.set(t.kind, s);
    }
    if (!seen.size) { if (tooDark) this.toast('🌑 Demasiado oscuro', ctx.flash ? 'El flash solo llega a 25 m: acércate más o usa un visor nocturno' : 'De noche necesitas flash o visor nocturno. Se compran en la tienda de fotos de Villardeciervos'); return; }
    for (const [k, q] of seen) if (ALL[k]) { this.roll.push({ k, q: Math.round(Math.max(0, Math.min(1, q)) * 100) / 100 }); if (this.roll.length > 40) this.roll.shift(); }
    this.save();
    let thumb = null;
    const mk = () => thumb ??= (() => { const W = 240, H = Math.round(W * canvas.height / canvas.width), c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(canvas, 0, 0, W, H); return c.toDataURL('image/jpeg', 0.7); })();
    const msgs = [];
    for (const k of seen.keys()) {
      if (!ALL[k]) continue;
      this.last[k] = { t: Date.now(), img: mk() };
      if (!this.d.got[k]) {
        this.d.got[k] = { t: Date.now(), img: mk() }; this.pay(PAY[k] || 20); act('foto', `${ALL[k].icon} ${ALL[k].name.toLowerCase()}`);
        msgs.push([`📒 ¡Nuevo en el álbum: ${ALL[k].icon} ${ALL[k].name}!`, `+${PAY[k] || 20} € · llevas ${this.count} de ${this.total} animales`]);
      }
      const r = this.d.req;
      if (r && r.k === k) {
        this.pay(r.pay); this.d.req = null; this.d.done++; act('encargo', `${ALL[k].icon} ${ALL[k].name.toLowerCase()}`); this.reqT = 60 + Math.random() * 60;
        msgs.push([`📸 ¡Encargo cumplido!`, `El periódico te paga ${r.pay} € por la foto del ${ALL[k].name.toLowerCase()}`]);
      }
    }
    if (!msgs.length) { const k = [...seen.keys()][0]; this.toast(`${ALL[k]?.icon || '📷'} ${ALL[k]?.name || 'Animal'}`, `Ya lo tienes en el álbum. Foto al carrete: véndela en la tienda de fotos (${this.roll.length} en el carrete)`); return; }
    this.save(); this.sound?.('ok');
    msgs.forEach(([a, b], i) => setTimeout(() => this.toast(a, b), i * 3600));
  }
  // ventana del álbum (menú de pausa)
  show() {
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox';
    const r = this.d.req;
    box.innerHTML = `<div class="rk"><div class="rkh"><b>📒 Álbum de animales</b><button data-r="x">✕</button></div>
      <p>${this.count} de ${this.total} capturados. Sácales una foto con el modo foto (📷 o C): tienen que verse grandes y sin nada delante.</p>
      ${r ? `<p class="req">📸 Encargo: ${ALL[r.k].icon} ${esc(ALL[r.k].name)} · <b>${r.pay} €</b></p>` : ''}
      <div class="ag">${Object.entries(ALL).map(([k, a]) => { const g = this.d.got[k];
        const nw = g && this.last[k] && this.last[k].img !== g.img ? this.last[k] : null;
        return `<div class="ac ${g ? 'got' : ''}" data-k="${k}">${g ? `<img src="${g.img}" alt="">` : `<i>${a.icon}</i>`}<b>${g ? '' : '? '}${esc(a.name)}</b><small>${g ? new Date(g.t).toLocaleDateString('es') : esc(a.hint)}</small>${nw ? `<div class="nw"><img src="${nw.img}" alt=""><button data-use="${k}">Usar la última foto</button></div>` : ''}</div>`; }).join('')}</div></div>`;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    for (const b of box.querySelectorAll('[data-use]')) b.addEventListener('click', () => {
      const k = b.dataset.use, card = b.closest('.ac'); this.d.got[k] = { ...this.last[k] }; this.save();
      card.querySelector(':scope > img').src = this.d.got[k].img; card.querySelector('small').textContent = new Date(this.d.got[k].t).toLocaleDateString('es'); b.parentElement.remove();
      this.sound?.('ok');
    });
  }
}

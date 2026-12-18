// Tienda de fotos (Villardeciervos): se compra el equipo de la cámara (teleobjetivos, flash, visor nocturno) y se
// venden las fotos de animales que llevas en el carrete. El equipo se guarda en valde.gear.
import { ALL, PAY } from './album.js';
import { act } from './actividad.js';

const KEY = 'valde.gear';
export const FOTO_SHOP = { xy: [-6271.2, 2450.6], name: 'Foto Ciervo', tipo: 'foto' }; // Calle Renova, junto a la plaza
const ITEMS = [
  { id: 'z10', icon: '🔭', name: 'Teleobjetivo 10×', desc: 'Acerca hasta 10 aumentos (la cámara de serie llega a 2×)', price: 150, has: g => g.zoom >= 10, buy: g => { g.zoom = Math.max(g.zoom, 10); } },
  { id: 'z20', icon: '🔭', name: 'Teleobjetivo 20×', desc: 'Hasta 20 aumentos, para los animales más desconfiados', price: 400, has: g => g.zoom >= 20, buy: g => { g.zoom = 20; }, needs: g => g.zoom >= 10 },
  { id: 'flash', icon: '⚡', name: 'Flash', desc: 'De noche ilumina lo que tengas a menos de 25 m (tecla F o ⚡)', price: 80, has: g => g.flash, buy: g => { g.flash = true; } },
  { id: 'drone', icon: '🛸', name: 'Dron', desc: 'Vuela hasta 300 m de ti con la cámara: fotos desde el aire sin que los animales te vean (tecla B o 🛸)', price: 600, has: g => g.drone, buy: g => { g.drone = true; document.getElementById('droneb')?.style.removeProperty('display'); } },
  { id: 'dronexl', icon: '🛰️', name: 'Dron de largo alcance', desc: 'Vuela hasta 5 km de ti durante 2 horas, más rápido y más alto: para recorrer la comarca desde el aire (tecla B o 🛸)', price: 2500, has: g => g.droneXL, buy: g => { g.drone = g.droneXL = true; document.getElementById('droneb')?.style.removeProperty('display'); } },
  { id: 'nv', icon: '🌙', name: 'Visor nocturno', desc: 'Ves en la oscuridad a cualquier distancia y marca los animales cercanos (tecla V o 🌙)', price: 350, has: g => g.nv, buy: g => { g.nv = true; } },
];
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// lo que te pagan por una foto del carrete: según el animal y lo bien que salga (q de 0 a 1)
export const photoPrice = (k, q) => Math.max(2, Math.round((PAY[k] || 20) * 0.25 * (0.6 + 0.8 * q)));

export class FotoShop {
  constructor({ album, money, toast, sound }) {
    Object.assign(this, { album, money, toast, sound });
    let g = null; try { g = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    this.gear = Object.assign({ zoom: 2, nv: false, flash: false, drone: false, droneXL: false }, g && typeof g === 'object' ? g : {});
    if ((this.gear.zv || 1) < 2) { this.gear.zoom = this.gear.zoom >= 10 ? 20 : this.gear.zoom >= 5 ? 10 : this.gear.zoom; this.gear.zv = 2; this.save(); } // antes eran de 5× y 10×
    if (this.gear.drone) document.getElementById('droneb')?.style.removeProperty('display');
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.gear)); } catch (_) {} }
  show() {
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const draw = () => {
      const g = this.gear, roll = this.album.roll, total = roll.reduce((a, r) => a + photoPrice(r.k, r.q), 0), m = this.money.get();
      box.innerHTML = `<div class="rk"><div class="rkh"><b>📷 Foto Ciervo</b><button data-r="x">✕</button></div>
        <p>Tienes <b>${m} €</b>.</p>
        <h4>Equipo</h4><div class="it">${ITEMS.map(it => { const has = it.has(g), locked = it.needs && !it.needs(g);
          return `<div class="ii ${has ? 'got' : ''}"><i>${it.icon}</i><div><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></div>${has ? '<span>✔ Lo tienes</span>' : `<button data-buy="${it.id}" ${locked || m < it.price ? 'disabled' : ''}>${locked ? 'Antes el 10×' : `Comprar · ${it.price} €`}</button>`}</div>`; }).join('')}</div>
        <h4>Vender fotos</h4>
        ${roll.length ? `<p>Llevas ${roll.length} foto${roll.length > 1 ? 's' : ''} de animales en el carrete.</p>
          <div class="rl">${roll.map(r => `<span>${ALL[r.k]?.icon || '📷'} ${photoPrice(r.k, r.q)} €</span>`).join('')}</div>
          <button data-sell class="pri">Venderlas todas · ${total} €</button>` : '<p>No llevas fotos de animales. Hazlas con el modo foto (📷 o C): cuanto más grande y centrado salga el animal, más te pagan.</p>'}
      </div>`;
      box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
      for (const b of box.querySelectorAll('[data-buy]')) b.addEventListener('click', () => {
        const it = ITEMS.find(i => i.id === b.dataset.buy); if (!it || this.money.get() < it.price) return;
        this.money.add(-it.price); act('compra', `${it.icon} ${it.name.toLowerCase()}`); it.buy(this.gear); this.save(); this.sound?.('ok'); this.toast(`${it.icon} ${it.name}`, `Comprado por ${it.price} €`); draw();
      });
      box.querySelector('[data-sell]')?.addEventListener('click', () => {
        const n = this.album.roll.length; if (!n) return;
        this.money.add(total); this.album.roll = []; this.album.save(); this.sound?.('ok'); this.toast('📷 Fotos vendidas', `${n} foto${n > 1 ? 's' : ''}: +${total} €`); draw();
      });
    };
    draw(); document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
}

// (3.0, Darío) al pedir en la barra o en el mostrador de un bar, restaurante o tienda del pueblo sale la carta:
// se elige qué tomar, comer o comprar (antes te ponían algo al azar). Cada cosa llena el hambre (🍞), la energía (⚡)
// o la vida (❤️) en lo que dice. Se puede pedir varias veces sin cerrar; con el mando se mueve con la cruceta y A pide.
import { saleHtml, bindSale } from './carta.js';
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// [icono, nombre, precio €, hambre, energía, vida, qué dice al pedirlo]
const CARTA = {
  bar: [['☕', 'Café con leche', 1, 3, 20], ['☕', 'Café solo', 1, 1, 22], ['🍺', 'Caña', 2, 5, 0], ['🍷', 'Vino de la tierra', 2, 4, 0],
    ['🥤', 'Refresco', 2, 5, 5], ['🍢', 'Pincho de tortilla', 3, 18, 0], ['🧀', 'Ración de queso zamorano', 6, 25, 0],
    ['🥪', 'Bocadillo de jamón', 5, 30, 0], ['🥘', 'Ración de chorizo a la sidra', 6, 28, 0]],
  restaurante: [['🍽️', 'Menú del día', 12, 60, 5], ['🔥', 'Asado de leña', 18, 70, 5], ['🥣', 'Sopa de ajo', 5, 30, 5], ['🐟', 'Truchas a la zamorana', 14, 50, 0],
    ['🥗', 'Ensalada de la huerta', 6, 25, 0], ['🍮', 'Flan de la casa', 3, 12, 0], ['🍷', 'Vino de Toro', 3, 4, 0], ['☕', 'Café', 2, 3, 20]],
  panaderia: [['🥖', 'Barra de pan', 1, 15, 0], ['🧁', 'Magdalenas', 3, 15, 5], ['🍩', 'Rosca', 4, 20, 5], ['🥐', 'Bollería', 3, 15, 5], ['🥧', 'Empanada', 6, 35, 0], ['☕', 'Café', 2, 3, 20]],
  carniceria: [['🌭', 'Chorizo', 4, 22, 0], ['🥩', 'Chuletas', 8, 40, 0], ['🍖', 'Lomo embuchado', 7, 30, 0], ['🥓', 'Panceta', 5, 25, 0]],
  pescaderia: [['🐟', 'Truchas', 7, 35, 0], ['🦑', 'Calamares', 6, 30, 0], ['🦐', 'Gambas', 9, 30, 0]],
  farmacia: [['🩹', 'Tiritas', 2, 0, 0, 8], ['🍬', 'Caramelos para la tos', 2, 2, 0, 3], ['🧃', 'Suero y vitaminas', 4, 0, 10, 20], ['💊', 'Botiquín de viaje', 8, 0, 0, 40]],
  ferreteria: [['🔦', 'Linterna', 6], ['🧤', 'Guantes de trabajo', 4], ['🔩', 'Tornillos', 2]],
  tienda: [['💧', 'Botella de agua', 1, 2, 5], ['🍪', 'Galletas', 2, 12, 0], ['📰', 'El periódico', 2], ['🥤', 'Refresco', 2, 5, 5],
    ['🍫', 'Chocolatina', 1, 8, 5], ['🍎', 'Fruta', 2, 12, 0], ['🥪', 'Bocadillo', 5, 30, 0], ['🍞', 'Pan de molde', 2, 15, 0]],
};

export function cartaDe(r) { return CARTA[r.tipo] || (r.kind === 'bar' ? CARTA.bar : CARTA.tienda); }

// muestra la carta de un local; wallet = { money }, needs = Necesidades
export function showCarta(r, { wallet, needs, toast, sound, sale = null, items: only = null, k = 1, note = '' }) { // (3.3.45) k: precio (tu propio negocio, a mitad); note: línea bajo el saldo // sale: «Adquirir el local» (2.9.8)
  document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
  const items = only || cartaDe(r), bar = r.kind === 'bar' || r.tipo === 'restaurante';
  const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox cartabox';
  const pr = (it) => Math.max(1, Math.round(it[2] * k));
  const fx = ([, , , f = 0, e = 0, l = 0]) => [f && `🍞 +${f}`, e && `⚡ +${e}`, l && `❤️ +${l}`].filter(Boolean).join(' · ');
  const draw = () => {
    const m = wallet.money, st = box.querySelector('.rk')?.scrollTop || 0;
    box.innerHTML = `<div class="rk"><div class="rkh"><b>${esc(r.icon || '🏪')} ${esc(r.name || 'Tienda')}</b><button data-r="x">✕</button></div>
      <p>${bar ? '¿Qué vas a tomar?' : '¿Qué te pongo?'} Tienes <b>${m} €</b>.${note ? ' ' + esc(note) : ''}</p>
      ${items.length ? `<div class="it">${items.map((it, i) => `<div class="ii"><i>${it[0]}</i><div><b>${esc(it[1])}</b>${fx(it) ? `<small>${fx(it)}</small>` : ''}</div><button data-c="${i}" ${m < pr(it) ? 'disabled' : ''}>${pr(it)} €</button></div>`).join('')}</div>
      <p><small>🍞 hambre · ⚡ energía · ❤️ vida. Puedes pedir varias cosas.</small></p>` : ''}${saleHtml(sale, m)}<p class="padtip">🎮 Cruceta: elegir · A: pedir · B: cerrar</p></div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove()); bindSale(box, sale); box.querySelector('.rk').scrollTop = st;
    for (const b of box.querySelectorAll('[data-c]')) b.addEventListener('click', () => {
      const it = items[+b.dataset.c]; if (!it) return; const [ic, n, , f = 0, e = 0, l = 0] = it, c = pr(it);
      if (wallet.money < c) { toast(`${r.icon || '🏪'} ${r.name}`, 'No te llega el dinero'); sound?.('fail'); return; }
      wallet.money -= c; if (f) needs?.eat(f); if (e) needs?.rest(e); if (l) needs?.heal(l);
      toast(`${ic} ${n}`, `${bar && (f || e) ? 'Te lo tomas' : 'Comprado'}: -${c} €`); sound?.('ok');
      draw();
    });
  };
  draw(); document.body.appendChild(box);
  for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
  for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  return box;
}

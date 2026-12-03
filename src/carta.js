// (2.9.8, Darío) carta del mostrador: se elige qué comer o beber en vez de salir algo al azar
const CARTA = {
  bar: [['☕', 'Café con leche', 1], ['🍷', 'Vino de la tierra', 2], ['🍺', 'Caña', 2], ['🍳', 'Pincho de tortilla', 3], ['🥪', 'Bocadillo', 5]],
  panaderia: [['🥖', 'Barra de pan', 1], ['🧁', 'Magdalenas', 3], ['🥯', 'Rosca', 4]],
  carniceria: [['🌭', 'Chorizo', 4], ['🥩', 'Chuletas', 8]],
  farmacia: [['🩹', 'Tiritas', 2], ['🍬', 'Caramelos para la tos', 2]],
  tienda: [['💧', 'Botella de agua', 1], ['🍪', 'Galletas', 2], ['📰', 'Periódico', 2]],
};
// adquirir el local: va al final de la carta y pide confirmación con un segundo toque
export const saleHtml = (sale, money) => sale ? `<h4>🔑 Adquirir el local</h4><div class="it"><div class="ii"><i>🏪</i><div><b>Comprar este negocio</b><small></small></div><button data-local ${money < sale.price ? 'disabled' : ''}>${sale.price} €</button></div></div>` : '';
export function bindSale(box, sale) {
  const b = box.querySelector('[data-local]'); if (!b || !sale) return;
  b.parentElement.querySelector('small').textContent = sale.text; // lleva el nombre de otro jugador
  b.addEventListener('click', () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `¿Seguro? ${sale.price} €`; return; } box.remove(); sale.go(); });
}
// lo que no se come no quita el hambre
const NO_COMIDA = ['Tiritas', 'Periódico'];

export function counterMenu({ title, tipo, bar, wallet, needs, toast, sound, sale = null, items = null }) {
  document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
  items ||= bar ? CARTA.bar : CARTA[tipo] || CARTA.tienda;
  const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
  const draw = () => {
    const m = wallet.money, st = box.querySelector('.rk')?.scrollTop || 0;
    box.innerHTML = `<div class="rk"><div class="rkh"><b></b><button data-r="x">✕</button></div><p>Tienes <b>${m} €</b>.</p>
      <div class="it">${items.map(([ic, n, c], i) => `<div class="ii"><i>${ic}</i><div><b>${n}</b></div><button data-i="${i}" ${m < c ? 'disabled' : ''}>${c} €</button></div>`).join('')}</div>${saleHtml(sale, m)}</div>`;
    bindSale(box, sale);
    box.querySelector('.rkh b').textContent = title; // el nombre del local lo puede haber puesto otro jugador
    box.querySelector('.rk').scrollTop = st;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    for (const e of box.querySelectorAll('[data-i]')) e.addEventListener('click', () => {
      const [ic, n, c] = items[e.dataset.i]; if (wallet.money < c) return;
      wallet.money -= c; if (!NO_COMIDA.includes(n)) needs.eat(c * 6); if (n.startsWith('Café')) needs.rest(15);
      toast(`${ic} ${n}`, `-${c} €`); sound('ok'); draw();
    });
  };
  draw(); document.body.appendChild(box);
  for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
  for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
}

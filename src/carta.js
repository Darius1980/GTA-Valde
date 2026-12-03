// (2.9.8, Darío) «Adquirir el local» al final de la carta del mostrador (la carta está en compra.js)
// adquirir el local: va al final de la carta y pide confirmación con un segundo toque
export const saleHtml = (sale, money) => sale ? `<h4>🔑 Adquirir el local</h4><div class="it"><div class="ii"><i>🏪</i><div><b>Comprar este negocio</b><small></small></div><button data-local ${money < sale.price ? 'disabled' : ''}>${sale.price} €</button></div></div>` : '';
export function bindSale(box, sale) {
  const b = box.querySelector('[data-local]'); if (!b || !sale) return;
  b.parentElement.querySelector('small').textContent = sale.text; // lleva el nombre de otro jugador
  b.addEventListener('click', () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `¿Seguro? ${sale.price} €`; return; } box.remove(); sale.go(); });
}

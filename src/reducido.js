// (3.3.37, Darío) Versión ligera para móviles normalitos: el mundo de 96 x 80 km se recorta a un círculo alrededor del
// pueblo donde empiezas. Lo de fuera ni se construye ni se guarda en memoria (carreteras, casas, encinas, pueblos, agua,
// fotos de detalle, teselas de fuera y campos). El relieve lejano sí se queda entero (es poco y da el horizonte).
// Para ir a un pueblo más lejos se vuelve a cargar empezando allí.

export const RADIO = 12000; // m que se pueden recorrer desde el pueblo de salida
const MARGEN = 1600; // y lo que se ve más allá del borde (la niebla de la calidad baja llega a ~1,1 km)

// ¿se elige el mundo reducido? Lo que diga el jugador manda; si no, según la prueba del aparato
export function quiereReducido({ level, isIOS }) {
  let pref = null; try { pref = localStorage.getItem('valde.mundo'); } catch (_) {}
  if (pref === 'completo') return false;
  if (pref === 'reducido') return true;
  const dm = navigator.deviceMemory, heap = performance.memory?.jsHeapSizeLimit;
  return level === 'baja' || level === 'no' || isIOS || (dm && dm <= 4) || (heap && heap < 1.1e9);
}
export function guardaMundo(v) { try { localStorage.setItem('valde.mundo', v); } catch (_) {} }

// España (caja del mapa + máscara en RLE) sin haber bajado aún outer.json: la que lleva mapa.json
export function insideFromMapa(mapa) {
  const S = mapa?.spain, [x0, x1, z0, z1] = mapa?.box || [-1e9, 1e9, -1e9, 1e9];
  let mask = null;
  return (x, z) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    if (!S?.rle) return true;
    if (!mask) { mask = new Uint8Array(S.nx * S.nz); S.rle.forEach((row, j) => { let k = j * S.nx, v = 1; for (const len of row) { if (v) mask.fill(1, k, k + len); k += len; v ^= 1; } }); }
    const i = Math.round((x - S.origin[0]) / S.cell), j = Math.round((z - S.origin[1]) / S.cell);
    return i >= 0 && j >= 0 && i < S.nx && j < S.nz && mask[j * S.nx + i] === 1;
  };
}

// recorta los datos de la comarca (outer.json) al círculo de centro (cx, cz)
export function recortaComarca(od, cx, cz, R = RADIO) {
  const RC = R + MARGEN, R2 = RC * RC, near = (x, z, m = 0) => (x - cx) ** 2 + (z - cz) ** 2 < (RC + m) ** 2;
  const anyNear = (p, m = 0) => { for (const q of p) if (near(q[0], q[1], m)) return true; return false; };
  const n0 = { roads: od.roads.length, b: od.groups.reduce((s, g) => s + g.b.length, 0), trees: od.trees.length };
  od.roads = od.roads.filter(r => anyNear(r.p)); // una carretera que entra en el círculo va entera (las más largas, ~14 km)
  for (const g of od.groups) g.b = g.b.filter(b => near(b.p[0][0], b.p[0][1]));
  od.groups = od.groups.filter(g => g.b.length);
  od.trees = od.trees.filter(t => (t[0] - cx) ** 2 + (t[1] - cz) ** 2 < R2);
  od.places = (od.places || []).filter(p => near(p.c[0], p.c[1]));
  if (od.water) {
    od.water.polys = od.water.polys.filter(w => { // la caja del embalse toca el círculo
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of w.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return near(Math.max(x0, Math.min(cx, x1)), Math.max(z0, Math.min(cz, z1)));
    });
    od.water.rivers = od.water.rivers.filter(r => anyNear(r.p));
  }
  od.detail = (od.detail || []).filter(d => near(d.c[0], d.c[1], 1600));
  if (od.ext) { const T = od.ext.tile || 2000; od.ext.keys = od.ext.keys.filter(([i, j]) => near((i + 0.5) * T, (j + 0.5) * T, T * 0.75)); }
  od.reducido = { x: cx, z: cz, R };
  const n1 = { roads: od.roads.length, b: od.groups.reduce((s, g) => s + g.b.length, 0), trees: od.trees.length };
  window.__crashEv?.(`mundo reducido ${R / 1000} km: calles ${n0.roads}→${n1.roads}, casas ${n0.b}→${n1.b}, encinas ${n0.trees}→${n1.trees}`);
  return od;
}
// campos de cultivo ([{p: [x, z, x, z…]}]) dentro del círculo
export function recortaCampos(list, cx, cz, R = RADIO) {
  const RC = R + MARGEN;
  return (list || []).filter(f => { const p = f.p; return p && (p[0] - cx) ** 2 + (p[1] - cz) ** 2 < RC * RC; });
}

// (3.3.37) Geometrías que no cambian (suelo, casas, calles, puentes, vía): cuando ya están en la tarjeta gráfica, su copia
// en la memoria del navegador sobra. Se suelta al subirla (en la versión ligera y en iPhone: ~40 % de la memoria era esto).
// No vale para nada que se lea o se modifique después (colisiones, rayos, partículas): esas van con sus propios datos.
function soltar() { this.array = null; }
const pend = [];
// después de dibujar un fotograma: lo marcado vuelve a recortarse por la vista
export function tickSoltar() { if (pend.length) { for (const o of pend) o.frustumCulled = true; pend.length = 0; } }
// forzar = false (3.3.60): sin dibujarlo antes de tiempo; se suelta cuando se ve por primera vez (lo de toda la comarca,
// como los puentes y embalses lejanos: si no, se subía todo a la tarjeta de golpe)
export function sueltaAlSubir(obj, forzar = true) {
  if (!obj) return obj;
  obj.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.keepArrays) return;
    const g = o.geometry; if (!g || g.userData.keepArrays || g.userData.soltar) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
    g.userData.soltar = true;
    if (forzar && o.frustumCulled) { o.frustumCulled = false; pend.push(o); } // se dibuja una vez aunque quede detrás de la cámara: así se sube ya y se suelta
    for (const k in g.attributes) { const a = g.attributes[k]; if (!a.isInterleavedBufferAttribute && !a.onUploadCallback?.name?.includes('soltar')) a.onUploadCallback = soltar; }
    if (g.index) g.index.onUploadCallback = soltar;
  });
  return obj;
}

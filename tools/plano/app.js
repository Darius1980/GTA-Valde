const B = 300; // la foto cubre de -300 a 300 m en x y en z (norte arriba)
const cv = document.getElementById('cv'), g = cv.getContext('2d'), map = document.getElementById('map');
const img = new Image(); img.src = (window.PLANO_TILES || '') + 'ortho_center.jpg'; img.onload = draw;
// fotos de alrededor (más bastas) para poner molinos en los montes: 3,6 km y 20 km de lado
const FAR = 22000, PLANO = 4000, MID = 1800, EDIT = 4000, imgMid = new Image(), imgFar = new Image(), imgPlano = new Image(); imgMid.src = 'ortho_mid.jpg'; imgFar.src = 'ortho_far.jpg'; imgPlano.src = 'ortho_plano.jpg'; imgMid.onload = imgFar.onload = imgPlano.onload = () => draw();
const ROTOR = 86; // palas de 86 m, buje a 150 m
let view = { cx: -10, cz: 10, s: 2 }; // centro (m) y píxeles por metro
// mode: wall | ruin | bld (dibujar) · gone (quitar casa del Catastro) · del (borrar algo mío)
let styles = new Map(), colStyle = null; const STYLE_COL = { piedra: 'rgba(158,158,158,0.45)', adobe: 'rgba(200,149,90,0.5)', ladrillo: 'rgba(192,80,58,0.5)', bloque: 'rgba(176,184,192,0.5)' };
let shaped = new Map(), colShape = null, wallGone = new Map(), noAuto = false, colWallGone = null, trees = [], treeGone = new Map(), colTree = null, colTreeGone = null, off = [0, 0], offSaved = [0, 0], fz = 1, frot = 0, mode = 'wall', cur = [], items = [], gone = new Map(), sel = null, showGame = true, db = null, col = null, colGone = null;
// (2.9, Darío) colaboradores: role owner | editor (todo, como siempre) | colab (solo su zona) | visit (solo mirar) | free (sin identidad: como antes)
let zonaName = null, role = 'free', zona = null, myId = null, zonas = new Map(), sols = new Map(), avisos = new Map(), names = {}, ucap = null, zonaFor = null, pedida = false;
const hist = []; // pasos para deshacer: { undo(): void|Promise, alive?(): bool }
const redoSt = []; // lo deshecho, para rehacer (Ctrl+Y)
const push = (undo, alive, redo) => { hist.push({ undo, alive, redo }); if (hist.length > 200) hist.shift(); redoSt.length = 0; };
const newId = () => Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.random() * 36 | 0]).join('');
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const polyEdit = () => !!sel?.cat || ['building', 'rocks', 'grove', 'clear', 'nivel', 'arbustos'].includes(sel?.item?.kind);
const editPts = () => sel?.item && sel.item.kind !== 'suelo' && (!$('edit').hidden || !$('shapeBar').hidden);
const $ = id => document.getElementById(id), status = t => { $('status').textContent = t; };
const drawing = () => ['wall', 'ruin', 'bld', 'tree', 'untree', 'rock', 'nivel', 'puente', 'zona', 'seto', 'valla', 'bush'].includes(mode), area = () => ['bld', 'tree', 'untree', 'rock', 'nivel', 'zona', 'bush'].includes(mode);
// pincel de suelo: cada trazo es un documento { kind: 'suelo', mat, r, xy }; la goma ('borrar') devuelve el suelo de la foto
let paintMat = 'tierra', stroke = null, hover = null;
const PAINT = { tierra: [176, 140, 98], hierba: [96, 150, 60], monte: [138, 122, 74], bosque: [47, 90, 42], grava: [205, 200, 188] };
// el suelo que pone el juego, sacado de la foto (tools/landcover.py), en los mismos colores que el pincel
const sueloC = new Image(), sueloF = new Image(); let showSuelo = false; sueloC.src = 'suelo_vis_center.jpg'; sueloF.src = 'suelo_vis_full.jpg'; sueloC.onload = sueloF.onload = () => showSuelo && draw();
const TALUD = { suave: 12, medio: 6, fuerte: 3, muro: 1 }, TALUD_TXT = { suave: 'talud suave', medio: 'talud medio', fuerte: 'talud fuerte', muro: 'corte vertical' };
const dhTxt = v => v > 0 ? 'Subir ' + v + ' m' : v < 0 ? 'Bajar ' + (-v) + ' m' : 'Aplanar';
const layer = document.createElement('canvas'), lg = layer.getContext('2d');
const TOOL = { seto: 'Seto (muro de arbustos)', bush: 'Arbustos', valla: 'Valla de alambre', zona: 'Zona de colaborador', wall: 'Tapia', ruin: 'Ruina', rock: 'Rocas naturales', bld: 'Edificio nuevo', shape: 'Ajustar casa', gone: 'Quitar casa', tree: 'Poner árboles', untree: 'Quitar árboles', paint: 'Pincel de suelo', nivel: 'Desnivel', del: 'Editar lo mío', unwall: 'Quitar tapia del juego', photo: 'Mover foto', molino: 'Molino eólico', negocio: 'Negocio', puente: 'Puente', venta: 'En venta' };
const HINT = { seto: 'Dibuja el seto punto a punto, elige la altura y pulsa Guardar línea', valla: 'Dibuja la valla punto a punto, elige la altura y pulsa Guardar línea', bush: 'Toca las esquinas de la zona y pulsa Guardar zona: el juego la llena de arbustos (elige si pequeños, medianos o grandes)', zona: 'Toca las esquinas de la zona que le das y pulsa Guardar zona', puente: 'Toca un puente del juego (azul discontinuo) para cogerlo o dibuja uno nuevo punto a punto; elige la altura y pulsa Guardar', wall: 'Toca punto a punto y pulsa Guardar', ruin: 'Toca punto a punto y pulsa Guardar', rock: 'Dibuja el contorno de las rocas', bld: 'Toca las esquinas del edificio', shape: 'Toca una casa y arrastra sus esquinas', gone: 'Toca la casa que sobra', tree: 'Dibuja el contorno de la zona', untree: 'Dibuja el contorno de la zona', paint: 'Arrastra para pintar; dos dedos o botón derecho para moverte', nivel: 'Dibuja el contorno de la zona que sube o baja', del: 'Toca algo tuyo para cambiarlo o borrarlo', unwall: 'Toca una tapia blanca discontinua', photo: 'Arrastra la foto o usa las flechas', molino: 'Toca el sitio del molino; aleja el plano para ver los montes', negocio: 'Escribe el nombre y toca la puerta del negocio', venta: 'Elige qué se vende y el precio, y toca la casa, el local o el garaje (cerca de su puerta). Las naranjas las puso el juego: tócalas para cambiarlas o quitarlas. Toca la iglesia o el bar (morado) para marcar su entrada' };
function resize() { const r = map.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; g.setTransform(d, 0, 0, d, 0, 0); draw(); }
const W = () => cv.width / (devicePixelRatio || 1), H = () => cv.height / (devicePixelRatio || 1);
const toS = (x, z) => [(x - view.cx) * view.s + W() / 2, (z - view.cz) * view.s + H() / 2];
const toW = (px, py) => [(px - W() / 2) / view.s + view.cx, (py - H() / 2) / view.s + view.cz];
function path(p, close) { g.beginPath(); p.forEach((q, i) => { const [a, b] = toS(q[0], q[1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }); if (close) g.closePath(); }
const keyOf = b => b.id + '@' + b.c[0] + ',' + b.c[1];
const docId = k => k.replace(/[^A-Za-z0-9_\-.~:@+]/g, '_');
function inside([x, z], p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
const wkey = w => 'w' + Math.round(w.p[0][0] * 10) + '_' + Math.round(w.p[0][1] * 10) + '_' + Math.round(w.p[w.p.length - 1][0] * 10) + '_' + Math.round(w.p[w.p.length - 1][1] * 10);
const tkey = (x, z) => 't' + Math.round(x * 10) + '_' + Math.round(z * 10);
// ortofoto media del juego (ortho_m_i_j.jpg: 10 x 10 teselas de 2 km desde -10 km, la fila de arriba es el norte); se cargan al verlas
// (3.3) el juego numera sus teselas desde el borde de la caja de 96 x 80 km (x -46 km, z -24 km): desplazamiento hasta los -22 km del plano
const MT = 2000, midTiles = new Map(), MI = (FAR - 46000) / -MT, MJ = (FAR - 24000) / -MT;
function drawMidTiles() {
  const vx0 = view.cx - W() / 2 / view.s, vx1 = view.cx + W() / 2 / view.s, vz0 = view.cz - H() / 2 / view.s, vz1 = view.cz + H() / 2 / view.s;
  for (let i = Math.max(0, Math.floor((vx0 + FAR) / MT)); i <= Math.min(2 * FAR / MT - 1, Math.floor((vx1 + FAR) / MT)); i++)
    for (let j = Math.max(0, Math.floor((vz0 + FAR) / MT)); j <= Math.min(2 * FAR / MT - 1, Math.floor((vz1 + FAR) / MT)); j++) {
      const x0 = -FAR + i * MT, z0 = -FAR + j * MT; if (x0 >= -PLANO && x0 + MT <= PLANO && z0 >= -PLANO && z0 + MT <= PLANO) continue; // ya la cubre la del plano
      const k = (i + MI) + '_' + (j + MJ); let im = midTiles.get(k); if (!im) { im = new Image(); im.onload = draw; im.src = (window.PLANO_TILES || '') + 'ortho_m_' + k + '.jpg'; midTiles.set(k, im); }
      if (im.complete && im.naturalWidth) { const [a, b] = toS(x0, z0); g.drawImage(im, a, b, MT * view.s + 1, MT * view.s + 1); }
    }
}
function draw() {
  const parts0 = [];
  const css = getComputedStyle(document.documentElement), C = k => css.getPropertyValue(k).trim();
  g.fillStyle = '#3a3a36'; g.fillRect(0, 0, W(), H());
  for (const [im, h] of [[imgFar, FAR], [imgPlano, PLANO], [imgMid, MID]]) {
    if (im.complete && im.naturalWidth) { const [a, b] = toS(-h, -h); g.drawImage(im, a, b, 2 * h * view.s, 2 * h * view.s); }
    if (im === imgFar && view.s > 0.12) drawMidTiles(); // fuera de los 4 km: la ortofoto de 2 m/px del juego, por teselas de 2 km
  }
  // foto fina (0,25 m/px) de cada pueblo de alrededor, la misma que usa el juego; se carga al verla de cerca
  if (view.s > 0.25) for (const v of DATA.v || []) {
    const [x0, z0, x1, z1] = v.b, vx0 = view.cx - W() / 2 / view.s, vx1 = view.cx + W() / 2 / view.s, vz0 = view.cz - H() / 2 / view.s, vz1 = view.cz + H() / 2 / view.s;
    if (x1 < vx0 || x0 > vx1 || Math.max(z0, z1) < vz0 || Math.min(z0, z1) > vz1) continue;
    if (!v.im) { v.im = new Image(); v.im.onload = draw; v.im.src = (window.PLANO_TILES || '') + v.f; }
    if (v.im.complete && v.im.naturalWidth) { const [a, b] = toS(x0, Math.min(z0, z1)); g.drawImage(v.im, a, b, (x1 - x0) * view.s, Math.abs(z1 - z0) * view.s); }
  }
  if (img.complete && img.naturalWidth) { const [a, b] = toS(off[0], off[1]); g.save(); g.translate(a, b); g.rotate(frot * Math.PI / 180); const L = B * fz * view.s; g.drawImage(img, -L, -L, 2 * L, 2 * L); g.restore(); }
  if (showSuelo) { g.save(); g.globalAlpha = 0.55; if (sueloF.complete && sueloF.naturalWidth) { const [a, b] = toS(-MID, -MID); g.drawImage(sueloF, a, b, 2 * MID * view.s, 2 * MID * view.s); }
    if (sueloC.complete && sueloC.naturalWidth) { const [a, b] = toS(off[0], off[1]); g.translate(a, b); g.rotate(frot * Math.PI / 180); const L = B * fz * view.s; g.drawImage(sueloC, -L, -L, 2 * L, 2 * L); } g.restore(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  drawPaint();
  // desniveles: el talud como banda clara y la zona llena (azul si sube, naranja si baja, gris si se aplana)
  for (const it of items) if (it.kind === 'nivel') {
    const hi = sel && sel.item === it, w = TALUD[it.talud] ?? 6, rgb = it.dh > 0 ? '79,163,224' : it.dh < 0 ? '232,140,58' : '200,200,200';
    path(it.p, true); g.lineWidth = Math.max(2, 2 * w * view.s); g.strokeStyle = `rgba(${rgb},0.25)`; g.stroke();
    path(it.p, true); g.fillStyle = `rgba(${rgb},0.4)`; g.fill(); g.lineWidth = hi ? 5 : 2.5; g.strokeStyle = hi ? '#4fc3f7' : `rgb(${rgb})`; g.stroke();
    const c = it.p.reduce((a, q) => [a[0] + q[0] / it.p.length, a[1] + q[1] / it.p.length], [0, 0]), [a, b] = toS(c[0], c[1]);
    g.font = '700 12px system-ui'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.6)'; const t = (it.dh > 0 ? '+' : '') + (it.dh ? it.dh + ' m' : 'llano'); g.strokeText(t, a, b + 4); g.fillStyle = '#fff'; g.fillText(t, a, b + 4); g.textAlign = 'start';
  }
  // (2.6, Darío) carreteras, calles y caminos del juego, para ajustar las casas a ellas
  const vx0r = view.cx - W() / 2 / view.s - 30, vx1r = view.cx + W() / 2 / view.s + 30, vz0r = view.cz - H() / 2 / view.s - 30, vz1r = view.cz + H() / 2 / view.s + 30;
  if (showRoads && DATA.rd) { const RS = { 1: ['#ffd54f', 0.6], 2: ['#ffffff', 0.42], 3: ['#c8a46a', 0.7], 4: ['#e0e0e0', 0.55] };
    for (const [k, w, ...xy] of DATA.rd) { const [col, al] = RS[k] || RS[2]; let ok = false; for (let i = 0; i < xy.length && !ok; i += 2) ok = xy[i] > vx0r && xy[i] < vx1r && xy[i + 1] > vz0r && xy[i + 1] < vz1r; if (!ok) continue;
      g.beginPath(); for (let i = 0; i < xy.length; i += 2) { const [a, b] = toS(xy[i], xy[i + 1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }
      g.globalAlpha = al; g.setLineDash(k === 3 ? [6, 4] : k === 4 ? [2, 4] : []); g.lineWidth = Math.max(k === 1 ? 2.5 : 1.5, w * view.s) + 2; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke();
      g.lineWidth = Math.max(k === 1 ? 2 : 1, w * view.s); g.strokeStyle = col; g.stroke(); g.globalAlpha = 1; g.setLineDash([]); } }
  farLoad();
  // casas del Catastro (las que se quitan, en rojo y tachadas)
  const vx0 = view.cx - W() / 2 / view.s - 30, vx1 = view.cx + W() / 2 / view.s + 30, vz0 = view.cz - H() / 2 / view.s - 30, vz1 = view.cz + H() / 2 / view.s + 30, tiny = view.s < 0.12;
  for (const b of DATA.b) {
    if (b.c[0] < vx0 || b.c[0] > vx1 || b.c[1] < vz0 || b.c[1] > vz1) continue; // fuera de la pantalla (hay casas de toda la comarca)
    if (tiny) { const [a, c] = toS(b.c[0], b.c[1]); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(a - 1, c - 1, 2, 2); continue; }
    const k = docId(keyOf(b)), off = gone.has(k), editing = sel?.cat === b && sel.item, bp = editing ? sel.item.p : shaped.get(k)?.p || b.p;
    path(bp, true);
    if (off) { if (mode === 'gone') { g.setLineDash([4, 4]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,59,48,0.7)'; g.stroke(); g.setLineDash([]); } } // quitada: no se ve (en Quitar casa, un contorno tenue para recuperarla)
    else { g.fillStyle = STYLE_COL[styles.get(k)?.estilo] || 'rgba(255,255,255,0.12)'; g.fill(); g.lineWidth = shaped.has(k) ? 2 : 1.2; g.strokeStyle = shaped.has(k) ? '#ffd54f' : 'rgba(255,255,255,0.85)'; g.stroke(); }
    if (sel && sel.cat === b) { path(bp, true); g.lineWidth = 4; g.strokeStyle = '#4fc3f7'; g.stroke(); }
  }
  // árboles: los del juego (verde oscuro), los quitados (aspa roja) y los nuevos (verde vivo)
  const tr = Math.max(2.5, 2.2 * view.s);
  const clears = items.filter(i => i.kind === 'clear');
  for (const [x, z] of DATA.t) { const [a, b] = toS(x, z);
    if (clears.some(c => inside([x, z], c.p))) { g.strokeStyle = C('--gone'); g.lineWidth = 2.5; g.beginPath(); g.moveTo(a - tr, b - tr); g.lineTo(a + tr, b + tr); g.moveTo(a + tr, b - tr); g.lineTo(a - tr, b + tr); g.stroke(); }
    else { g.beginPath(); g.arc(a, b, tr, 0, 7); g.fillStyle = 'rgba(70,150,60,0.55)'; g.fill(); } }
  for (const t of []) { const [a, b] = toS(t.x, t.z); g.beginPath(); g.arc(a, b, tr + 1, 0, 7); g.fillStyle = C('--tree'); g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
  if (showGame) { g.setLineDash([5, 4]); g.lineWidth = 2; for (const w of DATA.w) { const off = noAuto || wallGone.has(wkey(w)); if (off && mode !== 'unwall') continue; path(w.p); g.strokeStyle = off ? C('--gone') : 'rgba(255,255,255,0.9)'; g.lineWidth = off ? 3 : 2; g.stroke(); } g.setLineDash([]); }
  if (view.s > 1.6) { // nombres de las calles
    g.font = '600 12px "Source Sans 3", system-ui'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3; const seen = new Set();
    for (const r of DATA.r) if (r.n && !seen.has(r.n)) { seen.add(r.n); const q = r.p[Math.floor(r.p.length / 2)], [a, b] = toS(q[0], q[1]); g.strokeText(r.n, a + 4, b - 4); g.fillText(r.n, a + 4, b - 4); }
  }
  // puentes: los del juego (azul discontinuo, con su altura si ya la sabe el juego) y los míos (azul lleno)
  const ALTO_TXT = a => a === 'suelo' ? 'sin puente' : a === 'auto' || a == null ? 'paso elevado' : a + ' m';
  if (view.s > 0.06) { g.setLineDash([7, 5]); for (const r of DATA.pb || []) { path(r.p); g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke(); path(r.p); g.lineWidth = 3.5; g.strokeStyle = '#29b6f6'; g.stroke(); } g.setLineDash([]); }
  for (const it of items) if (it.kind === 'puente') {
    const hi = sel && sel.item === it; path(it.p); g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.stroke(); path(it.p); g.lineWidth = hi ? 8 : 6; g.strokeStyle = hi ? '#4fc3f7' : it.raw.alto === 'suelo' ? '#ff7043' : '#0288d1'; g.stroke();
    const q = it.p[Math.floor((it.p.length - 1) / 2)], q2 = it.p[Math.ceil((it.p.length - 1) / 2)], [a, b] = toS((q[0] + q2[0]) / 2, (q[1] + q2[1]) / 2), t = '🌉 ' + ALTO_TXT(it.raw.alto);
    g.font = '700 12px system-ui'; const w = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(a + 8, b - 22, w + 8, 17); g.fillStyle = '#fff'; g.fillText(t, a + 12, b - 9);
  }
  // lo dibujado por Darío
  for (const it of items) {
    const hi = sel && sel.item === it;
    if (it.kind === 'puente') continue;
    if (it.kind === 'suelo' || it.kind === 'nivel') { if (hi) { path(it.p); g.lineWidth = Math.max(3, 2 * it.r * view.s) + 4; g.strokeStyle = 'rgba(79,195,247,0.6)'; g.stroke(); } continue; }
    if (it.kind === 'grove' || it.kind === 'clear') { path(it.p, true); g.fillStyle = it.kind === 'grove' ? 'rgba(63,209,106,0.3)' : 'rgba(255,59,48,0.18)'; g.fill(); g.setLineDash([8, 5]); g.lineWidth = hi ? 5 : 3; g.strokeStyle = hi ? '#4fc3f7' : (it.kind === 'grove' ? C('--tree') : C('--gone')); g.stroke(); g.setLineDash([]); continue; }
    if (it.kind === 'arbustos') { path(it.p, true); g.fillStyle = 'rgba(156,204,101,0.32)'; g.fill(); g.setLineDash([3, 4]); g.lineWidth = hi ? 5 : 3; g.strokeStyle = hi ? '#4fc3f7' : '#9ccc65'; g.stroke(); g.setLineDash([]);
      if (view.s > 0.6) { const c = it.p.reduce((a, q) => [a[0] + q[0] / it.p.length, a[1] + q[1] / it.p.length], [0, 0]), [a, b] = toS(c[0], c[1]); g.font = '14px system-ui'; g.textAlign = 'center'; g.fillText('🌿', a, b + 5); g.textAlign = 'start'; } continue; }
    if (it.kind === 'seto') { const wdt = { baja: 4, media: 6, alta: 9 }[it.alto] || 6; path(it.p); g.lineWidth = wdt + 3; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.stroke(); path(it.p); g.lineWidth = hi ? wdt + 4 : wdt; g.strokeStyle = hi ? '#4fc3f7' : '#2e7d32'; g.stroke(); continue; }
    if (it.kind === 'valla') { path(it.p); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.stroke(); path(it.p); g.lineWidth = hi ? 5 : 2.5; g.setLineDash([2, 3]); g.strokeStyle = hi ? '#4fc3f7' : '#eceff1'; g.stroke(); g.setLineDash([]);
      if (view.s > 1) for (const q of it.p) { const [a, b] = toS(q[0], q[1]); g.fillStyle = '#607d8b'; g.fillRect(a - 2, b - 2, 4, 4); } continue; }
    if (it.kind === 'rocks') { path(it.p, true); g.fillStyle = 'rgba(160,150,135,0.55)'; g.fill(); g.lineWidth = hi ? 5 : 3; g.strokeStyle = hi ? '#4fc3f7' : C('--rock'); g.stroke();
      const c = it.p.reduce((a, q) => [a[0] + q[0] / it.p.length, a[1] + q[1] / it.p.length], [0, 0]), [a, b] = toS(c[0], c[1]); g.font = '700 12px system-ui'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText('▲ ' + it.alto, a, b + 4); g.textAlign = 'start'; continue; }
    if (it.kind === 'building') { path(it.p, true); g.fillStyle = 'rgba(155,107,214,0.45)'; g.fill(); g.lineWidth = hi ? 5 : 3; g.strokeStyle = hi ? '#4fc3f7' : C('--bld'); g.stroke();
      if (view.s > 1.2) { const c = it.p.reduce((a, q) => [a[0] + q[0] / it.p.length, a[1] + q[1] / it.p.length], [0, 0]), [a, b] = toS(c[0], c[1]); g.font = '700 12px system-ui'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(it.floors + 'P', a, b + 4); g.textAlign = 'start'; } }
    else { path(it.p); const wdt = { baja: 3, media: 5, alta: 8 }[it.alto] || 5; g.lineWidth = hi ? wdt + 4 : wdt; g.strokeStyle = hi ? '#4fc3f7' : (it.kind === 'ruin' ? C('--ruin') : it.mat === 'bloque' ? C('--block') : it.mat === 'irregular' ? C('--wallirr') : C('--wall'));
      if (it.kind === 'wall' && it.mat === 'irregular') g.setLineDash([wdt * 2.2, wdt * 0.9]); g.stroke(); g.setLineDash([]); }
  }
  for (const it of items) if (it.kind === 'molino') { // el rotor a escala (86 m) y un punto rojo siempre visible
    const hi = sel && sel.item === it, [a, b] = toS(it.p[0][0], it.p[0][1]), rr = ROTOR * view.s;
    if (rr > 8) { g.beginPath(); g.arc(a, b, rr, 0, 7); g.setLineDash([6, 5]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.stroke(); g.setLineDash([]); }
    const L = Math.max(11, Math.min(rr, 40)); g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); for (let k = 0; k < 3; k++) { const t = -Math.PI / 2 + k * 2.0944; g.moveTo(a, b); g.lineTo(a + L * Math.cos(t), b + L * Math.sin(t)); } g.stroke();
    g.beginPath(); g.arc(a, b, hi ? 8 : 6, 0, 7); g.fillStyle = hi ? '#4fc3f7' : C('--mill'); g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
  }
  for (const l of LUG) { // entrada de la iglesia y el bar: círculo morado
    const e = entOf(l.ref), [a, b] = toS(e ? e.p[0][0] : l.x, e ? e.p[0][1] : l.z), hi = pendEnt === l, t = l.i + ' ' + l.n + (e ? ' · entrada tuya' : ' · entrada');
    g.beginPath(); g.arc(a, b, hi ? 9 : 7, 0, 7); g.fillStyle = hi ? '#4fc3f7' : '#8e24aa'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
    if (view.s > 0.25 || hi) { g.font = '700 12px system-ui'; const w = g.measureText(t).width; g.fillStyle = 'rgba(80,20,100,0.85)'; g.fillRect(a + 10, b - 9, w + 8, 17); g.fillStyle = '#fff'; g.fillText(t, a + 14, b + 4); }
  }
  if (showGame) { const used = vaRef(); for (const a of VA) if (!used.has(a.id)) { // las del juego: cuadro naranja discontinuo
    const [x0, y0] = toS(a.x, a.z), t = (VT[a.t] || 'Casa') + ' · ' + a.p + ' €';
    g.setLineDash([3, 2]); g.lineWidth = 2; g.strokeStyle = sel?.item?.raw?.ref === a.id ? '#4fc3f7' : '#ff9800'; g.strokeRect(x0 - 6, y0 - 6, 12, 12); g.setLineDash([]); g.fillStyle = 'rgba(255,152,0,0.35)'; g.fillRect(x0 - 6, y0 - 6, 12, 12);
    if (view.s > 0.5) { g.font = '600 11px system-ui'; const w = g.measureText(t).width; g.fillStyle = 'rgba(120,60,0,0.75)'; g.fillRect(x0 + 9, y0 - 8, w + 8, 15); g.fillStyle = '#fff'; g.fillText(t, x0 + 13, y0 + 3); }
  } }
  for (const it of items) if (it.kind === 'venta') { // cartel rojo con el precio
    const hi = sel && sel.item === it, [a, b] = toS(it.p[0][0], it.p[0][1]), t = it.raw.tipo === 'no' ? 'No se vende' : (VT[it.raw.tipo] || 'Casa') + ' · ' + (it.raw.precio || 0) + ' €';
    g.fillStyle = hi ? '#4fc3f7' : it.raw.tipo === 'no' ? '#757575' : '#e53935'; g.fillRect(a - 6, b - 6, 12, 12); g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(a - 6, b - 6, 12, 12);
    if (view.s > 0.25 || hi) { g.font = '700 12px system-ui'; const w = g.measureText(t).width; g.fillStyle = 'rgba(180,20,20,0.85)'; g.fillRect(a + 9, b - 9, w + 8, 17); g.fillStyle = '#fff'; g.fillText(t, a + 13, b + 4); }
  }
  // (3.1.18, Darío) edificios que pone el propio juego: gasolineras, concesionario, depósito, nave de grano, aeródromos...
  if (showEd && DATA.ed) { const vxe0 = view.cx - W() / 2 / view.s - 400, vxe1 = view.cx + W() / 2 / view.s + 400, vze0 = view.cz - H() / 2 / view.s - 400, vze1 = view.cz + H() / 2 / view.s + 400;
    const negs = items.filter(i => i.kind === 'negocio'); // los bares y tiendas que ya son negocios del plano no se repiten
    const vis = DATA.ed.map(edAt).filter(e => !((e.k === 'bar' || e.k === 'tienda') && negs.some(n => Math.hypot(n.p[0][0] - e.x, n.p[0][1] - e.z) < 30))).filter(e => (e.x > vxe0 && e.x < vxe1 && e.z > vze0 && e.z < vze1) || (e.o && e.o.x > vxe0 && e.o.x < vxe1 && e.o.z > vze0 && e.o.z < vze1));
    for (const e of vis) { if (mv && e.ref === mv.e.ref && e.p) { path(e.p, true); g.lineWidth = 6; g.strokeStyle = 'rgba(79,195,247,0.8)'; g.stroke(); }
      if (e.r) { path(e.r, true); g.fillStyle = 'rgba(60,64,68,0.75)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.stroke(); }
      if (e.o) { if (e.o.p) { path(e.o.p, true); g.setLineDash([4, 4]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.stroke(); g.setLineDash([]); } // dónde lo ponía el juego, y una flecha al sitio nuevo
        const [a0, b0] = toS(e.o.x, e.o.z), [a1, b1] = toS(e.x, e.z); g.beginPath(); g.moveTo(a0, b0); g.lineTo(a1, b1); g.setLineDash([6, 4]); g.lineWidth = 2; g.strokeStyle = '#ffd54f'; g.stroke(); g.setLineDash([]); }
      if (e.p) { path(e.p, true); g.fillStyle = (ED[e.k] || ED.otro)[2]; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = e.o ? '#ffd54f' : '#fff'; g.stroke(); } }
    for (const e of vis) { const [ic, imp] = ED[e.k] || ED.otro, hi = mv && mv.e.ref === e.ref && e.ref, sh = hi || e.o || view.s > [0, 0.03, 0.1, 0.5][imp]; if (!sh) continue;
      const [a, b] = toS(e.x, e.z); g.font = '14px system-ui'; g.textAlign = 'center'; g.fillStyle = 'rgba(20,20,20,0.8)'; g.beginPath(); g.arc(a, b, hi ? 14 : 11, 0, 7); g.fill(); g.lineWidth = hi ? 4 : 1.5; g.strokeStyle = hi ? '#4fc3f7' : e.o ? '#ffd54f' : (ED[e.k] || ED.otro)[2]; g.stroke(); g.fillStyle = '#fff'; g.fillText(ic, a, b + 5); g.textAlign = 'start';
      if (hi || view.s > [0, 0.12, 0.6, 1.2][imp]) { const t = e.n + (e.o ? ' · movido' : ''); g.font = '600 11px system-ui'; const w = g.measureText(t).width; g.fillStyle = 'rgba(20,20,20,0.7)'; g.fillRect(a + 13, b - 8, w + 8, 16); g.fillStyle = '#fff'; g.fillText(t, a + 17, b + 4); } } }
  if (view.s < 0.9 && DATA.pu) { // (3.1.19, Darío) el nombre de cada pueblo de la comarca
    g.textAlign = 'center'; for (const [n, x, z] of DATA.pu) { if (x < vxe0g() || x > vxe1g() || z < vze0g() || z > vze1g()) continue; const [a, b] = toS(x, z), big = x === 0 && z === 0;
      g.font = (big ? '800 16px' : '700 13px') + ' system-ui'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(n, a, b - 6); g.fillStyle = big ? '#ffd54f' : '#fff'; g.fillText(n, a, b - 6); }
    g.textAlign = 'start'; }
  if (mv) { const hd = mvHandle(), [a0, b0] = toS(mv.x, mv.z), [a1, b1] = toS(hd[0], hd[1]); g.beginPath(); g.moveTo(a0, b0); g.lineTo(a1, b1); g.lineWidth = 2; g.strokeStyle = '#4fc3f7'; g.stroke();
    g.beginPath(); g.arc(a1, b1, 14, 0, 7); g.fillStyle = '#4fc3f7'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.font = '700 16px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('↻', a1, b1 + 6); g.textAlign = 'start'; }
  for (const it of items) if (it.kind === 'negocio') { // chincheta con el nombre
    const hi = sel && sel.item === it, [a, b] = toS(it.p[0][0], it.p[0][1]);
    g.beginPath(); g.moveTo(a, b); g.lineTo(a - 7, b - 13); g.arc(a, b - 17, 8, 2.62, 0.52); g.closePath(); g.fillStyle = hi ? '#4fc3f7' : C('--shop'); g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
    if (it.raw.revisar) { g.beginPath(); g.arc(a, b - 17, 13, 0, 7); g.lineWidth = 3; g.strokeStyle = '#ff9800'; g.stroke(); g.font = '900 13px system-ui'; g.fillStyle = '#fff'; g.fillText('?', a - 4, b - 12); } // (2.9) sitio por confirmar
    if (view.s > 0.25 || hi || it.raw.revisar) { const t = (it.raw.revisar ? '¿? ' : '') + (it.raw.name || 'Negocio'); g.font = '700 12px system-ui'; const w = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(a + 10, b - 28, w + 8, 17); g.fillStyle = '#fff'; g.fillText(t, a + 14, b - 15); }
  }
  if (editPts() && polyEdit()) { const P = sel.item.p, c = P.reduce((a, q) => [a[0] + q[0] / P.length, a[1] + q[1] / P.length], [0, 0]), [a, b] = toS(c[0], c[1]); // ✥ arrastrar entero
    g.beginPath(); g.arc(a, b, 13, 0, 7); g.fillStyle = 'rgba(79,195,247,0.85)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.font = '700 16px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('✥', a, b + 6); g.textAlign = 'left'; }
  if (editPts()) for (const q of sel.item.p) { const [a, b] = toS(q[0], q[1]); g.beginPath(); g.arc(a, b, 6, 0, 7); g.fillStyle = '#4fc3f7'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
  if (cur.length) {
    const cc = mode === 'wall' && $('wmat').value === 'bloque' ? C('--block') : mode === 'wall' && $('wmat').value === 'irregular' ? C('--wallirr') : mode === 'ruin' ? C('--ruin') : mode === 'bld' ? C('--bld') : mode === 'tree' ? C('--tree') : mode === 'untree' ? C('--gone') : mode === 'rock' ? C('--rock') : mode === 'nivel' ? C('--level') : mode === 'puente' ? '#29b6f6' : mode === 'seto' ? '#2e7d32' : mode === 'valla' ? '#cfd8dc' : mode === 'bush' ? '#9ccc65' : C('--wall');
    path(cur, area() && cur.length > 2); if (area() && cur.length > 2) { g.fillStyle = 'rgba(155,155,155,0.3)'; g.fill(); }
    g.lineWidth = area() ? 3 : 5; g.strokeStyle = cc; g.stroke();
    for (const q of cur) { const [a, b] = toS(q[0], q[1]); g.beginPath(); g.arc(a, b, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#000'; g.stroke(); }
  }
  if (mode === 'paint' && hover) { const [a, b] = toS(hover[0], hover[1]); g.beginPath(); g.arc(a, b, Math.max(3, +$('brush').value * view.s), 0, 7); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([3, 3]); g.strokeStyle = '#000'; g.stroke(); g.setLineDash([]); }
  drawZonas();
  // escala gráfica
  const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(v => v * view.s >= 50) || 5000, x0 = 16, y0 = H() - 18;
  g.fillStyle = '#fff'; g.fillRect(x0, y0, m * view.s, 4); g.font = '600 12px system-ui'; g.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', x0, y0 - 6);
  
  const nL = items.filter(i => i.kind === 'wall' || i.kind === 'ruin').length, nB = items.filter(i => i.kind === 'building').length, nR = items.filter(i => i.kind === 'rocks').length, nS = items.filter(i => i.kind === 'suelo').length, nV = items.filter(i => i.kind === 'nivel').length, nM = items.filter(i => i.kind === 'molino').length, nN = items.filter(i => i.kind === 'negocio').length, nE = items.filter(i => i.kind === 'venta').length, nT = items.filter(i => i.kind === 'entrada').length, nZ = items.length - nL - nB - nR - nS - nV - nM - nN - nE - nT, parts = [];
  { const nM = items.filter(i => i.kind === 'sitio').length; if (nM) parts0.push(nM + (nM === 1 ? ' edificio del juego movido' : ' edificios del juego movidos')); }
  if (nN) parts0.push(nN + (nN === 1 ? ' negocio' : ' negocios')); { const nQ = items.filter(i => i.kind === 'negocio' && i.raw.revisar).length; if (nQ) parts0.push(nQ + (nQ === 1 ? ' negocio por confirmar (naranja ?)' : ' negocios por confirmar (naranja ?)')); }
  { const c = k => items.filter(i => i.kind === k).length, a = c('seto'), b = c('valla'), d = c('arbustos'); if (a) parts0.push(a + (a === 1 ? ' seto' : ' setos')); if (b) parts0.push(b + (b === 1 ? ' valla' : ' vallas')); if (d) parts0.push(d + (d === 1 ? ' zona de arbustos' : ' zonas de arbustos')); }
  if (nE) parts0.push(nE + ' en venta');
  if (nT) parts0.push(nT + (nT > 1 ? ' entradas' : ' entrada'));
  if (nM) parts0.push(nM + (nM === 1 ? ' molino' : ' molinos'));
  if (nS) parts0.push(nS + (nS === 1 ? ' trazo de suelo' : ' trazos de suelo')); if (nV) parts0.push(nV + (nV === 1 ? ' desnivel' : ' desniveles'));
  if (nR) parts0.push(nR + (nR === 1 ? ' zona de rocas' : ' zonas de rocas'));
  if (nZ) parts0.push(nZ + (nZ === 1 ? ' zona de árboles' : ' zonas de árboles'));
  if (nL) parts.push(nL + (nL === 1 ? ' línea' : ' líneas')); if (nB) parts.push(nB + (nB === 1 ? ' edificio nuevo' : ' edificios nuevos')); if (wallGone.size && !noAuto) parts.push(wallGone.size + (wallGone.size === 1 ? ' tapia del juego quitada' : ' tapias del juego quitadas')); if (noAuto) parts.push('sin tapias del juego');
  if (shaped.size) parts.push(shaped.size + (shaped.size === 1 ? ' casa con otra forma' : ' casas con otra forma'));
  if (gone.size) parts.push(gone.size + (gone.size === 1 ? ' casa quitada' : ' casas quitadas'));
  parts.push(...parts0);
  $('count').textContent = parts.length ? parts.join(' · ') : 'Nada dibujado aún';
  $('bUndo').disabled = !hist.some(h => !h.alive || h.alive()); $('bRedo').disabled = !redoSt.length; $('bSave').disabled = !col || cur.length < (area() ? 3 : 2);
  $('bSave').textContent = mode === 'bld' ? 'Guardar edificio' : area() ? 'Guardar zona' : 'Guardar línea'; $('bSave').hidden = !drawing();
}
function setMode(m) { pendEnt = null; if (mv) { mv = null; $('sitBar').hidden = true; }
  mode = m; for (const [id, k] of [['bWall', 'wall'], ['bRuin', 'ruin'], ['bBld', 'bld'], ['bGone', 'gone'], ['bDel', 'del'], ['bPhoto', 'photo'], ['bTree', 'tree'], ['bUntree', 'untree'], ['bUnwall', 'unwall'], ['bRock', 'rock'], ['bShape', 'shape'], ['bPaint', 'paint'], ['bNivel', 'nivel'], ['bMolino', 'molino'], ['bNegocio', 'negocio'], ['bPuente', 'puente'], ['bVenta', 'venta'], ['bSeto', 'seto'], ['bValla', 'valla'], ['bBush', 'bush']]) $(id).setAttribute('aria-pressed', String(k === m));
  $('nudge').hidden = m !== 'photo'; $('paintBar').hidden = m !== 'paint'; if (m === 'paint' && !showSuelo) { showSuelo = $('showSuelo').checked = true; } $('nivelBar').hidden = m !== 'nivel'; $('negBar').hidden = m !== 'negocio'; $('ventaBar').hidden = m !== 'venta'; $('puenteBar').hidden = m !== 'puente'; $('zonaBar').hidden = m !== 'zona'; $('toolName').textContent = TOOL[m]; status(HINT[m]); cv.style.cursor = m === 'paint' ? 'none' : 'crosshair';
  $('floors').hidden = $('bstyle').hidden = m !== 'bld'; $('wmat').hidden = m !== 'wall'; $('whigh').hidden = !['wall', 'ruin', 'rock', 'seto', 'valla', 'bush'].includes(m);
  if (!drawing()) cur = []; sel = null; $('confirm').hidden = true; $('edit').hidden = true; $('shapeBar').hidden = true; draw();
}
for (const [id, k] of [['bWall', 'wall'], ['bRuin', 'ruin'], ['bBld', 'bld'], ['bGone', 'gone'], ['bDel', 'del'], ['bPhoto', 'photo'], ['bTree', 'tree'], ['bUntree', 'untree'], ['bUnwall', 'unwall'], ['bRock', 'rock'], ['bShape', 'shape'], ['bPaint', 'paint'], ['bNivel', 'nivel'], ['bMolino', 'molino'], ['bNegocio', 'negocio'], ['bPuente', 'puente'], ['bVenta', 'venta'], ['bSeto', 'seto'], ['bValla', 'valla'], ['bBush', 'bush']]) $(id).onclick = () => setMode(k);
// ajuste de la foto: flechas de 25 cm (norte arriba) y arrastre
const showOff = () => { $('offTxt').textContent = (off[0] >= 0 ? '+' : '') + off[0].toFixed(2) + ' E, ' + (-off[1] >= 0 ? '+' : '') + (-off[1]).toFixed(2) + ' N m · ' + (fz * 100).toFixed(1) + ' % · ' + frot.toFixed(1) + '°'; };
for (const [id, k] of [['zIn', 1.002], ['zOut', 1 / 1.002]]) $(id).onclick = () => { fz *= k; showOff(); draw(); };
for (const [id, k] of [['rL', -0.1], ['rR', 0.1]]) $(id).onclick = () => { frot = Math.round((frot + k) * 10) / 10; showOff(); draw(); };
for (const [id, dx, dz] of [['nW', -0.25, 0], ['nE', 0.25, 0], ['nN', 0, -0.25], ['nS', 0, 0.25]]) $(id).onclick = () => { off = [off[0] + dx, off[1] + dz]; showOff(); draw(); };
$('bPhotoSave').onclick = async () => {
  if (!db) return; status('Guardando ajuste…');
  try { await db.collection('ajuste').doc('foto').set({ dx: Math.round(off[0] * 100) / 100, dz: Math.round(off[1] * 100) / 100, scale: Math.round(fz * 10000) / 10000, rot: frot, at: Date.now() }); offSaved = off.slice(); status('Ajuste de la foto guardado'); }
  catch (e) { status('No se ha podido guardar el ajuste (' + (e.message || e.code) + ')'); }
};
async function undo() {
  while (hist.length) {
    const h = hist.pop(); if (h.alive && !h.alive()) continue;
    try { await h.undo(); redoSt.push(h); status('Deshecho'); } catch (e) { status('No se ha podido deshacer (' + (e.message || e.code) + ')'); }
    draw(); return;
  }
  status('No hay nada que deshacer');
}
async function redo() {
  while (redoSt.length) {
    const h = redoSt.pop();
    if (!h.redo) continue;
    try { await h.redo(); hist.push(h); status('Rehecho'); } catch (e) { status('No se ha podido rehacer (' + (e.message || e.code) + ')'); }
    draw(); return;
  }
  status('No hay nada que rehacer');
}
$('bUndo').onclick = undo; $('bRedo').onclick = redo;
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /SELECT|INPUT/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); } });
for (const b of document.querySelectorAll('#paintBar .chip')) b.onclick = () => { paintMat = b.dataset.mat; for (const o of document.querySelectorAll('#paintBar .chip')) o.setAttribute('aria-pressed', String(o === b)); };
$('brush').onchange = draw;
// capa del suelo pintado: los trazos en orden, la goma recorta lo de debajo
function drawPaint() {
  const list = items.filter(i => i.kind === 'suelo'); if (stroke) list.push(stroke); if (!list.length) return;
  if (layer.width !== cv.width || layer.height !== cv.height) { layer.width = cv.width; layer.height = cv.height; }
  const d = devicePixelRatio || 1; lg.setTransform(d, 0, 0, d, 0, 0); lg.clearRect(0, 0, W(), H()); lg.lineCap = 'round'; lg.lineJoin = 'round';
  for (const it of list) {
    lg.globalCompositeOperation = it.mat === 'borrar' ? 'destination-out' : 'source-over';
    const c = PAINT[it.mat] || [0, 0, 0]; lg.strokeStyle = lg.fillStyle = `rgb(${c})`; lg.lineWidth = Math.max(1, 2 * it.r * view.s);
    lg.beginPath(); it.p.forEach((q, i) => { const [a, b] = toS(q[0], q[1]); i ? lg.lineTo(a, b) : lg.moveTo(a, b); }); if (it.p.length === 1) { const [a, b] = toS(it.p[0][0], it.p[0][1]); lg.lineTo(a + 0.01, b); } lg.stroke();
  }
  lg.globalCompositeOperation = 'source-over'; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.6; g.drawImage(layer, 0, 0); g.restore();
}
async function saveStroke(st) {
  if (!col || !st.p.length) { stroke = null; draw(); status('Sin conexión: el trazo no se ha guardado'); return; }
  if (!zoneOk(st.p)) { stroke = null; draw(); outMsg(); return; }
  const doc = { kind: 'suelo', mat: st.mat, r: st.r, xy: st.p.flatMap(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), at: Date.now() };
  const id = newId(); st.id = id; items.push({ id, raw: doc, kind: 'suelo', mat: st.mat, r: st.r, p: st.p, at: doc.at }); stroke = null; draw();
  try { await col.doc(id).set(doc); push(() => col.doc(id).delete(), null, () => col.doc(id).set(doc)); status(st.mat === 'borrar' ? 'Borrado del suelo guardado' : 'Trazo guardado'); } catch (e) { items = items.filter(i => i.id !== id); draw(); status('No se ha podido guardar el trazo (' + (e.message || e.code) + ')'); }
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerleave', () => { hover = null; if (mode === 'paint') draw(); });
$('showGame').onchange = e => { showGame = e.target.checked; draw(); };
let showRoads = true; $('showRoads').onchange = e => { showRoads = e.target.checked; draw(); };
let showEd = true; $('showEd').onchange = e => { showEd = e.target.checked; draw(); };
// icono, importancia (1 se ve siempre, 3 solo de cerca) y color de cada edificio del juego
const ED = { competicion: ['🏆', 1, '#ffb21f'], concesionario: ['🚗', 1, '#42a5f5'], deposito: ['🚛', 1, '#ef5350'], agro: ['🌱', 1, '#66bb6a'], cooperativa: ['🌾', 1, '#ffb300'], taller: ['🔧', 1, '#90a4ae'], aerodromo: ['✈️', 1, '#26c6da'], estacion: ['🚉', 1, '#ab47bc'], gasolinera: ['⛽', 2, '#ff8c1a'], iglesia: ['⛪', 2, '#bcaaa4'], bar: ['🍺', 2, '#ff7043'], tienda: ['🛒', 2, '#ec407a'], granja: ['🐄', 2, '#8d6e63'], correo: ['✉️', 2, '#fbc02d'], local: ['🏪', 3, '#9e9e9e'], otro: ['📍', 2, '#9e9e9e'] };
// (3.1.18, Darío) los que se pueden mover (con ref y s = origen y giro en el juego): en Editar lo mío se tocan, se arrastran
// y se giran (asa ↻ o la barra); queda un trazo 'sitio' {ref, xy: origen nuevo, h: giro en radianes}. Solo Darío y editores
const vxe0g = () => view.cx - W() / 2 / view.s - 200, vxe1g = () => view.cx + W() / 2 / view.s + 200, vze0g = () => view.cz - H() / 2 / view.s - 200, vze1g = () => view.cz + H() / 2 / view.s + 200;
// (3.1.19, Darío) casas de los pueblos más lejanos (casas_lejos.json, tools/plano/build_far.py): se cargan al mirar lejos
let farState = 0;
function farLoad() {
  if (farState || !window.PLANO_WEB) return;
  if (Math.max(Math.abs(vxe0g()), Math.abs(vxe1g()), Math.abs(vze0g()), Math.abs(vze1g())) < 9000) return;
  farState = 1; status('Cargando las casas de los pueblos lejanos…');
  fetch('casas_lejos.json').then(r => r.json()).then(L => { for (const a of L) { const p = []; for (let i = 1; i + 1 < a.length; i += 2) p.push([a[i], a[i + 1]]); const c = [Math.round(p.reduce((s, q) => s + q[0], 0) / p.length * 10) / 10, Math.round(p.reduce((s, q) => s + q[1], 0) / p.length * 10) / 10]; DATA.b.push({ id: 'o', c, p, f: a[0] }); }
    farState = 2; status(L.length.toLocaleString('es-ES') + ' casas más de los pueblos lejanos'); draw(); }, () => { farState = 0; });
}
let mv = null; // el que se está moviendo: { e, x, z, h }
const sitOf = (ref) => ref && items.find(i => i.kind === 'sitio' && i.raw.ref === ref);
function poseOf(e) {
  if (mv && mv.e === e) return mv;
  const m = sitOf(e.ref); if (!m || !e.s) return null;
  if (typeof m.raw.h === 'number') return { x: m.p[0][0], z: m.p[0][1], h: m.raw.h };
  return { x: e.s[0] + m.p[0][0] - e.x, z: e.s[1] + m.p[0][1] - e.z, h: e.s[2] }; // movido antes de poder girarlo (solo sitio)
}
function edAt(e) { const P = e.ref && e.s && poseOf(e); if (!P) return e;
  const [sx, sz, sh] = e.s, a = P.h - sh, c = Math.cos(a), sn = Math.sin(a), T = ([x, z]) => { const dx = x - sx, dz = z - sz; return [P.x + dx * c + dz * sn, P.z - dx * sn + dz * c]; };
  const moved = Math.hypot(P.x - sx, P.z - sz) > 0.05 || Math.abs(a) > 0.002, [x, z] = T([e.x, e.z]);
  return { ...e, x, z, p: e.p && e.p.map(T), r: e.r && e.r.map(T), o: moved ? e : null, P }; }
const canMove = () => role === 'owner' || role === 'editor' || role === 'free';
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function mvHandle() { if (!mv) return null; const E = edAt(mv.e), R = Math.max(E.p ? Math.max(...E.p.map(q => Math.hypot(q[0] - mv.x, q[1] - mv.z))) + 6 : 12, 45 / view.s); return [mv.x + Math.sin(mv.h) * R, mv.z + Math.cos(mv.h) * R]; }
function mvGrab(px, py) { // ¿se coge el asa de girar o el edificio?
  if (!mv) return null; const hd = mvHandle(), [ha, hb] = toS(hd[0], hd[1]); if (Math.hypot(ha - px, hb - py) < 20) return 'rot';
  const E = edAt(mv.e), w = toW(px, py), [ia, ib] = toS(E.x, E.z); if ((E.p && inside(w, E.p)) || Math.hypot(ia - px, ib - py) < 22) return 'move'; return null;
}
function mvBar() {
  $('sitBar').hidden = !mv; if (!mv) return; const a = Math.round(wrapA(mv.h - mv.e.s[2]) * 180 / Math.PI);
  $('sitName').textContent = (ED[mv.e.k] || ED.otro)[0] + ' ' + mv.e.n; $('sitRot').value = String(a); $('sitDeg').textContent = (a > 0 ? '+' : '') + a + '°'; $('sitBack').disabled = !sitOf(mv.e.ref);
}
function mvSet(a) { if (!mv) return; mv.h = mv.e.s[2] + a * Math.PI / 180; mv.dirty = true; mvBar(); draw(); }
$('sitRot').oninput = e => mvSet(+e.target.value);
$('sitL').onclick = () => mvSet(Math.round((+$('sitRot').value - 15) / 15) * 15 < -180 ? 180 : Math.round((+$('sitRot').value - 15) / 15) * 15);
$('sitR').onclick = () => mvSet(Math.round((+$('sitRot').value + 15) / 15) * 15 > 180 ? -180 : Math.round((+$('sitRot').value + 15) / 15) * 15);
$('sitCancel').onclick = () => { mv = null; mvBar(); status('Sin cambios'); draw(); };
$('sitSave').onclick = () => { if (!mv) return; const e = mv.e, m = sitOf(e.ref), prev = m?.raw || null, id = m ? m.id : newId();
  if (!col) { status('Sin conexión: no se ha guardado'); return; }
  if (Math.abs(mv.x) > FAR || Math.abs(mv.z) > FAR) { status('Fuera del mapa: tiene que estar a menos de 22 km del pueblo'); return; }
  const doc = { kind: 'sitio', ref: e.ref, name: e.n, xy: [Math.round(mv.x * 10) / 10, Math.round(mv.z * 10) / 10], h: Math.round(wrapA(mv.h) * 1e4) / 1e4, at: Date.now() };
  mv = null; mvBar(); status('Guardando…');
  col.doc(id).set(doc).then(() => { push(() => prev ? col.doc(id).set(prev) : col.doc(id).delete(), null, () => col.doc(id).set(doc)); status(e.n + ' guardado en su sitio nuevo. Saldrá así en el juego al generarlo'); }, er => status('No se ha podido guardar (' + (er.message || er.code) + ')')); draw(); };
$('sitBack').onclick = () => { if (!mv) return; const e = mv.e, m = sitOf(e.ref); mv = null; mvBar(); if (!m || !col) { draw(); return; } const prev = m.raw, id = m.id;
  col.doc(id).delete().then(() => { push(() => col.doc(id).set(prev), null, () => col.doc(id).delete()); status(e.n + ' vuelve a donde lo pone el juego'); }, er => status('No se ha podido guardar (' + (er.message || er.code) + ')')); draw(); };
function sitioTap(x, z) { // true si el toque era para coger un edificio del juego
  if (!showEd || !canMove()) return false;
  let best = null, bd = 18 / view.s;
  for (const e0 of DATA.ed || []) { if (!e0.ref || !e0.s) continue; const e = edAt(e0), d = Math.hypot(x - e.x, z - e.z); if (d < bd || (e.p && inside([x, z], e.p))) { bd = Math.min(bd, d); best = e0; } }
  if (!best) { if (mv && !mv.dirty) { mv = null; mvBar(); draw(); } return !!mv; }
  const P = poseOf(best) || { x: best.s[0], z: best.s[1], h: best.s[2] }; mv = { e: best, x: P.x, z: P.z, h: P.h };
  $('edit').hidden = true; sel = null; mvBar(); status('Arrástralo con el dedo o el ratón y gíralo con el asa ↻ (o la barra). Luego pulsa Guardar'); draw(); return true;
}
$('showSuelo').onchange = e => { showSuelo = e.target.checked; draw(); };
$('bSave').onclick = async () => {
  if (!col || cur.length < (area() ? 3 : 2)) return;
  if (mode === 'zona') return saveZona();
  if (!zoneOk(cur)) return outMsg();
  const doc = { kind: { ruin: 'ruin', bld: 'building', tree: 'grove', untree: 'clear', rock: 'rocks', nivel: 'nivel', puente: 'puente', seto: 'seto', valla: 'valla', bush: 'arbustos' }[mode] || 'wall', xy: cur.flatMap(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), at: Date.now() };
  if (mode === 'bld') { doc.floors = +$('floors').value; if ($('bstyle').value) doc.estilo = $('bstyle').value; }
  if (mode === 'rock' || mode === 'seto' || mode === 'valla' || mode === 'bush') doc.alto = $('whigh').value;
  if (mode === 'nivel') { doc.dh = +$('dh').value; doc.talud = $('talud').value; }
  if (mode === 'puente') doc.alto = $('palto').value;
  if (mode === 'wall' || mode === 'ruin') { doc.alto = $('whigh').value; doc.mat = mode === 'ruin' ? 'piedra' : $('wmat').value; }
  const keep = cur; cur = []; draw(); status('Guardando…');
  try { const id = newId(); await col.doc(id).set(doc); push(() => col.doc(id).delete(), null, () => col.doc(id).set(doc)); status(mode === 'bld' ? 'Edificio guardado' : mode === 'puente' ? 'Puente guardado' : mode === 'nivel' ? 'Desnivel guardado' : area() ? 'Zona guardada' : 'Línea guardada'); } catch (e) { cur = keep; draw(); status('No se ha podido guardar (' + (e.message || e.code) + '). Vuelve a pulsar Guardar.'); }
};
$('bNo').onclick = () => { sel = null; $('confirm').hidden = true; draw(); };
$('bYes').onclick = async () => {
  const s = sel; sel = null; $('confirm').hidden = true; draw(); if (!s) return; status('Guardando…');
  try {
    if (s.reset && !['owner', 'free', 'editor'].includes(role)) return;
    if (s.reset) { await resetAll(); return; }
    if (s.item && !zoneOk(s.item.p)) return outMsg();
    if (s.item) { const raw = s.item.raw, id = s.item.id; await col.doc(id).delete(); push(() => col.doc(id).set(raw), null, () => col.doc(id).delete()); status('Borrado'); }
    else if (s.cat) { const k = docId(keyOf(s.cat)), v = { id: s.cat.id, cx: s.cat.c[0], cz: s.cat.c[1], at: Date.now() };
      if (gone.has(k)) { const old = gone.get(k); await colGone.doc(k).delete(); push(() => colGone.doc(k).set(old), null, () => colGone.doc(k).delete()); status('La casa vuelve a estar'); }
      else { await colGone.doc(k).set(v); push(() => colGone.doc(k).delete(), null, () => colGone.doc(k).set(v)); status('Casa quitada'); } }
  } catch (e) { status('No se ha podido guardar (' + (e.message || e.code) + ')'); }
};
// empezar de cero: borra todo lo dibujado y todo lo quitado (el ajuste de la foto se queda)
$('bReset').onclick = () => { if (!db) return; sel = { reset: true }; ask('¿Borrar todo lo dibujado y lo quitado y empezar de cero? El ajuste de la foto se queda.', 'Sí, empezar de cero'); };
async function resetAll() {
  status('Borrando todo…');
  const snapI = items.map(i => [i.id, i.raw]), snapG = [...gone], snapW = [...wallGone], snapA = noAuto, snapF = [...shaped].map(([k, v]) => [k, v.raw]);
  push(() => Promise.all([...snapF.map(([k, v]) => colShape.doc(k).set(v)), ...snapI.map(([id, v]) => col.doc(id).set(v)), ...snapG.map(([k, v]) => colGone.doc(k).set(v)), ...snapW.map(([k, v]) => colWallGone.doc(k).set(v)), db.collection('ajuste').doc('tapias').set({ todas: snapA, at: Date.now() })]), null,
    () => Promise.all([...snapF.map(([k]) => colShape.doc(k).delete()), ...snapI.map(([id]) => col.doc(id).delete()), ...snapG.map(([k]) => colGone.doc(k).delete()), ...snapW.map(([k]) => colWallGone.doc(k).delete()), db.collection('ajuste').doc('tapias').set({ todas: false, at: Date.now() })]));
  const jobs = [...snapF.map(([k]) => colShape.doc(k).delete()), ...items.map(i => col.doc(i.id).delete()), ...[...gone.keys()].map(k => colGone.doc(k).delete()), ...[...wallGone.keys()].map(k => colWallGone.doc(k).delete()), db.collection('ajuste').doc('tapias').set({ todas: false, at: Date.now() })];
  const r = await Promise.allSettled(jobs), bad = r.filter(x => x.status === 'rejected').length;
  cur = []; draw(); status(bad ? `Quedan ${bad} cosas sin borrar: vuelve a pulsar Empezar de cero` : 'Plano limpio: empieza de cero');
}
// panel de edición de lo mío: cambiar tipo, material, altura o plantas, o borrarlo
const VT = { casa: 'Casa', local: 'Local', garaje: 'Garaje', no: 'No se vende' };
// las que el juego ya pone en venta él solo (DATA.va: id, t tipo, n nombre, x z puerta, p precio); una marca con ref las cambia
const VA = DATA.va || [], vaRef = () => new Set(items.filter(i => i.kind === 'venta' && i.raw.ref).map(i => i.raw.ref));
// la iglesia y el bar de Val (DATA.lug: ref, n nombre, i icono, x z entrada que pone el juego); una 'entrada' con ref la mueve
const LUG = DATA.lug || []; let pendEnt = null;
const entOf = (ref) => items.find(i => i.kind === 'entrada' && i.raw.ref === ref);
function lugAt(x, z) { let best = null, bd = 18 / view.s; for (const l of LUG) { const e = entOf(l.ref), px = e ? e.p[0][0] : l.x, pz = e ? e.p[0][1] : l.z, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; best = l; } } return best; }
function entradaTap(x, z) { // true si el toque era para la entrada de un local
  if (pendEnt) {
    const l = pendEnt; pendEnt = null; if (!col) { status('Sin conexión: no se ha guardado'); draw(); return true; }
    const e = entOf(l.ref), id = e ? e.id : newId(), prev = e?.raw || null, doc = { kind: 'entrada', ref: l.ref, name: l.n, xy: [Math.round(x * 10) / 10, Math.round(z * 10) / 10], at: Date.now() };
    status('Guardando…'); col.doc(id).set(doc).then(() => { push(() => prev ? col.doc(id).set(prev) : col.doc(id).delete(), null, () => col.doc(id).set(doc)); status('Entrada de ' + l.n + ' guardada'); }, er => status('No se ha podido guardar (' + (er.message || er.code) + ')'));
    draw(); return true;
  }
  const l = lugAt(x, z); if (!l) return false;
  pendEnt = l; $('edit').hidden = true; sel = null; status(l.i + ' ' + l.n + ': toca en la fachada donde está su entrada' + (l.ref === 'bar' ? ' (si tocas otra casa, el bar pasa a esa)' : '')); draw(); return true;
}
function ventaAt(x, z) { // lo de venta más cercano al toque: una marca mía o una del juego sin cambiar
  let best = null, bd = 16 / view.s;
  for (const it of items) if (it.kind === 'venta') { const d = Math.hypot(x - it.p[0][0], z - it.p[0][1]); if (d < bd) { bd = d; best = it; } }
  const used = vaRef();
  for (const a of VA) if (!used.has(a.id)) { const d = Math.hypot(x - a.x, z - a.z); if (d < bd) { bd = d; best = { id: newId(), kind: 'venta', raw: { kind: 'venta', ref: a.id, xy: [a.x, a.z], tipo: a.t, precio: a.p, n: a.n }, p: [[a.x, a.z]], auto: true }; } }
  return best;
}
const KINDS = { seto: 'Seto', valla: 'Valla de alambre', arbustos: 'Zona de arbustos', entrada: 'Entrada', venta: 'En venta', wall: 'Tapia', ruin: 'Ruina', building: 'Edificio', rocks: 'Rocas', grove: 'Zona de árboles', clear: 'Zona sin árboles', suelo: 'Trazo de suelo', nivel: 'Desnivel', molino: 'Molino', negocio: 'Negocio', puente: 'Puente' };
$('eAlto').innerHTML = $('palto').innerHTML;
$('eDh').innerHTML = $('dh').innerHTML; $('eTalud').innerHTML = $('talud').innerHTML;
function openEdit(it) {
  const line = it.kind === 'wall' || it.kind === 'ruin', hedge = it.kind === 'seto' || it.kind === 'valla';
  $('eKind').innerHTML = (line ? ['wall', 'ruin'] : hedge ? ['seto', 'valla'] : it.kind === 'grove' || it.kind === 'clear' || it.kind === 'arbustos' ? ['grove', 'arbustos', 'clear'] : [it.kind]).map(k => `<option value="${k}"${k === it.kind ? ' selected' : ''}>${KINDS[k]}</option>`).join('');
  $('eStyle').value = it.raw?.estilo || ''; $('eMat').value = it.mat; $('eHigh').value = it.alto; $('eFloors').value = String(it.floors); if (it.kind === 'suelo') $('eSuelo').value = it.mat; if (it.kind === 'nivel') { $('eDh').value = String(it.dh); $('eTalud').value = it.talud; } if (it.kind === 'negocio') { $('eName').value = it.raw.name || ''; $('eTipo').value = it.raw.tipo || 'otro'; } if (it.kind === 'venta') { $('eVTipo').querySelector('[value=no]').hidden = !it.raw.ref; $('eVTipo').value = it.raw.tipo || 'casa'; $('ePrecio').value = String(it.raw.precio || 2500); } if (it.kind === 'puente') $('eAlto').value = String(it.raw.alto ?? 'auto');
  const upd = () => { const k = $('eKind').value; $('eMat').hidden = k !== 'wall'; $('eHigh').hidden = !['wall', 'ruin', 'rocks', 'seto', 'valla', 'arbustos'].includes(k); $('eFloors').hidden = $('eStyle').hidden = k !== 'building'; $('eSuelo').hidden = k !== 'suelo'; $('eDh').hidden = $('eTalud').hidden = k !== 'nivel'; $('eName').hidden = $('eTipo').hidden = k !== 'negocio'; $('eAlto').hidden = k !== 'puente'; $('eVTipo').hidden = $('ePrecio').hidden = k !== 'venta'; };
  $('eDel').hidden = !!it.auto; $('eDel').textContent = it.raw?.ref ? 'Como lo pone el juego' : 'Borrar';
  sel.orig = it.p.map(q => q.slice()); it.p = it.p.map(q => q.slice());
  $('eKind').onchange = upd; upd(); $('edit').hidden = false; draw();
}
$('eCancel').onclick = () => { if (sel?.orig) sel.item.p = sel.orig; sel = null; $('edit').hidden = true; draw(); };
$('eDel').onclick = () => { const it = sel?.item; if (!it) return; $('edit').hidden = true; it.raw?.ref ? ask('¿Dejarla como la pone el juego?', 'Sí') : ask('¿Borrar ' + (KINDS[it.kind] || 'esto').toLowerCase() + '?', 'Sí, borrar'); };
$('eSave').onclick = async () => {
  const it = sel?.item; if (!it || !col) return;
  if (!zoneOk(it.p)) return outMsg();
  const k = $('eKind').value, prev = it.raw, doc = { ...it.raw, kind: k, xy: it.p.flatMap(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), at: Date.now() };
  delete doc.mat; delete doc.alto; delete doc.floors; delete doc.dh; delete doc.talud; delete doc.estilo;
  if (k === 'wall') { doc.mat = $('eMat').value; doc.alto = $('eHigh').value; }
  if (k === 'ruin') { doc.mat = 'piedra'; doc.alto = $('eHigh').value; }
  if (k === 'rocks' || k === 'seto' || k === 'valla' || k === 'arbustos') doc.alto = $('eHigh').value;
  if (k === 'building') { doc.floors = +$('eFloors').value; if ($('eStyle').value) doc.estilo = $('eStyle').value; }
  if (k === 'suelo') doc.mat = $('eSuelo').value;
  if (k === 'nivel') { doc.dh = +$('eDh').value; doc.talud = $('eTalud').value; }
  if (k === 'puente') doc.alto = $('eAlto').value;
  if (k === 'venta') { delete doc.n; doc.tipo = $('eVTipo').value; doc.precio = Math.max(50, Math.min(100000, Math.round(+$('ePrecio').value || 2500))); }
  delete doc.revisar; // (2.9) al guardarlo Darío lo da por bueno
  if (k === 'negocio') { doc.name = $('eName').value.trim() || it.raw.name || 'Negocio'; doc.tipo = $('eTipo').value; }
  sel = null; $('edit').hidden = true; draw(); status('Guardando…');
  try { await col.doc(it.id).set(doc); push(() => col.doc(it.id).set(prev), null, () => col.doc(it.id).set(doc)); status('Cambios guardados'); } catch (e) { status('No se ha podido guardar (' + (e.message || e.code) + ')'); }
};
// forma de una casa del Catastro: se guarda aparte (colección 'forma') y se puede volver a la original
$('shapeCancel').onclick = () => { sel = null; $('shapeBar').hidden = true; $('saveAsk').hidden = true; pendingTap = null; draw(); };
$('shapeSave').onclick = async () => {
  const s = sel; if (!s?.cat || !colShape) return; if (!zoneOk(s.item.p)) return outMsg(); const k = docId(keyOf(s.cat)), prev = shaped.get(k)?.raw || null;
  const v = { id: s.cat.id, cx: s.cat.c[0], cz: s.cat.c[1], xy: s.item.p.flatMap(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]), at: Date.now() };
  sel = null; $('shapeBar').hidden = true; status('Guardando…');
  try { await colShape.doc(k).set(v); push(() => prev ? colShape.doc(k).set(prev) : colShape.doc(k).delete(), null, () => colShape.doc(k).set(v)); status('Forma de la casa guardada'); } catch (e) { status('No se ha podido guardar (' + (e.message || e.code) + ')'); }
  draw();
};
// (2.7, Darío) estilo de cada casa: se guarda al elegirlo (colección 'estilo', como 'forma')
$('sStyle').onchange = async () => {
  const s = sel; if (!s?.cat || !colStyle) return; const k = docId(keyOf(s.cat)), prev = styles.get(k) || null, v = $('sStyle').value;
  const doc = { id: s.cat.id, cx: s.cat.c[0], cz: s.cat.c[1], estilo: v, at: Date.now() };
  try { if (v) await colStyle.doc(k).set(doc); else await colStyle.doc(k).delete(); push(() => prev ? colStyle.doc(k).set(prev) : colStyle.doc(k).delete(), null, () => v ? colStyle.doc(k).set(doc) : colStyle.doc(k).delete()); status(v ? 'Estilo guardado: ' + $('sStyle').selectedOptions[0].textContent : 'La casa vuelve al estilo que pone el juego'); } catch (e) { status('No se ha podido guardar (' + (e.message || e.code) + ')'); }
  draw();
};
$('shapeOrig').onclick = async () => {
  const s = sel; if (!s?.cat || !colShape) return; const k = docId(keyOf(s.cat)), prev = shaped.get(k)?.raw; if (!prev) return;
  sel = null; $('shapeBar').hidden = true;
  try { await colShape.doc(k).delete(); push(() => colShape.doc(k).set(prev), null, () => colShape.doc(k).delete()); status('La casa vuelve a su forma del Catastro'); } catch (e) { status('No se ha podido guardar (' + (e.message || e.code) + ')'); }
  draw();
};
function ask(text, yes) { $('confirmTxt').textContent = text; $('bYes').textContent = yes; $('confirm').hidden = false; draw(); }
// un dedo pone puntos o arrastra el plano; dos dedos acercan
const ptrs = new Map(); let drag = null, pinch = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptrs.size === 1 && mode === 'paint' && e.button === 0 && canTouch(toW(e.offsetX, e.offsetY))) { const p = toW(e.offsetX, e.offsetY); stroke = { kind: 'suelo', mat: paintMat, r: +$('brush').value, p: [p] }; drag = null; draw(); return; }
  if (ptrs.size === 1) {
    drag = { x: e.offsetX, y: e.offsetY, cx: view.cx, cz: view.cz, ox: off[0], oz: off[1], moved: false, pan: e.button === 1 || e.button === 2 };
    const gm = e.button === 0 && mvGrab(e.offsetX, e.offsetY); if (gm) { const w = toW(e.offsetX, e.offsetY); drag.sit = { kind: gm, w0: w, x0: mv.x, z0: mv.z }; return; } // (3.1.19) edificio del juego: arrastrar o girar
    // ¿se ha cogido un punto? (del trazo que se dibuja o de lo que se edita)
    const arrs = [cur, editPts() ? sel.item.p : null].filter(Boolean);
    for (const arr of arrs) arr.forEach((q, i) => { const [a, b] = toS(q[0], q[1]); if (!drag.pt && Math.hypot(a - e.offsetX, b - e.offsetY) < 16) drag.pt = { arr, i, orig: q.slice() }; });
    // (2.6, Darío) dentro del edificio que editas (no en una esquina): se arrastra entero
    if (!drag.pt && editPts() && polyEdit() && inside(toW(e.offsetX, e.offsetY), sel.item.p)) drag.whole = { arr: sel.item.p, orig: sel.item.p.map(q => q.slice()), w0: toW(e.offsetX, e.offsetY) };
  }
  else if (ptrs.size === 2) { stroke = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: view.s, w: toW((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; drag = null; draw(); }
});
cv.addEventListener('pointermove', e => {
  if (mode === 'paint') { hover = toW(e.offsetX, e.offsetY); if (!ptrs.size) { draw(); return; } }
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (stroke && ptrs.size === 1) { const p = toW(e.offsetX, e.offsetY), q = stroke.p[stroke.p.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > Math.max(0.3, stroke.r * 0.35)) stroke.p.push(p); draw(); return; }
  if (pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    view.s = Math.min(12, Math.max(0.025, pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d));
    const w1 = toW(...mid); view.cx += pinch.w[0] - w1[0]; view.cz += pinch.w[1] - w1[1]; draw(); return;
  }
  if (drag?.sit && mv) { if (Math.hypot(e.offsetX - drag.x, e.offsetY - drag.y) > 3) drag.moved = true; if (!drag.moved) return; const w = toW(e.offsetX, e.offsetY);
    if (drag.sit.kind === 'rot') { let h = Math.atan2(w[0] - mv.x, w[1] - mv.z); const a = wrapA(h - mv.e.s[2]) * 180 / Math.PI, r = Math.round(a / 15) * 15; if (Math.abs(a - r) < 3) h = mv.e.s[2] + r * Math.PI / 180; mv.h = h; } // se queda pegado cada 15°
    else { mv.x = drag.sit.x0 + w[0] - drag.sit.w0[0]; mv.z = drag.sit.z0 + w[1] - drag.sit.w0[1]; }
    mv.dirty = true; mvBar(); draw(); return; }
  if (drag) { const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y; if (Math.hypot(dx, dy) > 7) drag.moved = true; if (drag.moved) { if (drag.whole) { const w = toW(e.offsetX, e.offsetY), dx = w[0] - drag.whole.w0[0], dz = w[1] - drag.whole.w0[1]; drag.whole.orig.forEach((q, i) => { drag.whole.arr[i] = [q[0] + dx, q[1] + dz]; }); } else if (drag.pt) { drag.pt.arr[drag.pt.i] = toW(e.offsetX, e.offsetY); } else if (mode === 'photo' && !drag.pan) { off = [drag.ox + dx / view.s, drag.oz + dy / view.s]; showOff(); } else { view.cx = drag.cx - dx / view.s; view.cz = drag.cz - dy / view.s; } draw(); } }
});
cv.addEventListener('pointerup', e => { const d = drag; ptrs.delete(e.pointerId); if (stroke && !ptrs.size) { const st = stroke; saveStroke(st); return; } if (ptrs.size < 2) pinch = null; if (d?.whole && d.moved) { const { arr, orig } = d.whole, now = arr.map(q => q.slice()); push(() => { orig.forEach((q, i) => { arr[i] = q.slice(); }); }, () => sel?.item && arr === sel.item.p, () => { now.forEach((q, i) => { arr[i] = q.slice(); }); }); draw(); }
  else if (d?.pt && d.moved) { const { arr, i, orig } = d.pt, now = arr[i].slice(); push(() => { arr[i] = orig; }, () => arr === cur || (sel?.item && arr === sel.item.p), () => { arr[i] = now; }); draw(); }
  else if (d && !d.moved && !d.pan && ptrs.size === 0 && !d.pt && !d.whole) tap(e.offsetX, e.offsetY); drag = null; });
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); drag = null; pinch = null; stroke = null; draw(); });
cv.addEventListener('wheel', e => {
  e.preventDefault(); const w0 = toW(e.offsetX, e.offsetY);
  view.s = Math.min(12, Math.max(0.025, view.s * Math.exp(-e.deltaY * 0.0015)));
  const w1 = toW(e.offsetX, e.offsetY); view.cx += w0[0] - w1[0]; view.cz += w0[1] - w1[1]; draw();
}, { passive: false });
// (2.6, Darío) al tocar otra cosa con cambios sin guardar: «¿Guardar el cambio?»
let pendingTap = null;
const dirty = () => { const s = sel; if (!s?.item || !s.orig || ($('shapeBar').hidden && $('edit').hidden)) return false; return s.fieldsDirty || JSON.stringify(s.item.p) !== JSON.stringify(s.orig); };
for (const el of document.querySelectorAll('#edit select, #edit input')) el.addEventListener('input', () => { if (sel) sel.fieldsDirty = true; });
$('askYes').onclick = async () => { const t = pendingTap; pendingTap = null; $('saveAsk').hidden = true; if (!$('shapeBar').hidden) await $('shapeSave').onclick(); else await $('eSave').onclick(); if (t) tap(...t); };
$('askNo').onclick = () => { const t = pendingTap; pendingTap = null; $('saveAsk').hidden = true; if (!$('shapeBar').hidden) $('shapeCancel').onclick(); else $('eCancel').onclick(); if (t) tap(...t); };
function tap(px, py) {
  const [x, z] = toW(px, py);
  if (!canTouch([x, z])) return;
  if (mode === 'photo') return;
  if (mode === 'shape' && sel?.cat && inside([x, z], sel.item.p)) return; // dentro de la que ajustas: nada (se arrastra entera)
  if (dirty()) { pendingTap = [px, py]; $('saveAsk').hidden = false; status('Tienes un cambio sin guardar'); return; }
  if (mode === 'unwall') { // tapia automática más cercana
    let best = null, bd = 14 / view.s;
    for (const w of DATA.w) for (let i = 0; i < w.p.length - 1; i++) {
      const a = w.p[i], b = w.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < bd) { bd = d; best = w; }
    }
    if (!best || !colWallGone) return; const k = wkey(best), was = wallGone.has(k);
    const v = { x0: best.p[0][0], z0: best.p[0][1], x1: best.p[best.p.length - 1][0], z1: best.p[best.p.length - 1][1], at: Date.now() };
    push(() => was ? colWallGone.doc(k).set(v) : colWallGone.doc(k).delete(), null, () => was ? colWallGone.doc(k).delete() : colWallGone.doc(k).set(v));
    (was ? colWallGone.doc(k).delete() : colWallGone.doc(k).set(v))
      .then(() => status(was ? 'La tapia vuelve a estar' : 'Tapia quitada'), e => status('No se ha podido guardar (' + (e.message || e.code) + ')'));
    return;
  }
  if (mode === 'shape') { // casa del Catastro: se cogen sus esquinas y se arrastran
    const b = DATA.b.find(b => !gone.has(docId(keyOf(b))) && inside([x, z], shaped.get(docId(keyOf(b)))?.p || b.p));
    if (!b) { sel = null; $('shapeBar').hidden = true; draw(); return; }
    const k = docId(keyOf(b)), p0 = (shaped.get(k)?.p || b.p).map(q => q.slice());
    sel = { cat: b, item: { p: p0.map(q => q.slice()) }, orig: p0 }; $('sStyle').value = styles.get(k)?.estilo || ''; $('shapeOrig').disabled = !shaped.has(k); $('shapeBar').hidden = false; status('Arrastra las esquinas azules y pulsa Guardar forma'); draw(); return;
  }
  if (mode === 'gone') { // casa del Catastro bajo el dedo
    const b = DATA.b.find(b => inside([x, z], b.p));
    sel = b ? { cat: b } : null;
    if (b) ask(gone.has(docId(keyOf(b))) ? '¿Volver a poner esta casa?' : '¿Quitar esta casa del juego?', gone.has(docId(keyOf(b))) ? 'Sí, ponerla' : 'Sí, quitarla'); else { $('confirm').hidden = true; draw(); }
    return;
  }
  if (mode === 'del' && sitioTap(x, z)) return;
  if ((mode === 'del' || mode === 'venta') && entradaTap(x, z)) return;
  if (mode === 'del') { // lo mío más cercano: un edificio que contenga el toque o la línea más próxima
    let best = null, bd = 14 / view.s;
    best = ventaAt(x, z);
    for (const it of items) if (it.kind === 'molino' || it.kind === 'negocio') { const d = Math.hypot(x - it.p[0][0], z - it.p[0][1]); if (d < Math.max(bd, 16 / view.s)) { bd = d; best = it; } } bd = 14 / view.s;
    for (let k = items.length - 1; k >= 0 && !best; k--) { const it = items[k]; if (it.kind === 'suelo') for (let i = 0; i < it.p.length; i++) { const a = it.p[Math.max(0, i - 1)], b = it.p[i], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < it.r + 4 / view.s) { best = it; break; } } }
    if (!best) best = items.find(it => !['wall', 'ruin', 'suelo', 'nivel', 'molino', 'negocio', 'venta', 'seto', 'valla'].includes(it.kind) && inside([x, z], it.p)) || items.find(it => it.kind === 'nivel' && inside([x, z], it.p)) || null;
    if (!best) for (const l of items) if (l.kind === 'wall' || l.kind === 'ruin' || l.kind === 'puente' || l.kind === 'seto' || l.kind === 'valla') for (let i = 0; i < l.p.length - 1; i++) {
      const a = l.p[i], b = l.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < bd) { bd = d; best = l; }
    }
    sel = best ? { item: best } : null; $('confirm').hidden = true;
    if (best) openEdit(best); else { $('edit').hidden = true; draw(); }
    return;
  }
  if (mode === 'venta') { // un toque en la casa: qué es y cuánto cuesta
    const hit = ventaAt(x, z); // tocar una que ya está (mía o del juego): cambiarla
    if (hit) { sel = { item: hit }; $('confirm').hidden = true; openEdit(hit); status(hit.raw.ref ? (hit.raw.n || 'Puesta por el juego') + ': cambia el tipo o el precio, o «Ya no se vende», y pulsa Guardar' : 'Cambia el tipo o el precio y pulsa Guardar'); return; }
    const precio = Math.round(+$('ventaPrecio').value || 0);
    if (precio < 50 || precio > 100000) { status('Pon un precio entre 50 y 100.000 €'); $('ventaPrecio').focus(); return; }
    if (Math.abs(x) > FAR || Math.abs(z) > FAR) { status('Fuera del mapa: tiene que estar a menos de 22 km del pueblo'); return; }
    if (!col) { status('Sin conexión: no se ha guardado'); return; }
    const tipo = $('ventaTipo').value, doc = { kind: 'venta', xy: [Math.round(x * 10) / 10, Math.round(z * 10) / 10], tipo, precio, at: Date.now() }, id = newId(); status('Guardando…');
    col.doc(id).set(doc).then(() => { push(() => col.doc(id).delete(), null, () => col.doc(id).set(doc)); status(VT[tipo] + ' en venta por ' + precio + ' € guardado. Toca otra para seguir'); }, e => status('No se ha podido guardar (' + (e.message || e.code) + ')'));
    return;
  }
  if (mode === 'negocio') { // un toque en la puerta, con su nombre
    const name = $('negName').value.trim();
    if (!name) { status('Escribe primero el nombre del negocio'); $('negName').focus(); return; }
    if (Math.abs(x) > FAR || Math.abs(z) > FAR) { status('Fuera del mapa: el negocio tiene que estar a menos de 22 km del pueblo'); return; }
    if (!col) { status('Sin conexión: el negocio no se ha guardado'); return; }
    const doc = { kind: 'negocio', xy: [Math.round(x * 10) / 10, Math.round(z * 10) / 10], name, tipo: $('negTipo').value, at: Date.now() }, id = newId(); status('Guardando ' + name + '…');
    col.doc(id).set(doc).then(() => { push(() => col.doc(id).delete(), null, () => col.doc(id).set(doc)); $('negName').value = ''; status(name + ' guardado. Escribe otro nombre para poner más'); }, e => status('No se ha podido guardar el negocio (' + (e.message || e.code) + ')'));
    return;
  }
  if (mode === 'molino') { // un toque y queda guardado
    if (Math.abs(x) > FAR || Math.abs(z) > FAR) { status('Fuera del mapa: el molino tiene que estar a menos de 22 km del pueblo'); return; }
    if (!col) { status('Sin conexión: el molino no se ha guardado'); return; }
    const doc = { kind: 'molino', xy: [Math.round(x), Math.round(z)], at: Date.now() }, id = newId(); status('Guardando molino…');
    col.doc(id).set(doc).then(() => { push(() => col.doc(id).delete(), null, () => col.doc(id).set(doc)); status('Molino guardado. Toca otro sitio para poner más'); }, e => status('No se ha podido guardar el molino (' + (e.message || e.code) + ')'));
    return;
  }
  if (mode === 'puente' && !cur.length) { // tocar un puente del juego lo coge para ajustarlo
    let best = null, bd = 14 / view.s;
    for (const r of DATA.pb || []) for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      if (d < bd) { bd = d; best = r; }
    }
    if (best) { cur = best.p.map(q => q.slice()); push(() => { cur = []; }, null, () => { cur = best.p.map(q => q.slice()); }); draw(); status('Puente cogido: arrastra sus puntos si hace falta, elige la altura y pulsa Guardar'); return; }
  }
  const far = ['puente', 'tree', 'untree', 'rock', 'zona', 'wall', 'ruin', 'bld', 'seto', 'valla', 'bush'].includes(mode), lim = far ? FAR : EDIT; // (2.8) árboles y rocas en toda la comarca; (3.1.17) zonas, tapias y edificios también, para los pueblos de alrededor
  if (Math.abs(x) > lim || Math.abs(z) > lim) { status(far ? 'Fuera del mapa: tiene que estar a menos de 22 km del pueblo' : 'Fuera del plano: se puede dibujar hasta 4 km del pueblo'); return; }
  const arr = cur, pt = [x, z]; cur.push(pt); push(() => { arr.pop(); }, () => cur === arr && arr.length > 0, () => { arr.push(pt); }); draw();
}
// coordenadas bajo el ratón (o el dedo): latitud/longitud y UTM 30N (ETRS89), como los datos del IGN y el Catastro
const UTM0 = [233830.73, 4650998.60]; // el centro del juego (0, 0)
function utmToGeo(E, N) {
  const k0 = 0.9996, a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep2 = e2 / (1 - e2), x = E - 500000, M = N / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256)), r = Math.sqrt(1 - e2), e1 = (1 - r) / (1 + r);
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const sn = Math.sin(p1), cs = Math.cos(p1), C1 = ep2 * cs * cs, T1 = Math.tan(p1) ** 2, w = 1 - e2 * sn * sn, N1 = a / Math.sqrt(w), R1 = a * (1 - e2) / w ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = -3 * Math.PI / 180 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / cs;
  return [lat * 180 / Math.PI, lon * 180 / Math.PI];
}
function showCoord(px, py) {
  const [x, z] = toW(px, py), E = UTM0[0] + x, N = UTM0[1] - z, [la, lo] = utmToGeo(E, N), d = Math.hypot(x, z);
  $('coord').hidden = false;
  $('coord').textContent = `${Math.abs(la).toFixed(5)}° ${la >= 0 ? 'N' : 'S'}, ${Math.abs(lo).toFixed(5)}° ${lo >= 0 ? 'E' : 'O'} · UTM 30N ${Math.round(E)} E ${Math.round(N)} N · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(2).replace('.', ',') + ' km'} del centro`;
}
cv.addEventListener('pointermove', e => { showCoord(e.offsetX, e.offsetY); if (e.pointerType === 'mouse' && !ptrs.size) hoverInfo(e.offsetX, e.offsetY); });
// (2.6, Darío) al pasar por encima de algo: qué es y cómo se cambia (para quien ayude con el plano)
function hoverInfo(px, py) {
  const [x, z] = toW(px, py), tip = $('tip'); let t = '';
  if (sel || mv || cur.length || drag) { tip.hidden = true; return; } // (Darío) mientras editas o dibujas, sin carteles que tapen los puntos
  const near = (p, r) => Math.hypot(x - p[0], z - p[1]) < r / view.s;
  const it = items.find(i => (i.kind === 'negocio' || i.kind === 'molino') && near(i.p[0], 16)) || items.find(i => ['building', 'rocks', 'grove', 'clear', 'nivel', 'arbustos'].includes(i.kind) && inside([x, z], i.p));
  const ed = showEd && DATA.ed && !it && DATA.ed.map(edAt).find(e => (e.p && inside([x, z], e.p)) || (e.r && inside([x, z], e.r)) || (view.s > [0, 0.03, 0.1, 0.5][(ED[e.k] || ED.otro)[1]] && near([e.x, e.z], 12)));
  if (ed) t = `<b>${(ED[ed.k] || ED.otro)[0]} ${esc(ed.n)}</b><br>Lo pone el propio juego${ed.ref ? (sitOf(ed.ref) ? ' · <b>movido en el plano</b>' : '') + '<br>Para moverlo o girarlo: ✏️ Editar lo mío, tócalo, arrástralo y gíralo con el asa ↻' : ' (no se mueve desde el plano)'}`;
  else if (it) t = `<b>${KINDS[it.kind]}${it.raw?.name ? ': ' + esc(it.raw.name) : ''}</b> (dibujado en el plano)<br>${it.raw?.revisar ? '<b style="color:#ff9800">Por confirmar:</b> ' + esc(it.raw.revisar) + '<br>Si está bien, Editar lo mío, tócalo y Guardar cambios; si no, arrastra su chincheta a su sitio y guarda.<br>' : ''}Para cambiarlo o borrarlo: ✏️ Editar lo mío y tócalo. Dentro de un edificio, arrastra ✥ para moverlo entero`;
  else { const b = DATA.b.find(b => b.c[0] > x - 60 && b.c[0] < x + 60 && b.c[1] > z - 60 && b.c[1] < z + 60 && inside([x, z], shaped.get(docId(keyOf(b)))?.p || b.p));
    if (b) t = `<b>Casa del Catastro</b> · ${b.f} planta${b.f > 1 ? 's' : ''}${styles.get(docId(keyOf(b)))?.estilo ? ' · ' + ({ piedra: 'piedra', adobe: 'adobe', ladrillo: 'ladrillo', bloque: 'bloque' })[styles.get(docId(keyOf(b))).estilo] : ''}${gone.has(docId(keyOf(b))) ? ' · quitada' : shaped.has(docId(keyOf(b))) ? ' · forma cambiada' : ''}<br>Si no encaja con la foto: «Ajustar casa» y arrastra sus esquinas, o pincha dentro y muévela entera. Si ya no existe: «Quitar casa»`;
    else if (showRoads && DATA.rd) { for (const [k, w, ...xy] of DATA.rd) { for (let i = 0; i + 3 < xy.length; i += 2) { const ax = xy[i], az = xy[i + 1], dx = xy[i + 2] - ax, dz = xy[i + 3] - az, L = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); if (Math.hypot(x - ax - dx * u, z - az - dz * u) < Math.max(w / 2, 6 / view.s)) { t = `<b>${['', 'Carretera', 'Calle', 'Camino', 'Senda'][k]} del juego</b> · ${w} m de ancho<br>Las casas deben quedar fuera de ella; si una la pisa, ajústala`; break; } } if (t) break; } } }
  tip.hidden = !t; if (t) { tip.innerHTML = t; tip.style.left = Math.min(px + 14, cv.clientWidth - 280) + 'px'; tip.style.top = (py + 16) + 'px'; }
}
cv.addEventListener('pointerleave', () => { $('tip').hidden = true; });
cv.addEventListener('pointerdown', e => showCoord(e.offsetX, e.offsetY));
addEventListener('resize', resize); resize();
// botón Generar el juego: deja un comentario para Claude, que lee el plano y vuelve a publicar el juego
(async () => {
  const cm = window.claude ? await window.claude.use('comments').catch(() => null) : null; if (!cm) return;
  const b = $('bGen'), why = { writers_only: 'Solo quien edita el plano puede pedirlo', no_session: 'Claude no está atento ahora: pídelo en el chat', off: '' };
  const check = async () => { let st = 'off'; try { st = await cm.canSendToClaude(); } catch {} b.hidden = st === 'off' || !['owner', 'editor', 'free'].includes(role); b.disabled = st !== 'available'; $('genTxt').textContent = st === 'available' ? '' : (why[st] || ''); return st; };
  await check(); setInterval(check, 30000);
  if (cm.web) { // (3.1.18) en la web de Darío: lanza la acción de GitHub directamente, sin Claude
    const say = t => { $('genTxt').textContent = t; };
    const seguir = async (n = 0) => {
      let e = null; try { e = await cm.estado(); } catch { return; }
      if (e.estado && e.estado !== 'completed') { say('Generando el juego… (' + (e.estado === 'queued' ? 'en cola' : 'en marcha') + ')'); b.disabled = true; if (n < 120) setTimeout(() => seguir(n + 1), 15000); return; }
      b.disabled = false; if (n) say(e.resultado === 'success' ? 'Juego generado y publicado ✔ (los jugadores lo ven al refrescar)' : 'La generación ha fallado: avisa a Claude en el chat');
    };
    b.onclick = async () => {
      if (await check() !== 'available') return; b.disabled = true; say('Lanzando…');
      try { await cm.generar(); say('Generando el juego: tarda unos 5 minutos'); setTimeout(() => seguir(1), 8000); }
      catch (e) {
        b.disabled = false;
        if (e.code === 'gh') { const t = (window.prompt ? prompt('Pega el token de GitHub (solo hace falta una vez):') : '') || ''; if (t.trim()) { try { await cm.gh(t.trim()); say('Token guardado: pulsa otra vez Generar el juego'); } catch (er) { say('No se ha podido guardar el token (' + er.message + ')'); } } else say('Falta el token de GitHub'); }
        else say(e.message);
      }
    };
    setTimeout(() => { if (!b.hidden) seguir(1); }, 1500);
    return;
  }
  b.onclick = async () => {
    if (await check() !== 'available') return;
    b.disabled = true; $('genTxt').textContent = 'Avisando a Claude…';
    try { const anchor = await cm.anchorFor(b); await cm.sendToClaude({ anchor, text: 'Generar el juego: pasa el plano tal como está ahora al juego y publícalo.' }); $('genTxt').textContent = 'Aviso enviado: el juego se está generando. Te contesto en el chat cuando esté.'; }
    catch (e) { $('genTxt').textContent = e?.code === 'rate_limited' ? 'Espera un poco antes de volver a pedirlo' : 'No se ha podido avisar (' + (e?.code || e?.message || e) + '): pídelo en el chat'; }
    setTimeout(() => { b.disabled = false; }, 15000);
  };
})();
// todo se guarda para que Claude lo lea y lo ponga en el juego
(async () => {
  const t = setTimeout(() => status('Sin conexión: puedes mirar el plano, pero no guardar.'), 10000);
  db = window.claude ? await window.claude.use('db') : null;
  if (!db) { clearTimeout(t); status('Sin conexión: puedes mirar el plano, pero no guardar.'); return; }
  col = db.collection('trazos'); colGone = db.collection('quitar'); draw();
  col.onSnapshot(snap => {
    clearTimeout(t);
    items = snap.docs.map(d => { const v = d.data(), xy = v.xy || [], p = []; for (let i = 0; i + 1 < xy.length; i += 2) p.push([xy[i], xy[i + 1]]); return { id: d.id, raw: v, kind: v.kind, floors: v.floors || 2, mat: v.mat || 'piedra', alto: v.alto || 'media', r: v.r || 2, dh: v.dh ?? 1, talud: v.talud || 'medio', at: v.at || 0, p }; }).filter(l => l.p.length > (l.kind === 'suelo' || l.kind === 'molino' || l.kind === 'negocio' || l.kind === 'venta' || l.kind === 'entrada' || l.kind === 'sitio' ? 0 : 1)).sort((a, b) => a.at - b.at);
    status('Todo guardado'); draw();
  }, e => { clearTimeout(t); status('No se pueden leer los trazos (' + (e.message || e.code) + ')'); });
  db.collection('ajuste').doc('foto').get().then(d => { if (d.exists) { const v = d.data(); off = [v.dx || 0, v.dz || 0]; fz = v.scale || 1; frot = v.rot || 0; offSaved = off.slice(); showOff(); draw(); } }).catch(() => {});
  colWallGone = db.collection('quitar_tapia');
  colWallGone.onSnapshot(snap => { wallGone = new Map(snap.docs.map(d => [d.id, d.data()])); draw(); }, () => {});
  db.collection('ajuste').doc('tapias').onSnapshot(d => { noAuto = !!(d.exists && d.data().todas); $('noAuto').checked = noAuto; draw(); }, () => {});
  $('noAuto').onchange = e => { noAuto = e.target.checked; draw(); db.collection('ajuste').doc('tapias').set({ todas: noAuto, at: Date.now() }).then(() => status(noAuto ? 'Se quitan todas las tapias del juego' : 'Vuelven las tapias del juego'), er => status('No se ha podido guardar (' + (er.message || er.code) + ')')); };
  colStyle = db.collection('estilo'); colStyle.onSnapshot(snap => { styles = new Map(snap.docs.map(d => [d.id, d.data()])); draw(); }, () => {});
  colShape = db.collection('forma');
  colShape.onSnapshot(snap => { shaped = new Map(snap.docs.map(d => { const v = d.data(), xy = v.xy || [], p = []; for (let i = 0; i + 1 < xy.length; i += 2) p.push([xy[i], xy[i + 1]]); return [d.id, { p, raw: v }]; })); draw(); }, () => {});
  colGone.onSnapshot(snap => { gone = new Map(snap.docs.map(d => [d.id, d.data()])); draw(); }, () => {});
})();

// (2.9, Darío) colaboradores: Darío da a cada persona una zona del plano. Dentro de ella puede dibujar y guardar como
// siempre, pero no generar el juego: con «Avisar al Admin» le deja el aviso (aquí y como comentario) y él lo genera.
// Quien no tiene zona solo mira el plano y puede pedir una.
function canTouch(p) {
  if (role === 'visit') { status('Puedes mirar el plano. Para cambiar algo, pide una zona a Darío con «Pedir una zona»'); return false; }
  if (role === 'colab' && !(zona && inside(p, zona))) { outMsg(); return false; }
  return true;
}
function zoneOk(pts) { return role === 'colab' ? !!zona && pts.every(q => inside(q, zona)) : role !== 'visit'; }
function outMsg() { status('Eso queda fuera de tu zona: solo puedes cambiar dentro de la zona verde'); }
function toP(xy) { const p = []; for (let i = 0; i + 1 < (xy || []).length; i += 2) p.push([xy[i], xy[i + 1]]); return p; }
function who(id) { return names[id] || 'Colaborador'; }
function boss() { return role === 'owner' || role === 'editor'; }
function drawZonas() {
  const list = boss() ? [...zonas] : role === 'colab' && zona ? [[myId, { p: zona }]] : [];
  for (const [id, z] of list) {
    const p = z.p; if (p.length < 3) continue;
    path(p, true); g.save(); g.fillStyle = 'rgba(0,230,118,0.07)'; g.fill(); g.setLineDash([10, 6]); g.lineWidth = 3; g.strokeStyle = '#00e676'; g.stroke(); g.restore();
    if (boss()) { const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]), [a, b] = toS(c[0], c[1]), t = 'Zona de ' + who(id) + (z.pueblo ? ' · ' + z.pueblo : ''); g.font = '700 13px system-ui'; const w = g.measureText(t).width; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(t, a - w / 2, b); g.fillStyle = '#b9f6ca'; g.fillText(t, a - w / 2, b); }
  }
}
function fitZona(p) { if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...zs) - Math.min(...zs); view.cx = (Math.max(...xs) + Math.min(...xs)) / 2; view.cz = (Math.max(...zs) + Math.min(...zs)) / 2; view.s = Math.min(12, Math.max(0.025, 0.8 * Math.min(W() / (w || 50), H() / (h || 50)))); draw(); }
async function saveZona() {
  if (!zonaFor || !db || cur.length < 3) return; const id = zonaFor;
  // (3.1.17) que no pise la zona de otra persona (si es a propósito, se pulsa otra vez y se guarda igual)
  const pisa = [...zonas].filter(([o, z]) => o !== id && overlaps(cur, z.p)).map(([o]) => who(o));
  if (pisa.length && saveZona.warned !== JSON.stringify(cur)) { saveZona.warned = JSON.stringify(cur); status('Esta zona pisa la de ' + pisa.join(' y ') + ': mueve sus puntos o pulsa otra vez «Guardar zona» para guardarla igual'); return; }
  const doc = { xy: cur.flatMap(q => [Math.round(q[0]), Math.round(q[1])]), at: Date.now() }, pu = zonaPueblo || sols.get(id)?.pueblo || zonas.get(id)?.pueblo; if (pu) doc.pueblo = pu;
  status('Guardando…');
  try { await db.collection('delegados').doc(id).set(doc); cur = []; zonaFor = null; zonaPueblo = null; saveZona.warned = null; setMode('wall'); status('Zona de ' + who(id) + (pu ? ' (' + pu + ')' : '') + ' guardada: ya puede cambiar el plano dentro de ella'); db.collection('solicitudes').doc(id).delete().catch(() => {}); }
  catch (e) { status('No se ha podido guardar la zona (' + (e.message || e.code) + ')'); }
}
// (3.1.17) pueblos de la comarca (DATA.pu: [nombre, x, z]) para pedir y repartir zonas: la zona de un pueblo es su trozo
// de mapa más cerca de él que de ningún otro (Voronoi), como mucho a 1,5 km, así las de dos pueblos no se pisan
const PUEBLOS = (DATA.pu || []).slice().sort((a, b) => (b[0].startsWith('Val de Santa') - a[0].startsWith('Val de Santa')) || a[0].localeCompare(b[0], 'es'));
const CASAS_KM = 10.5; // hasta ahí el plano tiene las casas del Catastro (ajustar, quitar, estilo)
let zonaPueblo = null;
function puebloOpts(sel, first) {
  const near = PUEBLOS.filter(p => Math.max(Math.abs(p[1]), Math.abs(p[2])) <= CASAS_KM * 1000), far = PUEBLOS.filter(p => !near.includes(p));
  const o = p => `<option value="${esc(p[0])}">${esc(p[0])}</option>`;
  sel.innerHTML = first + `<optgroup label="Con sus casas en el plano">${near.map(o).join('')}</optgroup>` + (far.length ? `<optgroup label="Más lejos (suelo, árboles, negocios)">${far.map(o).join('')}</optgroup>` : '');
}
function cellOf(name) {
  const p = PUEBLOS.find(q => q[0] === name); if (!p) return null; const [, cx, cz] = p, R = 1500;
  let poly = Array.from({ length: 24 }, (_, i) => [cx + R * Math.cos(i * Math.PI / 12), cz + R * Math.sin(i * Math.PI / 12)]);
  for (const q of PUEBLOS) {
    if (q === p || Math.hypot(q[1] - cx, q[2] - cz) > 2 * R) continue;
    const nx = q[1] - cx, nz = q[2] - cz, mx = (q[1] + cx) / 2, mz = (q[2] + cz) / 2, L = Math.hypot(nx, nz), f = v => ((v[0] - mx) * nx + (v[1] - mz) * nz) / L + 3; // f <= 0: lado de p (3 m de holgura para que dos vecinas no se toquen)
    const out = []; for (let i = 0; i < poly.length; i++) { const A = poly[i], B = poly[(i + 1) % poly.length], fa = f(A), fb = f(B); if (fa <= 0) out.push(A); if ((fa <= 0) !== (fb <= 0)) { const t = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
    poly = out;
  }
  return poly.map(v => [Math.round(v[0]), Math.round(v[1])]);
}
function overlaps(A, B) {
  if (A.length < 3 || B.length < 3) return false; if (A.some(q => inside(q, B)) || B.some(q => inside(q, A))) return true;
  const X = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) { const a = A[i], b = A[(i + 1) % A.length], c = B[j], d = B[(j + 1) % B.length]; if (X(a, b, c) * X(a, b, d) < 0 && X(c, d, a) * X(c, d, b) < 0) return true; }
  return false;
}
function zonaDe(name) { // rellena la zona con la del pueblo (luego se pueden arrastrar sus puntos)
  const c = cellOf(name); if (!c) return; const prev = cur; cur = c; zonaPueblo = name; $('zonaPueblo').value = name;
  push(() => { cur = prev; }, null, () => { cur = c; }); fitZona(c);
  status('Zona de ' + name + (zonaFor ? ' para ' + who(zonaFor) : '') + ': arrastra sus puntos si quieres cambiarla y pulsa Guardar zona');
}
puebloOpts($('zonaPueblo'), '<option value="">Zona de un pueblo…</option>'); $('zonaPueblo').onchange = e => { if (e.target.value) zonaDe(e.target.value); };
puebloOpts($('pidePueblo'), '<option value="">¿Qué pueblo quieres ajustar?</option>'); $('pidePueblo').insertAdjacentHTML('beforeend', '<option value="otra">Otra zona (escríbela)</option>');
$('pidePueblo').onchange = e => { $('pideTxt').hidden = e.target.value !== 'otra'; if (e.target.value === 'otra') $('pideTxt').focus(); else if (e.target.value) fitZona(cellOf(e.target.value)); };
function hace(t) { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? 'hace ' + Math.max(1, m) + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : 'hace ' + Math.round(m / 1440) + ' días'; }
function colabUI() {
  const B = boss(), n = sols.size + avisos.size;
  $('bColab').hidden = !B; $('bColab').textContent = 'Colaboradores' + (n ? ' (' + n + ')' : '');
  $('bAviso').hidden = role !== 'colab'; $('pide').hidden = role !== 'visit' || !myId;
  $('bPide').disabled = pedida; $('bPide').textContent = pedida ? 'Zona pedida: Darío te la dará' : 'Pedir una zona'; $('pidePueblo').hidden = pedida; if ($('pideName') && window.PLANO_WEB) $('pideName').hidden = pedida; $('pideTxt').hidden = pedida || $('pidePueblo').value !== 'otra';
  const lim = !B && role !== 'free'; $('bReset').hidden = $('bPhoto').hidden = $('bMolino').hidden = $('bVenta').hidden = lim; if (lim && ['photo', 'molino', 'venta'].includes(mode)) setMode('del'); // (3.1.19, Darío) los colaboradores proponen negocios, pero no casas en venta ni molinos, ni mueven la foto $('noAuto').disabled = lim;
  if (lim) $('bGen').hidden = true;
  if (role === 'colab' && !colabUI.shown) { colabUI.shown = true; status('Tienes ' + (zonaName ? 'la zona de ' + zonaName : 'una zona del plano') + ' (en verde): puedes cambiar lo que hay dentro. Cuando termines, pulsa «Avisar al Admin»'); fitZona(zona); }
  panel();
}
function panel() {
  const el = $('colab'); if (el.hidden) return; const h = [];
  h.push('<div class="ch"><b>Colaboradores</b><button id="colabX" aria-label="Cerrar">✕</button></div><p class="mut">' + (window.PLANO_WEB ? 'Pásale la dirección del plano: elige su pueblo, escribe su nombre y te pide la zona.' : 'Comparte el plano con la persona (con permiso para participar).') + ' Cuando te pida una zona, dásela aquí: solo podrá cambiar lo que hay dentro, y cuando termine te avisa para que generes el juego.</p>');
  if (avisos.size) { h.push('<div class="cs">Avisos</div>'); for (const [id, v] of [...avisos].sort((a, b) => b[1].at - a[1].at)) h.push(`<div class="cr"><span><b data-n="${esc(id)}"></b> ha terminado cambios en su zona · ${hace(v.at)}</span><button data-ver="${esc(id)}">Ver</button><button data-visto="${esc(id)}">Visto</button></div>`); }
  if (sols.size) { h.push('<div class="cs">Piden zona</div>'); for (const [id, v] of sols) h.push(`<div class="cr"><span><b data-n="${esc(id)}"></b>${v.pueblo ? ': ' + esc(String(v.pueblo)) : ''}${v.txt ? (v.pueblo ? ' · ' : ': ') + '«' + esc(String(v.txt).slice(0, 120)) + '»' : ''} · ${hace(v.at)}</span><button class="go" data-dar="${esc(id)}">Darle zona</button><button data-no="${esc(id)}">No</button></div>`); }
  h.push('<div class="cs">Con zona</div>');
  if (!zonas.size) h.push('<p class="mut">Nadie todavía.</p>');
  for (const [id, z] of zonas) h.push(`<div class="cr"><span><b data-n="${esc(id)}"></b>${z.pueblo ? ' · ' + esc(String(z.pueblo)) : ''}</span><button data-ver="${esc(id)}">Ver</button><button data-dar="${esc(id)}">Cambiar zona</button>${window.PLANO_WEB ? `<button data-link="${esc(id)}" title="Enlace para abrir el plano con su zona en otro móvil u ordenador">Enlace</button>` : ''}<button data-quitar="${esc(id)}">Quitar</button></div>`);
  el.innerHTML = h.join(''); el.querySelectorAll('[data-n]').forEach(s => { s.textContent = who(s.dataset.n); });
}
$('colab').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !db) return; const d = b.dataset;
  if (b.id === 'colabX') { $('colab').hidden = true; return; }
  if (d.ver) fitZona(zonas.get(d.ver)?.p);
  if (d.link) window.planoWeb.link(d.link).then(r => { const u = location.origin + location.pathname + '?k=' + r.k; (navigator.clipboard?.writeText(u) || Promise.reject()).then(() => status('Enlace de ' + who(d.link) + ' copiado: es personal, no lo compartas con nadie más'), () => { window.prompt?.('Enlace personal de ' + who(d.link) + ':', u); }); }, er => status('No se ha podido sacar el enlace (' + er.message + ')'));
  if (d.visto) db.collection('avisos').doc(d.visto).delete().catch(er => status('No se ha podido borrar el aviso (' + (er.message || er.code) + ')'));
  if (d.no) db.collection('solicitudes').doc(d.no).delete().catch(() => {});
  if (d.quitar) { if (b.dataset.sure) db.collection('delegados').doc(d.quitar).delete().then(() => status('Zona quitada: ' + who(d.quitar) + ' ya solo puede mirar'), er => status('No se ha podido quitar (' + (er.message || er.code) + ')')); else { b.dataset.sure = 1; b.textContent = '¿Seguro?'; } }
  if (d.dar) {
    zonaFor = d.dar; zonaPueblo = null; $('colab').hidden = true; setMode('zona'); cur = []; $('zonaPueblo').value = '';
    const pu = sols.get(d.dar)?.pueblo, ya = zonas.get(d.dar);
    if (ya?.p?.length >= 3) { cur = ya.p.map(q => q.slice()); zonaPueblo = ya.pueblo || null; if (ya.pueblo) $('zonaPueblo').value = ya.pueblo; fitZona(cur); status('Zona de ' + who(d.dar) + ': arrastra sus puntos, elige otro pueblo arriba o pulsa Guardar zona'); }
    else if (pu && cellOf(pu)) zonaDe(pu);
    else { status('Zona para ' + who(d.dar) + ': elige un pueblo arriba o toca sus esquinas, y pulsa Guardar zona'); draw(); }
  }
});
$('bColab').onclick = () => { $('colab').hidden = !$('colab').hidden; panel(); };
$('bPide').onclick = async () => {
  if (!db || !myId) return; $('bPide').disabled = true;
  const pu = $('pidePueblo').value, txt = pu === 'otra' ? $('pideTxt').value.trim().slice(0, 200) : '';
  const nombre = ($('pideName')?.value || '').trim().slice(0, 40);
  if (window.PLANO_WEB && !nombre) { $('bPide').disabled = false; status('Escribe tu nombre para que Darío sepa quién eres'); $('pideName').focus(); return; }
  if (!pu || (pu === 'otra' && !txt)) { $('bPide').disabled = false; status(pu ? 'Escribe qué zona quieres ajustar' : 'Elige primero el pueblo que quieres ajustar'); (pu ? $('pideTxt') : $('pidePueblo')).focus(); return; }
  try { await db.collection('solicitudes').doc(myId).set({ ...(pu !== 'otra' ? { pueblo: pu } : {}), txt, ...(nombre ? { nombre } : {}), at: Date.now() }); pedida = true; status('Petición enviada: cuando Darío te dé una zona, aquí la verás en verde'); }
  catch (e) { $('bPide').disabled = false; status('No se ha podido pedir (' + (e.message || e.code) + '): pídele a Darío que te deje participar en el plano'); }
  colabUI();
};
$('bAviso').onclick = async () => {
  const b = $('bAviso'); if (!db || !myId) return; b.disabled = true;
  try { await db.collection('avisos').doc(myId).set({ at: Date.now() }); $('genTxt').textContent = 'Aviso enviado: Darío generará el juego con tus cambios'; }
  catch (e) { $('genTxt').textContent = 'No se ha podido avisar (' + (e.message || e.code) + ')'; }
  try { const cm = await window.claude.use('comments'); if (cm) await cm.create({ anchor: await cm.anchorFor(b), text: 'He terminado mis cambios en mi zona del plano. Cuando puedas, genera el juego.' }); } catch {}
  setTimeout(() => { b.disabled = false; }, 15000);
};
async function refreshNames() {
  if (!ucap) return; const ids = [...new Set([...zonas.keys(), ...sols.keys(), ...avisos.keys()])].filter(Boolean); if (!ids.length) return;
  try { const ps = await ucap.profiles(ids); for (const id of ids) names[id] = ps[id]?.name || ''; } catch {}
  draw(); panel();
}
(async () => {
  ucap = window.claude ? await window.claude.use('user').catch(() => null) : null;
  const d = window.claude ? await window.claude.use('db').catch(() => null) : null;
  if (!ucap || !d) return; // sin identidad: el plano funciona como siempre
  const [own, ed] = await Promise.all([ucap.isOwner(), ucap.canEdit()]); myId = await ucap.id();
  role = own ? 'owner' : ed ? 'editor' : 'visit'; colabUI();
  d.collection('delegados').onSnapshot(snap => {
    zonas = new Map(snap.docs.map(x => [x.id, { p: toP(x.data().xy), at: x.data().at || 0, pueblo: x.data().pueblo || null }]));
    if (!boss()) { const z = myId && zonas.get(myId); role = z ? 'colab' : 'visit'; zona = z ? z.p : null; zonaName = z?.pueblo || null; if (!z) colabUI.shown = false; }
    colabUI(); refreshNames(); draw();
  }, () => {});
  if (boss()) {
    d.collection('solicitudes').onSnapshot(snap => { sols = new Map(snap.docs.filter(x => !zonas.has(x.id)).map(x => [x.id, x.data()])); colabUI(); refreshNames(); }, () => {});
    d.collection('avisos').onSnapshot(snap => { avisos = new Map(snap.docs.map(x => [x.id, x.data()])); colabUI(); refreshNames(); }, () => {});
  } else if (myId) d.collection('solicitudes').doc(myId).onSnapshot(x => { pedida = x.exists; colabUI(); }, () => {});
})();

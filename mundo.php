<?php
// Mundo compartido de GTA Valde (1.82, pedido de Darío): lo que es igual para todos los jugadores.
//  - Propiedades (casas, locales, garajes): cada una se vende una sola vez; la del primero que la compra es suya y
//    los demás la ven vendida, con el nombre del dueño.
//  - Vehículos que deja un jugador en la calle (coches, avionetas, helicópteros): los demás los ven donde los dejó y
//    los pueden coger. Mientras alguien lo lleva, nadie más puede subirse.
// Los datos viven en mundo_data.php (no se puede leer desde la web). Solo escriben jugadores del ranking (id + clave).
//
// POST {id, key, name, ver, ops:[...]} -> aplica las operaciones (en orden) y devuelve el estado:
//      {ver, p:{propiedad:{o,n}}, v:{vehículo:{k,x,y,z,h,c,f,hp,tu,d,o,on,u,un}}, wr:[mis coches destrozados], res:[...]}
//      (p y v solo si ver ha cambiado desde el que manda el juego)
// Operaciones:
//  {op:'buy', pid}             compra (o reclama, si ya la tenía de antes) una propiedad: ok o {taken: nombre del dueño}
//  {op:'park', car:{vid,...}}  deja un vehículo en la calle (o lo suelta, si lo llevaba yo)
//  {op:'take', vid, car?}      me subo: ok o {busy: nombre de quien lo lleva}; con car, si no estaba, se crea ya cogido
//  {op:'hold', vid, x,y,z,h}   sigo con él (cada pocos segundos mientras lo llevo)
//  {op:'gone', vid, wreck?}    ya no está en la calle (guardado, destrozado, avioneta de vuelta al hangar...);
//                              con wreck, si era de otro jugador, se le avisa para que la grúa lo lleve a su garaje
//  {op:'got', vids:[...]}      ya he recogido mis coches destrozados
// (2.1) negocios de los jugadores:
//  {op:'look', pid, l}         cómo es por dentro mi negocio (tipo, nombre, reforma, colores, muebles, equipo): lo ven todos
//  {op:'sell', pid, price}     lo pongo en venta a ese precio (0 = ya no); {op:'buy', pid, price} de otro lo compra y
//                              el dinero va al dueño. {op:'drop', pid} lo vendo al banco: vuelve a estar libre
//  {op:'pay', pid, amt, what}  pago en el negocio de otro jugador (servicios): se le guarda para cuando entre
//  {op:'cobrar'}               me llevo lo que me han pagado: res {amt, ev:[{w, by, a}]}. Cada respuesta trae cash
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"error":"usa POST"}'; exit; }

const FILE = __DIR__ . '/mundo_data.php';
const RANK = __DIR__ . '/ranking_data.php';
const GUARD = "<?php http_response_code(404); exit; ?>\n";
const HOLD_TTL = 90;          // quien lleva un coche y deja de dar señales (cerró el juego) lo suelta a los 90 s (aeronaves: AIR_TTL)
const FREE_TTL = 6 * 3600;    // un coche que no es de nadie desaparece a las 6 horas de dejarlo
const AIR_TTL = 20 * 60;      // (2.9.5) avioneta o helicóptero dejado fuera de su sitio: a los 20 min vuelve a su aeródromo (antes no volvía nunca)
const MAX_VEH = 90, MAX_OWN = 12, MAX_OPS = 12;
const KINDS = ['sedan', 'suv', 'van', 'pickup', 'sport', 'tractor', 'moto', 'avion', 'heli', 'bus', 'truck', 'quad', 'camion'];

function out($code, $d) { http_response_code($code); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
$in = json_decode(file_get_contents('php://input', false, null, 0, 40000), true);
if (!is_array($in)) out(400, ['error' => 'datos no válidos']);
$id = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['id'] ?? '')));
$key = (string)($in['key'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80) out(400, ['error' => 'faltan datos']);
$name = mb_substr(trim(preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)($in['name'] ?? ''))), 0, 20);
$hash = hash('sha256', $key);

$h = fopen(FILE, 'c+'); if (!$h) out(500, ['error' => 'no se puede abrir el archivo']);
flock($h, LOCK_EX);
rewind($h); $raw = stream_get_contents($h);
if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
$W = json_decode($raw, true);
if (!is_array($W)) $W = [];
$W += ['ver' => 1, 'p' => [], 'v' => [], 'w' => [], 'a' => [], 'm' => []];
foreach (['p', 'v', 'w', 'a', 'm'] as $f) if (!is_array($W[$f])) $W[$f] = [];
$dirty = false; $expired = false;
function done($h) { flock($h, LOCK_UN); fclose($h); }

// ¿es un jugador del ranking con esa clave? (se recuerda para no leer el ranking en cada aviso)
if (!isset($W['a'][$id]) || !hash_equals((string)$W['a'][$id], $hash)) {
  $ok = false;
  if (file_exists(RANK)) {
    $r = (string)file_get_contents(RANK); if (strncmp($r, GUARD, strlen(GUARD)) === 0) $r = substr($r, strlen(GUARD));
    $all = json_decode($r, true); $p = is_array($all) ? ($all[$id] ?? null) : null;
    if (is_array($p)) { $ks = isset($p['ks']) ? (array)$p['ks'] : (isset($p['k']) ? [$p['k']] : []); foreach ($ks as $k) if (hash_equals((string)$k, $hash)) $ok = true; }
  }
  if (!$ok) { done($h); out(403, ['error' => 'jugador desconocido']); }
  $W['a'][$id] = $hash; $dirty = true;
  if (count($W['a']) > 3000) $W['a'] = array_slice($W['a'], -2000, null, true);
}
$now = time();
// (1.84) la primera vez, las casas, garajes, locales y negocios que ya tenían comprados los jugadores con cuenta (su
// partida está en partidas/<id>.php) pasan a ser suyos para todos, aunque todavía no hayan entrado con esta versión.
// Si dos tenían la misma, se la queda el que guardó su partida antes. Los demás la reclaman al entrar.
if (empty($W['seed'])) {
  $r = file_exists(RANK) ? (string)file_get_contents(RANK) : ''; if (strncmp($r, GUARD, strlen(GUARD)) === 0) $r = substr($r, strlen(GUARD));
  $all = json_decode($r, true); if (!is_array($all)) $all = [];
  $saves = [];
  foreach (glob(__DIR__ . '/partidas/*.php') ?: [] as $file) {
    $pid = basename($file, '.php'); if (!preg_match('/^[a-z0-9]{12,40}$/', $pid)) continue;
    $d = json_decode(substr((string)file_get_contents($file), strlen(GUARD)), true); if (!is_array($d)) continue;
    $sv = json_decode((string)($d['d']['valde.save.v1'] ?? ''), true); if (!is_array($sv)) continue;
    $own = array_merge((array)($sv['casas']['own'] ?? []), (array)($sv['locales']['own'] ?? []));
    if ($own) $saves[] = [(int)($d['t'] ?? 0), $pid, $own];
  }
  usort($saves, fn($a, $b) => $a[0] <=> $b[0]);
  foreach ($saves as [$t, $pid, $own]) foreach ($own as $prop) {
    $prop = (string)$prop; if (!preg_match('/^[A-Za-z0-9_-]{2,48}$/', $prop) || isset($W['p'][$prop])) continue;
    $W['p'][$prop] = ['o' => $pid, 'n' => (string)($all[$pid]['name'] ?? 'Jugador'), 't' => $now];
  }
  $W['seed'] = 1; $W['ver']++; $dirty = true;
}
// (3.3.70b, Darío) las parcelas compradas (granja) en las partidas guardadas de los jugadores con cuenta pasan a ser suyas
// para todos, con sus árboles, aunque el dueño aún no haya abierto la versión nueva. Se mira cada 10 minutos; la que ya
// tiene dueño no cambia (si dos tenían la misma, se la queda el que guardó antes).
if ($now - (int)($W['seedf'] ?? 0) > 600) {
  $W['seedf'] = $now; $dirty = true;
  $r = file_exists(RANK) ? (string)file_get_contents(RANK) : ''; if (strncmp($r, GUARD, strlen(GUARD)) === 0) $r = substr($r, strlen(GUARD));
  $all = json_decode($r, true); if (!is_array($all)) $all = [];
  $jr = fn($v) => (int)floor($v + 0.5); // como Math.round del juego
  $campos = null; $saves = [];
  foreach (glob(__DIR__ . '/partidas/*.php') ?: [] as $file) {
    $pl = basename($file, '.php'); if (!preg_match('/^[a-z0-9]{12,40}$/', $pl)) continue;
    $d = json_decode(substr((string)file_get_contents($file), strlen(GUARD)), true); if (!is_array($d)) continue;
    $sv = json_decode((string)($d['d']['valde.save.v1'] ?? ''), true); $own = $sv['granja']['own'] ?? null;
    if (is_array($own) && $own) $saves[] = [(int)($d['t'] ?? 0), $pl, $own];
  }
  usort($saves, fn($a, $b) => $a[0] <=> $b[0]);
  foreach ($saves as [$t, $pl, $own]) foreach ($own as $fid => $o) {
    $fid = (string)$fid; if (!is_array($o) || !preg_match('/^[A-Za-z0-9]{1,16}$/', $fid)) continue;
    if (isset($o['p']) && is_array($o['p'])) { // parcela de las de fuera de los campos: su forma va en la partida
      $x = 0; $z = 0; $sx = 0; $sz = 0; $n = 0; $q = $o['p'];
      for ($k = 0; $k + 1 < count($q); $k += 2) { $x += $q[$k]; $z += $q[$k + 1]; $sx += $x / 2; $sz += $z / 2; $n++; }
      if (!$n) continue; $cx = $sx / $n; $cz = $sz / $n; $area = (float)($o['a'] ?? 0);
    } else { // campo de cultivo: su forma está en campos.json
      if ($campos === null) { $campos = []; $cj = json_decode((string)@file_get_contents(__DIR__ . '/world/valde/campos.json'), true);
        foreach ((array)$cj as $i => $f) { $cid = (string)($f['r'] ?? ('c' . $i)); if (isset($campos[$cid])) continue; $pp = (array)$f['p']; $sx = 0; $sz = 0; $n = intdiv(count($pp), 2);
          for ($k = 0; $k < $n; $k++) { $sx += $pp[2 * $k]; $sz += $pp[2 * $k + 1]; } if ($n) $campos[$cid] = [$sx / $n, $sz / $n, (float)($f['a'] ?? 0)]; } }
      if (!isset($campos[$fid])) continue; [$cx, $cz, $area] = $campos[$fid];
    }
    $prop = 'f_' . $fid . '_' . $jr($cx) . '_' . $jr($cz); if (strlen($prop) > 48) continue;
    if (isset($W['p'][$prop]) && $W['p'][$prop]['o'] !== $pl) continue;
    if (!isset($W['p'][$prop])) $W['p'][$prop] = ['o' => $pl, 'n' => (string)($all[$pl]['name'] ?? 'Jugador'), 't' => $now];
    if (isset($W['p'][$prop]['l'])) continue; // lo que ya mandó el dueño desde el juego manda
    $m = fn($v) => $v ? $jr($v / 60000) : 0; $arb = [];
    foreach ((array)($o['arb'] ?? []) as $a) if (is_array($a) && count($a) >= 4) $arb[] = [$jr($a[0] * 2), $jr($a[1] * 2), (int)$a[2], $m($a[3]), $m($a[4] ?? 0)];
    $l = ['a' => $area, 'c' => $o['crop'] ?? 0, 't' => $m($o['t'] ?? 0), 'fl' => empty($o['full']) ? 0 : 1, 'lim' => empty($o['limpia']) ? 0 : 1, 'tal' => array_slice(array_values((array)($o['talados'] ?? [])), -400), 'arb' => array_slice($arb, 0, 700)];
    if (isset($o['p'])) $l['fp'] = $o['p'];
    if (strlen(json_encode($l)) <= 24000) $W['p'][$prop]['l'] = $l;
    $W['ver']++;
  }
}
$num = fn($v, $lim) => round(max(-$lim, min($lim, (float)$v)), 2);
function clean_car($c, $num) {
  $k = (string)($c['k'] ?? 'sedan'); if (!in_array($k, KINDS, true)) $k = 'sedan';
  $d = null;
  if (is_array($c['d'] ?? null)) $d = ['t' => mb_substr(preg_replace('/[^a-z]/', '', (string)($c['d']['t'] ?? '')), 0, 12), 'c' => max(0, min(0xffffff, (int)($c['d']['c'] ?? 0))), 'n' => mb_substr(preg_replace('/[^0-9A-Za-z]/', '', (string)($c['d']['n'] ?? '')), 0, 3)];
  return ['k' => $k, 'x' => $num($c['x'] ?? 0, 100000), 'y' => $num($c['y'] ?? 0, 5000), 'z' => $num($c['z'] ?? 0, 100000), 'h' => $num($c['h'] ?? 0, 10),
    'c' => max(0, min(0xffffff, (int)($c['c'] ?? 0))), 'f' => round(max(0, min(1, (float)($c['f'] ?? 1))), 3), 'hp' => (int)max(0, min(100, (float)($c['hp'] ?? 100))),
    'tu' => (int)max(0, min(3, (int)($c['tu'] ?? 0))), 'pp' => empty($c['pp']) ? 0 : 1, 'd' => $d,
    'dz' => isset($c['dz']) ? substr(preg_replace('/[^a-z0-9,]/', '', (string)$c['dz']), 0, 60) : '', // (3.3.64) zonas tocadas de un aparato: «ai40,al12»
    'r' => isset($c['r']) ? mb_substr(preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)$c['r']), 0, 60) : null]; // (1.92) la emisora que lleva puesta ('' = apagada)
}
$vidOk = fn($v) => preg_match('/^[a-z0-9]{3,24}$/', (string)$v) === 1;

// vehículos que se llevaban y su conductor dejó de dar señales: se quedan donde se vieron por última vez
// (3.1.5, Darío) una avioneta o un helicóptero que alguien se ha llevado sigue fuera de su aeródromo aunque deje de dar
// señales (móvil en segundo plano, sin cobertura...): nadie lo ve en el hangar hasta que pasan los 20 min y vuelve a su sitio
$back = [];
foreach ($W['v'] as $vid => &$e) if (!empty($e['u'])) {
  $air = in_array($e['k'], ['avion', 'heli'], true);
  if ($now - (int)($e['ut'] ?? 0) <= ($air ? AIR_TTL : HOLD_TTL)) continue;
  if ($air) $back[] = $vid; else { $e['u'] = ''; $e['un'] = ''; $e['t'] = $now; }
  $expired = true;
}
unset($e);
foreach ($back as $vid) unset($W['v'][$vid]);
// coches de nadie dejados hace mucho, fuera
foreach ($W['v'] as $vid => $e) if (empty($e['o']) && empty($e['u']) && $now - (int)($e['t'] ?? 0) > (in_array($e['k'], ['avion', 'heli'], true) ? AIR_TTL : FREE_TTL)) { unset($W['v'][$vid]); $expired = true; }
$changed = !empty($expired); $res = [];
foreach (array_slice((array)($in['ops'] ?? []), 0, MAX_OPS) as $op) {
  if (!is_array($op)) { $res[] = ['error' => 'op']; continue; }
  $o = (string)($op['op'] ?? '');
  if ($o === 'buy') {
    $pid = (string)($op['pid'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_-]{2,48}$/', $pid)) { $res[] = ['error' => 'pid']; continue; }
    $cur = $W['p'][$pid] ?? null;
    if ($cur && $cur['o'] !== $id && !empty($cur['s']) && (int)($op['price'] ?? 0) === (int)$cur['s']) { // (2.1) a la venta: se compra al dueño
      $seller = $cur['o']; $amt = (int)$cur['s'];
      $mm = $W['m'][$seller] ?? ['a' => 0, 'e' => []]; $mm['a'] += $amt; $mm['e'][] = ['w' => 'la venta de tu negocio', 'by' => $name ?: 'Anónimo', 'a' => $amt]; $mm['e'] = array_slice($mm['e'], -12); $W['m'][$seller] = $mm;
      $W['p'][$pid] = ['o' => $id, 'n' => $name ?: 'Anónimo', 't' => $now] + (isset($cur['l']) ? ['l' => $cur['l']] : []);
      $changed = true; $res[] = ['ok' => 1, 'paid' => $amt]; continue;
    }
    if ($cur && $cur['o'] !== $id) { $res[] = ['taken' => $cur['n'] ?: 'otro jugador']; continue; }
    if (!$cur) { $W['p'][$pid] = ['o' => $id, 'n' => $name ?: 'Anónimo', 't' => $now]; $changed = true; }
    elseif ($name !== '' && $cur['n'] !== $name) { $W['p'][$pid]['n'] = $name; $changed = true; }
    $res[] = ['ok' => 1];
  } elseif ($o === 'park' || $o === 'take') {
    $c = is_array($op['car'] ?? null) ? $op['car'] : null; $vid = (string)($o === 'park' ? ($c['vid'] ?? '') : ($op['vid'] ?? ''));
    if (!$vidOk($vid)) { $res[] = ['error' => 'vid']; continue; }
    $cur = $W['v'][$vid] ?? null;
    if ($cur && !empty($cur['u']) && $cur['u'] !== $id) { $res[] = ['busy' => $cur['un'] ?: 'otro jugador']; continue; }
    if (!$cur && !$c) { $res[] = ['gone' => 1]; continue; }
    if (!$cur) { // nuevo en el mundo
      if (count($W['v']) >= MAX_VEH) { // sitio: fuera el coche de nadie más antiguo
        $old = null; foreach ($W['v'] as $k => $e) if (empty($e['o']) && empty($e['u']) && !in_array($e['k'], ['avion', 'heli'], true) && ($old === null || $e['t'] < $W['v'][$old]['t'])) $old = $k;
        if ($old === null) { $res[] = ['error' => 'lleno']; continue; }
        unset($W['v'][$old]);
      }
      $own = !empty($c['own']);
      if ($own) { $n = 0; foreach ($W['v'] as $e) if (($e['o'] ?? '') === $id) $n++; if ($n >= MAX_OWN) $own = false; }
      $cur = ['o' => $own ? $id : '', 'on' => $own ? ($name ?: 'Anónimo') : ''];
    }
    if ($c) foreach (clean_car($c, $num) as $k => $v) $cur[$k] = $v;
    if ($c && !empty($c['own']) && empty($cur['o'])) { $cur['o'] = $id; $cur['on'] = $name ?: 'Anónimo'; } // uno de nadie que ya es mío (taller)
    if (($cur['o'] ?? '') === $id && $name !== '') $cur['on'] = $name;
    if ($o === 'take') { $cur['u'] = $id; $cur['un'] = $name ?: 'Anónimo'; $cur['ut'] = $now; }
    else { $cur['u'] = ''; $cur['un'] = ''; }
    $cur['t'] = $now; $W['v'][$vid] = $cur; $changed = true; $res[] = ['ok' => 1];
  } elseif ($o === 'hold') {
    $vid = (string)($op['vid'] ?? ''); $cur = $W['v'][$vid] ?? null;
    if (!$cur || ($cur['u'] ?? '') !== $id) { $res[] = ['gone' => 1]; continue; }
    foreach (['x' => 100000, 'y' => 5000, 'z' => 100000, 'h' => 10] as $k => $lim) if (isset($op[$k])) $cur[$k] = $num($op[$k], $lim);
    $cur['ut'] = $now; $W['v'][$vid] = $cur; $dirty = true; $res[] = ['ok' => 1]; // no cambia lo que ven los demás (lo lleva él)
  } elseif ($o === 'gone') {
    $vid = (string)($op['vid'] ?? ''); $cur = $W['v'][$vid] ?? null;
    if ($cur && !empty($cur['u']) && $cur['u'] !== $id) { $res[] = ['busy' => $cur['un']]; continue; }
    if ($cur) {
      if (!empty($op['wreck']) && !empty($cur['o']) && $cur['o'] !== $id && count($W['w']) < 400) $W['w'][] = ['o' => $cur['o'], 'vid' => $vid, 'car' => ['k' => $cur['k'], 'c' => $cur['c'], 'f' => $cur['f'], 'tu' => $cur['tu'] ?? 0, 'd' => $cur['d'] ?? null], 'by' => $name, 't' => $now];
      unset($W['v'][$vid]); $changed = true;
    }
    $res[] = ['ok' => 1];
  } elseif ($o === 'look' || $o === 'sell' || $o === 'drop') {
    $pid = (string)($op['pid'] ?? ''); $cur = $W['p'][$pid] ?? null;
    if (!$cur || $cur['o'] !== $id) { $res[] = ['error' => 'no es tuyo']; continue; }
    if ($o === 'look') { $l = $op['l'] ?? null; $j = json_encode($l, JSON_UNESCAPED_UNICODE); if (!is_array($l) || strlen($j) > (strncmp($pid, 'f_', 2) === 0 ? 24000 : 4000)) /* (3.3.70) parcelas: forma y árboles plantados */ { $res[] = ['error' => 'look']; continue; }
      $l['name'] = mb_substr(preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)($l['name'] ?? '')), 0, 22); $W['p'][$pid]['l'] = $l; }
    elseif ($o === 'sell') { $pr = (int)($op['price'] ?? 0); if ($pr >= 100 && $pr <= 1000000) $W['p'][$pid]['s'] = $pr; else unset($W['p'][$pid]['s']); }
    else unset($W['p'][$pid]);
    $changed = true; $res[] = ['ok' => 1];
  } elseif ($o === 'pay') {
    $pid = (string)($op['pid'] ?? ''); $cur = $W['p'][$pid] ?? null; $amt = (int)max(0, min(5000, (int)($op['amt'] ?? 0)));
    if (!$cur || $cur['o'] === $id || !$amt) { $res[] = ['ok' => 0]; continue; }
    $mm = $W['m'][$cur['o']] ?? ['a' => 0, 'e' => []]; $mm['a'] += $amt;
    $mm['e'][] = ['w' => mb_substr(preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)($op['what'] ?? '')), 0, 60), 'by' => $name ?: 'Anónimo', 'a' => $amt]; $mm['e'] = array_slice($mm['e'], -12);
    $W['m'][$cur['o']] = $mm; $dirty = true; $res[] = ['ok' => 1];
  } elseif ($o === 'cobrar') {
    $mm = $W['m'][$id] ?? null; unset($W['m'][$id]); $dirty = true; $res[] = ['amt' => (int)($mm['a'] ?? 0), 'ev' => $mm['e'] ?? []];
  } elseif ($o === 'got') {
    $vids = array_map('strval', (array)($op['vids'] ?? []));
    $W['w'] = array_values(array_filter($W['w'], fn($w) => !($w['o'] === $id && in_array($w['vid'], $vids, true))));
    $dirty = true; $res[] = ['ok' => 1];
  } else $res[] = ['error' => 'op'];
}
if ($changed) { $W['ver']++; $dirty = true; }
if ($dirty) { ftruncate($h, 0); rewind($h); fwrite($h, GUARD . json_encode($W, JSON_UNESCAPED_UNICODE)); fflush($h); }
done($h);

$r = ['ver' => $W['ver'], 'res' => $res, 'wr' => array_values(array_filter($W['w'], fn($w) => $w['o'] === $id)), 'cash' => (int)($W['m'][$id]['a'] ?? 0)];
if ((int)($in['ver'] ?? 0) !== $W['ver']) {
  $p = []; foreach ($W['p'] as $k => $e) $p[$k] = ['o' => $e['o'], 'n' => $e['n']] + (isset($e['l']) ? ['l' => $e['l']] : []) + (isset($e['s']) ? ['s' => $e['s']] : []);
  $v = []; foreach ($W['v'] as $k => $e) { unset($e['ut'], $e['t']); $v[$k] = $e; }
  $r['p'] = (object)$p; $r['v'] = (object)$v;
}
out(200, $r);

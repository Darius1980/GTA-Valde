<?php
// Ranking y cuentas de GTA Valde. Los datos viven en ranking_data.php (junto a este archivo, no se puede leer desde la web).
// Cada jugador tiene un id y una o varias claves (una por dispositivo). Con un PIN el jugador tiene cuenta: desde otro
// dispositivo entra con su nombre y PIN, recibe una clave nueva y recupera sus puntos y su partida.
//
// GET                                   -> lista de jugadores (sin claves ni PIN)
// POST {id,key,name,earned,...,best}    -> sube mis datos. Los puntos nunca bajan: se queda el máximo de lo que había
//                                          y lo que llega (y el mejor tiempo de cada circuito). Devuelve lo guardado.
//      + partida:{...}                  -> además guarda la partida (solo jugadores con cuenta), en partidas/<id>.php
// POST {op:'get', id,key}               -> mis datos y mi partida guardada (para seguir en otro dispositivo)
// POST {op:'pin', id,key,pin}           -> crea la cuenta (pone PIN al jugador). El nombre no puede tenerlo otra cuenta.
// POST {op:'rename', id,key,name}   -> cambia mi nombre (o lo pone la primera vez). No vale el nombre de otra cuenta.
// POST {op:'login', name,pin, from?:{id,key}} -> entra en la cuenta: clave nueva, datos y partida. Lo que tenía el
//                                          dispositivo con 'from' (si no era una cuenta) se suma a la cuenta y se borra.
// (3.2.40) Una cuenta solo se juega en un sitio a la vez: cada vez que se abre el juego trae un 'sid' nuevo (al azar).
//      'get' y 'login' con sid -> esa sesión pasa a ser la buena (partidas/<id>.sid.php)
//      push con un sid que ya no es el bueno -> 409 y no se guarda nada (el otro dispositivo sigue con la partida)
// POST {op:'ses', id,sid}              -> {mine:true|false}: ¿sigue siendo esta la sesión buena? (barato: sin bloqueo)

const FILE = __DIR__ . '/ranking_data.php';
const LOCK = __DIR__ . '/ranking_data.lock';
const SAVES = __DIR__ . '/partidas';
const GUARD = "<?php http_response_code(404); exit; ?>\n"; // los archivos de datos no se pueden leer desde la web
const MAX_PLAYERS = 5000, MAX_KEYS = 10, MAX_FAILS = 8, LOCK_SECS = 1800, MAX_SAVE = 900000;

function out($code, $data) { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function clean_name($s) {
  $s = preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)$s);
  $s = trim(preg_replace('/\s+/u', ' ', $s));
  return mb_substr($s, 0, 20);
}
// nombre de un circuito (hasta la 1.44 se cortaba a 20 letras como los de los jugadores: «Valde → Otero de Bod»)
function clean_circ($s) {
  $s = preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)$s);
  return mb_substr(trim(preg_replace('/\s+/u', ' ', $s)), 0, 80);
}
// el nombre cortado que guardaba antes para ese circuito
function old_circ($c) { return mb_strlen($c) > 20 ? mb_substr($c, 0, 20) : null; }
// nombre para comparar: sin mayúsculas, tildes ni espacios
function norm($s) {
  $s = mb_strtolower(clean_name($s));
  $s = strtr($s, ['á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a', 'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e', 'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i',
    'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o', 'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u', 'ç' => 'c']);
  return preg_replace('/\s+/u', '', $s);
}
function read_all() {
  if (!file_exists(FILE)) return [];
  $raw = file_get_contents(FILE);
  if ($raw === false) out(503, ['error' => 'no se puede leer el ranking']);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = trim($raw) === '' ? [] : json_decode($raw, true);
  if (is_array($d) && ($d || !glob(__DIR__ . '/ranking_data.bak*.php'))) return $d;
  // archivo roto o vacío habiendo copias: se usa la copia más reciente que se entienda (nunca se escribe encima de todos)
  $baks = glob(__DIR__ . '/ranking_data.bak*.php'); usort($baks, fn($a, $b) => filemtime($b) - filemtime($a));
  foreach ($baks as $b) { $d = json_decode(substr((string)file_get_contents($b), strlen(GUARD)), true); if (is_array($d) && $d) return $d; }
  out(503, ['error' => 'ranking no disponible']);
}
// escritura segura: primero a un archivo temporal y luego se cambia por el bueno (nunca queda a medias)
function write_all($all) {
  $tmp = __DIR__ . '/ranking_data.tmp.php';
  $data = GUARD . json_encode($all, JSON_UNESCAPED_UNICODE);
  if (file_put_contents($tmp, $data) !== strlen($data)) { @unlink($tmp); out(507, ['error' => 'no se ha podido guardar']); }
  // copia de seguridad diaria (se guardan las de los últimos 7 días)
  $bak = __DIR__ . '/ranking_data.bak' . date('w') . '.php';
  if (file_exists(FILE) && filesize(FILE) > strlen(GUARD) + 2 && is_array(json_decode(substr((string)file_get_contents(FILE), strlen(GUARD)), true)) && (!file_exists($bak) || time() - filemtime($bak) > 86400 * 0.9)) @copy(FILE, $bak);
  if (!rename($tmp, FILE)) { @unlink($tmp); out(507, ['error' => 'no se ha podido guardar']); }
}
function keys_of($p) { return isset($p['ks']) ? (array)$p['ks'] : (isset($p['k']) ? [$p['k']] : []); }
function owns($p, $key) { $h = hash('sha256', $key); foreach (keys_of($p) as $k) if (hash_equals((string)$k, $h)) return true; return false; }
function pub($p, $id) { return ['id' => $id, 'name' => $p['name'], 'earned' => $p['earned'] ?? 0, 'races' => $p['races'] ?? 0, 'wins' => $p['wins'] ?? 0,
  'podiums' => $p['podiums'] ?? 0, 'best' => (object)($p['best'] ?? []), 'cuenta' => !empty($p['pin'])] + (isset($p['fuego']) ? ['fuego' => $p['fuego']] : []); }
// (3.3.64) ranking de bomberos: fuego = {n apagados, p perdidos, l litros, fires: [{w,t,pk,f,l,h,m,d}]}. De cada jugador
// se guardan solo los incendios que pueden salir en las listas: sus 4 más virulentos y sus 4 más rápidos
function clean_fires($list) {
  $out = [];
  foreach ((array)$list as $f) {
    if (!is_array($f) || count($out) >= 40) continue;
    $d = (int)($f['d'] ?? 0); $t = (int)($f['t'] ?? 0); $pk = (int)($f['pk'] ?? 0);
    if ($d < 1600000000 || $d > time() + 86400 || $t < 5 || $t > 36000 || $pk < 1 || $pk > 200 || isset($out[$d])) continue;
    $out[$d] = ['w' => clean_name($f['w'] ?? ''), 't' => $t, 'pk' => $pk, 'f' => max($pk, min(200, (int)($f['f'] ?? $pk))), 'l' => max(0, min(1000000, (int)($f['l'] ?? 0))),
      'h' => empty($f['h']) ? 0 : 1, 'm' => empty($f['m']) ? 0 : 1, 'd' => $d];
  }
  $all = array_values($out);
  $vir = $all; usort($vir, fn($a, $b) => ($b['pk'] <=> $a['pk']) ?: ($b['f'] <=> $a['f']));
  $fast = $all; usort($fast, fn($a, $b) => $a['t'] <=> $b['t']);
  $keep = [];
  foreach (array_merge(array_slice($vir, 0, 4), array_slice($fast, 0, 4)) as $f) $keep[$f['d']] = $f;
  krsort($keep); return array_values($keep);
}
function merge_fuego($a, $b) {
  $a = (array)$a; $b = (array)$b; $m = [];
  foreach (['n' => 100000, 'p' => 100000, 'l' => 1000000000] as $k => $max) $m[$k] = max(0, min($max, max((int)($a[$k] ?? 0), (int)($b[$k] ?? 0))));
  $m['fires'] = clean_fires(array_merge((array)($a['fires'] ?? []), (array)($b['fires'] ?? [])));
  return $m;
}
// junta dos resultados: los contadores se quedan con el mayor y cada circuito con el mejor tiempo
function merge($a, $b) {
  foreach (['earned', 'races', 'wins', 'podiums'] as $f) $a[$f] = max((int)($a[$f] ?? 0), (int)($b[$f] ?? 0));
  $best = (array)($a['best'] ?? []);
  foreach ((array)($b['best'] ?? []) as $c => $t) { if (!isset($best[$c]) || $t < $best[$c]) $best[$c] = $t; $o = old_circ((string)$c); if ($o !== null && $o !== $c) unset($best[$o]); } // el nombre entero sustituye al cortado
  $a['best'] = $best;
  if ($a['wins'] > $a['races']) $a['wins'] = $a['races'];
  if (isset($a['fuego']) || isset($b['fuego'])) $a['fuego'] = merge_fuego($a['fuego'] ?? [], $b['fuego'] ?? []);
  return $a;
}
function save_file($id) { return SAVES . '/' . $id . '.php'; }
function read_save($id) {
  $f = save_file($id); if (!file_exists($f)) return null;
  $raw = substr((string)file_get_contents($f), strlen(GUARD)); $d = json_decode($raw, true);
  return is_array($d) ? $d : null;
}
function sid_file($id) { return SAVES . '/' . $id . '.sid.php'; }
function clean_sid($v) { $v = (string)$v; return preg_match('/^[a-f0-9]{16,64}$/', $v) ? $v : ''; }
function read_sid($id) { $f = sid_file($id); if (!file_exists($f)) return ''; return trim(substr((string)file_get_contents($f), strlen(GUARD))); }
function claim_sid($id, $sid) {
  if ($sid === '') return;
  if (!is_dir(SAVES)) { @mkdir(SAVES, 0755); @file_put_contents(SAVES . '/index.php', GUARD); }
  @file_put_contents(sid_file($id), GUARD . $sid);
}
function write_save($id, $partida) {
  if (!is_dir(SAVES)) { @mkdir(SAVES, 0755); @file_put_contents(SAVES . '/index.php', GUARD); }
  $f = save_file($id); $tmp = SAVES . '/' . $id . '.tmp.php';
  $t = time(); $data = GUARD . json_encode(['t' => $t, 'd' => $partida], JSON_UNESCAPED_UNICODE);
  if (file_put_contents($tmp, $data) === strlen($data) && rename($tmp, $f)) return $t;
  @unlink($tmp); return 0;
}
// nombre ya usado por otra cuenta con PIN (o null)
function account_named($all, $nn, $except) { foreach ($all as $i => $q) if ($i !== $except && !empty($q['pin']) && ($q['nn'] ?? '') === $nn) return $i; return null; }
// admin.php usa estas mismas funciones (y los mismos archivos) sin pasar por la parte de abajo
if (defined('VALDE_ADMIN')) return;

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

$clean_id = fn($v) => preg_replace('/[^a-z0-9]/', '', strtolower((string)$v));
$valid_cred = fn($id, $key) => strlen($id) >= 12 && strlen($id) <= 40 && strlen($key) >= 16 && strlen($key) <= 80;

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  $all = read_all(); $list = [];
  foreach ($all as $id => $p) if (!empty($p['name'])) $list[] = pub($p, $id);
  out(200, ['players' => $list]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['error' => 'método no permitido']);
$body = file_get_contents('php://input', false, null, 0, MAX_SAVE + 20000);
$in = json_decode($body, true);
if (!is_array($in)) out(400, ['error' => 'datos no válidos']);
$op = (string)($in['op'] ?? 'push');
$sid = clean_sid($in['sid'] ?? '');

if ($op === 'ses') { // ¿sigue siendo mía la cuenta? (se pregunta cada pocos segundos: no lee el ranking ni bloquea)
  $id = $clean_id($in['id'] ?? ''); if (strlen($id) < 12 || $sid === '') out(400, ['error' => 'faltan datos']);
  $cur = read_sid($id);
  out(200, ['mine' => $cur === '' || hash_equals($cur, $sid)]);
}

// todo lo que cambia datos va de uno en uno
$lk = fopen(LOCK, 'c'); if (!$lk || !flock($lk, LOCK_EX)) out(503, ['error' => 'ocupado, prueba otra vez']);
$all = read_all();

if ($op === 'login') {
  $nn = norm($in['name'] ?? ''); $pin = (string)($in['pin'] ?? '');
  if ($nn === '' || !preg_match('/^\d{4,8}$/', $pin)) out(400, ['error' => 'pon tu nombre y tu PIN (4 a 8 cifras)']);
  $id = null; foreach ($all as $i => $p) if (!empty($p['pin']) && ($p['nn'] ?? '') === $nn) { $id = $i; break; }
  if ($id === null) out(404, ['error' => 'no hay ninguna cuenta con ese nombre']);
  $p = $all[$id];
  if (($p['lock'] ?? 0) > time()) out(429, ['error' => 'demasiados intentos; espera media hora']);
  if (!password_verify($pin, $p['pin'])) {
    $p['fails'] = ($p['fails'] ?? 0) + 1; if ($p['fails'] >= MAX_FAILS) { $p['fails'] = 0; $p['lock'] = time() + LOCK_SECS; }
    $all[$id] = $p; write_all($all); out(403, ['error' => 'PIN incorrecto']);
  }
  unset($p['fails'], $p['lock']);
  // lo que hubiera jugado este dispositivo sin cuenta se suma a la cuenta
  $from = (array)($in['from'] ?? []); $fid = $clean_id($from['id'] ?? ''); $fkey = (string)($from['key'] ?? '');
  if ($fid !== $id && isset($all[$fid]) && empty($all[$fid]['pin']) && owns($all[$fid], $fkey)) { $p = merge($p, $all[$fid]); unset($all[$fid]); }
  $key = bin2hex(random_bytes(24));
  $ks = keys_of($p); $ks[] = hash('sha256', $key); $p['ks'] = array_slice($ks, -MAX_KEYS); unset($p['k']);
  $all[$id] = $p; write_all($all);
  claim_sid($id, $sid);
  $save = read_save($id);
  out(200, ['ok' => true, 'id' => $id, 'key' => $key, 'me' => pub($p, $id), 'partida' => $save['d'] ?? null, 'pt' => $save['t'] ?? 0]);
}

$id = $clean_id($in['id'] ?? ''); $key = (string)($in['key'] ?? '');
if (!$valid_cred($id, $key)) out(400, ['error' => 'faltan datos']);
$p = $all[$id] ?? null;
if ($p && !owns($p, $key)) out(403, ['error' => 'clave incorrecta']);

if ($op === 'get') { // al arrancar, una cuenta mira si hay una partida más nueva (jugada en otro dispositivo)
  if (!$p) out(404, ['error' => 'no existe']);
  if (!empty($p['pin'])) claim_sid($id, $sid); // quien abre el juego se queda la cuenta; el otro dispositivo deja de guardar
  $save = !empty($p['pin']) ? read_save($id) : null;
  out(200, ['ok' => true, 'me' => pub($p, $id), 'partida' => $save['d'] ?? null, 'pt' => $save['t'] ?? 0]);
}

if ($op === 'rename') {
  $name = clean_name($in['name'] ?? ''); $nn = norm($name);
  if ($nn === '') out(400, ['error' => 'pon un nombre']);
  if (account_named($all, $nn, $id) !== null) out(409, ['error' => 'taken', 'msg' => "«{$name}» ya es el nombre de una cuenta con PIN. Si es la tuya, entra con tu PIN; si no, elige otro nombre."]);
  if (!$p) { if (count($all) >= MAX_PLAYERS) out(507, ['error' => 'ranking lleno']); $p = ['ks' => [hash('sha256', $key)], 'earned' => 0, 'races' => 0, 'wins' => 0, 'podiums' => 0, 'best' => []]; }
  $p['name'] = $name; if (!empty($p['pin'])) $p['nn'] = $nn; $p['t'] = time();
  $all[$id] = $p; write_all($all);
  out(200, ['ok' => true, 'me' => pub($p, $id)]);
}

if ($op === 'pin') {
  $pin = (string)($in['pin'] ?? '');
  if (!preg_match('/^\d{4,8}$/', $pin)) out(400, ['error' => 'el PIN tiene que tener de 4 a 8 cifras']);
  if (!$p || empty($p['name'])) out(400, ['error' => 'primero juega con un nombre']);
  $nn = norm($p['name']);
  foreach ($all as $i => $q) if ($i !== $id && !empty($q['pin']) && ($q['nn'] ?? '') === $nn) out(409, ['error' => 'ese nombre ya es de otra cuenta; cámbiate el nombre o entra con tu PIN']);
  $p['pin'] = password_hash($pin, PASSWORD_DEFAULT); $p['nn'] = $nn;
  $all[$id] = $p; write_all($all);
  out(200, ['ok' => true, 'me' => pub($p, $id)]);
}

// subir datos
// la cuenta se ha abierto después en otro sitio: este dispositivo ya no guarda nada (ni puntos ni partida)
if ($p && !empty($p['pin']) && $sid !== '') { $cur = read_sid($id); if ($cur !== '' && !hash_equals($cur, $sid)) out(409, ['error' => 'sesion', 'msg' => 'Tu cuenta se ha abierto en otro dispositivo']); }
$name = clean_name($in['name'] ?? '');
if ($name === '') out(400, ['error' => 'faltan datos']);
if (!$p && count($all) >= MAX_PLAYERS) out(507, ['error' => 'ranking lleno']);
if ($p && !empty($p['pin']) && norm($name) !== ($p['nn'] ?? '')) {
  // una cuenta que cambia de nombre: el nuevo no puede ser de otra cuenta
  $nn = norm($name); $taken = false;
  foreach ($all as $i => $q) if ($i !== $id && !empty($q['pin']) && ($q['nn'] ?? '') === $nn) $taken = true;
  if ($taken) $name = $p['name']; else $p['nn'] = $nn;
}
$num = fn($v, $max) => max(0, min($max, (int)$v));
$best = [];
foreach ((array)($in['best'] ?? []) as $c => $t) {
  $c = clean_circ($c); $t = round((float)$t, 1);
  if ($c !== '' && $t > 5 && $t < 36000 && count($best) < 100) $best[$c] = $t;
}
$row = ['earned' => $num($in['earned'] ?? 0, 100000000), 'races' => $num($in['races'] ?? 0, 1000000), 'wins' => $num($in['wins'] ?? 0, 1000000),
  'podiums' => $num($in['podiums'] ?? 0, 1000000), 'best' => $best];
if (isset($in['fuego']) && is_array($in['fuego'])) $row['fuego'] = $in['fuego'];
$p = merge($p ?: ['ks' => [hash('sha256', $key)]], $row);
$p['name'] = $name; $p['t'] = time();
$all[$id] = $p; write_all($all);
flock($lk, LOCK_UN); fclose($lk);
$pt = 0;
if (!empty($p['pin']) && isset($in['partida']) && is_array($in['partida']) && strlen($body) < MAX_SAVE) $pt = write_save($id, $in['partida']);
out(200, ['ok' => true, 'me' => pub($p, $id), 'pt' => $pt]);

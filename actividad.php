<?php
// (3.2.58) Actividad de GTA Valde: lo que van haciendo los jugadores («Pepito ha comprado el Bar La Plaza»,
// «Pachi ha encontrado un botijo»…). El juego manda cada logro aquí y lee lo de los demás para enseñarlo en pantalla.
// Igual que el chat, solo manda y lee quien está jugando ahora (id y clave contra presencia_data.php), y el nombre
// es el de la presencia. El juego solo manda un tipo de la lista (k) y un dato corto (a); el texto lo compone el juego.
// Se guarda en actividad_data.php (no se puede leer desde la web): las 400 últimas y como mucho 7 días.
// Límites: 12 cosas cada 10 min por jugador y nada repetido (mismo tipo y dato) en 5 min. admin.php?act=1 = el registro.
if (!defined('VALDE_ADMIN')) {
  header('Content-Type: application/json; charset=utf-8');
  header('Access-Control-Allow-Origin: *');
  header('Access-Control-Allow-Methods: POST, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type');
  header('Cache-Control: no-store');
  if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
  // (3.3.44) ?estado: comprobación pública sin datos de nadie (cuántas cosas hay, de cuándo es la última y si se puede escribir)
  if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['estado'])) {
    $f = __DIR__ . '/actividad_data.php'; $raw = @file_get_contents($f); $g = "<?php http_response_code(404); exit; ?>\n";
    if ($raw !== false && strncmp($raw, $g, strlen($g)) === 0) $raw = substr($raw, strlen($g));
    $d = $raw ? json_decode($raw, true) : null; $e = is_array($d) ? (array)($d['e'] ?? []) : []; $k = [];
    foreach ($e as $x) $k[$x['k'] ?? '?'] = ($k[$x['k'] ?? '?'] ?? 0) + 1;
    $last = $e ? end($e) : null;
    echo json_encode(['ok' => 1, 'php' => PHP_VERSION, 'archivo' => $raw !== false, 'bytes' => $raw === false ? 0 : strlen($raw), 'json' => is_array($d), 'escribible' => is_writable($raw !== false ? $f : __DIR__),
      's' => (int)($d['s'] ?? 0), 'n' => count($e), 'jugadores' => count(array_unique(array_map(fn($x) => $x['p'] ?? '', $e))), 'ultima_hace_s' => $last ? time() - (int)$last['t'] : null, 'tipos' => $k,
      'presencia' => file_exists(__DIR__ . '/presencia_data.php')], JSON_UNESCAPED_UNICODE);
    exit;
  }
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"error":"usa POST"}'; exit; }
}

const ACT_FILE = __DIR__ . '/actividad_data.php';
const ACT_PRES = __DIR__ . '/presencia_data.php';
if (!defined('GUARD')) define('GUARD', "<?php http_response_code(404); exit; ?>\n");
// (3.3.39) más memoria y más cosas por jugador: ahora también se apuntan los pueblos por los que pasa, accidentes, etc.
const ACT_KEEP = 2000, ACT_AGE = 7 * 86400, ACT_LEN = 48, ACT_MAX = 40;
// tipos que se aceptan (el juego sabe qué texto poner a cada uno)
const ACT_KINDS = ['botijo', 'botijos', 'radar', 'casa', 'garaje', 'local', 'traspaso', 'coche', 'carrera', 'sala', 'record', 'foto', 'encargo', 'caza', 'pesca',
  'ropa', 'estrellas', 'robo', 'explota', 'pan', 'escuela', 'negocio', 'licencia', 'atropello', 'rescate', 'premio', 'incendio',
  // (3.3.39) por dónde va y qué le pasa
  'entra', 'llega', 'choque', 'desmayo', 'detenido', 'trabajo', 'tren', 'taxi', 'vuelo', 'escapa', 'compra'];

function act_load($h) {
  rewind($h); $raw = stream_get_contents($h);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true); if (!is_array($d)) $d = [];
  return $d + ['s' => 0, 'e' => [], 'r' => []];
}
function act_save($h, $d) { ftruncate($h, 0); rewind($h); fwrite($h, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE)); fflush($h); }
function act_clean($t) {
  $t = preg_replace('/[\x00-\x1F\x7F<>]/u', ' ', (string)$t);
  return mb_substr(preg_replace('/\s+/u', ' ', trim($t)), 0, ACT_LEN);
}
// eventos: [{i: número, p: id, n: nombre, k: tipo, a: dato, w: dónde (pueblo), t: hora}]
function act_prune(&$d, $now) {
  $d['e'] = array_values(array_filter($d['e'], fn($e) => $now - ($e['t'] ?? 0) < ACT_AGE));
  if (count($d['e']) > ACT_KEEP) $d['e'] = array_slice($d['e'], -ACT_KEEP);
  foreach ($d['r'] as $k => $ts) { $ts = array_values(array_filter((array)$ts, fn($t) => $now - $t < 600)); if ($ts) $d['r'][$k] = $ts; else unset($d['r'][$k]); }
}
if (defined('VALDE_ADMIN')) return; // admin.php solo quiere las funciones

function act_out($code, $d) { http_response_code($code); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
$in = json_decode(file_get_contents('php://input', false, null, 0, 6000), true);
if (!is_array($in)) act_out(400, ['error' => 'datos no válidos']);
$id = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['id'] ?? '')));
$key = (string)($in['key'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80) act_out(400, ['error' => 'faltan datos']);

$pres = @file_get_contents(ACT_PRES); $pl = null;
if ($pres !== false) { if (strncmp($pres, GUARD, strlen(GUARD)) === 0) $pres = substr($pres, strlen(GUARD)); $all = json_decode($pres, true); $pl = is_array($all) ? ($all[$id] ?? null) : null; }
$now = time();
// (3.3.39) quien juega sin nombre no sale en la presencia (y antes no se apuntaba nada suyo): se apunta igual como
// «Un jugador sin nombre», con el límite por conexión (IP) en vez de por jugador
$ok = is_array($pl) && hash_equals((string)($pl['h'] ?? ''), hash('sha256', $key)) && $now - (float)($pl['t'] ?? 0) <= 60;
if (!$ok && is_array($pl)) act_out(403, ['error' => 'no estás conectado']); // está en la presencia con otra clave
$name = $ok ? (string)($pl['name'] ?? 'Anónimo') : 'Un jugador sin nombre';
$rk = $ok ? $id : 'ip' . substr(hash('sha256', $_SERVER['REMOTE_ADDR'] ?? ''), 0, 16);

// lo que manda el juego: ev = [[tipo, dato], …] (como mucho 5 de golpe)
$evs = [];
foreach (array_slice((array)($in['ev'] ?? []), 0, 5) as $e) {
  if (!is_array($e)) continue;
  $k = (string)($e[0] ?? ''); if (!in_array($k, ACT_KINDS, true)) continue;
  $evs[] = [$k, act_clean($e[1] ?? ''), act_clean($e[2] ?? '')];
}
$h = fopen(ACT_FILE, 'c+'); if (!$h) act_out(500, ['error' => 'no se puede abrir el archivo']);
flock($h, $evs ? LOCK_EX : LOCK_SH);
$d = act_load($h);
$took = 0;
if ($evs) {
  act_prune($d, $now);
  $ts = $d['r'][$rk] ?? [];
  foreach ($evs as [$k, $a, $w]) {
    if (count($ts) >= ACT_MAX) break;
    $dup = false; foreach (array_reverse($d['e']) as $e) { if ($now - $e['t'] > 300) break; if ($e['p'] === $id && $e['k'] === $k && $e['a'] === $a) { $dup = true; break; } }
    if ($dup) continue;
    $d['s']++; $d['e'][] = ['i' => $d['s'], 'p' => $id, 'n' => $name, 'k' => $k, 'a' => $a, 'w' => $w, 't' => $now]; $ts[] = $now; $took++;
  }
  $d['r'][$rk] = $ts;
  act_save($h, $d);
}
flock($h, LOCK_UN); fclose($h);

// lo nuevo desde el último número que tiene el juego (la primera vez, o con «all» al abrir el registro, las 200 últimas)
$after = (int)($in['after'] ?? 0);
if ($after > (int)$d['s']) $after = 0;
$cap = ($after === 0 || !empty($in['all'])) ? 200 : 60;
if (!empty($in['all'])) $after = 0;
$list = [];
foreach ($d['e'] as $e) if ($e['i'] > $after && $now - $e['t'] < ACT_AGE) $list[] = ['i' => $e['i'], 'p' => $e['p'], 'n' => $e['n'], 'k' => $e['k'], 'a' => $e['a'], 'w' => $e['w'] ?? '', 'age' => $now - $e['t']];
if (count($list) > $cap) $list = array_slice($list, -$cap);
act_out(200, ['s' => (int)$d['s'], 'took' => $took, 'e' => $list]);

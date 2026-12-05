<?php
// Chat de GTA Valde: los jugadores conectados se escriben mensajes cortos.
// Solo puede escribir (y leer) quien está jugando ahora: el id y la clave se comprueban contra presencia_data.php,
// y el nombre que sale es el de la presencia (nadie puede firmar con el nombre de otro).
// Los mensajes viven en chat_data.php (no se puede leer desde la web): se guardan los 80 últimos y como mucho 24 horas.
// Límites: 140 letras por mensaje, un mensaje cada 2,5 s, 6 cada 30 s y 30 cada 10 min por jugador; sin repetir el mismo
// texto seguido. Las palabras feas se tapan con asteriscos. Desde admin.php?chat=1 se pueden borrar mensajes y silenciar jugadores.
if (!defined('VALDE_ADMIN')) {
  header('Content-Type: application/json; charset=utf-8');
  header('Access-Control-Allow-Origin: *');
  header('Access-Control-Allow-Methods: POST, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type');
  header('Cache-Control: no-store');
  if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"error":"usa POST"}'; exit; }
}

const CHAT_FILE = __DIR__ . '/chat_data.php';
const CHAT_PRES = __DIR__ . '/presencia_data.php';
if (!defined('GUARD')) define('GUARD', "<?php http_response_code(404); exit; ?>\n");
const CHAT_KEEP = 80, CHAT_AGE = 86400, CHAT_LEN = 140, CHAT_SEND = 30;
// palabras que se tapan (se comparan sin tildes y en minúsculas, como palabra entera o al principio de una)
const CHAT_FEAS = ['puta', 'puto', 'putas', 'putos', 'hijoputa', 'hdp', 'gilipollas', 'cabron', 'cabrona', 'cabrones', 'maricon', 'maricones',
  'mierda', 'cono', 'polla', 'pollas', 'zorra', 'zorras', 'subnormal', 'retrasado', 'retrasada', 'follar', 'joder', 'capullo', 'imbecil', 'idiota', 'mamon', 'cojones'];

function chat_load($h) {
  rewind($h); $raw = stream_get_contents($h);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true); if (!is_array($d)) $d = [];
  return $d + ['s' => 0, 'dv' => 0, 'm' => [], 'r' => [], 'mute' => []];
}
function chat_save($h, $d) { ftruncate($h, 0); rewind($h); fwrite($h, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE)); fflush($h); }
function chat_clean($t) {
  $t = preg_replace('/[\x00-\x1F\x7F<>]/u', ' ', (string)$t);
  $t = preg_replace('/\s+/u', ' ', trim($t));
  $t = preg_replace('/(.)\1{5,}/u', '$1$1$1$1$1', $t); // «holaaaaaaaaaa» → «holaaaaa»
  return mb_substr($t, 0, CHAT_LEN);
}
function chat_tame($t) {
  return preg_replace_callback('/[\p{L}\p{N}]+/u', function ($m) {
    $w = $m[0]; $plain = strtolower(strtr($w, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n', 'Á' => 'a', 'É' => 'e', 'Í' => 'i', 'Ó' => 'o', 'Ú' => 'u', 'Ü' => 'u', 'Ñ' => 'n']));
    $plain = preg_replace('/(.)\1+/', '$1', $plain); // «jodeeer» = «joder» (la lista también se compara sin letras repetidas)
    foreach (CHAT_FEAS as $f) { $f = preg_replace('/(.)\1+/', '$1', $f); if ($plain === $f || (strlen($f) >= 5 && strncmp($plain, $f, strlen($f)) === 0)) return mb_substr($w, 0, 1) . str_repeat('*', max(2, mb_strlen($w) - 1)); }
    return $w;
  }, $t);
}
// mensajes de la lista: [{i: número, p: id del jugador, n: nombre, x: texto, t: hora}]
function chat_prune(&$d, $now) {
  $d['m'] = array_values(array_filter($d['m'], fn($m) => $now - ($m['t'] ?? 0) < CHAT_AGE));
  if (count($d['m']) > CHAT_KEEP) $d['m'] = array_slice($d['m'], -CHAT_KEEP);
  foreach ($d['r'] as $k => $ts) { $ts = array_values(array_filter((array)$ts, fn($t) => $now - $t < 600)); if ($ts) $d['r'][$k] = $ts; else unset($d['r'][$k]); }
  foreach ($d['mute'] as $k => $u) if ((int)($u['u'] ?? 0) < $now) unset($d['mute'][$k]);
}
if (defined('VALDE_ADMIN')) return; // admin.php solo quiere las funciones

function chat_out($code, $d) { http_response_code($code); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
$in = json_decode(file_get_contents('php://input', false, null, 0, 2000), true);
if (!is_array($in)) chat_out(400, ['error' => 'datos no válidos']);
$id = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['id'] ?? '')));
$key = (string)($in['key'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80) chat_out(400, ['error' => 'faltan datos']);

// ¿está jugando ahora? (la presencia se manda cuatro veces por segundo; se da medio minuto de margen)
$pres = @file_get_contents(CHAT_PRES); $pl = null;
if ($pres !== false) { if (strncmp($pres, GUARD, strlen(GUARD)) === 0) $pres = substr($pres, strlen(GUARD)); $all = json_decode($pres, true); $pl = is_array($all) ? ($all[$id] ?? null) : null; }
$now = time();
if (!is_array($pl) || !hash_equals((string)($pl['h'] ?? ''), hash('sha256', $key)) || $now - (float)($pl['t'] ?? 0) > 30) chat_out(403, ['error' => 'no estás conectado']);
$name = (string)($pl['name'] ?? 'Anónimo');

$h = fopen(CHAT_FILE, 'c+'); if (!$h) chat_out(500, ['error' => 'no se puede abrir el archivo']);
$text = chat_clean($in['msg'] ?? '');
flock($h, $text !== '' ? LOCK_EX : LOCK_SH);
$d = chat_load($h);
$res = [];
if ($text !== '') {
  chat_prune($d, $now);
  $ts = $d['r'][$id] ?? []; $mute = $d['mute'][$id] ?? null;
  $last = null; foreach (array_reverse($d['m']) as $m) if (($m['p'] ?? '') === $id) { $last = $m; break; }
  $in30 = count(array_filter($ts, fn($t) => $now - $t < 30));
  if ($mute) $res['err'] = 'Estás silenciado en el chat ' . ((int)$mute['u'] - $now > 5400 ? 'unas ' . round(((int)$mute['u'] - $now) / 3600) . ' horas' : 'unos ' . max(1, round(((int)$mute['u'] - $now) / 60)) . ' minutos');
  elseif ($ts && $now - end($ts) < 2.5) $res['err'] = 'Espera un momento antes de escribir otra vez';
  elseif ($in30 >= 6 || count($ts) >= CHAT_SEND) $res['err'] = 'Vas muy rápido: espera un poco para escribir más';
  elseif ($last && mb_strtolower($last['x']) === mb_strtolower(chat_tame($text)) && $now - $last['t'] < 60) $res['err'] = 'Ya has mandado ese mensaje';
  else {
    $d['s']++; $d['m'][] = ['i' => $d['s'], 'p' => $id, 'n' => $name, 'x' => chat_tame($text), 't' => $now];
    $ts[] = $now; $d['r'][$id] = $ts; $res['sent'] = $d['s'];
  }
  chat_save($h, $d);
}
flock($h, LOCK_UN); fclose($h);

// lo nuevo desde el último número que tiene el juego; si se ha borrado algo (dv distinto), la lista entera
$after = (int)($in['after'] ?? 0); $dv = (int)($in['dv'] ?? -1);
$full = $dv !== (int)$d['dv'] || $after > (int)$d['s'];
$list = [];
foreach ($d['m'] as $m) if (($full || $m['i'] > $after) && $now - $m['t'] < CHAT_AGE) $list[] = ['i' => $m['i'], 'p' => $m['p'], 'n' => $m['n'], 'x' => $m['x'], 'age' => $now - $m['t']];
if ($full && count($list) > 40) $list = array_slice($list, -40);
chat_out(200, $res + ['s' => (int)$d['s'], 'dv' => (int)$d['dv'], 'full' => $full, 'm' => $list]);

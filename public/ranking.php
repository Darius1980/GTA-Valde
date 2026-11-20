<?php
// Ranking de GTA Valde: guarda los resultados de todos los jugadores en ranking_data.php (junto a este archivo).
// GET  -> lista de jugadores (sin claves).
// POST -> {id, key, name, earned, races, wins, podiums, best:{circuito: segundos}}; solo quien tiene la clave
//         con la que se creó un jugador puede cambiarlo.
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

const FILE = __DIR__ . '/ranking_data.php';
const GUARD = "<?php http_response_code(404); exit; ?>\n"; // el archivo de datos no se puede leer desde la web
const MAX_PLAYERS = 5000;

function load($h) {
  rewind($h); $raw = stream_get_contents($h);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true); return is_array($d) ? $d : [];
}
function out($code, $data) { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function clean_name($s) {
  $s = preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)$s);
  $s = trim(preg_replace('/\s+/u', ' ', $s));
  return mb_substr($s, 0, 20);
}

$h = fopen(FILE, 'c+'); if (!$h) out(500, ['error' => 'no se puede abrir el archivo de datos']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  flock($h, LOCK_SH); $all = load($h); flock($h, LOCK_UN); fclose($h);
  $list = [];
  foreach ($all as $id => $p) { unset($p['k']); $p['id'] = $id; $list[] = $p; }
  out(200, ['players' => $list]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['error' => 'método no permitido']);
$body = file_get_contents('php://input', false, null, 0, 20000);
$in = json_decode($body, true);
if (!is_array($in)) out(400, ['error' => 'datos no válidos']);
$id = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['id'] ?? '')));
$key = (string)($in['key'] ?? '');
$name = clean_name($in['name'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80 || $name === '') out(400, ['error' => 'faltan datos']);

$num = fn($v, $max) => max(0, min($max, (int)$v));
$best = [];
foreach ((array)($in['best'] ?? []) as $c => $t) {
  $c = clean_name($c); $t = round((float)$t, 1);
  if ($c !== '' && $t > 5 && $t < 36000 && count($best) < 100) $best[$c] = $t;
}
$row = [
  'name' => $name,
  'earned' => $num($in['earned'] ?? 0, 100000000),
  'races' => $num($in['races'] ?? 0, 1000000),
  'wins' => $num($in['wins'] ?? 0, 1000000),
  'podiums' => $num($in['podiums'] ?? 0, 1000000),
  'best' => (object)$best,
  't' => time(),
];
if ($row['wins'] > $row['races']) $row['wins'] = $row['races'];

flock($h, LOCK_EX);
$all = load($h);
$hash = hash('sha256', $key);
if (isset($all[$id])) {
  if (!hash_equals($all[$id]['k'] ?? '', $hash)) { flock($h, LOCK_UN); fclose($h); out(403, ['error' => 'clave incorrecta']); }
} elseif (count($all) >= MAX_PLAYERS) { flock($h, LOCK_UN); fclose($h); out(507, ['error' => 'ranking lleno']); }
$row['k'] = $hash;
$all[$id] = $row;
ftruncate($h, 0); rewind($h);
fwrite($h, GUARD . json_encode($all, JSON_UNESCAPED_UNICODE));
fflush($h); flock($h, LOCK_UN); fclose($h);
out(200, ['ok' => true]);

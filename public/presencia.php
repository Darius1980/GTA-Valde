<?php
// Jugadores conectados a GTA Valde: cada juego manda aquí su posición cada pocos segundos y recibe la de los demás.
// Los datos viven en presencia_data.php (no se puede leer desde la web) y se olvidan a los 20 s sin noticias.
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"error":"usa POST"}'; exit; }

const FILE = __DIR__ . '/presencia_data.php';
const GUARD = "<?php http_response_code(404); exit; ?>\n";
const TTL = 20, MAX = 200;

function out($code, $d) { http_response_code($code); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
$in = json_decode(file_get_contents('php://input', false, null, 0, 4000), true);
if (!is_array($in)) out(400, ['error' => 'datos no válidos']);
$id = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['id'] ?? '')));
$key = (string)($in['key'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80) out(400, ['error' => 'faltan datos']);
$name = mb_substr(trim(preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)($in['name'] ?? ''))), 0, 20);
$f = fn($v, $lim) => round(max(-$lim, min($lim, (float)$v)), 2);
$q = array_map(fn($v) => round(max(-1, min(1, (float)$v)), 3), array_slice(array_pad((array)($in['q'] ?? []), 4, 0), 0, 4));
$modes = ['pie', 'coche', 'avion'];
$row = [
  'name' => $name !== '' ? $name : 'Anónimo',
  'x' => $f($in['x'] ?? 0, 20000), 'y' => $f($in['y'] ?? 0, 5000), 'z' => $f($in['z'] ?? 0, 20000),
  'q' => $q, 'v' => $f($in['v'] ?? 0, 200),
  'm' => in_array($in['m'] ?? '', $modes, true) ? $in['m'] : 'pie',
  'k' => preg_replace('/[^a-z0-9]/', '', (string)($in['k'] ?? '')),
  'c' => max(0, min(0xffffff, (int)($in['c'] ?? 0))),
  't' => microtime(true),
];

$h = fopen(FILE, 'c+'); if (!$h) out(500, ['error' => 'no se puede abrir el archivo']);
flock($h, LOCK_EX);
rewind($h); $raw = stream_get_contents($h);
if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
$all = json_decode($raw, true); if (!is_array($all)) $all = [];
$now = microtime(true);
foreach ($all as $k => $p) if ($now - ($p['t'] ?? 0) > TTL) unset($all[$k]);
$hash = hash('sha256', $key);
if (isset($all[$id]) && !hash_equals($all[$id]['h'] ?? '', $hash)) { flock($h, LOCK_UN); fclose($h); out(403, ['error' => 'clave incorrecta']); }
if (!empty($in['bye'])) unset($all[$id]);
elseif (isset($all[$id]) || count($all) < MAX) { $row['h'] = $hash; $all[$id] = $row; }
ftruncate($h, 0); rewind($h); fwrite($h, GUARD . json_encode($all, JSON_UNESCAPED_UNICODE)); fflush($h);
flock($h, LOCK_UN); fclose($h);

$others = [];
foreach ($all as $k => $p) if ($k !== $id) { unset($p['h']); $p['id'] = $k; $p['age'] = round($now - $p['t'], 1); unset($p['t']); $others[] = $p; }
out(200, ['players' => $others]);

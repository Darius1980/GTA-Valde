<?php
// (3.2.26) Cierres inesperados de GTA Valde: cuando el navegador mata el juego (en iPhone, casi siempre por memoria),
// al volver a abrirlo el juego manda aquí lo último que apuntó (dónde, calidad, fps, memoria de la tarjeta, errores).
// Solo POST; la lista se ve en admin.php?cie=1. Los datos van en cierres_data.php (el despliegue no lo toca).
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
function out($code, $data) { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['error' => 'solo POST']);

const FILE = __DIR__ . '/cierres_data.php';
const GUARD = "<?php http_response_code(404); exit; ?>\n";
const MAX = 1500, PER_HOUR = 20;
function txt($s, $n) { return mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]/u', '', (string)$s)), 0, $n); }
function num($v) { return is_numeric($v) ? 0 + $v : null; }

$in = json_decode(file_get_contents("php://input", false, null, 0, 60000), true);
if (!is_array($in) || empty($in['v'])) out(400, ['error' => 'datos no válidos']);
$r = [
  'id' => bin2hex(random_bytes(6)), 't' => time(),
  'v' => txt($in['v'], 16), 'o' => txt($in['o'] ?? '', 40), 'ua' => txt($in['ua'] ?? '', 220), 'scr' => txt($in['scr'] ?? '', 24), 'dm' => num($in['dm'] ?? null),
  'name' => txt($in['name'] ?? '', 30), 'place' => txt($in['place'] ?? '', 60), 'mode' => txt($in['mode'] ?? '', 8), 'q' => txt($in['q'] ?? '', 8),
  'x' => num($in['x'] ?? null), 'z' => num($in['z'] ?? null), 'fps' => num($in['fps'] ?? null), 'tex' => num($in['tex'] ?? null), 'geo' => num($in['geo'] ?? null),
  'peakTex' => num($in['peakTex'] ?? null), 'peakGeo' => num($in['peakGeo'] ?? null), 'heap' => num($in['heap'] ?? null), 'lost' => num($in['lost'] ?? 0),
  'bg' => !empty($in['bg']), 'dur' => (num($in['last'] ?? null) && num($in['t0'] ?? null)) ? (int)round(($in['last'] - $in['t0']) / 1000) : null, 'gap' => num($in['gap'] ?? null), 'tries' => num($in['tries'] ?? null),
  'errs' => array_slice(array_map(fn($e) => txt($e, 240), array_filter((array)($in['errs'] ?? []), 'is_string')), 0, 5),
  // (3.3.10) registro ampliado: aparato, historial de los últimos ~3 min y últimos sucesos
  'gpu' => txt($in['gpu'] ?? '', 90), 'heapTot' => num($in['heapTot'] ?? null),
  'dev' => is_array($in['dev'] ?? null) ? array_map(fn($v) => is_numeric($v) ? 0 + $v : txt($v, 16), array_slice($in['dev'], 0, 8, true)) : null,
  'hist' => array_values(array_map(fn($h) => array_map(fn($v) => is_numeric($v) ? 0 + $v : txt($v, 8), array_slice((array)$h, 0, 12)), array_slice(array_filter((array)($in['hist'] ?? []), 'is_array'), -40))),
  'ev' => array_values(array_map(fn($e) => [num($e[0] ?? null), txt($e[1] ?? '', 120)], array_slice(array_filter((array)($in['ev'] ?? []), 'is_array'), -90))),
];
$h = fopen(FILE, 'c+'); if (!$h || !flock($h, LOCK_EX)) out(500, ['error' => 'no se puede abrir el archivo de datos']);
$raw = stream_get_contents($h); if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
$d = json_decode($raw, true); if (!is_array($d)) $d = []; $d += ['list' => [], 'ips' => []];
$ip = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? ''); $now = time();
$d['ips'] = array_filter($d['ips'], fn($ts) => is_array($ts) && count(array_filter($ts, fn($t) => $t > $now - 3600)));
$mine = array_values(array_filter($d['ips'][$ip] ?? [], fn($t) => $t > $now - 3600));
if (count($mine) >= PER_HOUR) { flock($h, LOCK_UN); out(429, ['error' => 'demasiados']); }
$mine[] = $now; $d['ips'][$ip] = $mine;
$d['list'][] = $r; if (count($d['list']) > MAX) $d['list'] = array_slice($d['list'], -MAX);
ftruncate($h, 0); rewind($h); fwrite($h, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE)); fflush($h); flock($h, LOCK_UN); fclose($h);
out(200, ['ok' => true]);

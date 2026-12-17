<?php
// Jugadores conectados a GTA Valde: cada juego manda aquí su posición cuatro veces por segundo y recibe la de los demás.
// Los datos viven en presencia_data.php (no se puede leer desde la web) y se olvidan a los 20 s sin noticias.
// También guarda la hora y el tiempo del mundo, comunes a todos; el tiempo cambia al azar y nadie lo puede cambiar.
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
$in = json_decode(file_get_contents('php://input', false, null, 0, 24000), true);
if (!is_array($in)) out(400, ['error' => 'datos no válidos']);
$id = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['id'] ?? '')));
$key = (string)($in['key'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80) out(400, ['error' => 'faltan datos']);
$name = mb_substr(trim(preg_replace('/[\x00-\x1F\x7F<>]/u', '', (string)($in['name'] ?? ''))), 0, 20);
$f = fn($v, $lim) => round(max(-$lim, min($lim, (float)$v)), 2);
$q = array_map(fn($v) => round(max(-1, min(1, (float)$v)), 3), array_slice(array_pad((array)($in['q'] ?? []), 4, 0), 0, 4));
$modes = ['pie', 'coche', 'avion', 'heli', 'pasajero']; // (3.2) pasajero: va en el coche del jugador k
$row = [
  'name' => $name !== '' ? $name : 'Anónimo',
  'x' => $f($in['x'] ?? 0, 100000), 'y' => $f($in['y'] ?? 0, 5000), 'z' => $f($in['z'] ?? 0, 100000),
  'q' => $q, 'v' => $f($in['v'] ?? 0, 200),
  'm' => in_array($in['m'] ?? '', $modes, true) ? $in['m'] : 'pie',
  'k' => substr(preg_replace('/[^a-z0-9]/', '', (string)($in['k'] ?? '')), 0, 40),
  'c' => max(0, min(0xffffff, (int)($in['c'] ?? 0))),
  't' => microtime(true),
  'hq' => max(0, min(2, (int)($in['hq'] ?? 1))),
];
// (3.2) vecinos y coches del tráfico que mueve este jugador para los que están cerca (npcsync.js), coches del tráfico
// de otro que ha cogido (tk) y vecinos que ha atropellado (hw)
$al = fn($v, $n) => substr(preg_replace('/[^a-z0-9]/', '', strtolower((string)$v)), 0, $n);
if (isset($in['n']) && is_array($in['n'])) {
  $n = ['w' => [], 'c' => []];
  foreach (array_slice((array)($in['n']['w'] ?? []), 0, 30) as $a) if (is_array($a) && count($a) >= 7)
    $n['w'][] = [(int)$a[0], $f($a[1], 100000), $f($a[2], 5000), $f($a[3], 100000), $f($a[4], 7), $f($a[5], 20), $f($a[6], 7)];
  foreach (array_slice((array)($in['n']['c'] ?? []), 0, 48) as $a) if (is_array($a) && count($a) >= 8)
    $n['c'][] = [$al($a[0], 8), $al($a[1], 12), max(0, min(0xffffff, (int)$a[2])), $f($a[3], 100000), $f($a[4], 5000), $f($a[5], 100000), $f($a[6], 7), $f($a[7], 80)];
  $row['n'] = $n;
}
// (3.2.45) su dron en vuelo: [x, y, z, rumbo, largo alcance]
if (isset($in['dr']) && is_array($in['dr']) && count($in['dr']) >= 4) $row['dr'] = [$f($in['dr'][0], 100000), $f($in['dr'][1], 5000), $f($in['dr'][2], 100000), $f($in['dr'][3], 7), !empty($in['dr'][4]) ? 1 : 0];
// (3.3.28) carrera entre jugadores o sala de espera en un centro de competición
if (isset($in['cr']) && is_array($in['cr'])) { $c = $in['cr']; $st = in_array($c['st'] ?? '', ['w', 'go', 'run', 'end'], true) ? $c['st'] : 'w';
  $row['cr'] = ['c' => max(0, min(9999, (int)($c['c'] ?? 0))), 'i' => max(0, min(99, (int)($c['i'] ?? 0))), 'st' => $st, 'h' => $al($c['h'] ?? '', 40),
    't0' => round((float)($c['t0'] ?? 0), 2), 'ps' => array_values(array_map(fn($v) => $al($v, 40), array_slice((array)($c['ps'] ?? []), 0, 8))), 'p' => max(0, min(100000, (int)($c['p'] ?? 0))), 'f' => round(max(-1, min(100000, (float)($c['f'] ?? 0))), 2)]; }
if (isset($in['tk']) && is_array($in['tk'])) $row['tk'] = array_values(array_map(fn($v) => $al($v, 8), array_slice($in['tk'], 0, 6)));
if (isset($in['hw']) && is_array($in['hw'])) { $row['hw'] = [];
  foreach (array_slice($in['hw'], 0, 6) as $a) if (is_array($a) && count($a) >= 5) $row['hw'][] = [(int)$a[0], $f($a[1], 60), $f($a[2], 60), $f($a[3], 30), (int)$a[4]]; }

$h = fopen(FILE, 'c+'); if (!$h) out(500, ['error' => 'no se puede abrir el archivo']);
flock($h, LOCK_EX);
rewind($h); $raw = stream_get_contents($h);
if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
$all = json_decode($raw, true); if (!is_array($all)) $all = [];
$now = microtime(true);
$w = $all['_w'] ?? null; unset($all['_w']);
$seen = $all['_l'] ?? []; unset($all['_l']); if (!is_array($seen)) $seen = []; // última vez que se vio a cada nombre: [nombre, hora]
foreach ($all as $k => $p) if ($now - ($p['t'] ?? 0) > TTL) unset($all[$k]);
$hash = hash('sha256', $key);
if (isset($all[$id]) && !hash_equals($all[$id]['h'] ?? '', $hash)) { flock($h, LOCK_UN); fclose($h); out(403, ['error' => 'clave incorrecta']); }
// hora del mundo: horas de juego absolutas (día * 24 + hora). 1 hora = 50 s; de 23 a 5 h pasa el doble de rápido
const SPH = 50, WX = ['clear', 'cloudy', 'fog', 'rain', 'storm', 'snow'];
function advance($g, $dt) {
  $dt = fmod($dt, 24 * SPH * 2); // si nadie ha jugado en mucho tiempo da igual cuántos días pasaron
  for ($i = 0; $dt > 1e-6 && $i < 200; $i++) {
    $h = fmod($g, 24); $fast = $h >= 23 || $h < 5; $rate = ($fast ? 2 : 1) / SPH;
    $to = $fast ? ($h >= 23 ? 29 - $h : 5 - $h) : 23 - $h; // horas hasta el próximo cambio de ritmo
    $step = min($dt, $to / $rate); $g += $step * $rate; $dt -= $step;
  }
  return $g;
}
// (1.55) según la estación real (como src/weather.js): nieve solo en invierno, tormentas de verano por la tarde
function pickWx($h) {
  $doy = (int)date('z') + 1; $cold = 0.5 + 0.5 * cos(($doy - 15) / 365.25 * M_PI * 2); $warm = 1 - $cold;
  $sm = function ($a, $b, $v) { $t = max(0, min(1, ($v - $a) / ($b - $a))); return $t * $t * (3 - 2 * $t); };
  $morning = $h > 4 && $h < 11; $aft = $h > 13 && $h < 21;
  // (3.3.18) nieve muy rara (solo pleno invierno), más niebla y lluvia: igual que weights() en src/weather.js
  $wt = ['clear' => 32 + 18 * $warm, 'cloudy' => 22, 'fog' => $morning ? 12 + 32 * $cold : 4 + 9 * $cold, 'rain' => 14 + 16 * $cold,
    'storm' => $aft ? 3 + 16 * $warm * $warm : 1 + 3 * $warm * $warm, 'snow' => 0.8 * $sm(0.8, 0.98, $cold)];
  $r = mt_rand() / mt_getrandmax() * array_sum($wt);
  foreach ($wt as $k => $v) { $r -= $v; if ($r <= 0) return $k; }
  return 'clear';
}
if (!is_array($w)) $w = ['g' => 12, 't' => $now, 'wx' => 'clear', 'until' => $now + 200];
$w['g'] = advance((float)$w['g'], max(0, $now - (float)$w['t'])); $w['t'] = $now;
if ($now >= $w['until']) { $w['wx'] = pickWx(fmod($w['g'], 24)); $w['until'] = $now + ($w['wx'] === 'snow' ? 110 + mt_rand(0, 90) : 160 + mt_rand(0, 160)); }

// la última vez que se vio a cada jugador (por su nombre), para la lista de «últimos conectados»
$nk = mb_strtolower($row['name']);
if ($row['name'] !== 'Anónimo') { $seen[$nk] = [$row['name'], $now]; if (count($seen) > 60) { uasort($seen, fn($a, $b) => $b[1] <=> $a[1]); $seen = array_slice($seen, 0, 40, true); } }
if (!empty($in['bye'])) unset($all[$id]);
elseif (isset($all[$id]) || count($all) < MAX) { $row['h'] = $hash; $all[$id] = $row; }
ftruncate($h, 0); rewind($h); fwrite($h, GUARD . json_encode($all + ['_w' => $w, '_l' => $seen], JSON_UNESCAPED_UNICODE)); fflush($h);
flock($h, LOCK_UN); fclose($h);

$others = [];
foreach ($all as $k => $p) if ($k !== $id) { unset($p['h']); $p['id'] = $k; $p['age'] = round($now - $p['t'], 2); unset($p['t']); $others[] = $p; }
$res = ['players' => $others, 'world' => ['g' => round($w['g'], 4), 'wx' => $w['wx']], 'now' => round($now, 3)];
// a petición (cada pocos segundos): los 5 últimos que han jugado y ya no están, con cuánto hace que se fueron
if (!empty($in['last'])) {
  $on = [$nk => 1]; foreach ($all as $p) $on[mb_strtolower($p['name'])] = 1;
  uasort($seen, fn($a, $b) => $b[1] <=> $a[1]); $last = [];
  foreach ($seen as $k => $v) { if (isset($on[$k])) continue; $last[] = ['name' => $v[0], 'ago' => (int)round($now - $v[1])]; if (count($last) >= 5) break; }
  $res['last'] = $last;
}
out(200, $res);

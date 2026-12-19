<?php
// Reportes de fallos de GTA Valde. Los datos van en reportes_data.php y las capturas en la carpeta reportes/
// (los dos junto a este archivo; el despliegue no los toca).
// POST -> guarda un reporte (lo envía el juego desde el menú de pausa).
// GET  -> página con todos los reportes, el más nuevo arriba (?json para la lista en JSON).
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

const FILE = __DIR__ . '/reportes_data.php';
const IMGDIR = __DIR__ . '/reportes';
const GUARD = "<?php http_response_code(404); exit; ?>\n"; // el archivo de datos no se puede leer desde la web
const MAX_REPORTS = 2000;
const PER_HOUR = 12; // reportes por hora desde la misma conexión

function load($h) {
  rewind($h); $raw = stream_get_contents($h);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true); return is_array($d) ? $d + ['list' => [], 'ips' => []] : ['list' => [], 'ips' => []];
}
function out($code, $data) { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function txt($s, $n) {
  $s = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', (string)$s);
  return mb_substr(trim($s), 0, $n);
}
function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

$h = fopen(FILE, 'c+'); if (!$h) out(500, ['error' => 'no se puede abrir el archivo de datos']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  flock($h, LOCK_SH); $all = load($h); flock($h, LOCK_UN); fclose($h);
  $list = array_reverse($all['list']);
  if (isset($_GET['json'])) out(200, ['reportes' => $list]);
  header('Content-Type: text/html; charset=utf-8');
  $tipos = array_count_values(array_map(fn($r) => $r['tipo'], $list));
  ?><!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Reportes de fallos · GTA Valde</title>
<style>
body{margin:0;background:#0d1117;color:#e6e6e6;font:15px/1.45 system-ui,sans-serif}
header{padding:18px 16px 8px;max-width:980px;margin:auto}h1{margin:0;font:900 28px Impact,"Arial Black",sans-serif;color:#f5c542;letter-spacing:1px}
header p{margin:6px 0;opacity:.75}.f{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.f button{border:0;border-radius:999px;padding:6px 12px;background:#ffffff1a;color:#fff;font:600 13px system-ui;cursor:pointer}.f button.on{background:#f5c542;color:#1a1306}
main{max-width:980px;margin:auto;padding:8px 16px 40px;display:flex;flex-direction:column;gap:12px}
.r{display:grid;grid-template-columns:260px 1fr;gap:14px;background:#161b22;border-radius:12px;padding:12px}
.r img{width:100%;border-radius:8px;display:block}.r .noimg{aspect-ratio:16/9;border-radius:8px;background:#ffffff0d;display:flex;align-items:center;justify-content:center;opacity:.5;font-size:13px}
.r b.t{color:#f5c542}.r .m{white-space:pre-wrap;margin:6px 0 8px;font-size:16px}.r small{display:block;opacity:.7;font-size:13px}
.r a{color:#7cc4ff}.r .ua{opacity:.45;font-size:11px;word-break:break-all}
@media (max-width:640px){.r{grid-template-columns:1fr}}
</style></head><body><header><h1>🐞 Reportes de fallos</h1>
<p><?= count($list) ?> reportes enviados desde el juego (menú de pausa → Reportar fallo). «Ver en el juego» abre el juego en el sitio del reporte.</p>
<div class="f"><button class="on" data-t="">Todos</button><?php foreach ($tipos as $t => $n): ?><button data-t="<?= h($t) ?>"><?= h($t) ?> (<?= $n ?>)</button><?php endforeach ?></div></header><main>
<?php foreach ($list as $r):
  $ir = './?ir=' . rawurlencode($r['x'] . ',' . $r['z'] . ',' . $r['rumbo']); ?>
<div class="r" data-t="<?= h($r['tipo']) ?>"><div><?php if ($r['img']): ?><a href="reportes/<?= h($r['img']) ?>" target="_blank"><img loading="lazy" src="reportes/<?= h($r['img']) ?>" alt="captura"></a><?php else: ?><div class="noimg">sin captura</div><?php endif ?></div>
<div><b class="t"><?= h($r['tipo']) ?></b> · <?= h(date('d/m/Y H:i', $r['t'])) ?> · <?= h($r['nombre'] ?: 'sin nombre') ?>
<div class="m"><?= h($r['motivo']) ?></div>
<small>📍 <?= h($r['lugar']) ?> · x <?= h($r['x']) ?>, z <?= h($r['z']) ?> · <?= h($r['modo'] === 'coche' ? 'en coche' : ($r['modo'] === 'avion' ? 'en avioneta' : ($r['modo'] === 'heli' ? 'en helicóptero' : 'a pie'))) ?> · <a href="<?= h($ir) ?>" target="_blank">Ver en el juego</a></small>
<small>📱 <?= h($r['origen']) ?> · <?= h($r['dispositivo'] === 'pc' ? 'ordenador' : 'móvil o tablet') ?> · versión <?= h($r['version']) ?> · pantalla <?= h($r['pantalla']) ?> · calidad <?= h($r['calidad']) ?> · <?= h($r['fps']) ?> fps</small>
<small class="ua"><?= h($r['navegador']) ?></small></div></div>
<?php endforeach ?>
<?php if (!$list): ?><p>Todavía no hay reportes.</p><?php endif ?>
</main><script>
for (const b of document.querySelectorAll('.f button')) b.onclick = () => {
  document.querySelectorAll('.f button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.r').forEach(r => r.hidden = b.dataset.t && r.dataset.t !== b.dataset.t);
};
</script></body></html><?php
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['error' => 'método no permitido']);
$in = json_decode(file_get_contents('php://input', false, null, 0, 900000), true);
if (!is_array($in)) out(400, ['error' => 'datos no válidos']);
$motivo = txt($in['motivo'] ?? '', 1000);
$tipo = txt($in['tipo'] ?? '', 40);
if (mb_strlen($motivo) < 4 || $tipo === '') out(400, ['error' => 'faltan datos']);
$num = fn($v, $lim) => round(max(-$lim, min($lim, (float)$v)), 1);
$row = [
  'id' => bin2hex(random_bytes(6)), 't' => time(), 'tipo' => $tipo, 'motivo' => $motivo,
  'nombre' => txt($in['nombre'] ?? '', 20), 'lugar' => txt($in['lugar'] ?? '', 60),
  'x' => $num($in['x'] ?? 0, 100000), 'y' => $num($in['y'] ?? 0, 5000), 'z' => $num($in['z'] ?? 0, 100000), 'rumbo' => round((float)($in['rumbo'] ?? 0), 2),
  'modo' => in_array($in['modo'] ?? '', ['pie', 'coche', 'avion', 'heli'], true) ? $in['modo'] : 'pie',
  'origen' => txt($in['origen'] ?? '', 40), 'dispositivo' => ($in['dispositivo'] ?? '') === 'pc' ? 'pc' : 'móvil',
  'version' => txt($in['version'] ?? '', 12), 'pantalla' => txt($in['pantalla'] ?? '', 20), 'calidad' => txt($in['calidad'] ?? '', 10),
  'fps' => max(0, min(1000, (int)($in['fps'] ?? 0))), 'navegador' => txt($in['navegador'] ?? '', 200), 'img' => '',
];

flock($h, LOCK_EX);
$all = load($h);
$ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . 'valde');
$now = time();
foreach ($all['ips'] as $k => $ts) { $ts = array_values(array_filter($ts, fn($t) => $t > $now - 3600)); if ($ts) $all['ips'][$k] = $ts; else unset($all['ips'][$k]); }
if (count($all['ips'][$ip] ?? []) >= PER_HOUR) { flock($h, LOCK_UN); fclose($h); out(429, ['error' => 'demasiados reportes seguidos; prueba dentro de un rato']); }
// captura: solo JPEG, como mucho 600 KB
$cap = (string)($in['captura'] ?? '');
if (strncmp($cap, 'data:image/jpeg;base64,', 23) === 0) {
  $bin = base64_decode(substr($cap, 23), true);
  if ($bin !== false && strlen($bin) < 600000 && strncmp($bin, "\xFF\xD8\xFF", 3) === 0) {
    if (!is_dir(IMGDIR)) @mkdir(IMGDIR, 0755);
    if (@file_put_contents(IMGDIR . '/' . $row['id'] . '.jpg', $bin) !== false) $row['img'] = $row['id'] . '.jpg';
  }
}
$all['ips'][$ip][] = $now;
$all['list'][] = $row;
while (count($all['list']) > MAX_REPORTS) { $old = array_shift($all['list']); if ($old['img']) @unlink(IMGDIR . '/' . $old['img']); }
ftruncate($h, 0); rewind($h);
fwrite($h, GUARD . json_encode($all, JSON_UNESCAPED_UNICODE));
fflush($h); flock($h, LOCK_UN); fclose($h);
out(200, ['ok' => true, 'id' => $row['id']]);

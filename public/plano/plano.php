<?php
// (3.1.18) El plano en la web de Darío, sin cuenta de Claude. Guarda lo que se dibuja (las mismas colecciones que
// tenía la base de datos del artefacto) en plano_data.php, junto a este archivo; el despliegue FTP no lo toca.
//  · Darío entra con la contraseña del panel de administración (admin_config.php, carpeta de arriba): puede todo.
//  · Cada navegador tiene su id y su clave (localStorage). Quien pide una zona deja su nombre; cuando Darío le da la
//    zona, puede dibujar solo dentro de ella (se comprueba aquí, no solo en la página).
//  · «Generar el juego» lanza la acción plano.yml de GitHub con el token guardado en plano_config.php.
// GET  ?op=all&rev=N          -> {rev, me, cols?}  (cols solo si cambió algo desde rev)
// GET  ?op=export             -> lo que necesita build_plano.py (sin datos de personas)
// POST {op: set|del, col, id, doc?} · {op: login, p} · {op: logout} · {op: generar} · {op: gh, token, ref?} · {op: link, id}
define('GUARD', "<?php http_response_code(404); exit; ?>\n");
const DATA = __DIR__ . '/plano_data.php', CONF = __DIR__ . '/plano_config.php', SEED = __DIR__ . '/plano_seed.json';
const ADMIN_CONF = __DIR__ . '/../admin_config.php';
const MAPA = ['trazos', 'quitar', 'forma', 'estilo', 'quitar_tapia', 'ajuste'];
const NO_COLAB = ['venta', 'molino', 'sitio'];
const GENTE = ['delegados', 'solicitudes', 'avisos'];
const DOC_MAX = 200000, TOTAL_MAX = 30000000, FAILS = 5, LOCK = 900;
const REPO = 'Darius1980/GTA-Valde';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
function out($code, $d) { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
function jread($f) { if (!file_exists($f)) return null; $raw = (string)file_get_contents($f); if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD)); $d = json_decode($raw, true); return is_array($d) ? $d : null; }
function jwrite($f, $d) { $s = GUARD . json_encode($d, JSON_UNESCAPED_UNICODE); $t = $f . '.tmp'; if (file_put_contents($t, $s) !== strlen($s) || !rename($t, $f)) { @unlink($t); return false; } @chmod($f, 0600); return true; }
function txt($s, $n) { return mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]/u', '', (string)$s)), 0, $n); }

// --- sesión: la misma que el panel de administración (cookie valdeadmin en la carpeta del juego) ---
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_name('valdeadmin');
session_set_cookie_params(['lifetime' => 0, 'path' => rtrim(dirname(dirname($_SERVER['SCRIPT_NAME'])), '/\\') . '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();
$owner = !empty($_SESSION['ok']);
session_write_close();

// --- datos: se abren con cerrojo; la primera vez se copian de plano_seed.json (lo que había en el artefacto) ---
$h = fopen(DATA, 'c+'); if (!$h) out(500, ['error' => 'no se puede abrir el archivo de datos (permisos de la carpeta)']);
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
flock($h, $post ? LOCK_EX : LOCK_SH);
rewind($h); $raw = stream_get_contents($h); if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
$D = json_decode($raw, true);
if (!is_array($D)) {
  $D = ['rev' => 1, 'cols' => [], 'users' => []];
  $seed = file_exists(SEED) ? json_decode((string)file_get_contents(SEED), true) : null;
  if (is_array($seed)) foreach ($seed as $c => $docs) if (in_array($c, array_merge(MAPA, GENTE), true) && is_array($docs)) $D['cols'][$c] = $docs;
  if (!$post) { flock($h, LOCK_UN); flock($h, LOCK_EX); }
  save($h, $D, false);
}
$D += ['rev' => 1, 'cols' => [], 'users' => []];
function save($h, $D, $backup = true) {
  $s = GUARD . json_encode($D, JSON_UNESCAPED_UNICODE);
  if (strlen($s) > TOTAL_MAX) out(413, ['error' => 'el plano está lleno']);
  if ($backup) { $b = DATA . '.bak' . date('w') . '.php'; if (!file_exists($b) || filemtime($b) < time() - 86400) @copy(DATA, $b); }
  ftruncate($h, 0); rewind($h); fwrite($h, $s); fflush($h); @chmod(DATA, 0600);
}
function done($h) { flock($h, LOCK_UN); fclose($h); }

// --- quién llama: id + clave de su navegador ---
$id = preg_replace('/[^a-z0-9]/', '', (string)($_SERVER['HTTP_X_PLANO_ID'] ?? ''));
$key = (string)($_SERVER['HTTP_X_PLANO_KEY'] ?? '');
if (strlen($id) < 12 || strlen($id) > 40 || strlen($key) < 16 || strlen($key) > 80) $id = '';
$known = $id !== '' && isset($D['users'][$id]);
if ($known && !hash_equals((string)$D['users'][$id]['key'], $key)) $id = ''; // clave que no es la suya: anónimo
$zona = ($id !== '' && isset($D['cols']['delegados'][$id])) ? pairs($D['cols']['delegados'][$id]['xy'] ?? []) : null;
$role = $owner ? 'owner' : ($zona ? 'colab' : 'visit');
function pairs($xy) { $p = []; for ($i = 0; $i + 1 < count($xy); $i += 2) $p[] = [(float)$xy[$i], (float)$xy[$i + 1]]; return $p; }
function inside($x, $z, $p) { $c = false; $n = count($p); for ($i = 0, $j = $n - 1; $i < $n; $j = $i++) if ((($p[$i][1] > $z) !== ($p[$j][1] > $z)) && $x < ($p[$j][0] - $p[$i][0]) * ($z - $p[$i][1]) / (($p[$j][1] - $p[$i][1]) ?: 1e-9) + $p[$i][0]) $c = !$c; return $c; }
// los puntos de un documento del mapa (para ver si caen dentro de la zona del colaborador)
function pts($col, $d) {
  if (!is_array($d)) return [];
  if (isset($d['xy']) && is_array($d['xy'])) return pairs($d['xy']);
  if ($col === 'quitar_tapia') return [[(float)($d['x0'] ?? 1e9), (float)($d['z0'] ?? 1e9)], [(float)($d['x1'] ?? 1e9), (float)($d['z1'] ?? 1e9)]];
  if (isset($d['cx'], $d['cz'])) return [[(float)$d['cx'], (float)$d['cz']]];
  return [];
}
function inZona($col, $d, $zona) { $p = pts($col, $d); if (!$p) return false; foreach ($p as $q) if (!inside($q[0], $q[1], $zona)) return false; return true; }
function me($role, $id, $D) { return ['role' => $role, 'id' => $id ?: null, 'name' => $id ? ($D['users'][$id]['name'] ?? '') : '', 'gh' => $role === 'owner' ? !empty(jread(CONF)['token']) : null]; }
function view($D, $role, $id) { // lo que puede leer cada uno
  $c = []; foreach (MAPA as $k) $c[$k] = (object)($D['cols'][$k] ?? []);
  $c['delegados'] = (object)($D['cols']['delegados'] ?? []);
  foreach (['solicitudes', 'avisos'] as $k) { $all = $D['cols'][$k] ?? []; $c[$k] = (object)($role === 'owner' ? $all : ($id && isset($all[$id]) ? [$id => $all[$id]] : [])); }
  $names = []; foreach ($D['users'] as $u => $v) if (!empty($v['name'])) $names[$u] = $v['name'];
  return ['cols' => $c, 'names' => (object)$names];
}

if (!$post) {
  $op = $_GET['op'] ?? 'all';
  if ($op === 'export') { // para la acción de GitHub: solo el mapa
    $c = []; foreach (MAPA as $k) $c[$k] = (object)($D['cols'][$k] ?? []); done($h); out(200, ['rev' => $D['rev'], 'cols' => $c]);
  }
  $r = ['rev' => $D['rev'], 'me' => me($role, $id, $D)];
  if ((int)($_GET['rev'] ?? 0) !== $D['rev']) $r += view($D, $role, $id);
  done($h); out(200, $r);
}

$in = json_decode(file_get_contents('php://input'), true); if (!is_array($in)) { done($h); out(400, ['error' => 'petición vacía']); }
$op = (string)($in['op'] ?? '');
// la página manda su id y clave; un navegador nuevo se apunta solo (con su clave, que ya no se puede cambiar)
if ($id !== '' && !$known) $D['users'][$id] = ['key' => $key, 'name' => '', 't' => time()];

if ($op === 'login') {
  done($h); $c = jread(ADMIN_CONF);
  if (!$c) out(400, ['error' => 'Primero crea la contraseña en el panel de administración (admin.php)']);
  if (($c['lock'] ?? 0) > time()) out(429, ['error' => 'Demasiados intentos. Espera 15 minutos.']);
  if (!password_verify((string)($in['p'] ?? ''), $c['hash'])) {
    $c['fails'] = ($c['fails'] ?? 0) + 1; if ($c['fails'] >= FAILS) { $c['fails'] = 0; $c['lock'] = time() + LOCK; }
    jwrite(ADMIN_CONF, $c); sleep(1); out(403, ['error' => 'Contraseña incorrecta']);
  }
  $c['fails'] = 0; jwrite(ADMIN_CONF, $c);
  session_start(); session_regenerate_id(true); $_SESSION['ok'] = 1; if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16)); session_write_close();
  out(200, ['ok' => true]);
}
if ($op === 'logout') { done($h); session_start(); unset($_SESSION['ok']); session_write_close(); out(200, ['ok' => true]); }

if ($op === 'set' || $op === 'del') {
  $col = (string)($in['col'] ?? ''); $did = (string)($in['id'] ?? '');
  if (!preg_match('/^[A-Za-z0-9_\-.~:@+]{1,120}$/', $did)) { done($h); out(400, ['error' => 'id no válido']); }
  $doc = $in['doc'] ?? null; $old = $D['cols'][$col][$did] ?? null;
  if ($op === 'set' && (!is_array($doc) || strlen(json_encode($doc)) > DOC_MAX)) { done($h); out(400, ['error' => 'documento no válido']); }
  $ok = false;
  if (in_array($col, MAPA, true)) {
    if ($role === 'owner') $ok = true;
    elseif ($role === 'colab' && $col !== 'ajuste') $ok = ($old === null || inZona($col, $old, $zona)) && ($op === 'del' || inZona($col, $doc, $zona));
    // (3.1.19, Darío) los colaboradores proponen negocios, pero no ponen casas en venta ni molinos ni mueven edificios del juego
    if ($ok && $role === 'colab' && $col === 'trazos' && (in_array($old['kind'] ?? '', NO_COLAB, true) || ($op === 'set' && in_array($doc['kind'] ?? '', NO_COLAB, true)))) { done($h); out(403, ['error' => 'Eso solo lo puede poner Darío']); }
    if (!$ok) { done($h); out(403, ['error' => $role === 'colab' ? 'Eso queda fuera de tu zona' : 'Para cambiar el plano, pide una zona a Darío']); }
  } elseif ($col === 'delegados') {
    if ($role !== 'owner') { done($h); out(403, ['error' => 'Solo Darío da zonas']); }
  } elseif ($col === 'solicitudes' || $col === 'avisos') {
    if (!($role === 'owner' || ($id !== '' && $did === $id))) { done($h); out(403, ['error' => 'no permitido']); }
    if ($op === 'set' && $col === 'solicitudes') {
      $nm = txt($doc['nombre'] ?? '', 40); if ($nm === '' && $role !== 'owner') { done($h); out(400, ['error' => 'Escribe tu nombre']); }
      if ($nm !== '' && $id !== '' && $did === $id) $D['users'][$id]['name'] = $nm;
      $doc = ['pueblo' => txt($doc['pueblo'] ?? '', 60), 'txt' => txt($doc['txt'] ?? '', 200), 'nombre' => $nm, 'at' => (int)($doc['at'] ?? time() * 1000)];
    }
    if ($op === 'set' && $col === 'avisos') $doc = ['at' => (int)($doc['at'] ?? time() * 1000)];
  } else { done($h); out(400, ['error' => 'colección desconocida']); }
  if ($op === 'set') $D['cols'][$col][$did] = $doc; else unset($D['cols'][$col][$did]);
  $D['rev']++; save($h, $D); done($h); out(200, ['ok' => true, 'rev' => $D['rev']]);
}

if ($op === 'link') { // enlace personal de un colaborador (para abrir el plano en otro móvil u ordenador)
  if ($role !== 'owner') { done($h); out(403, ['error' => 'no permitido']); }
  $u = (string)($in['id'] ?? ''); $k = $D['users'][$u]['key'] ?? null; done($h);
  if (!$k) out(404, ['error' => 'no existe']);
  out(200, ['k' => $u . '.' . $k]);
}
// si alguien se ha apuntado (id nuevo), se guarda
if ($id !== '' && !$known) { $D['rev']++; save($h, $D); }
done($h);

if ($op === 'gh') { // Darío guarda el token de GitHub (solo puede lanzar la acción del plano)
  if ($role !== 'owner') out(403, ['error' => 'no permitido']);
  $c = jread(CONF) ?: []; $t = trim((string)($in['token'] ?? ''));
  if ($t !== '') $c['token'] = $t; if (!empty($in['ref'])) $c['ref'] = txt($in['ref'], 120);
  if (!jwrite(CONF, $c)) out(500, ['error' => 'no se ha podido guardar (permisos de la carpeta)']);
  out(200, ['ok' => true]);
}
if ($op === 'generar' || $op === 'estado') {
  if ($role !== 'owner') out(403, ['error' => 'Solo Darío puede generar el juego']);
  $c = jread(CONF) ?: []; if (empty($c['token'])) out(400, ['error' => 'Falta el token de GitHub', 'falta' => 'gh']);
  $api = function ($method, $path, $body = null) use ($c) {
    $ch = curl_init('https://api.github.com/repos/' . REPO . $path);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_TIMEOUT => 20,
      CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $c['token'], 'Accept: application/vnd.github+json', 'User-Agent: plano-valde', 'X-GitHub-Api-Version: 2022-11-28', 'Content-Type: application/json']]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    $r = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch); return [$code, json_decode((string)$r, true)];
  };
  if ($op === 'estado') {
    [$code, $r] = $api('GET', '/actions/workflows/plano.yml/runs?per_page=1');
    $run = $r['workflow_runs'][0] ?? null; if (!$run) out(200, ['estado' => null]);
    out(200, ['estado' => $run['status'], 'resultado' => $run['conclusion'], 'desde' => $run['created_at'], 'url' => $run['html_url']]);
  }
  $last = $c['last'] ?? 0; if ($last > time() - 60) out(429, ['error' => 'Espera un minuto antes de volver a generar']);
  [$code, $r] = $api('POST', '/actions/workflows/plano.yml/dispatches', ['ref' => $c['ref'] ?? 'claude/project-thread-mumlp1']);
  if ($code !== 204) out(502, ['error' => 'GitHub no ha aceptado la petición (' . $code . (($r['message'] ?? '') !== '' ? ': ' . $r['message'] : '') . ')']);
  $c['last'] = time(); jwrite(CONF, $c);
  out(200, ['ok' => true]);
}
out(400, ['error' => 'operación desconocida']);

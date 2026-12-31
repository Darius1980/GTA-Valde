<?php
// Panel de administración de GTA Valde: ver, corregir, juntar y borrar jugadores del ranking.
// La contraseña se crea la primera vez que se abre esta página y se guarda cifrada en admin_config.php
// (no se puede leer desde la web y la subida automática por FTP nunca lo toca). Para cambiarla: desde el panel,
// o borrando admin_config.php en el administrador de archivos del hosting y volviendo a abrir esta página.
// Antes de cada cambio se guarda una copia (ranking_data.bak-admin.php) para poder deshacerlo.
define('VALDE_ADMIN', 1);
date_default_timezone_set('Europe/Madrid'); // (3.3.39, Darío) las horas del panel, las de aquí (el servidor va en UTC)
require __DIR__ . '/ranking.php'; // funciones y archivos del ranking (read_all, write_all, merge, norm...)
require __DIR__ . '/chat.php';
require __DIR__ . '/actividad.php'; // (3.2.58) registro de lo que hacen los jugadores (act_load) // (1.94) funciones del chat (chat_load, chat_save, chat_prune)
require __DIR__ . '/colabora.php'; // (2.9) correos de quien quiere colaborar en el plano (colab_load, colab_save)

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex');

const CONF = __DIR__ . '/admin_config.php';
const UNDO = __DIR__ . '/ranking_data.bak-admin.php';
const PRES = __DIR__ . '/presencia_data.php';
const RFILE = __DIR__ . '/reportes_data.php', RIMG = __DIR__ . '/reportes';
const CFILE = __DIR__ . '/cierres_data.php'; // (3.2.26) cierres inesperados del juego
const ADMIN_FAILS = 5, ADMIN_LOCK = 900;

function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function conf_read() { if (!file_exists(CONF)) return null; $d = json_decode(substr((string)file_get_contents(CONF), strlen(GUARD)), true); return is_array($d) ? $d : null; }
function conf_write($c) { $d = GUARD . json_encode($c); $t = CONF . '.tmp'; if (file_put_contents($t, $d) !== strlen($d) || !rename($t, CONF)) { @unlink($t); return false; } @chmod(CONF, 0600); return true; }
function go($q = '') { header('Location: admin.php' . ($q !== '' ? '?' . $q : '')); exit; }
function flash($m) { $_SESSION['flash'] = $m; }

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
session_name('valdeadmin');
session_set_cookie_params(['lifetime' => 0, 'path' => rtrim(dirname($_SERVER['SCRIPT_NAME']), '/\\') . '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$csrf = $_SESSION['csrf'];
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && !hash_equals($csrf, (string)($_POST['csrf'] ?? ''))) { http_response_code(400); exit('Formulario caducado. Vuelve a abrir el panel.'); }
$conf = conf_read();

// ---------- página (cabecera y pie comunes) ----------
function page_top($title) {
  echo '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
    . '<title>' . h($title) . '</title><style>
:root{--bg:#0d1117;--card:#161b22;--line:#30363d;--tx:#e6edf3;--mut:#8b949e;--acc:#f5c542;--ok:#47d16c;--bad:#ff6b5b;--dup:#3b2f12}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.4 system-ui,sans-serif;padding:16px}
a{color:var(--acc)}h1{font:900 24px Impact,"Arial Black",sans-serif;color:var(--acc);letter-spacing:1px;margin:0 0 4px}
h2{font-size:17px;margin:22px 0 8px}.mut{color:var(--mut);font-size:13px}.wrap{max-width:1100px;margin:0 auto}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin:12px 0}
input,select,button{font:inherit;color:var(--tx);background:#0d1117;border:1px solid var(--line);border-radius:8px;padding:8px 10px}
input[type=checkbox]{width:18px;height:18px;padding:0}button{cursor:pointer;background:#21262d;font-weight:700}
button.ok{background:var(--ok);color:#08220f;border:0}button.bad{background:var(--bad);color:#2a0703;border:0}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mut)}
.tbl{width:100%;overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:720px}
th,td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}th{color:var(--mut);font-size:12px;font-weight:600}
td.n{text-align:right;font-variant-numeric:tabular-nums}tr.dup td{background:var(--dup)}tr:hover td{background:#1c2129}
.tag{display:inline-block;font-size:11px;border-radius:6px;padding:1px 6px;margin-left:4px;background:#30363d}.tag.d{background:#7a5a10;color:#fff}
.flash{background:#12361d;border:1px solid #2ea043;border-radius:10px;padding:10px 12px;margin:10px 0}.err{background:#3d1410;border-color:#ff6b5b}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}
.login{max-width:360px;margin:12vh auto}.login form{display:flex;flex-direction:column;gap:10px}
</style></head><body><div class="wrap">';
}
function page_end() { echo '</div></body></html>'; exit; }
function hidden($csrf) { return '<input type="hidden" name="csrf" value="' . h($csrf) . '">'; }

// ---------- primera vez: crear la contraseña ----------
if (!$conf) {
  $err = '';
  if ($post && ($_POST['a'] ?? '') === 'setup') {
    $p1 = (string)($_POST['p1'] ?? ''); $p2 = (string)($_POST['p2'] ?? '');
    if (mb_strlen($p1) < 8) $err = 'La contraseña tiene que tener al menos 8 caracteres.';
    elseif ($p1 !== $p2) $err = 'Las dos contraseñas no coinciden.';
    elseif (!conf_write(['hash' => password_hash($p1, PASSWORD_DEFAULT), 'fails' => 0, 'lock' => 0])) $err = 'No se ha podido guardar (permisos de la carpeta).';
    else { session_regenerate_id(true); $_SESSION['ok'] = 1; flash('Contraseña creada. Ya estás dentro.'); go(); }
  }
  page_top('GTA Valde · Crear contraseña');
  echo '<div class="login card"><h1>GTA VALDE</h1><p><b>Panel de administración</b><br><span class="mut">Es la primera vez que se abre. Elige la contraseña del panel (mínimo 8 caracteres). Solo se puede hacer una vez: después, para cambiarla, entra y usa «Cambiar contraseña».</span></p>'
    . ($err ? '<div class="flash err">' . h($err) . '</div>' : '')
    . '<form method="post">' . hidden($csrf) . '<input type="hidden" name="a" value="setup"><input type="password" name="p1" placeholder="Contraseña nueva" autocomplete="new-password" required minlength="8"><input type="password" name="p2" placeholder="Repite la contraseña" autocomplete="new-password" required minlength="8"><button class="ok">Crear contraseña</button></form></div>';
  page_end();
}

// ---------- entrar / salir ----------
if ($post && ($_POST['a'] ?? '') === 'login') {
  $err = '';
  if (($conf['lock'] ?? 0) > time()) $err = 'Demasiados intentos. Espera 15 minutos.';
  elseif (password_verify((string)($_POST['p'] ?? ''), $conf['hash'])) {
    $conf['fails'] = 0; conf_write($conf); session_regenerate_id(true); $_SESSION['ok'] = 1; go();
  } else {
    $conf['fails'] = ($conf['fails'] ?? 0) + 1;
    if ($conf['fails'] >= ADMIN_FAILS) { $conf['fails'] = 0; $conf['lock'] = time() + ADMIN_LOCK; }
    conf_write($conf); sleep(1); $err = 'Contraseña incorrecta.';
  }
  $_SESSION['lerr'] = $err; go();
}
if (empty($_SESSION['ok'])) {
  page_top('GTA Valde · Administración');
  $err = $_SESSION['lerr'] ?? ''; unset($_SESSION['lerr']);
  echo '<div class="login card"><h1>GTA VALDE</h1><p><b>Panel de administración</b></p>' . ($err ? '<div class="flash err">' . h($err) . '</div>' : '')
    . '<form method="post">' . hidden($csrf) . '<input type="hidden" name="a" value="login"><input type="password" name="p" placeholder="Contraseña" autocomplete="current-password" required autofocus><button class="ok">Entrar</button></form></div>';
  page_end();
}

// ---------- cambios (ya dentro) ----------
function lock_rank() { $lk = fopen(LOCK, 'c'); if (!$lk || !flock($lk, LOCK_EX)) { flash('El ranking está ocupado, prueba otra vez.'); go(); } return $lk; }
function snapshot() { if (file_exists(FILE)) @copy(FILE, UNDO); }
function del_save($id) { @unlink(save_file($id)); }
// lista de «últimos jugadores» de presencia_data.php (nombre en minúsculas => [nombre, hora])
function pres_edit($fn) {
  if (!file_exists(PRES)) return null;
  $hd = fopen(PRES, 'c+'); if (!$hd) return null; flock($hd, LOCK_EX); rewind($hd);
  $raw = stream_get_contents($hd); if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $all = json_decode($raw, true); if (!is_array($all)) $all = [];
  $seen = is_array($all['_l'] ?? null) ? $all['_l'] : [];
  $new = $fn($seen);
  if (is_array($new)) { $all['_l'] = $new; ftruncate($hd, 0); rewind($hd); fwrite($hd, GUARD . json_encode($all, JSON_UNESCAPED_UNICODE)); fflush($hd); }
  flock($hd, LOCK_UN); fclose($hd); return $seen;
}
function rep_load($hd) {
  rewind($hd); $raw = stream_get_contents($hd);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true); return is_array($d) ? $d + ['list' => [], 'ips' => []] : ['list' => [], 'ips' => []];
}
$clean_id = fn($v) => preg_replace('/[^a-z0-9]/', '', strtolower((string)$v));

if ($post) {
  $a = (string)($_POST['a'] ?? '');
  if ($a === 'logout') { $_SESSION = []; session_destroy(); go(); }
  if ($a === 'pass') {
    $p1 = (string)($_POST['p1'] ?? '');
    if (!password_verify((string)($_POST['p0'] ?? ''), $conf['hash'])) flash('La contraseña actual no es correcta.');
    elseif (mb_strlen($p1) < 8 || $p1 !== (string)($_POST['p2'] ?? '')) flash('La nueva tiene que tener 8 caracteres o más y repetirse igual.');
    else { $conf['hash'] = password_hash($p1, PASSWORD_DEFAULT); conf_write($conf); flash('Contraseña cambiada.'); }
    go();
  }
  if ($a === 'undo') {
    if (!file_exists(UNDO)) { flash('No hay ningún cambio que deshacer.'); go(); }
    $lk = lock_rank(); $tmp = FILE . '.undo';
    if (file_exists(FILE)) @copy(FILE, $tmp);
    if (@copy(UNDO, FILE)) { if (file_exists($tmp)) @rename($tmp, UNDO); flash('Último cambio deshecho (si vuelves a pulsar, se rehace).'); }
    else flash('No se ha podido deshacer.');
    flock($lk, LOCK_UN); go();
  }
  if ($a === 'forget') { // quitar nombres de la lista de «últimos jugadores» del menú de pausa
    $names = array_map('strval', (array)($_POST['seen'] ?? []));
    pres_edit(function ($seen) use ($names) { foreach ($names as $k) unset($seen[$k]); return $seen; });
    flash(count($names) . ' nombre(s) quitados de «Últimos jugadores».'); go('#ultimos');
  }
  if ($a === 'delrep') { // borrar reportes de fallos (y sus capturas)
    $ids = array_flip(array_map($clean_id, (array)($_POST['rids'] ?? [])));
    if (!$ids) { flash('No has marcado ningún reporte.'); go('rep=1'); }
    $hd = @fopen(RFILE, 'c+'); if (!$hd || !flock($hd, LOCK_EX)) { flash('No se han podido abrir los reportes.'); go('rep=1'); }
    $d = rep_load($hd); $n = 0;
    $d['list'] = array_values(array_filter($d['list'], function ($r) use ($ids, &$n) {
      if (!isset($ids[$r['id'] ?? ''])) return true;
      if (!empty($r['img']) && preg_match('/^[a-z0-9]+\.jpg$/', $r['img'])) @unlink(RIMG . '/' . $r['img']);
      $n++; return false; }));
    ftruncate($hd, 0); rewind($hd); fwrite($hd, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE)); fflush($hd); flock($hd, LOCK_UN); fclose($hd);
    flash($n . ' reporte(s) borrado(s).'); go('rep=1');
  }
  if ($a === 'delcie') { // (3.2.26) vaciar la lista de cierres inesperados
    $hd = @fopen(CFILE, 'c+'); if ($hd && flock($hd, LOCK_EX)) { $d = rep_load($hd); $d['list'] = []; ftruncate($hd, 0); rewind($hd); fwrite($hd, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE)); fflush($hd); flock($hd, LOCK_UN); fclose($hd); flash('Lista de cierres vaciada.'); }
    go('cie=1');
  }
  if ($a === 'delcolab') { // (2.9) borrar un correo de la lista de colaboradores
    $em = (string)($_POST['email'] ?? ''); $hd = @fopen(COLAB_FILE, 'c+');
    if ($hd && flock($hd, LOCK_EX)) { $d = colab_load($hd); $d['list'] = array_values(array_filter($d['list'], fn($r) => $r['email'] !== $em)); colab_save($hd, $d); flock($hd, LOCK_UN); fclose($hd); flash('Correo borrado de la lista.'); }
    go('colab=1');
  }
  if ($a === 'delchat' || $a === 'mute' || $a === 'unmute') { // (1.94) chat: borrar mensajes, silenciar o quitar el silencio a un jugador
    $hd = @fopen(CHAT_FILE, 'c+'); if (!$hd || !flock($hd, LOCK_EX)) { flash('No se ha podido abrir el chat.'); go('chat=1'); }
    $d = chat_load($hd); chat_prune($d, time());
    if ($a === 'delchat') {
      $ids = array_flip(array_map('intval', (array)($_POST['mids'] ?? [])));
      $pid = $clean_id($_POST['pid'] ?? ''); // «borrar todos los de este jugador»
      $n0 = count($d['m']);
      $d['m'] = array_values(array_filter($d['m'], fn($m) => !isset($ids[(int)$m['i']]) && ($pid === '' || ($m['p'] ?? '') !== $pid)));
      $n = $n0 - count($d['m']); if ($n) $d['dv']++;
      flash($n ? $n . ' mensaje(s) borrado(s): desaparecen también del chat de los que están jugando.' : 'No has marcado ningún mensaje.');
    } else {
      $pid = $clean_id($_POST['pid'] ?? ''); $nm = mb_substr((string)($_POST['n'] ?? ''), 0, 20);
      if ($pid === '') { flock($hd, LOCK_UN); fclose($hd); go('chat=1'); }
      if ($a === 'unmute') { unset($d['mute'][$pid]); flash("«{$nm}» ya puede escribir en el chat."); }
      else { $hrs = max(1, min(24 * 30, (int)($_POST['hrs'] ?? 1))); $d['mute'][$pid] = ['u' => time() + $hrs * 3600, 'n' => $nm]; flash("«{$nm}» silenciado " . ($hrs >= 48 ? round($hrs / 24) . ' días' : $hrs . ' h') . ': no podrá escribir en el chat.'); }
    }
    chat_save($hd, $d); flock($hd, LOCK_UN); fclose($hd); go('chat=1');
  }
  $lk = lock_rank(); $all = read_all();
  if ($a === 'delete') {
    $ids = array_values(array_filter(array_map($clean_id, (array)($_POST['ids'] ?? [])), fn($i) => isset($all[$i])));
    if (!$ids) { flash('No has marcado a nadie.'); go(); }
    snapshot(); $names = [];
    foreach ($ids as $i) { $names[] = $all[$i]['name'] ?? $i; unset($all[$i]); del_save($i); }
    write_all($all); flash('Borrado: ' . implode(', ', $names) . '. Si te has equivocado, pulsa «Deshacer último cambio».'); go();
  }
  $id = $clean_id($_POST['id'] ?? '');
  if (!isset($all[$id])) { flash('Ese jugador ya no existe.'); go(); }
  $p = $all[$id];
  if ($a === 'save') {
    $name = clean_name($_POST['name'] ?? ''); if ($name === '') { flash('El nombre no puede quedar vacío.'); go('edit=' . $id); }
    $nn = norm($name);
    if (!empty($p['pin']) || !empty($_POST['newpin'])) { $o = account_named($all, $nn, $id); if ($o !== null) { flash("«{$name}» ya es el nombre de otra cuenta con PIN ({$all[$o]['name']}). Júntalas o cambia uno de los dos."); go('edit=' . $id); } }
    snapshot();
    $num = fn($k, $max) => max(0, min($max, (int)($_POST[$k] ?? 0)));
    $p['name'] = $name; $p['earned'] = $num('earned', 100000000); $p['races'] = $num('races', 1000000);
    $p['wins'] = min($num('wins', 1000000), $p['races']); $p['podiums'] = $num('podiums', 1000000);
    $best = (array)($p['best'] ?? []);
    foreach ((array)($_POST['delbest'] ?? []) as $c) unset($best[(string)$c]);
    foreach ((array)($_POST['best'] ?? []) as $c => $t) if (isset($best[$c]) && (float)$t > 5) $best[$c] = round((float)$t, 1);
    $p['best'] = $best;
    $np = trim((string)($_POST['newpin'] ?? ''));
    if (!empty($_POST['nopin'])) { unset($p['pin'], $p['nn'], $p['fails'], $p['lock']); del_save($id); }
    elseif ($np !== '') { if (!preg_match('/^\d{4,8}$/', $np)) { flash('El PIN tiene que tener de 4 a 8 cifras.'); go('edit=' . $id); } $p['pin'] = password_hash($np, PASSWORD_DEFAULT); unset($p['fails'], $p['lock']); }
    if (!empty($p['pin'])) $p['nn'] = $nn;
    if (!empty($_POST['unlock'])) unset($p['fails'], $p['lock']);
    $all[$id] = $p; write_all($all); flash("Guardado: {$name}."); go('edit=' . $id);
  }
  if ($a === 'merge') { // juntar este jugador con otro: se queda el otro (con los mejores datos de los dos) y este se borra
    $to = $clean_id($_POST['to'] ?? '');
    if ($to === $id || !isset($all[$to])) { flash('Elige con quién juntarlo.'); go('edit=' . $id); }
    snapshot();
    $q = merge($all[$to], $p);
    $q['ks'] = array_slice(array_values(array_unique(array_merge(keys_of($all[$to]), keys_of($p)))), -MAX_KEYS); unset($q['k']); // los dispositivos de los dos siguen entrando
    if (empty($q['pin']) && !empty($p['pin'])) { $q['pin'] = $p['pin']; $q['nn'] = norm($q['name']); }
    if (!file_exists(save_file($to)) && file_exists(save_file($id))) @rename(save_file($id), save_file($to)); else del_save($id);
    $q['t'] = max((int)($q['t'] ?? 0), (int)($p['t'] ?? 0));
    unset($all[$id]); $all[$to] = $q; write_all($all);
    flash("«{$p['name']}» se ha juntado con «{$q['name']}»."); go('edit=' . $to);
  }
  go();
}

// ---------- pantallas ----------
$all = read_all();
$flash = $_SESSION['flash'] ?? ''; unset($_SESSION['flash']);
$fmtE = fn($n) => number_format((float)$n, 0, ',', '.') . ' €';
$ago = function ($t) { if (!$t) return '—'; $s = time() - $t; if ($s < 3600) return 'hace ' . max(1, round($s / 60)) . ' min'; if ($s < 86400) return 'hace ' . round($s / 3600) . ' h'; return date('d/m/Y', $t); };
$top = function ($title) use ($csrf, $flash) {
  page_top('GTA Valde · ' . $title);
  echo '<div class="top"><div><h1>GTA VALDE</h1><div class="mut">Panel de administración</div></div><div class="row">'
    . '<a href="admin.php">Jugadores</a><a href="admin.php?rep=1">Reportes de fallos</a><a href="admin.php?cie=1">💥 Cierres</a><a href="admin.php?chat=1">💬 Chat</a><a href="admin.php?act=1">📣 Actividad</a><a href="admin.php?colab=1">🤝 Colaboradores</a>'
    . '<form method="post">' . hidden($csrf) . '<input type="hidden" name="a" value="undo"><button title="Vuelve a como estaba antes del último cambio">↶ Deshacer último cambio</button></form>'
    . '<form method="post">' . hidden($csrf) . '<input type="hidden" name="a" value="logout"><button>Salir</button></form></div></div>';
  if ($flash) echo '<div class="flash">' . h($flash) . '</div>';
};

// editar un jugador
$eid = $clean_id($_GET['edit'] ?? '');
if ($eid !== '' && isset($all[$eid])) {
  $p = $all[$eid]; $top('Editar ' . ($p['name'] ?? ''));
  $hasSave = file_exists(save_file($eid));
  echo '<p><a href="admin.php">← Volver a la lista</a></p><div class="card"><h2 style="margin-top:0">' . h($p['name'] ?? '(sin nombre)') . (!empty($p['pin']) ? ' <span class="tag">🔒 cuenta con PIN</span>' : ' <span class="tag">sin PIN</span>') . '</h2>'
    . '<div class="mut">Id ' . h($eid) . ' · última vez ' . h($ago($p['t'] ?? 0)) . ' · ' . count(keys_of($p)) . ' dispositivo(s)' . ($hasSave ? ' · tiene partida guardada' : '') . (($p['lock'] ?? 0) > time() ? ' · <b>bloqueada por intentos de PIN</b>' : '') . '</div>'
    . '<form method="post" style="margin-top:12px">' . hidden($csrf) . '<input type="hidden" name="a" value="save"><input type="hidden" name="id" value="' . h($eid) . '"><div class="grid">'
    . '<label>Nombre<input name="name" maxlength="20" value="' . h($p['name'] ?? '') . '" required></label>'
    . '<label>Dinero ganado (€)<input name="earned" type="number" min="0" value="' . (int)($p['earned'] ?? 0) . '"></label>'
    . '<label>Carreras<input name="races" type="number" min="0" value="' . (int)($p['races'] ?? 0) . '"></label>'
    . '<label>Ganadas<input name="wins" type="number" min="0" value="' . (int)($p['wins'] ?? 0) . '"></label>'
    . '<label>Podios<input name="podiums" type="number" min="0" value="' . (int)($p['podiums'] ?? 0) . '"></label></div>';
  $best = (array)($p['best'] ?? []);
  if ($best) {
    ksort($best);
    echo '<h2>Récords (segundos)</h2><div class="tbl"><table style="min-width:0"><tr><th>Circuito</th><th>Tiempo</th><th>Borrar</th></tr>';
    foreach ($best as $c => $t) echo '<tr><td>' . h($c) . '</td><td><input name="best[' . h($c) . ']" type="number" step="0.1" min="5" value="' . h($t) . '" style="width:110px"></td><td><input type="checkbox" name="delbest[]" value="' . h($c) . '"></td></tr>';
    echo '</table></div>';
  }
  echo '<h2>Cuenta</h2><div class="row">'
    . '<label class="row">' . (!empty($p['pin']) ? 'Poner PIN nuevo' : 'Darle PIN (crea la cuenta)') . ' <input name="newpin" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" placeholder="4 a 8 cifras" style="width:130px"></label>'
    . (!empty($p['pin']) ? '<label class="row"><input type="checkbox" name="nopin" value="1"> Quitar el PIN (deja de ser cuenta y se borra su partida del servidor)</label>' : '')
    . ((($p['lock'] ?? 0) > time()) ? '<label class="row"><input type="checkbox" name="unlock" value="1"> Desbloquear</label>' : '')
    . '</div><p><button class="ok">Guardar cambios</button></p></form></div>';
  // juntar con otro
  $opts = []; foreach ($all as $i => $q) if ($i !== $eid && !empty($q['name'])) $opts[$i] = $q;
  uasort($opts, fn($a, $b) => (norm($a['name']) === norm($p['name'] ?? '') ? 0 : 1) <=> (norm($b['name']) === norm($p['name'] ?? '') ? 0 : 1) ?: strcasecmp($a['name'], $b['name']));
  echo '<div class="card"><h2 style="margin-top:0">Juntar con otro jugador</h2><p class="mut">Para duplicados: este jugador desaparece y sus puntos se suman al elegido (se queda el máximo de cada cifra y el mejor tiempo de cada circuito). Los móviles u ordenadores de los dos siguen entrando como el elegido.</p>'
    . '<form method="post" class="row" onsubmit="return confirm(\'¿Juntar «' . h(addslashes($p['name'] ?? '')) . '» con el jugador elegido? Este desaparecerá.\')">' . hidden($csrf) . '<input type="hidden" name="a" value="merge"><input type="hidden" name="id" value="' . h($eid) . '"><select name="to" required><option value="">Elegir jugador…</option>';
  foreach ($opts as $i => $q) echo '<option value="' . h($i) . '">' . h($q['name']) . (!empty($q['pin']) ? ' 🔒' : '') . ' · ' . h($fmtE($q['earned'] ?? 0)) . ' · ' . h($ago($q['t'] ?? 0)) . '</option>';
  echo '</select><button>Juntar</button></form></div>';
  echo '<div class="card"><h2 style="margin-top:0">Borrar</h2><form method="post" onsubmit="return confirm(\'¿Borrar a «' . h(addslashes($p['name'] ?? '')) . '» del ranking?\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delete"><input type="hidden" name="ids[]" value="' . h($eid) . '"><button class="bad">Borrar este jugador</button></form></div>';
  page_end();
}

// reportes de fallos: verlos y borrar los que no interesen
if (isset($_GET['cie'])) { // (3.2.26) cierres inesperados: el navegador mató el juego (en iPhone, casi siempre por memoria)
  $top('Cierres inesperados');
  $list = []; if (file_exists(CFILE) && ($hd = @fopen(CFILE, 'r'))) { flock($hd, LOCK_SH); $list = array_reverse(rep_load($hd)['list']); flock($hd, LOCK_UN); fclose($hd); }
  $dev = function ($ua) { return preg_match('/iPhone/', $ua) ? 'iPhone' : (preg_match('/iPad|Macintosh.*Mobile/', $ua) ? 'iPad' : (preg_match('/Android/', $ua) ? 'Android' : (preg_match('/Windows/', $ua) ? 'Windows' : (preg_match('/Mac OS X/', $ua) ? 'Mac' : 'Otro')))); };
  $ios = function ($ua) { return preg_match('/OS (\d+)_(\d+)/', $ua, $m) ? ' iOS ' . $m[1] . '.' . $m[2] : (preg_match('/Android (\d+)/', $ua, $m) ? ' ' . $m[1] : ''); };
  $dur = fn($s) => $s === null ? '—' : ($s < 60 ? $s . ' s' : ($s < 3600 ? round($s / 60) . ' min' : round($s / 3600, 1) . ' h'));
  // (3.3.10) registro ampliado: aparato, últimos ~3 min (un apunte cada 5 s, el último arriba) y sucesos
  $hist = function ($r) {
    if (empty($r['hist']) && empty($r['ev']) && empty($r['gpu'])) return '<small class="mut">—</small>';
    $o = '<details><summary>ver</summary><div style="min-width:520px">';
    $dv = (array)($r['dev'] ?? []);
    $o .= '<p><small>' . h(($r['gpu'] ?? '') ?: 'tarjeta ?') . ' · ' . h(($dv['cores'] ?? '?') . ' núcleos · textura máx. ' . ($dv['maxTex'] ?? '?') . ' · límite JS ' . ($dv['heapMax'] ?? '?') . ' MB · ventana ' . ($dv['w'] ?? '?') . '×' . ($dv['h'] ?? '?') . ' a ' . ($dv['pr'] ?? '?') . ' · red ' . ($dv['net'] ?? '?')) . (isset($r['heapTot']) ? ' · JS reservado ' . (int)$r['heapTot'] . ' MB' : '') . '</small></p>';
    if (!empty($r['ev'])) { $o .= '<p><b>Sucesos</b><br><small>'; foreach (array_reverse((array)$r['ev']) as $e) $o .= h(gmdate('H:i:s', (int)($e[0] ?? 0)) . '  ' . ($e[1] ?? '')) . '<br>'; $o .= '</small></p>'; }
    if (!empty($r['hist'])) {
      $o .= '<table><tr><th>t</th><th>x, z</th><th>modo</th><th>fps</th><th>JS MB</th><th>tex</th><th>geom</th><th>llamadas</th><th>miles tri</th><th>visible</th></tr>';
      foreach (array_reverse((array)$r['hist']) as $q) $o .= '<tr><td>' . h(gmdate('H:i:s', (int)($q[0] ?? 0))) . '</td><td>' . h(($q[1] ?? '') . ', ' . ($q[2] ?? '')) . '</td><td>' . h($q[3] ?? '') . '</td><td>' . h($q[4] ?? '') . '</td><td>' . h($q[5] ?? '') . '</td><td>' . h($q[6] ?? '') . '</td><td>' . h($q[7] ?? '') . '</td><td>' . h($q[8] ?? '') . '</td><td>' . h($q[9] ?? '') . '</td><td>' . (empty($q[10]) ? 'no' : 'sí') . '</td></tr>';
      $o .= '</table>';
    }
    return $o . '</div></details>';
  };
  $por = array_count_values(array_map(fn($r) => $dev($r['ua'] ?? ''), $list)); arsort($por);
  echo '<p class="mut">Cuando el navegador cierra el juego de golpe (en iPhone suele ser por falta de memoria), al volver a abrirlo el juego manda aquí lo último que tenía apuntado. «Con el juego delante» = se cerró mientras jugaba; «en segundo plano» = el juego estaba oculto (el jugador se fue a otra app o a otra pestaña) y el sistema lo descartó para liberar memoria: en iPhone pasa enseguida con juegos pesados, y Chrome de ordenador también descarta pestañas inactivas (ahorro de memoria). Si es muy reciente, también puede ser que cerrara la pestaña sin más. Texturas y geometrías = memoria de la tarjeta gráfica (cuantas más, más memoria).</p>';
  if (!$list) { echo '<p>No hay cierres registrados.</p>'; page_end(); }
  echo '<p>' . count($list) . ' cierres · ' . implode(' · ', array_map(fn($k, $n) => h($k) . ' ' . $n, array_keys($por), $por)) . '</p>';
  // (3.3.30, Darío: «un botón para copiarte el log y pegártelo») cada cierre entero (con historial y sucesos) se puede
  // copiar al portapapeles para pegarlo en el chat con Claude; arriba, los 10 últimos de golpe
  $cp = array_map(fn($r) => array_merge(['cuando' => date('d/m/Y H:i:s', (int)($r['t'] ?? 0)), 'disp' => $dev($r['ua'] ?? '') . $ios($r['ua'] ?? '')], $r), $list);
  echo '<script>var CIE=' . json_encode($cp, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_PARTIAL_OUTPUT_ON_ERROR) . ';'
    . 'function cieTxt(a){return "GTA Valde · cierres inesperados ("+a.length+")\n"+a.map(function(r){return JSON.stringify(r)}).join("\n")}'
    . 'function cieCopy(b,a){var t=cieTxt(a),ok=function(){var o=b.textContent;b.textContent="✅ Copiado";setTimeout(function(){b.textContent=o},1800)};'
    . 'if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(ok,function(){cieFb(t);ok()});else{cieFb(t);ok()}}'
    . 'function cieFb(t){var x=document.createElement("textarea");x.value=t;x.style.cssText="position:fixed;top:0;left:0;opacity:0";document.body.appendChild(x);x.focus();x.select();try{document.execCommand("copy")}catch(e){}x.remove()}</script>';
  echo '<p class="row"><button type="button" onclick="cieCopy(this,CIE.slice(0,10))">📋 Copiar los 10 últimos</button>'
    . '<button type="button" onclick="cieCopy(this,CIE.filter(function(r){return !r.bg}).slice(0,10))">📋 Copiar los 10 últimos «con el juego delante»</button></p>'
    . '<p class="mut">Pulsa un botón «📋» y pega el texto en el chat con Claude para que busque el fallo.</p>';
  echo '<form method="post" onsubmit="return confirm(\'¿Vaciar la lista de cierres?\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delcie"><button class="bad">Vaciar la lista</button></form>';
  echo '<div class="card" style="overflow:auto"><table><tr><th></th><th>Cuándo</th><th>Jugador</th><th>Dispositivo</th><th>Versión</th><th>Cómo</th><th>Jugando</th><th>Dónde</th><th>Calidad · fps</th><th>Texturas · geom. (máx.)</th><th>Errores</th><th>Historial</th></tr>';
  foreach ($list as $ci => $r) {
    $ua = (string)($r['ua'] ?? ''); $ir = './?ir=' . rawurlencode(($r['x'] ?? 0) . ',' . ($r['z'] ?? 0) . ',0');
    echo '<tr><td><button type="button" title="Copiar este cierre entero para pegárselo a Claude" onclick="cieCopy(this,[CIE[' . $ci . ']])">📋</button></td><td>' . h(date('d/m H:i', (int)($r['t'] ?? 0))) . '</td><td>' . h(($r['name'] ?? '') ?: '—') . '</td>'
      . '<td title="' . h($ua) . '">' . h($dev($ua) . $ios($ua)) . '<br><small class="mut">' . h(($r['o'] ?? '') . ' · ' . ($r['scr'] ?? '') . (!empty($r['dm']) ? ' · ' . $r['dm'] . ' GB' : '')) . '</small></td>'
      . '<td>' . h($r['v'] ?? '') . '</td><td>' . (!empty($r['bg']) ? '<span class="mut">en segundo plano</span>' : '<b style="color:var(--bad,#e5534b)">con el juego delante</b>') . (!empty($r['lost']) ? '<br><small>perdió el WebGL ' . (int)$r['lost'] . '×</small>' : '') . '</td>'
      . '<td>' . h($dur($r['dur'] ?? null)) . '</td>'
      . '<td>' . h($r['place'] ?? '') . '<br><small><a href="' . h($ir) . '" target="_blank" rel="noopener">' . h(($r['x'] ?? '') . ', ' . ($r['z'] ?? '')) . '</a> · ' . h($r['mode'] ?? '') . '</small></td>'
      . '<td>' . h(($r['q'] ?? '') . ' · ' . ($r['fps'] ?? '—')) . (isset($r['heap']) && $r['heap'] !== null ? '<br><small>JS ' . (int)$r['heap'] . ' MB</small>' : '') . '</td>'
      . '<td>' . h(($r['tex'] ?? '—') . ' · ' . ($r['geo'] ?? '—')) . '<br><small class="mut">máx. ' . h(($r['peakTex'] ?? '—') . ' · ' . ($r['peakGeo'] ?? '—')) . '</small></td>'
      . '<td><small>' . implode('<br>', array_map('h', (array)($r['errs'] ?? []))) . '</small></td><td>' . $hist($r) . '</td></tr>';
  }
  echo '</table></div>'; page_end();
}
if (isset($_GET['rep'])) {
  $top('Reportes de fallos');
  $list = []; if (file_exists(RFILE) && ($hd = @fopen(RFILE, 'r'))) { flock($hd, LOCK_SH); $list = array_reverse(rep_load($hd)['list']); flock($hd, LOCK_UN); fclose($hd); }
  $tipos = array_count_values(array_map(fn($r) => (string)($r['tipo'] ?? ''), $list));
  echo '<style>.rp{display:grid;grid-template-columns:28px 220px 1fr;gap:12px;align-items:start;padding:10px 0;border-bottom:1px solid var(--line)}.rp:last-child{border:0}.rp img{width:100%;border-radius:8px;display:block}.rp .noimg{aspect-ratio:16/9;border-radius:8px;background:#ffffff0d;display:flex;align-items:center;justify-content:center;color:var(--mut);font-size:12px}.rp .m{white-space:pre-wrap;margin:4px 0 6px}.rp small{display:block;color:var(--mut);font-size:12px}.f button.on{background:var(--acc);color:#1a1306}@media(max-width:640px){.rp{grid-template-columns:28px 1fr}.rp>div:nth-child(2){grid-column:2}.rp>div:nth-child(3){grid-column:2}}</style>';
  echo '<p class="mut">' . count($list) . ' reportes enviados desde el juego, el más nuevo arriba. Marca los que no interesen y pulsa «Borrar los marcados» (se borran también sus capturas; no se puede deshacer).</p>';
  if (!$list) { echo '<p>No hay reportes.</p>'; page_end(); }
  echo '<div class="row f"><button type="button" class="on" data-t="">Todos (' . count($list) . ')</button>';
  foreach ($tipos as $t => $n) echo '<button type="button" data-t="' . h($t) . '">' . h($t) . ' (' . $n . ')</button>';
  echo '</div><form method="post" onsubmit="var n=this.querySelectorAll(\'input[name=&quot;rids[]&quot;]:checked\').length;return n>0&&confirm(\'¿Borrar \'+n+\' reporte(s)? No se puede deshacer.\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delrep">'
    . '<p class="row"><label class="row"><input type="checkbox" id="all"> Marcar todos los que se ven</label><button class="bad">Borrar los marcados</button></p><div class="card">';
  foreach ($list as $r) {
    $img = (string)($r['img'] ?? ''); $ok = $img !== '' && preg_match('/^[a-z0-9]+\.jpg$/', $img);
    $ir = './?ir=' . rawurlencode(($r['x'] ?? 0) . ',' . ($r['z'] ?? 0) . ',' . ($r['rumbo'] ?? 0));
    $modo = ($r['modo'] ?? '') === 'coche' ? 'en coche' : (($r['modo'] ?? '') === 'avion' ? 'en avioneta' : (($r['modo'] ?? '') === 'heli' ? 'en helicóptero' : 'a pie'));
    echo '<label class="rp" data-t="' . h($r['tipo'] ?? '') . '"><div><input type="checkbox" name="rids[]" value="' . h($r['id'] ?? '') . '"></div>'
      . '<div>' . ($ok ? '<a href="reportes/' . h($img) . '" target="_blank" rel="noopener"><img loading="lazy" src="reportes/' . h($img) . '" alt="captura"></a>' : '<div class="noimg">sin captura</div>') . '</div>'
      . '<div><b style="color:var(--acc)">' . h($r['tipo'] ?? '') . '</b> · ' . h(date('d/m/Y H:i', (int)($r['t'] ?? 0))) . ' · ' . h(($r['nombre'] ?? '') ?: 'sin nombre')
      . '<div class="m">' . h($r['motivo'] ?? '') . '</div>'
      . '<small>📍 ' . h($r['lugar'] ?? '') . ' · x ' . h($r['x'] ?? '') . ', z ' . h($r['z'] ?? '') . ' · ' . $modo . ' · <a href="' . h($ir) . '" target="_blank" rel="noopener">Ver en el juego</a></small>'
      . '<small>📱 ' . h($r['origen'] ?? '') . ' · ' . (($r['dispositivo'] ?? '') === 'pc' ? 'ordenador' : 'móvil o tablet') . ' · versión ' . h($r['version'] ?? '') . ' · ' . h($r['fps'] ?? '') . ' fps</small></div></label>';
  }
  echo '</div><button class="bad">Borrar los marcados</button></form>';
  echo '<script>var B=document.querySelectorAll(".f button");B.forEach(function(b){b.onclick=function(){B.forEach(function(x){x.classList.toggle("on",x===b)});document.querySelectorAll(".rp").forEach(function(r){r.hidden=!!b.dataset.t&&r.dataset.t!==b.dataset.t;if(r.hidden)r.querySelector("input").checked=false})}});'
    . 'document.getElementById("all").onchange=function(){var c=this.checked;document.querySelectorAll(".rp").forEach(function(r){if(!r.hidden)r.querySelector("input").checked=c})};</script>';
  page_end();
}

// (2.9) quien quiere ayudar a mejorar su pueblo en el plano (lo dejan desde el aviso del juego)
if (isset($_GET['colab'])) {
  $top('Colaboradores'); $list = [];
  if (file_exists(COLAB_FILE) && ($hd = @fopen(COLAB_FILE, 'r'))) { flock($hd, LOCK_SH); $list = array_reverse(colab_load($hd)['list']); flock($hd, LOCK_UN); fclose($hd); }
  echo '<h2>🤝 Quieren colaborar en el plano (' . count($list) . ')</h2><p class="mut">Jugadores que han dejado su correo en el aviso «Ayuda a mejorar tu pueblo» del juego. Escríbeles con la información, comparte con ellos el plano (con permiso para participar) y, cuando te pidan una zona, dásela en el botón «Colaboradores» del plano.</p>';
  if (!$list) echo '<p class="mut">Nadie todavía.</p>';
  if ($list) echo '<p><a href="mailto:?bcc=' . h(implode(',', array_map(fn($r) => $r['email'], $list))) . '">✉️ Escribir a todos (en copia oculta)</a></p>';
  foreach ($list as $r) echo '<div class="row" style="justify-content:space-between;border-top:1px solid #ffffff22;padding:8px 0"><div><b><a href="mailto:' . h($r['email']) . '">' . h($r['email']) . '</a></b> · ' . h($r['nombre'] ?: 'sin nombre') . ($r['pueblo'] ? ' · quiere mejorar <b>' . h($r['pueblo']) . '</b>' : '') . ' · ' . h($ago($r['t'])) . '</div>'
    . '<form method="post" onsubmit="return confirm(\'¿Borrar este correo de la lista?\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delcolab"><input type="hidden" name="email" value="' . h($r['email']) . '"><button class="bad">Borrar</button></form></div>';
  page_end(); exit;
}

// (1.94) chat del juego: ver los mensajes, borrar los que sobren y silenciar a quien moleste
if (isset($_GET['chat'])) {
  $top('Chat');
  $d = ['m' => [], 'mute' => []];
  if (file_exists(CHAT_FILE) && ($hd = @fopen(CHAT_FILE, 'r'))) { flock($hd, LOCK_SH); $d = chat_load($hd); flock($hd, LOCK_UN); fclose($hd); chat_prune($d, time()); }
  $list = array_reverse($d['m']);
  echo '<style>.cm{display:grid;grid-template-columns:28px 130px 1fr auto;gap:10px;align-items:start;padding:7px 0;border-bottom:1px solid var(--line)}.cm:last-child{border:0}.cm .x{white-space:pre-wrap;word-break:break-word}.cm small{color:var(--mut)}.cm form{display:flex;gap:4px;flex-wrap:wrap}.cm form button{padding:4px 8px;font-size:12px}@media(max-width:640px){.cm{grid-template-columns:28px 1fr}.cm>*:nth-child(n+3){grid-column:2}}</style>';
  echo '<p class="mut">Mensajes que se han escrito en el chat del juego en las últimas 24 horas (se guardan los 80 últimos), el más nuevo arriba. Al borrar uno desaparece también de la pantalla de los que están jugando. Silenciar impide escribir a ese jugador durante el tiempo elegido (puede seguir leyendo). Las palabras feas ya se tapan solas con asteriscos.</p>';
  if ($d['mute']) {
    echo '<div class="card"><b>🔇 Silenciados</b>';
    foreach ($d['mute'] as $pid => $u) echo '<form method="post" class="row" style="padding:4px 0">' . hidden($csrf) . '<input type="hidden" name="a" value="unmute"><input type="hidden" name="pid" value="' . h($pid) . '"><input type="hidden" name="n" value="' . h($u['n'] ?? '') . '">' . h(($u['n'] ?? '') ?: $pid) . ' <span class="mut">hasta el ' . h(date('d/m H:i', (int)$u['u'])) . '</span><button>Quitar silencio</button></form>';
    echo '</div>';
  }
  if (!$list) { echo '<p>No hay mensajes.</p>'; page_end(); }
  $mute = function ($m) use ($csrf) {
    $f = fn($hrs, $t) => '<form method="post">' . hidden($csrf) . '<input type="hidden" name="a" value="mute"><input type="hidden" name="pid" value="' . h($m['p']) . '"><input type="hidden" name="n" value="' . h($m['n']) . '"><input type="hidden" name="hrs" value="' . $hrs . '"><button title="No podrá escribir en el chat durante ' . $t . '">🔇 ' . $t . '</button></form>';
    return '<div class="row" style="gap:4px">' . $f(1, '1 h') . $f(24, '24 h') . $f(24 * 7, '7 días')
      . '<form method="post" onsubmit="return confirm(\'¿Borrar todos los mensajes de ' . h(addslashes($m['n'])) . '?\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delchat"><input type="hidden" name="pid" value="' . h($m['p']) . '"><button class="bad" title="Borra todos sus mensajes">🗑 Todos los suyos</button></form></div>';
  };
  echo '<form method="post" id="dc" onsubmit="var n=this.querySelectorAll(\'input[name=&quot;mids[]&quot;]:checked\').length;return n>0&&confirm(\'¿Borrar \'+n+\' mensaje(s)?\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delchat"></form>'
    . '<p class="row"><button class="bad" form="dc">Borrar los marcados</button></p><div class="card">';
  foreach ($list as $m) echo '<div class="cm"><div><input type="checkbox" form="dc" name="mids[]" value="' . (int)$m['i'] . '"></div><div><b>' . h($m['n']) . '</b><br><small>' . h(date('d/m H:i', (int)$m['t'])) . (isset($d['mute'][$m['p']]) ? ' · 🔇' : '') . '</small></div><div class="x">' . h($m['x']) . '</div>' . $mute($m) . '</div>';
  echo '</div><button class="bad" form="dc">Borrar los marcados</button>';
  page_end();
}

// (3.2.58) actividad: lo que han ido haciendo los jugadores (lo mismo que sale en la pantalla de los demás)
// (3.3.39, Darío) hora de Madrid a la derecha y el texto a la izquierda, por días, con el pueblo, y filtro por jugador
if (isset($_GET['act'])) {
  $top('Actividad');
  $d = ['e' => []];
  if (file_exists(ACT_FILE) && ($hd = @fopen(ACT_FILE, 'r'))) { flock($hd, LOCK_SH); $d = act_load($hd); flock($hd, LOCK_UN); fclose($hd); act_prune($d, time()); }
  $K = ['botijo' => '🏺 ha encontrado un botijo', 'botijos' => '🏆 ha encontrado todos los botijos', 'radar' => '📸 ha superado el radar (km/h|nº)', 'casa' => '🏠 se ha comprado una casa', 'garaje' => '🏠 se ha comprado un garaje', 'local' => '🏪 ha comprado un local',
    'traspaso' => '💰 se ha quedado con un negocio', 'negocio' => '🎉 ha abierto un negocio', 'coche' => '🚗 se ha comprado un vehículo', 'carrera' => '🏁 ha ganado una carrera', 'sala' => '👥 busca rivales para una carrera', 'record' => '⏱️ récord de contrarreloj', 'foto' => '📷 animal nuevo en el álbum',
    'encargo' => '📰 encargo cumplido', 'caza' => '🎯 ha cazado', 'pesca' => '🎣 ha pescado', 'ropa' => '👕 ha comprado ropa', 'estrellas' => '🚨 5 estrellas', 'robo' => '🚓 ha robado un coche patrulla', 'explota' => '💥 le ha explotado el coche',
    'pan' => '🥖 ha repartido el pan', 'escuela' => '✈️ escuela de vuelo', 'licencia' => '📜 se ha sacado una licencia', 'atropello' => '🚑 le han atropellado', 'rescate' => '🚁 ha llamado al 112', 'premio' => '🏅 premio',
    'entra' => '👋 ha empezado a jugar', 'llega' => '📍 ha llegado a', 'choque' => '💢 ha tenido un accidente', 'desmayo' => '😵 se ha desmayado', 'detenido' => '🚓 le ha detenido la Guardia Civil (multa €)', 'escapa' => '💨 ha despistado a la Guardia Civil',
    'trabajo' => '💼 ha terminado un trabajo', 'tren' => '🚆 ha cogido el tren hacia', 'taxi' => '🚕 ha ido en taxi a', 'vuelo' => '🛫 ha despegado en', 'compra' => '🛒 ha comprado'];
  $who = trim((string)($_GET['n'] ?? ''));
  $names = []; foreach ($d['e'] as $e) $names[$e['n']] = ($names[$e['n']] ?? 0) + 1; ksort($names);
  echo '<p class="mut">Lo que han hecho los jugadores en los últimos 7 días (se guardan las 2000 últimas cosas), lo más nuevo arriba, con la hora de Madrid. Lo más llamativo les sale en pantalla a los demás mientras juegan; todo sale en la pausa, «📣 Lo último en la comarca».</p>';
  echo '<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px"><a href="?act=1"' . ($who === '' ? ' style="font-weight:800"' : '') . '>Todos</a>';
  foreach ($names as $n => $c) echo ' · <a href="?act=1&amp;n=' . h(rawurlencode($n)) . '"' . ($who === $n ? ' style="font-weight:800"' : '') . '>' . h($n) . ' (' . $c . ')</a>';
  echo '</div><div class="card">';
  $rows = array_reverse(array_values(array_filter($d['e'], fn($e) => $who === '' || $e['n'] === $who)));
  if (!$rows) echo '<p>Todavía no hay nada.</p>';
  $day = ''; $hoy = date('Y-m-d'); $ayer = date('Y-m-d', time() - 86400);
  $dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  foreach ($rows as $e) {
    $t = (int)$e['t']; $dk = date('Y-m-d', $t);
    if ($dk !== $day) { $day = $dk; echo '<div style="padding:12px 0 4px;font-weight:800;color:var(--acc);border-bottom:2px solid var(--line)">' . ($dk === $hoy ? 'Hoy' : ($dk === $ayer ? 'Ayer' : ucfirst($dias[(int)date('w', $t)]) . ' ' . date('d/m', $t))) . '</div>'; }
    $a = (string)($e['a'] ?? ''); if ($e['k'] === 'llega') $a = str_replace('|', ' ', $a);
    $w = (string)($e['w'] ?? '');
    echo '<div style="display:flex;gap:12px;align-items:baseline;padding:6px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0"><b>' . h($e['n']) . '</b> ' . h($K[$e['k']] ?? $e['k']) . ($a !== '' ? ' · ' . h($a) : '')
      . ($w !== '' && $e['k'] !== 'llega' && $e['k'] !== 'entra' && strpos($a, $w) === false ? ' <small class="mut">📍 ' . h($w) . '</small>' : '') . '</div>'
      . '<div style="flex:none;text-align:right;font-variant-numeric:tabular-nums;font-weight:700">' . h(date('H:i', $t)) . '</div></div>';
  }
  echo '</div>';
  page_end();
}

// lista de jugadores
$top('Jugadores');
$cnt = []; foreach ($all as $p) if (!empty($p['name'])) { $k = norm($p['name']); $cnt[$k] = ($cnt[$k] ?? 0) + 1; }
$rows = $all;
uasort($rows, fn($a, $b) => strcmp(norm($a['name'] ?? ''), norm($b['name'] ?? '')) ?: (($b['earned'] ?? 0) <=> ($a['earned'] ?? 0)));
$dups = count(array_filter($cnt, fn($n) => $n > 1)); $accs = count(array_filter($all, fn($p) => !empty($p['pin'])));
echo '<p class="mut">' . count($all) . ' jugadores · ' . $accs . ' con PIN' . ($dups ? ' · <b style="color:var(--acc)">' . $dups . ' nombre(s) repetidos</b> (en amarillo)' : '') . '. Toca un nombre para corregirlo, juntarlo con otro o borrarlo.</p>';
echo '<div class="row"><input id="q" placeholder="Buscar nombre…" oninput="var v=this.value.toLowerCase();document.querySelectorAll(\'tbody tr\').forEach(function(r){r.hidden=v&&r.dataset.n.indexOf(v)<0})" style="flex:1;min-width:180px"></div>';
echo '<form method="post" onsubmit="var n=this.querySelectorAll(\'input[name=&quot;ids[]&quot;]:checked\').length;return n>0&&confirm(\'¿Borrar \'+n+\' jugador(es) del ranking?\')">' . hidden($csrf) . '<input type="hidden" name="a" value="delete"><div class="card tbl" style="padding:0"><table><thead><tr><th></th><th>Nombre</th><th>Dinero</th><th>Carreras</th><th>Ganadas</th><th>Récords</th><th>Última vez</th></tr></thead><tbody>';
foreach ($rows as $i => $p) {
  $n = $p['name'] ?? ''; $d = $n !== '' && ($cnt[norm($n)] ?? 0) > 1;
  echo '<tr' . ($d ? ' class="dup"' : '') . ' data-n="' . h(mb_strtolower($n)) . '"><td><input type="checkbox" name="ids[]" value="' . h($i) . '"></td>'
    . '<td><a href="?edit=' . h($i) . '">' . ($n !== '' ? h($n) : '<i>(sin nombre)</i>') . '</a>' . (!empty($p['pin']) ? ' 🔒' : '') . ($d ? '<span class="tag d">repetido</span>' : '') . '</td>'
    . '<td class="n">' . h($fmtE($p['earned'] ?? 0)) . '</td><td class="n">' . (int)($p['races'] ?? 0) . '</td><td class="n">' . (int)($p['wins'] ?? 0) . '</td>'
    . '<td class="n">' . count((array)($p['best'] ?? [])) . '</td><td>' . h($ago($p['t'] ?? 0)) . '</td></tr>';
}
echo '</tbody></table></div><button class="bad">Borrar los marcados</button></form>';

// últimos jugadores (menú de pausa)
$seen = pres_edit(fn($s) => null) ?? [];
uasort($seen, fn($a, $b) => ($b[1] ?? 0) <=> ($a[1] ?? 0));
echo '<h2 id="ultimos">«Últimos jugadores» del menú de pausa</h2><p class="mut">Nombres que salen en la pausa como últimos conectados. Si un nombre equivocado o borrado sigue saliendo, márcalo y quítalo.</p>';
if ($seen) {
  echo '<form method="post">' . hidden($csrf) . '<input type="hidden" name="a" value="forget"><div class="card">';
  foreach ($seen as $k => $v) echo '<label class="row" style="padding:3px 0"><input type="checkbox" name="seen[]" value="' . h($k) . '"> ' . h($v[0] ?? $k) . ' <span class="mut">· ' . h($ago((int)($v[1] ?? 0))) . '</span></label>';
  echo '</div><button>Quitar los marcados</button></form>';
} else echo '<p class="mut">Vacía.</p>';

echo '<h2>Cambiar contraseña del panel</h2><form method="post" class="card row">' . hidden($csrf) . '<input type="hidden" name="a" value="pass"><input type="password" name="p0" placeholder="Actual" autocomplete="current-password" required><input type="password" name="p1" placeholder="Nueva (8 o más)" autocomplete="new-password" required minlength="8"><input type="password" name="p2" placeholder="Repite la nueva" autocomplete="new-password" required minlength="8"><button>Cambiar</button></form>';
page_end();

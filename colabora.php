<?php
// (2.9) «Ayuda a mejorar tu pueblo»: los jugadores que quieren colaborar en el plano dejan su correo desde el juego.
// Los datos van en colabora_data.php (junto a este archivo; el despliegue no lo toca y no se puede leer desde la web).
// POST {email, nombre, pueblo, pid} -> guarda o actualiza (por correo). La lista solo se ve en admin.php?colab=1.
if (!defined('COLAB_FILE')) define('COLAB_FILE', __DIR__ . '/colabora_data.php');
if (!defined('GUARD')) define('GUARD', "<?php http_response_code(404); exit; ?>\n");
const COLAB_MAX = 3000, COLAB_PER_HOUR = 6;

function colab_load($h) {
  rewind($h); $raw = stream_get_contents($h);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) $raw = substr($raw, strlen(GUARD));
  $d = json_decode($raw, true); return is_array($d) ? $d + ['list' => [], 'ips' => []] : ['list' => [], 'ips' => []];
}
function colab_save($h, $d) { $s = GUARD . json_encode($d, JSON_UNESCAPED_UNICODE); ftruncate($h, 0); rewind($h); fwrite($h, $s); fflush($h); }
if (defined('VALDE_ADMIN')) return; // admin.php solo quiere las funciones
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

function cout($code, $data) { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function ctxt($s, $n) { return mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]/u', '', (string)$s)), 0, $n); }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') cout(405, ['error' => 'solo POST']);
$in = json_decode(file_get_contents('php://input'), true); if (!is_array($in)) $in = $_POST;
$email = mb_strtolower(ctxt($in['email'] ?? '', 120));
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) cout(400, ['error' => 'correo no válido']);
$h = fopen(COLAB_FILE, 'c+'); if (!$h || !flock($h, LOCK_EX)) cout(500, ['error' => 'no se puede guardar']);
$d = colab_load($h); $now = time(); $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . 'valde');
$d['ips'] = array_filter($d['ips'], fn($t) => $t > $now - 3600);
$recent = array_filter($d['ips'], fn($t, $k) => strncmp($k, $ip, 64) === 0, ARRAY_FILTER_USE_BOTH);
if (count($recent) >= COLAB_PER_HOUR) { flock($h, LOCK_UN); fclose($h); cout(429, ['error' => 'demasiados envíos, prueba más tarde']); }
$d['ips'][$ip . ':' . $now . ':' . mt_rand()] = $now;
$row = ['email' => $email, 'nombre' => ctxt($in['nombre'] ?? '', 40), 'pueblo' => ctxt($in['pueblo'] ?? '', 60), 'pid' => ctxt($in['pid'] ?? '', 40), 't' => $now];
$d['list'] = array_values(array_filter($d['list'], fn($r) => $r['email'] !== $email)); $d['list'][] = $row;
if (count($d['list']) > COLAB_MAX) $d['list'] = array_slice($d['list'], -COLAB_MAX);
colab_save($h, $d); flock($h, LOCK_UN); fclose($h);
cout(200, ['ok' => true]);

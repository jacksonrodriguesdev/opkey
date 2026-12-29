<?php
// Núcleo da plataforma Opkey: configuração, banco, sessão e funções comuns.
if (!defined('OPKEY')) { http_response_code(404); exit; }
error_reporting(E_ALL); ini_set('display_errors', '0'); ini_set('log_errors', '1');
date_default_timezone_set('America/Sao_Paulo'); mb_internal_encoding('UTF-8');

// Senhas e chaves ficam fora da pasta pública, nunca no GitHub.
define('PRIVADO', getenv('OPKEY_PRIVADO') ?: dirname(__DIR__, 3)); // pasta ao lado da pasta pública do site
$CFG = is_file(PRIVADO . '/opkey-config.php') ? require PRIVADO . '/opkey-config.php' : null;

function e($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function cfg($k, $d = '') { global $CFG; return $CFG[$k] ?? $d; }
function url($p, $q = []) { return 'index.php?' . http_build_query(['p' => $p] + $q); }
function site() { return rtrim(cfg('site', 'https://opkey.com.br'), '/'); }
function real($v) { return "R$\u{a0}" . number_format((float)$v, 2, ',', '.'); }
function data_br($d, $h = false) { return $d ? date($h ? 'd/m/Y \à\s H:i' : 'd/m/Y', strtotime($d)) : ''; }

function db() {
  static $c = null;
  if (!$c) {
    $c = new PDO('mysql:host=' . cfg('db_host', 'localhost') . ';dbname=' . cfg('db_nome') . ';charset=utf8mb4', cfg('db_usuario'), cfg('db_senha'),
      [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $c->exec("SET time_zone = '" . date('P') . "'");
  }
  return $c;
}
function q($sql, $v = []) { $s = db()->prepare($sql); $s->execute($v); return $s; }
function um($sql, $v = []) { return q($sql, $v)->fetch() ?: null; }
function todos($sql, $v = []) { return q($sql, $v)->fetchAll(); }
function valor($sql, $v = []) { return q($sql, $v)->fetchColumn(); }

function ajuste($k, $d = '') { static $a = null; if ($a === null) $a = array_column(todos('SELECT chave, valor FROM ajustes'), 'valor', 'chave'); return isset($a[$k]) && $a[$k] !== '' ? $a[$k] : $d; }

function iniciar_sessao() {
  $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
  session_name('opkey'); ini_set('session.use_strict_mode', '1');
  session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'secure' => $https, 'samesite' => 'Lax']);
  session_start();
  header('X-Frame-Options: DENY'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: same-origin'); header('Cache-Control: no-store');
  header("Content-Security-Policy: default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");
}
function csrf() { return $_SESSION['csrf'] ??= bin2hex(random_bytes(32)); }
function campo_csrf() { return '<input type="hidden" name="csrf" value="' . csrf() . '">'; }
function exigir_csrf() { if (!hash_equals(csrf(), (string)($_POST['csrf'] ?? ''))) { http_response_code(403); pagina_simples('Sessão expirada', 'Volte, recarregue a página e tente de novo.'); } }
function aviso($t, $tipo = 'ok') { $_SESSION['aviso'] = [$t, $tipo]; }
function ir($u) { header('Location: ' . $u); exit; }
function post($k, $max = 500) { $v = $_POST[$k] ?? ''; return is_string($v) ? mb_substr(trim($v), 0, $max) : ''; }

function usuario() {
  static $u = false;
  if ($u === false) {
    $u = empty($_SESSION['uid']) ? null : um('SELECT * FROM usuarios WHERE id = ?', [$_SESSION['uid']]);
    // trocar a senha derruba as sessões antigas
    if ($u && !hash_equals(substr(hash('sha256', $u['senha']), 0, 20), $_SESSION['sel'] ?? '')) { $u = null; unset($_SESSION['uid']); }
  }
  return $u;
}
function entrar($u) { session_regenerate_id(true); $_SESSION['uid'] = $u['id']; $_SESSION['sel'] = substr(hash('sha256', $u['senha']), 0, 20); q('UPDATE usuarios SET ultimo = NOW() WHERE id = ?', [$u['id']]); }
function exigir_login() { $u = usuario(); if (!$u) ir(url('entrar')); return $u; }
function exigir_admin() { $u = exigir_login(); if (!$u['admin']) { http_response_code(403); pagina_simples('Acesso restrito', 'Esta área é da equipe Opkey.'); } return $u; }

// Limite de tentativas por chave (e-mail e endereço de rede, guardados só como hash)
function bloqueado($chave, $max, $min) { return (int)valor('SELECT COUNT(*) FROM tentativas WHERE chave = ? AND quando > NOW() - INTERVAL ' . (int)$min . ' MINUTE', [hash('sha256', $chave)]) >= $max; }
function registrar_tentativa($chave) { q('INSERT INTO tentativas (chave, quando) VALUES (?, NOW())', [hash('sha256', $chave)]); if (random_int(1, 50) === 1) q('DELETE FROM tentativas WHERE quando < NOW() - INTERVAL 1 DAY'); }
function rede() { return $_SERVER['REMOTE_ADDR'] ?? ''; }

function enviar_email($para, $assunto, $texto) {
  $de = cfg('email_remetente', 'nao-responda@opkey.com.br');
  $cab = "From: Opkey <$de>\r\nReply-To: $de\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64";
  if (getenv('OPKEY_EMAIL_TESTE')) { file_put_contents(getenv('OPKEY_EMAIL_TESTE'), "$para\n$assunto\n$texto\n---\n", FILE_APPEND); return true; }
  return mail($para, '=?UTF-8?B?' . base64_encode($assunto) . '?=', chunk_split(base64_encode($texto)), $cab, '-f' . $de);
}

function ic($n) { // ícones próprios, em SVG
  static $i = ['painel' => 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z', 'simulados' => 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h2', 'redacao' => 'M4 20h16M5 16 16 5l3 3L8 19H5z', 'aulas' => 'M3 6h12v12H3zM15 10l6-3v10l-6-3z', 'evolucao' => 'M4 20V10M10 20V4M16 20v-8M21 20H3', 'assinatura' => 'M3 6h18v12H3zM3 10h18M6 15h4', 'conta' => 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6', 'admin' => 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', 'sair' => 'M10 4H4v16h6M14 8l4 4-4 4M18 12H9', 'fogo' => 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', 'trofeu' => 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8', 'cadeado' => 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3'];
  return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' . ($i[$n] ?? '') . '"/></svg>';
}
function topo_html($titulo, $corpo = '') {
  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' . e($titulo) . ' | Opkey</title><link rel="icon" href="../images/icone.svg" type="image/svg+xml"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet"><link rel="stylesheet" href="app.css?v=1"></head><body class="' . $corpo . '">';
}
function mostrar_aviso() { if (!empty($_SESSION['aviso'])) { [$t, $k] = $_SESSION['aviso']; unset($_SESSION['aviso']); return '<p class="aviso ' . e($k) . '" role="status">' . e($t) . '</p>'; } return ''; }
function cabeca($titulo) {
  $u = usuario(); $p = $_GET['p'] ?? '';
  echo topo_html($titulo, 'app');
  $m = [['painel', 'Painel'], ['simulados', 'Simulados'], ['redacao', 'Redação'], ['aulas', 'Aulas ao vivo'], ['evolucao', 'Evolução'], ['assinatura', 'Assinatura'], ['conta', 'Minha conta']];
  if ($u['admin']) $m[] = ['admin', 'Gestão'];
  echo '<a class="pular" href="#c">Pular para o conteúdo</a><aside class="lateral"><a class="marca" href="' . url('painel') . '"><img src="../images/icone.svg" alt="" width="34" height="34"><b>Opkey</b></a><nav aria-label="Plataforma">';
  foreach ($m as [$k, $n]) echo '<a href="' . url($k) . '"' . (explode('-', $p)[0] === $k ? ' aria-current="page"' : '') . '>' . ic($k) . '<span>' . $n . '</span></a>';
  echo '</nav><form method="post" action="' . url('sair') . '">' . campo_csrf() . '<button class="sair">' . ic('sair') . '<span>Sair</span></button></form></aside><main id="c"><h1>' . e($titulo) . '</h1>' . mostrar_aviso();
}
function rodape() { echo '</main><script src="app.js?v=1"></script></body></html>'; }
function pagina_fora($titulo, $html) { echo topo_html($titulo, 'fora') . '<main class="cartao"><a class="marca" href="../"><img src="../images/icone.svg" alt="" width="34" height="34"><b>Opkey</b></a><h1>' . e($titulo) . '</h1>' . (session_status() === PHP_SESSION_ACTIVE ? mostrar_aviso() : '') . $html . '</main></body></html>'; }
function pagina_simples($titulo, $texto) { pagina_fora($titulo, '<p>' . e($texto) . '</p><p><a class="btn" href="index.php">Voltar</a></p>'); exit; }

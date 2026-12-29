<?php
// Avisos do Mercado Pago. Só confia no que consegue confirmar na API.
define('OPKEY', 1); require __DIR__ . '/inc/base.php'; require __DIR__ . '/inc/regras.php'; require __DIR__ . '/inc/mp.php';
if (!$CFG || $_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(404); exit; }
$id = (string)($_GET['data_id'] ?? ''); $tipo = (string)($_GET['type'] ?? '');
if (!preg_match('/^[A-Za-z0-9_-]{1,80}$/', $id) || !assinatura_valida($_SERVER['HTTP_X_SIGNATURE'] ?? '', (string)($_SERVER['HTTP_X_REQUEST_ID'] ?? ''), $id)) { http_response_code(401); exit; }
$ok = true;
if ($tipo === 'subscription_preapproval') { if (um('SELECT id FROM assinaturas WHERE mp_id = ?', [$id])) $ok = sincronizar($id); }
elseif ($tipo === 'subscription_authorized_payment') {
  $r = mp('GET', '/authorized_payments/' . rawurlencode($id)); $ok = (bool)$r;
  if ($r && ($a = um('SELECT * FROM assinaturas WHERE mp_id = ?', [$r['preapproval_id'] ?? '']))) {
    q('INSERT INTO pagamentos (usuario_id, assinatura_id, mp_id, valor, status, criado) VALUES (?, ?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE criado = IF(status <> \'approved\' AND VALUES(status) = \'approved\', NOW(), criado), status = VALUES(status)', [$a['usuario_id'], $a['id'], $id, (float)($r['transaction_amount'] ?? 0), (string)($r['payment']['status'] ?? $r['status'] ?? '')]);
    $ok = sincronizar($a['mp_id']);
  }
}
http_response_code($ok ? 200 : 500);

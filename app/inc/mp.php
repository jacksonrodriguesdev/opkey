<?php
if (!defined('OPKEY')) { http_response_code(404); exit; }
// Mercado Pago: assinaturas (preapproval) sem plano associado.
function empresa_ok() { return ajuste('empresa_nome') && ajuste('empresa_doc') && ajuste('empresa_endereco') && ajuste('empresa_email'); }
function venda_aberta() { return cfg('mp_token') && cfg('mp_segredo') && empresa_ok(); }
function mp($metodo, $caminho, $corpo = null) {
  $c = curl_init((getenv('OPKEY_MP_TESTE') ?: 'https://api.mercadopago.com') . $caminho);
  $h = ['Authorization: Bearer ' . cfg('mp_token'), 'Content-Type: application/json'];
  if ($metodo === 'POST') $h[] = 'X-Idempotency-Key: ' . bin2hex(random_bytes(16));
  curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_HTTPHEADER => $h] + ($corpo ? [CURLOPT_POSTFIELDS => json_encode($corpo)] : []));
  $r = curl_exec($c); $st = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
  if ($st < 200 || $st > 299) { error_log("Opkey MP $metodo $caminho: HTTP $st"); return null; }
  return json_decode($r, true);
}
function criar_assinatura($u, $k) {
  $p = planos()[$k];
  q("INSERT INTO assinaturas (usuario_id, plano, valor, status, criado) VALUES (?, ?, ?, 'pending', NOW())", [$u['id'], $k, $p['valor']]);
  $id = db()->lastInsertId();
  $r = mp('POST', '/preapproval', ['reason' => 'Opkey: ' . $p['nome'], 'external_reference' => 'opkey-' . $id, 'payer_email' => $u['email'], 'back_url' => site() . '/app/index.php?p=assinatura&volta=1',
    'auto_recurring' => ['frequency' => 1, 'frequency_type' => 'months', 'transaction_amount' => round($p['valor'], 2), 'currency_id' => 'BRL'], 'status' => 'pending']);
  if (!$r || empty($r['id']) || empty($r['init_point'])) { q("UPDATE assinaturas SET status = 'erro' WHERE id = ?", [$id]); return null; }
  q('UPDATE assinaturas SET mp_id = ? WHERE id = ?', [$r['id'], $id]);
  return $r['init_point'];
}
// Lê a situação real no Mercado Pago e ajusta o acesso. É a única porta que libera plano pago por assinatura.
function sincronizar($mp_id) {
  $a = um('SELECT * FROM assinaturas WHERE mp_id = ?', [$mp_id]); if (!$a) return false;
  $r = mp('GET', '/preapproval/' . rawurlencode($mp_id)); if (!$r || ($r['id'] ?? '') !== $mp_id) return false;
  $st = $r['status'] ?? 'pending'; $vl = (float)($r['auto_recurring']['transaction_amount'] ?? 0);
  if ($st === 'authorized' && $vl + .001 < (float)$a['valor']) { error_log('Opkey: valor divergente na assinatura ' . $a['id']); return false; }
  // O mês só vale com cobrança aprovada. Antes dela, 2 dias provisórios enquanto o cartão é processado.
  $pg = valor("SELECT MAX(criado) FROM pagamentos WHERE assinatura_id = ? AND status = 'approved'", [$a['id']]);
  $ate = date('Y-m-d H:i:s', $pg ? strtotime('+1 month', strtotime($pg)) : strtotime('+2 days', strtotime($a['criado'])));
  q('UPDATE assinaturas SET status = ?, pago_ate = ?, atualizado = NOW() WHERE id = ?', [$st, $ate, $a['id']]);
  if ($st === 'authorized') {
    q('UPDATE usuarios SET plano = ?, plano_ate = CAST(? AS DATETIME) + INTERVAL 3 DAY WHERE id = ?', [$a['plano'], $ate, $a['usuario_id']]);
    foreach (todos("SELECT * FROM assinaturas WHERE usuario_id = ? AND id <> ? AND status = 'authorized' AND mp_id IS NOT NULL", [$a['usuario_id'], $a['id']]) as $v) // troca de plano: encerra a anterior
      if (mp('PUT', '/preapproval/' . rawurlencode($v['mp_id']), ['status' => 'cancelled'])) q("UPDATE assinaturas SET status = 'cancelled', atualizado = NOW() WHERE id = ?", [$v['id']]);
  } elseif (in_array($st, ['cancelled', 'paused'])) {
    // vale até o fim do período já pago, sem os dias de tolerância
    if (!valor("SELECT COUNT(*) FROM assinaturas WHERE usuario_id = ? AND status = 'authorized'", [$a['usuario_id']])) q('UPDATE usuarios SET plano_ate = ? WHERE id = ? AND plano = ?', [$ate, $a['usuario_id'], $a['plano']]);
  }
  return true;
}
function cancelar_assinatura($a) { if (!mp('PUT', '/preapproval/' . rawurlencode($a['mp_id']), ['status' => 'cancelled'])) return false; return sincronizar($a['mp_id']); }
function assinatura_ativa($uid) { return um("SELECT * FROM assinaturas WHERE usuario_id = ? AND status = 'authorized' ORDER BY id DESC LIMIT 1", [$uid]); }
function assinatura_valida($assin, $req, $id) { // confere o x-signature
  $p = []; foreach (explode(',', (string)$assin) as $x) { $y = explode('=', trim($x), 2); if (count($y) === 2) $p[$y[0]] = $y[1]; }
  if (empty($p['ts']) || empty($p['v1']) || !cfg('mp_segredo')) return false;
  $m = ($id !== '' ? 'id:' . strtolower($id) . ';' : '') . ($req !== '' ? "request-id:$req;" : '') . 'ts:' . $p['ts'] . ';';
  return hash_equals(hash_hmac('sha256', $m, cfg('mp_segredo')), $p['v1']);
}

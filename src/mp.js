// Mercado Pago: assinaturas (preapproval) sem plano associado.
const crypto = require('crypto');
const db = require('./banco');
const { site, ts, sql, igual } = require('./util');
const { planos } = require('./regras');
const { notificar, equipe } = require('./notificar');
const nomeDe = async uid => await db.valor('SELECT nome FROM usuarios WHERE id = ?', [uid]);
const env = process.env;
async function mp(metodo, caminho, corpo) {
  try {
    const r = await fetch((env.MP_URL_TESTE || 'https://api.mercadopago.com') + caminho, { method: metodo, signal: AbortSignal.timeout(20000), headers: { Authorization: 'Bearer ' + env.MP_ACCESS_TOKEN, 'Content-Type': 'application/json', ...(metodo === 'POST' ? { 'X-Idempotency-Key': crypto.randomUUID() } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    if (!r.ok) { console.error(`Opkey MP ${metodo} ${caminho}: HTTP ${r.status}`); return null; }
    return await r.json();
  } catch (x) { console.error(`Opkey MP ${metodo} ${caminho}: ${x.name}`); return null; }
}
const mais = (d, meses) => { const x = new Date(d), n = x.getDate(); x.setMonth(x.getMonth() + meses); if (x.getDate() !== n) x.setDate(0); return x; };
async function criarAssinatura(u, k, valor, cupomId) {
  const p = { ...(await planos())[k] }; if (valor) p.valor = valor;
  const id = (await db.q("INSERT INTO assinaturas (usuario_id, plano, valor, status, cupom_id, criado) VALUES (?, ?, ?, 'pending', ?, NOW())", [u.id, k, p.valor, cupomId || null])).insertId;
  const r = await mp('POST', '/preapproval', { reason: 'Opkey: ' + p.nome, external_reference: 'opkey-' + id, payer_email: u.email, back_url: site() + '/app/assinatura?volta=1', auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: Number(p.valor.toFixed(2)), currency_id: 'BRL' }, status: 'pending' });
  if (!r?.id || !r.init_point) { await db.q("UPDATE assinaturas SET status = 'erro' WHERE id = ?", [id]); return null; }
  await db.q('UPDATE assinaturas SET mp_id = ? WHERE id = ?', [r.id, id]);
  return r.init_point;
}
// Lê a situação real no Mercado Pago e ajusta o acesso. É a única porta que libera plano pago por assinatura.
async function sincronizar(mpId) {
  const a = await db.um('SELECT * FROM assinaturas WHERE mp_id = ?', [mpId]); if (!a) return false;
  const r = await mp('GET', '/preapproval/' + encodeURIComponent(mpId)); if (!r || r.id !== mpId) return false;
  const st = String(r.status || 'pending').slice(0, 20);
  if (st === 'authorized' && Number(r.auto_recurring?.transaction_amount || 0) + .001 < Number(a.valor)) { console.error('Opkey: valor divergente na assinatura ' + a.id); return false; }
  // O mês só vale com cobrança aprovada. Antes dela, 2 dias provisórios enquanto o cartão é processado.
  const pg = await db.valor("SELECT MAX(criado) FROM pagamentos WHERE assinatura_id = ? AND status = 'approved'", [a.id]);
  const ate = sql(pg ? mais(ts(pg), 1) : ts(a.criado) + 2 * 864e5);
  await db.q('UPDATE assinaturas SET status = ?, pago_ate = ?, atualizado = NOW() WHERE id = ?', [st, ate, a.id]);
  if (!a.usuario_id) return true;
  if (st !== a.status) {
    const n = (await planos())[a.plano]?.nome || 'Opkey';
    if (st === 'authorized') { await notificar(a.usuario_id, { categoria: 'pagamentos', titulo: 'Assinatura ativa: ' + n, texto: 'Seu plano já está liberado. Bons estudos!', link: '/app/painel', botao: 'Ir estudar', icone: 'assinatura', chave: 'assin-ok:' + a.id }); await equipe([], { categoria: 'pagamentos', titulo: 'Nova assinatura', texto: `${await nomeDe(a.usuario_id)}: ${n}`, link: '/app/admin-aluno?id=' + a.usuario_id, icone: 'dinheiro', chave: 'assin-nova:' + a.id }); }
    if (st === 'cancelled' && a.status === 'authorized') { await notificar(a.usuario_id, { categoria: 'pagamentos', titulo: 'Assinatura cancelada', texto: `A renovação parou. Seu acesso vai até ${ate.slice(0, 10).split('-').reverse().join('/')}.`, link: '/app/assinatura', botao: 'Ver assinatura', icone: 'assinatura', chave: 'assin-fim:' + a.id }); await equipe([], { categoria: 'pagamentos', titulo: 'Assinatura cancelada', texto: `${await nomeDe(a.usuario_id)}: ${n}`, link: '/app/admin-aluno?id=' + a.usuario_id, icone: 'alerta', chave: 'assin-canc:' + a.id }); }
  }
  if (st === 'authorized') {
    await db.q('UPDATE usuarios SET plano = ?, plano_ate = ? WHERE id = ?', [a.plano, sql(ts(ate) + 3 * 864e5), a.usuario_id]);
    for (const v of await db.todos("SELECT * FROM assinaturas WHERE usuario_id = ? AND id <> ? AND status = 'authorized' AND mp_id IS NOT NULL", [a.usuario_id, a.id])) // troca de plano: encerra a anterior
      if (await mp('PUT', '/preapproval/' + encodeURIComponent(v.mp_id), { status: 'cancelled' })) await db.q("UPDATE assinaturas SET status = 'cancelled', atualizado = NOW() WHERE id = ?", [v.id]);
  } else if (['cancelled', 'paused'].includes(st) && !await db.valor("SELECT COUNT(*) FROM assinaturas WHERE usuario_id = ? AND status = 'authorized'", [a.usuario_id]))
    await db.q('UPDATE usuarios SET plano_ate = ? WHERE id = ? AND plano = ?', [ate, a.usuario_id, a.plano]); // vale até o fim do período pago
  return true;
}
const registrarPagamento = (a, r) => db.q("INSERT INTO pagamentos (usuario_id, assinatura_id, mp_id, valor, status, criado) VALUES (?, ?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE criado = IF(status <> 'approved' AND VALUES(status) = 'approved', NOW(), criado), status = VALUES(status)", [a.usuario_id, a.id, String(r.id), Number(r.transaction_amount || 0), String(r.payment?.status || r.status || '').slice(0, 30)]);
// Rede de segurança: se um aviso não chegar, consulta as cobranças da assinatura.
async function reconciliar(a) {
  const r = await mp('GET', '/authorized_payments/search?preapproval_id=' + encodeURIComponent(a.mp_id));
  for (const x of r?.results || []) if (x.preapproval_id === a.mp_id) await registrarPagamento(a, x);
  return sincronizar(a.mp_id);
}
const cancelarAssinatura = async a => !!await mp('PUT', '/preapproval/' + encodeURIComponent(a.mp_id), { status: 'cancelled' }) && sincronizar(a.mp_id);
const assinaturaAtiva = uid => db.um("SELECT * FROM assinaturas WHERE usuario_id = ? AND status = 'authorized' ORDER BY id DESC LIMIT 1", [uid]);
function assinaturaValida(assin, reqId, id) { // confere o x-signature
  const p = Object.fromEntries(String(assin || '').split(',').map(x => x.trim().split('=')).filter(x => x.length === 2));
  if (!p.ts || !p.v1 || !env.MP_WEBHOOK_SECRET) return false;
  const m = `id:${id.toLowerCase()};` + (reqId ? `request-id:${reqId};` : '') + `ts:${p.ts};`;
  return igual(crypto.createHmac('sha256', env.MP_WEBHOOK_SECRET).update(m).digest('hex'), p.v1);
}
// Serviço avulso: um pagamento só
async function pagarPedido(u, p) {
  const v = site() + '/app/pedido?id=' + p.id, r = await mp('POST', '/checkout/preferences', { items: [{ id: String(p.servico_id || p.id), title: 'Opkey: ' + p.nome, quantity: 1, currency_id: 'BRL', unit_price: Number(p.valor) }], payer: { email: u.email }, external_reference: 'pedido-' + p.id, back_urls: { success: v, pending: v, failure: v }, auto_return: 'approved', notification_url: site() + '/app/webhook' });
  return r?.init_point || null;
}
async function pagoPedido(id, mpId) { // confirma o pagamento e avisa os dois lados, uma vez só
  const r = await db.q("UPDATE pedidos SET status = 'pago', pago_em = NOW(), atualizado = NOW(), mp_id = COALESCE(?, mp_id) WHERE id = ? AND status = 'aguardando_pagamento'", [mpId || null, id]); if (!r.affectedRows) return false;
  const p = await db.um('SELECT * FROM pedidos WHERE id = ?', [id]); if (p.creditos && p.usuario_id && (await db.q('UPDATE pedidos SET creditado = 1 WHERE id = ? AND creditado = 0', [id])).affectedRows) await db.q('UPDATE usuarios SET creditos = creditos + ? WHERE id = ?', [p.creditos, p.usuario_id]);
  await db.q("INSERT INTO pedido_eventos (pedido_id, tipo, texto, criado) VALUES (?, 'status', 'Pagamento confirmado', NOW())", [id]);
  if (p.usuario_id) await notificar(p.usuario_id, { categoria: 'pagamentos', titulo: 'Pagamento confirmado', texto: `${p.nome}. ${p.creditos ? 'Sua correção já está disponível em Redação.' : 'Vamos começar e você acompanha tudo pela página do pedido.'}`, link: '/app/pedido?id=' + id, botao: 'Ver pedido', icone: 'pedido', chave: 'pedido-pago:' + id });
  await equipe(['mentor', 'atendimento'], { categoria: 'suporte', titulo: 'Pedido pago: ' + p.nome, texto: `${await nomeDe(p.usuario_id) || 'Cliente'}. Já pode começar.`, link: '/app/equipe-pedido?id=' + id, botao: 'Abrir pedido', icone: 'pedido', chave: 'pedido-pago-eq:' + id });
  return true;
}
async function webhook(req, res) {
  const id = String(req.query['data.id'] || ''), tipo = req.query.type || req.query.topic;
  if (!/^[\w-]{1,80}$/.test(id) || !assinaturaValida(req.get('x-signature'), req.get('x-request-id'), id)) return res.status(401).end();
  let ok = true;
  if (tipo === 'subscription_preapproval') { if (await db.um('SELECT id FROM assinaturas WHERE mp_id = ?', [id])) ok = await sincronizar(id); }
  else if (tipo === 'subscription_authorized_payment') {
    const r = await mp('GET', '/authorized_payments/' + encodeURIComponent(id)); ok = !!r;
    const a = r && await db.um('SELECT * FROM assinaturas WHERE mp_id = ?', [String(r.preapproval_id || '')]);
    if (a) { await registrarPagamento(a, { ...r, id }); ok = await sincronizar(a.mp_id); }
  }
  else if (tipo === 'payment') {
    const r = await mp('GET', '/v1/payments/' + encodeURIComponent(id)); ok = !!r; const m = /^pedido-(\d+)$/.exec(r?.external_reference || ''), p = m && await db.um('SELECT * FROM pedidos WHERE id = ?', [m[1]]);
    if (p && r.status === 'approved') { if (Number(r.transaction_amount) + .001 < Number(p.valor)) console.error('Opkey: valor divergente no pedido ' + p.id); else await pagoPedido(p.id, id); }
    if (p && ['refunded', 'charged_back'].includes(r.status)) await equipe([], { categoria: 'pagamentos', titulo: 'Pagamento devolvido', texto: `Pedido ${p.id}: ${p.nome}. Confira no Mercado Pago.`, link: '/app/equipe-pedido?id=' + p.id, icone: 'alerta', chave: `pedido-${r.status}:${p.id}` });
  }
  res.status(ok ? 200 : 500).end();
}
module.exports = { criarAssinatura, sincronizar, reconciliar, cancelarAssinatura, assinaturaAtiva, webhook, pagarPedido, pagoPedido };

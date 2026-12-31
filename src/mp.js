// Mercado Pago: assinaturas (preapproval) sem plano associado.
const crypto = require('crypto');
const db = require('./banco');
const { site, ts, sql, igual, url } = require('./util');
const { planos, planoDe, cupomGasto } = require('./regras');
const { notificar, equipe } = require('./notificar');
const nomeDe = async uid => await db.valor('SELECT nome FROM usuarios WHERE id = ?', [uid]);
const env = process.env;
const D = require('./demo'), paradas = new Set();
async function mp(metodo, caminho, corpo, chave) {
  if (D.ativo()) { const id = decodeURIComponent(caminho.split('/').pop().split('?')[0]); if (metodo === 'PUT') { paradas.add(id); return {}; } if (metodo === 'GET' && caminho.startsWith('/preapproval/')) return { id, status: paradas.has(id) ? 'cancelled' : 'authorized', auto_recurring: { transaction_amount: 1e6 } }; return caminho.endsWith('/refunds') ? {} : null; } // na apresentação nada sai daqui
  try {
    const r = await fetch((env.MP_URL_TESTE || 'https://api.mercadopago.com') + caminho, { method: metodo, signal: AbortSignal.timeout(20000), headers: { Authorization: 'Bearer ' + env.MP_ACCESS_TOKEN, 'Content-Type': 'application/json', ...(metodo === 'POST' ? { 'X-Idempotency-Key': chave || crypto.randomUUID() } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    if (!r.ok) { console.error(`Opkey MP ${metodo} ${caminho.split('?')[0]}: HTTP ${r.status}`); return null; }
    return await r.json();
  } catch (x) { console.error(`Opkey MP ${metodo} ${caminho.split('?')[0]}: ${x.name}`); return null; }
}
const mais = (d, meses) => { const x = new Date(d), n = x.getDate(); x.setMonth(x.getMonth() + meses); if (x.getDate() !== n) x.setDate(0); return x; };
const DIA = 864e5;
// Quem troca de plano não perde o que já pagou: o valor que sobra vira dias no plano novo.
async function saldoDias(u, k, d0 = db) {
  const at = planoDe(u); if (at === 'gratis') return 0;
  const as = await assinaturaAtiva(u.id, d0); let ate = ts(u.plano_ate);
  if (as) { if (!await d0.valor("SELECT COUNT(*) FROM pagamentos WHERE assinatura_id = ? AND status = 'approved'", [as.id])) return 0; ate = Math.min(ate, ts(as.pago_ate)); }
  const pl = await planos(), d = (ate - Date.now()) / DIA; if (d < 1 || !(pl[k].valor > 0)) return 0;
  return Math.min(700, Math.floor(d * (at === k ? 1 : pl[at].valor / pl[k].valor)));
}
async function criarAssinatura(u, k, valor, cupomId, emailMp) {
  const p = { ...(await planos())[k] }; if (valor) p.valor = valor;
  const sd = await saldoDias(u, k), ini = sd ? (planoDe(u) === k && !await assinaturaAtiva(u.id) ? ts(u.plano_ate) : Date.now() + sd * DIA) : 0;
  const id = (await db.q("INSERT INTO assinaturas (usuario_id, plano, valor, status, cupom_id, inicio, criado) VALUES (?, ?, ?, 'pending', ?, ?, NOW())", [u.id, k, p.valor, cupomId || null, ini ? sql(ini) : null])).insertId;
  if (D.ativo()) { await db.q('UPDATE assinaturas SET mp_id = ? WHERE id = ?', ['ex-n' + id, id]); return url('demo-pagar', { ref: 'assina-' + id }); }
  const r = await mp('POST', '/preapproval', { reason: 'Opkey: ' + p.nome, external_reference: 'opkey-' + id, payer_email: emailMp || u.email_mp || u.email, back_url: site() + '/app/assinatura?volta=1', auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: Number(p.valor.toFixed(2)), currency_id: 'BRL', ...(ini ? { start_date: new Date(ini).toISOString() } : {}) }, status: 'pending' });
  if (!r?.id || !r.init_point) { await db.q("UPDATE assinaturas SET status = 'erro' WHERE id = ?", [id]); return null; }
  await db.q('UPDATE assinaturas SET mp_id = ? WHERE id = ?', [r.id, id]);
  return r.init_point;
}
// Lê a situação real no Mercado Pago e ajusta o acesso. É a única porta que libera plano pago por assinatura.
async function sincronizar(mpId) {
  const a = await db.um('SELECT * FROM assinaturas WHERE mp_id = ?', [mpId]); if (!a) return false;
  const r = await mp('GET', '/preapproval/' + encodeURIComponent(mpId)); if (!r || r.id !== mpId) return false;
  const st = String(r.status || 'pending').slice(0, 20);
  if (st === 'authorized' && Number(r.auto_recurring?.transaction_amount || 0) + .001 < Number(a.valor)) { console.error('Opkey: valor divergente na assinatura ' + a.id); await equipe([], { categoria: 'pagamentos', titulo: 'Assinatura com valor diferente', texto: `${await nomeDe(a.usuario_id) || 'Conta excluída'}: o Mercado Pago informou um valor menor que o do plano. O acesso não foi liberado.`, link: '/app/admin-mp', icone: 'alerta', chave: 'assin-valor:' + a.id }); return true; }
  // O mês só vale com cobrança aprovada. Antes dela, 2 dias provisórios enquanto o cartão é processado.
  const pg = await db.valor("SELECT MAX(criado) FROM pagamentos WHERE assinatura_id = ? AND status = 'approved'", [a.id]);
  const ate = sql(pg ? mais(ts(pg), 1) : a.inicio ? ts(a.inicio) + (st === 'authorized' ? 2 * DIA : 0) : ts(a.criado) + 2 * DIA);
  await db.q('UPDATE assinaturas SET status = ?, pago_ate = ?, atualizado = NOW() WHERE id = ?', [st, ate, a.id]);
  if (!a.usuario_id || a.encerrar) return true;
  if (st !== a.status) {
    const n = (await planos())[a.plano]?.nome || 'Opkey';
    if (st === 'authorized') { await notificar(a.usuario_id, { categoria: 'pagamentos', titulo: 'Assinatura ativa: ' + n, texto: a.inicio ? `Seu plano já está liberado. A primeira cobrança será em ${a.inicio.slice(0, 10).split('-').reverse().join('/')}.` : 'Seu plano já está liberado. Bons estudos!', link: '/app/beneficios', botao: 'Ver o que foi liberado', icone: 'assinatura', chave: 'assin-ok:' + a.id }); await equipe([], { categoria: 'pagamentos', titulo: 'Nova assinatura', texto: `${await nomeDe(a.usuario_id)}: ${n}`, link: '/app/admin-aluno?id=' + a.usuario_id, icone: 'dinheiro', chave: 'assin-nova:' + a.id }); }
    if (st === 'cancelled' && a.status === 'authorized') { await notificar(a.usuario_id, { categoria: 'pagamentos', titulo: 'Assinatura cancelada', texto: `A renovação parou. Seu acesso vai até ${ate.slice(0, 10).split('-').reverse().join('/')}.`, link: '/app/assinatura', botao: 'Ver assinatura', icone: 'assinatura', chave: 'assin-fim:' + a.id }); await equipe([], { categoria: 'pagamentos', titulo: 'Assinatura cancelada', texto: `${await nomeDe(a.usuario_id)}: ${n}`, link: '/app/admin-aluno?id=' + a.usuario_id, icone: 'alerta', chave: 'assin-canc:' + a.id }); }
  }
  if (st === 'authorized') {
    const fim = sql(ts(ate) + 3 * DIA); // nunca encurta um período do mesmo plano já pago por fora
    await db.q('UPDATE usuarios SET plano_ate = IF(plano = ? AND plano_ate > ?, plano_ate, ?), plano = ? WHERE id = ?', [a.plano, fim, fim, a.plano, a.usuario_id]);
    for (const v of await db.todos("SELECT * FROM assinaturas WHERE usuario_id = ? AND id <> ? AND status = 'authorized' AND mp_id IS NOT NULL", [a.usuario_id, a.id])) // troca de plano: encerra a anterior
      await encerrar(v);
  } else if (['cancelled', 'paused'].includes(st) && !['authorized', 'paused'].includes(a.status)) { // aviso atrasado: só acrescenta, nunca tira
    if (pg) await db.q('UPDATE usuarios SET plano_ate = GREATEST(plano_ate, ?) WHERE id = ? AND plano = ?', [ate, a.usuario_id, a.plano]);
  } else if (['cancelled', 'paused'].includes(st) && !await db.valor("SELECT COUNT(*) FROM assinaturas WHERE usuario_id = ? AND status = 'authorized'", [a.usuario_id]))
    await db.q('UPDATE usuarios SET plano_ate = ? WHERE id = ? AND plano = ?', [ate, a.usuario_id, a.plano]); // vale até o fim do período pago
  return true;
}
async function registrarPagamento(a, r) {
  const st = String(r.payment?.status || r.status || '').slice(0, 30), n = (await planos())[a.plano]?.nome || 'Opkey';
  await db.q("INSERT INTO pagamentos (usuario_id, assinatura_id, mp_id, valor, status, nome, pagamento_id, meio, criado) VALUES (?, ?, ?, ?, ?, ?, ?, 'cartão', NOW()) ON DUPLICATE KEY UPDATE criado = IF(status <> 'approved' AND VALUES(status) = 'approved', NOW(), criado), status = IF(status IN ('refunded', 'charged_back'), status, VALUES(status)), pagamento_id = COALESCE(VALUES(pagamento_id), pagamento_id)", [a.usuario_id, a.id, String(r.id), Number(r.transaction_amount || 0), st, 'Mensalidade: ' + n, r.payment?.id ? String(r.payment.id) : null]);
  if (st === 'rejected' && a.usuario_id) await notificar(a.usuario_id, { categoria: 'pagamentos', titulo: 'A cobrança do seu plano não passou', texto: `O banco recusou a mensalidade de ${n}. O Mercado Pago tenta de novo nos próximos dias. Para não perder o acesso, confira o cartão ou pague um mês por Pix.`, link: '/app/assinatura', botao: 'Resolver agora', icone: 'alerta', chave: 'cobranca-falhou:' + r.id });
}
// Rede de segurança: se um aviso não chegar, consulta as cobranças da assinatura.
async function reconciliar(a) {
  const r = await mp('GET', '/authorized_payments/search?preapproval_id=' + encodeURIComponent(a.mp_id));
  for (const x of r?.results || []) if (x.preapproval_id === a.mp_id) await registrarPagamento(a, x);
  return sincronizar(a.mp_id);
}
const cancelarAssinatura = async a => !!await mp('PUT', '/preapproval/' + encodeURIComponent(a.mp_id), { status: 'cancelled' }) && sincronizar(a.mp_id);
// "encerrar" marca a renovação que já foi substituída ou devolvida: ela não dá nem tira acesso, só falta parar no Mercado Pago.
const assinaturaAtiva = (uid, d = db) => d.um("SELECT * FROM assinaturas WHERE usuario_id = ? AND status = 'authorized' AND encerrar = 0 ORDER BY id DESC LIMIT 1", [uid]);
async function encerrar(a) {
  await db.q('UPDATE assinaturas SET encerrar = 1 WHERE id = ?', [a.id]); if (!a.mp_id) return true;
  const ok = !!await mp('PUT', '/preapproval/' + encodeURIComponent(a.mp_id), { status: 'cancelled' }) || (await mp('GET', '/preapproval/' + encodeURIComponent(a.mp_id)))?.status === 'cancelled'; if (ok) await db.q("UPDATE assinaturas SET status = 'cancelled', atualizado = NOW() WHERE id = ?", [a.id]);
  else await equipe([], { categoria: 'pagamentos', titulo: 'Renovação antiga ainda ativa', texto: 'O Mercado Pago não respondeu ao cancelamento. A Opkey tenta de novo de hora em hora.', link: '/app/admin-aluno?id=' + a.usuario_id, icone: 'alerta', chave: 'encerrar:' + a.id });
  return ok;
}
function assinaturaValida(assin, reqId, id) { // confere o x-signature
  const p = Object.fromEntries(String(assin || '').split(',').map(x => x.trim().split('=')).filter(x => x.length === 2));
  if (!p.ts || !p.v1 || !env.MP_WEBHOOK_SECRET) return false;
  const m = `id:${id.toLowerCase()};` + (reqId ? `request-id:${reqId};` : '') + `ts:${p.ts};`;
  return igual(crypto.createHmac('sha256', env.MP_WEBHOOK_SECRET).update(m).digest('hex'), p.v1);
}
// ---------- Pagamento único: Pix, cartão ou boleto ----------
const MEIO = r => ({ pix: 'Pix', bank_transfer: 'Pix', credit_card: 'cartão', debit_card: 'cartão de débito', ticket: 'boleto', account_money: 'saldo Mercado Pago', prepaid_card: 'cartão pré-pago' }[r.payment_method_id] || { bank_transfer: 'Pix', credit_card: 'cartão', debit_card: 'cartão de débito', ticket: 'boleto', account_money: 'saldo Mercado Pago', prepaid_card: 'cartão pré-pago' }[r.payment_type_id] || '');
async function abrirCheckout(u, { ref, item, nome, valor, volta, parcelas }) {
  if (D.ativo()) return url('demo-pagar', { ref });
  const f = new Date(Date.now() + 3 * DIA).toISOString(), r = await mp('POST', '/checkout/preferences', { items: [{ id: String(item), title: ('Opkey: ' + nome).slice(0, 250), quantity: 1, currency_id: 'BRL', unit_price: Number(Number(valor).toFixed(2)) }], payer: { email: u.email }, external_reference: ref, statement_descriptor: 'OPKEY', back_urls: { success: volta, pending: volta, failure: volta }, auto_return: 'approved', payment_methods: { installments: parcelas }, expires: true, expiration_date_to: f, date_of_expiration: f });
  return r?.init_point || null;
}
async function pagarPedido(u, p) {
  const l = await abrirCheckout(u, { ref: 'pedido-' + p.id, item: p.servico_id || p.id, nome: p.nome, valor: p.valor, volta: site() + `/app/pedido?id=${p.id}&volta=1`, parcelas: 12 });
  if (l) await db.q('UPDATE pedidos SET checkout = NOW() WHERE id = ?', [p.id]); return l;
}
// Plano por período ou curso avulso. Devolve o endereço para onde o aluno vai.
async function comprar(u, x) {
  const id = (await db.q('INSERT INTO compras (usuario_id, tipo, plano, meses, curso_id, nome, valor, cupom_id, criado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())', [u.id, x.tipo, x.plano || '', x.meses || 0, x.curso || null, x.nome, x.valor, x.cupom || null])).insertId;
  if (x.valor === 0) return await liberar(id, {}) ? x.volta : null;
  const l = await abrirCheckout(u, { ref: 'compra-' + id, item: 'compra-' + id, nome: x.nome, valor: x.valor, volta: site() + `/app/pagamento?id=${id}`, parcelas: x.meses === 1 ? 1 : 12 });
  await db.q('UPDATE compras SET status = ?, link = ? WHERE id = ?', [l ? 'pendente' : 'erro', l || '', id]); return l;
}
async function liberar(id, r) { // uma vez só por compra. Pagamento e acesso são gravados juntos: ou os dois, ou nenhum
  await planos(); const f = await db.tx(async d => {
    const x = await d.um('SELECT * FROM compras WHERE id = ? FOR UPDATE', [id]); if (!x || ['pago', 'devolvido'].includes(x.status)) return null;
    if (!r.id && x.cupom_id) { await d.um('SELECT id FROM cupons WHERE id = ? FOR UPDATE', [x.cupom_id]); if (await cupomGasto(x.cupom_id, x.usuario_id, d)) { await d.q("UPDATE compras SET status = 'erro' WHERE id = ?", [id]); return null; } }
    const u = x.usuario_id && await d.um('SELECT * FROM usuarios WHERE id = ? FOR UPDATE', [x.usuario_id]);
    await d.q("UPDATE compras SET status = 'pago', pago_em = NOW(), mp_id = ?, meio = ? WHERE id = ?", [r.id ? String(r.id) : null, r.id ? MEIO(r) : 'cupom', id]);
    if (r.id) await d.q("INSERT INTO pagamentos (usuario_id, compra_id, mp_id, pagamento_id, valor, status, nome, meio, criado) VALUES (?, ?, ?, ?, ?, 'approved', ?, ?, NOW()) ON DUPLICATE KEY UPDATE status = 'approved'", [x.usuario_id, id, 'pay-' + r.id, String(r.id), Number(r.transaction_amount), x.nome, MEIO(r)]);
    if (!u) return { x }; if (x.tipo === 'curso') { if (x.curso_id) await d.q('INSERT IGNORE INTO acessos VALUES (?, ?, NOW())', [u.id, x.curso_id]); return { x, u }; }
    const mesmo = planoDe(u) === x.plano, base = mesmo ? ts(u.plano_ate) : Date.now() + await saldoDias(u, x.plano, d) * DIA, fim = mais(base, x.meses), v = await assinaturaAtiva(u.id, d);
    await d.q('UPDATE usuarios SET plano = ?, plano_ate = ? WHERE id = ?', [x.plano, sql(fim), u.id]); await d.q('UPDATE compras SET dias = ? WHERE id = ?', [Math.round((fim - base) / DIA), id]);
    if (v) await d.q('UPDATE assinaturas SET encerrar = 1 WHERE id = ?', [v.id]); return { x, u, fim, v };
  });
  if (!f) return false; const { x, u, fim, v } = f;
  if (!u) { await equipe([], { categoria: 'pagamentos', titulo: 'Pagamento sem aluno', texto: `${x.nome}: a conta foi excluída antes da confirmação.`, link: '/app/admin-financeiro', icone: 'alerta', chave: 'compra-orfa:' + id }); return true; }
  if (v) await encerrar(v); // evita cobrar a renovação antiga junto com o período novo
  const curso = x.tipo === 'curso', texto = curso ? 'O curso já está liberado, sem prazo para terminar.' : `Seu acesso vai até ${sql(fim, false).split('-').reverse().join('/')}.${v ? ' A renovação automática antiga foi encerrada.' : ''} Bons estudos!`, link = curso ? '/app/curso?id=' + x.curso_id : '/app/painel';
  await notificar(u.id, { categoria: 'pagamentos', titulo: 'Pagamento confirmado: ' + x.nome, texto, link, botao: 'Ir estudar', icone: 'assinatura', chave: 'compra-ok:' + id });
  await equipe([], { categoria: 'pagamentos', titulo: 'Venda: ' + x.nome, texto: `${u.nome}, R$ ${String(Number(x.valor).toFixed(2)).replace('.', ',')}`, link: '/app/admin-aluno?id=' + u.id, icone: 'dinheiro', chave: 'compra-venda:' + id });
  return true;
}
// Recebe o pagamento como está no Mercado Pago e aplica o efeito. Webhook, volta do checkout e conferência passam por aqui.
async function aplicar(r) {
  const id = String(r.id), m = /^(pedido|compra)-(\d+)$/.exec(r.external_reference || ''), fim = ['refunded', 'charged_back'].includes(r.status);
  const ja = await db.um('SELECT * FROM pagamentos WHERE pagamento_id = ?', [id]); if (ja && fim) return desfazer('p', ja, r.status);
  if (!m) { // mensalidade avisada como pagamento comum: consulta a assinatura inteira
    const n = /^opkey-(\d+)$/.exec(r.external_reference || ''), a = n && r.status === 'approved' && await db.um('SELECT * FROM assinaturas WHERE id = ? AND mp_id IS NOT NULL', [n[1]]); if (a) await reconciliar(a); return; }
  const t = m[1] === 'pedido', x = await db.um(`SELECT * FROM ${t ? 'pedidos' : 'compras'} WHERE id = ?`, [m[2]]); if (!x) return;
  if (t && fim && x.mp_id === id) return desfazer('d', x, r.status);
  if (r.status === 'approved') {
    if (Number(r.transaction_amount) + .001 < Number(x.valor) || (r.currency_id && r.currency_id !== 'BRL')) return console.error(`Opkey: valor divergente ${t ? 'no pedido' : 'na compra'} ${x.id}`);
    const novo = t ? await pagoPedido(x.id, id, MEIO(r)) : await liberar(x.id, r);
    if (!novo && x.mp_id !== id && !(t && x.devolvido)) await equipe([], { categoria: 'pagamentos', titulo: t && x.status === 'cancelado' ? 'Pagamento de pedido cancelado' : 'Pagamento em dobro', texto: `${x.nome}, pagamento ${id}. Confira e devolva pelo Mercado Pago, se for o caso.`, link: t ? '/app/equipe-pedido?id=' + x.id : '/app/admin-financeiro', icone: 'alerta', chave: 'dobro:' + id });
  } else if (!t && ['pending', 'in_process', 'authorized'].includes(r.status)) await db.q("UPDATE compras SET status = 'processando', meio = ? WHERE id = ? AND status = 'pendente'", [MEIO(r), x.id]);
  else if (!t && ['rejected', 'cancelled'].includes(r.status)) await db.q("UPDATE compras SET status = 'pendente' WHERE id = ? AND status = 'processando'", [x.id]);
}
async function procurar(ref) { const r = await mp('GET', '/v1/payments/search?sort=date_created&criteria=desc&external_reference=' + encodeURIComponent(ref)); for (const x of [...(r?.results || [])].reverse()) if (x.external_reference === ref) await aplicar(x); return !!r; }
// Desfaz o que o pagamento liberou. t: 'p' mensalidade, plano ou curso; 'd' serviço.
async function desfazer(t, x, st) {
  if (t === 'd') {
    if (!await db.tx(async d => {
      const p = await d.um('SELECT * FROM pedidos WHERE id = ? FOR UPDATE', [x.id]); if (!p || p.devolvido) return false; await d.q("UPDATE pedidos SET devolvido = NOW(), status = 'cancelado', atualizado = NOW() WHERE id = ?", [x.id]);
      if (p.creditado && p.creditos && p.usuario_id) await d.q('UPDATE usuarios SET creditos = GREATEST(0, CAST(creditos AS SIGNED) - ?) WHERE id = ?', [p.creditos, p.usuario_id]);
      await d.q("INSERT INTO pedido_eventos (pedido_id, equipe, tipo, texto, criado) VALUES (?, 1, 'status', 'Pagamento devolvido', NOW())", [x.id]); return true;
    })) return;
  } else {
    if (!await db.tx(async d => {
      if (!(await d.q("UPDATE pagamentos SET status = ? WHERE id = ? AND status = 'approved'", [st, x.id])).affectedRows) return false; if (!x.compra_id) return true;
      const k = await d.um('SELECT * FROM compras WHERE id = ? FOR UPDATE', [x.compra_id]); await d.q("UPDATE compras SET status = 'devolvido' WHERE id = ?", [x.compra_id]);
      if (k?.tipo === 'curso' && k.curso_id && k.usuario_id) await d.q('DELETE FROM acessos WHERE usuario_id = ? AND curso_id = ?', [k.usuario_id, k.curso_id]);
      if (k?.tipo === 'plano' && k.usuario_id) await d.q('UPDATE usuarios SET plano_ate = plano_ate - INTERVAL ? DAY WHERE id = ? AND plano = ?', [k.dias, k.usuario_id, k.plano]); return true;
    })) return;
    if (!x.compra_id && x.assinatura_id) {
      const a = await db.um('SELECT * FROM assinaturas WHERE id = ?', [x.assinatura_id]), parou = !a?.mp_id || (a.status === 'authorized' ? await encerrar(a) : await sincronizar(a.mp_id));
      if (x.usuario_id && a) {
        const pg = await db.valor("SELECT MAX(criado) FROM pagamentos WHERE assinatura_id = ? AND status = 'approved'", [a.id]), depois = await db.valor("SELECT COUNT(*) FROM compras WHERE usuario_id = ? AND tipo = 'plano' AND status = 'pago' AND pago_em > ?", [x.usuario_id, x.criado]);
        if (depois) await db.q('UPDATE usuarios SET plano_ate = plano_ate - INTERVAL 1 MONTH WHERE id = ? AND plano = ?', [x.usuario_id, a.plano]);
        else await db.q('UPDATE usuarios SET plano_ate = LEAST(plano_ate, ?) WHERE id = ? AND plano = ?', [sql(Math.max(Date.now(), a.inicio ? ts(a.inicio) : 0, pg ? mais(ts(pg), 1) : 0)), x.usuario_id, a.plano]);
      }
      if (!parou && a) await db.q('UPDATE assinaturas SET encerrar = 1 WHERE id = ?', [a.id]); }
  }
  if (x.usuario_id) await notificar(x.usuario_id, { categoria: 'pagamentos', titulo: 'Pagamento devolvido', texto: `${x.nome}. O Mercado Pago devolve pelo mesmo meio que você usou. No cartão, pode levar até a próxima fatura.`, link: t === 'd' ? '/app/pedido?id=' + x.id : '/app/assinatura', botao: 'Ver detalhes', icone: 'dinheiro', chave: `devolvido:${t}:${x.id}` });
  await equipe([], { categoria: 'pagamentos', titulo: st === 'charged_back' ? 'Pagamento contestado no cartão' : 'Pagamento devolvido', texto: x.nome, link: url('admin-pagamento', { t, id: x.id }), icone: 'alerta', chave: `devolvido-g:${t}:${x.id}` });
}
// Devolução total, pedida pela gestão. A chave fixa impede devolver duas vezes.
async function devolver(t, x) {
  const id = t === 'd' ? x.mp_id : x.pagamento_id; if (!id) return false;
  if (!await mp('POST', `/v1/payments/${encodeURIComponent(id)}/refunds`, {}, `opkey-devolucao-${id}`)) return false;
  await desfazer(t, x, 'refunded'); return true;
}
const conta = async () => { const r = env.MP_ACCESS_TOKEN && await mp('GET', '/users/me'); return r && { nome: r.nickname || r.email || String(r.id), pais: r.site_id, teste: String(env.MP_ACCESS_TOKEN).startsWith('TEST-') || (r.tags || []).includes('test_user') }; };
// De hora em hora, procura o que ficou sem resposta. Cobre avisos perdidos.
async function conferir() {
  if (!env.MP_ACCESS_TOKEN) return; const n = Math.floor(Date.now() / 1000);
  await db.q("INSERT IGNORE INTO ajustes (chave, valor) VALUES ('mp_conferido', '0')"); if (!(await db.q("UPDATE ajustes SET valor = ? WHERE chave = 'mp_conferido' AND CAST(valor AS UNSIGNED) < ?", [String(n), n - 3600])).affectedRows) return;
  // quem foi conferido há mais tempo vai primeiro, para ninguém ficar esquecido
  const vez = async (t, w, f) => { for (const x of await db.todos(`SELECT * FROM ${t} WHERE ${w} ORDER BY conferido, id DESC LIMIT 40`)) { await db.q(`UPDATE ${t} SET conferido = NOW() WHERE id = ?`, [x.id]); try { await f(x); } catch (y) { console.error(`Opkey: conferência de ${t} ${x.id}: ${y.message}`); } } };
  await vez('compras', "status IN ('pendente', 'processando') AND link <> '' AND criado > NOW() - INTERVAL 7 DAY", x => procurar('compra-' + x.id));
  await vez('pedidos', "status = 'aguardando_pagamento' AND checkout > NOW() - INTERVAL 7 DAY", x => procurar('pedido-' + x.id));
  await vez('assinaturas', "mp_id IS NOT NULL AND encerrar = 0 AND ((status = 'pending' AND criado > NOW() - INTERVAL 2 DAY) OR (status = 'authorized' AND pago_ate < NOW() + INTERVAL 1 DAY))", reconciliar);
  await vez('assinaturas', "mp_id IS NOT NULL AND encerrar = 1 AND status = 'authorized'", encerrar);
  await db.q("UPDATE compras SET status = 'cancelado' WHERE status IN ('pendente', 'processando') AND criado < NOW() - INTERVAL 7 DAY");
}
async function pagoPedido(id, mpId, meio) { // confirma o pagamento e avisa os dois lados, uma vez só
  const p = await db.tx(async d => {
    const x = await d.um('SELECT * FROM pedidos WHERE id = ? FOR UPDATE', [id]); if (x?.status !== 'aguardando_pagamento') return null;
    await d.q("UPDATE pedidos SET status = 'pago', pago_em = NOW(), atualizado = NOW(), mp_id = COALESCE(?, mp_id), meio = ?, creditado = 1 WHERE id = ?", [mpId || null, meio || '', id]);
    if (x.creditos && x.usuario_id && !x.creditado) await d.q('UPDATE usuarios SET creditos = creditos + ? WHERE id = ?', [x.creditos, x.usuario_id]);
    await d.q("INSERT INTO pedido_eventos (pedido_id, tipo, texto, criado) VALUES (?, 'status', 'Pagamento confirmado', NOW())", [id]); return x;
  }); if (!p) return false;
  if (p.usuario_id) await notificar(p.usuario_id, { categoria: 'pagamentos', titulo: 'Pagamento confirmado', texto: `${p.nome}. ${p.creditos ? 'Sua correção já está disponível em Redação.' : 'Vamos começar e você acompanha tudo pela página do pedido.'}`, link: '/app/pedido?id=' + id, botao: 'Ver pedido', icone: 'pedido', chave: 'pedido-pago:' + id });
  await equipe(['mentor', 'atendimento'], { categoria: 'suporte', titulo: 'Pedido pago: ' + p.nome, texto: `${await nomeDe(p.usuario_id) || 'Cliente'}. Já pode começar.`, link: '/app/equipe-pedido?id=' + id, botao: 'Abrir pedido', icone: 'pedido', chave: 'pedido-pago-eq:' + id });
  return true;
}
async function simular(t, x, meio) { // só na apresentação
  if (!D.ativo()) return; const id = 'ex' + Date.now(), k = { Pix: 'pix', cartão: 'credit_card', boleto: 'ticket' }[meio] || 'pix';
  if (t === 'compra') await liberar(x.id, { id, transaction_amount: x.valor, payment_method_id: k }); else if (t === 'pedido') await pagoPedido(x.id, id, meio || 'Pix');
  else if (x.status === 'pending') { const fim = sql(mais(Date.now(), 1)); await db.q("UPDATE assinaturas SET status = 'authorized', pago_ate = ?, atualizado = NOW() WHERE id = ?", [fim, x.id]); await db.q("INSERT INTO pagamentos (usuario_id, assinatura_id, mp_id, pagamento_id, valor, status, nome, meio, criado) VALUES (?, ?, ?, ?, ?, 'approved', ?, 'cartão', NOW())", [x.usuario_id, x.id, 'pay-' + id, id, x.valor, (await planos())[x.plano].nome]); await db.q('UPDATE usuarios SET plano = ?, plano_ate = ? WHERE id = ?', [x.plano, fim, x.usuario_id]); }
  await require('./acompanha').pecas.distribuir();
}
const marca = k => db.q('REPLACE INTO ajustes VALUES (?, ?)', [k, sql(Date.now())]);
async function webhook(req, res) {
  const id = String(req.query['data.id'] || ''), tipo = req.query.type || req.query.topic;
  if (!/^[\w-]{1,80}$/.test(id) || !assinaturaValida(req.get('x-signature'), req.get('x-request-id'), id)) { if (req.get('x-signature')) await marca('mp_recusado'); return res.status(401).end(); }
  await marca('mp_aviso');
  let ok = true;
  if (tipo === 'subscription_preapproval') { if (await db.um('SELECT id FROM assinaturas WHERE mp_id = ?', [id])) ok = await sincronizar(id); }
  else if (tipo === 'subscription_authorized_payment') {
    const r = await mp('GET', '/authorized_payments/' + encodeURIComponent(id)); ok = !!r;
    const a = r && await db.um('SELECT * FROM assinaturas WHERE mp_id = ?', [String(r.preapproval_id || '')]);
    if (a) { await registrarPagamento(a, { ...r, id }); ok = await sincronizar(a.mp_id); }
  }
  else if (tipo === 'payment') {
    const r = await mp('GET', '/v1/payments/' + encodeURIComponent(id)); ok = !!r; if (r) await aplicar(r);
  }
  res.status(ok ? 200 : 500).end();
}
// Compara o que foi pago com o que está liberado. Serve para a gestão achar qualquer caso que precise de mão humana.
async function pendencias() {
  const l = [], add = async (t, q) => { for (const x of await db.todos(q)) l.push({ ...x, motivo: t }); }, U = 'JOIN usuarios u ON u.id = x.usuario_id', SEM = "(u.plano = 'gratis' OR u.plano_ate IS NULL OR u.plano_ate < NOW())";
  await add('Pagou um período e está sem plano', `SELECT DISTINCT u.id, u.nome, x.nome oque FROM compras x ${U} WHERE x.tipo = 'plano' AND x.status = 'pago' AND x.pago_em + INTERVAL x.meses MONTH > NOW() AND ${SEM} LIMIT 50`);
  await add('Assinatura paga e está sem plano', `SELECT u.id, u.nome, x.plano oque FROM assinaturas x ${U} WHERE x.status = 'authorized' AND x.encerrar = 0 AND x.pago_ate > NOW() AND ${SEM} LIMIT 50`);
  await add('Comprou um curso que não abriu', `SELECT u.id, u.nome, x.nome oque FROM compras x ${U} WHERE x.tipo = 'curso' AND x.status = 'pago' AND x.curso_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM acessos a WHERE a.usuario_id = u.id AND a.curso_id = x.curso_id) LIMIT 50`);
  await add('Pedido pago sem a correção liberada', `SELECT u.id, u.nome, x.nome oque FROM pedidos x ${U} WHERE x.pago_em IS NOT NULL AND x.devolvido IS NULL AND x.creditos > 0 AND x.creditado = 0 LIMIT 50`);
  await add('Mais de uma renovação ativa', `SELECT u.id, u.nome, CONCAT(COUNT(*), ' assinaturas') oque FROM assinaturas x ${U} WHERE x.status = 'authorized' GROUP BY u.id, u.nome HAVING COUNT(*) > 1 LIMIT 50`);
  return l;
}
module.exports = { simular, pendencias, saldoDias, comprar, procurar, devolver, conta, conferir, criarAssinatura, sincronizar, reconciliar, cancelarAssinatura, assinaturaAtiva, webhook, pagarPedido, pagoPedido };

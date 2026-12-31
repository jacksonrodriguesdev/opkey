// E-mails pelo Resend. Tudo entra numa fila no banco, então nada se perde se o serviço falhar ou ainda não estiver configurado.
//   RESEND_API_KEY         chave da API (re_...)
//   EMAIL_REMETENTE        ex.: Opkey <avisos@opkey.com.br>, com o domínio verificado no Resend
//   EMAIL_RESPONDER_PARA   opcional: caixa que recebe as respostas
//   RESEND_WEBHOOK_SECRET  opcional: whsec_..., para saber o que foi entregue, aberto ou devolvido
const crypto = require('crypto');
const db = require('./banco');
const { e, site, igual } = require('./util');
const env = process.env;
const ligado = () => !!(env.RESEND_API_KEY && env.EMAIL_REMETENTE);
const API = (env.RESEND_API_URL || 'https://api.resend.com').replace(/\/+$/, '');

// Segredo do link de descadastro: criado uma vez e guardado no banco.
let seg = null;
async function segredo() { if (!seg) { await db.q("INSERT IGNORE INTO ajustes (chave, valor) VALUES ('segredo_links', ?)", [crypto.randomBytes(32).toString('hex')]); seg = await db.valor("SELECT valor FROM ajustes WHERE chave = 'segredo_links'"); } return seg; }
const tokenBaixa = async uid => crypto.createHmac('sha256', await segredo()).update('baixa:' + uid).digest('base64url').slice(0, 32);
const baixaOk = async (uid, t) => /^\d+$/.test(uid) && igual(await tokenBaixa(uid), t || '');

const abs = l => !l ? '' : l.startsWith('/') ? site() + l : l;
const negrito = s => e(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\r?\n/g, '<br>');
function html(m, baixa) {
  const F = "font-family:Inter,'Segoe UI',Arial,sans-serif";
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(m.titulo)}</title></head><body style="margin:0;background:#F2F0F8"><div style="display:none;max-height:0;overflow:hidden">${e((m.texto || '').replace(/\*\*/g, '').slice(0, 120))}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F0F8"><tr><td align="center" style="padding:28px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="background:#17122B;padding:20px 28px;border-radius:18px 18px 0 0"><a href="${site()}" style="${F};font-size:20px;font-weight:800;color:#ffffff;text-decoration:none"><img src="${site()}/images/icone-512.png" width="30" height="30" alt="" style="vertical-align:middle;border-radius:8px;margin-right:10px;border:0">Opkey</a></td></tr><tr><td style="background:#ffffff;padding:32px 28px;border-radius:0 0 18px 4px;${F};color:#17122B"><h1 style="margin:0 0 14px;font-size:23px;line-height:1.3">${e(m.titulo)}</h1><p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#3F3A55">${negrito(m.texto)}</p>${m.codigo ? `<p style="margin:0 0 22px;padding:14px;border:2px dashed #5636E8;border-radius:12px;text-align:center;font-size:20px;font-weight:700;letter-spacing:1px">${e(m.codigo)}</p>` : ''}${m.link ? `<a href="${e(abs(m.link))}" style="display:inline-block;background:#5636E8;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 24px;border-radius:12px">${e(m.botao || 'Abrir na Opkey')}</a>` : ''}</td></tr><tr><td style="padding:18px 28px;${F};font-size:13px;line-height:1.6;color:#5F5A75">Opkey, plataforma de estudos de Rio Grande e Cassino, RS.${baixa ? `<br><a href="${e(baixa)}" style="color:#4527C9">Não quero mais receber este tipo de e-mail</a>` : '<br>Este aviso faz parte da sua conta.'}</td></tr></table></td></tr></table></body></html>`;
}
const texto = (m, baixa) => `${m.titulo}\n\n${(m.texto || '').replace(/\*\*/g, '')}${m.codigo ? '\n\nCódigo: ' + m.codigo : ''}${m.link ? '\n\n' + abs(m.link) : ''}\n\nOpkey${baixa ? '\nNão receber mais: ' + baixa : ''}`;

// m = { usuario_id, para, categoria, origem, assunto, titulo, texto, link, botao, codigo, campanha_id }
const enfileirar = (m, c = db) => require('./demo').ativo() ? null : c.q("INSERT INTO emails (usuario_id, para, categoria, origem, campanha_id, assunto, corpo, proximo, criado) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())", [m.usuario_id || null, m.para, m.categoria, m.origem || '', m.campanha_id || null, String(m.assunto || m.titulo).replace(/[\r\n]+/g, ' ').slice(0, 200), JSON.stringify({ titulo: m.titulo, texto: m.texto, link: m.link || '', botao: m.botao || '', codigo: m.codigo || '' })]);
const FIXAS = ['seguranca', 'pagamentos']; // não têm descadastro
let rodando = false;
async function processar(limite = 20) {
  if (rodando || !ligado()) return 0; rodando = true; let n = 0;
  try {
    // o que ficou preso por uma queda volta para a fila
    await db.q("UPDATE emails SET status = 'fila' WHERE status = 'enviando' AND proximo < NOW() - INTERVAL 10 MINUTE");
    // aviso parado há mais de 3 dias perdeu o sentido
    await db.q("UPDATE emails SET status = 'vencido' WHERE status = 'fila' AND criado < NOW() - INTERVAL 3 DAY");
    for (const m of await db.todos(`SELECT * FROM emails WHERE status = 'fila' AND proximo <= NOW() ORDER BY categoria = 'seguranca' DESC, id LIMIT ${Number(limite)}`)) {
      if (!(await db.q("UPDATE emails SET status = 'enviando', proximo = NOW(), tentativas = tentativas + 1 WHERE id = ? AND status = 'fila'", [m.id])).affectedRows) continue;
      const u = m.usuario_id && await db.um('SELECT email_ruim FROM usuarios WHERE id = ?', [m.usuario_id]);
      if (u?.email_ruim && m.categoria !== 'seguranca') { await db.q("UPDATE emails SET status = 'bloqueado' WHERE id = ?", [m.id]); continue; }
      const corpo = JSON.parse(m.corpo), tem = m.usuario_id && !FIXAS.includes(m.categoria), tk = tem && await tokenBaixa(m.usuario_id), q = tem ? `u=${m.usuario_id}&c=${m.categoria}&t=${tk}` : '', baixa = tem ? `${site()}/app/descadastro?${q}` : '';
      try {
        const r = await fetch(API + '/emails', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'opkey-' + m.id }, body: JSON.stringify({ from: env.EMAIL_REMETENTE, to: [m.para], subject: m.assunto, html: html(corpo, baixa), text: texto(corpo, baixa), ...(env.EMAIL_RESPONDER_PARA ? { reply_to: env.EMAIL_RESPONDER_PARA } : {}), ...(tem ? { headers: { 'List-Unsubscribe': `<${site()}/app/webhook/descadastro?${q}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}) }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok) { await db.q("UPDATE emails SET status = 'enviado', enviado = NOW(), resend_id = ?, erro = ''" + (m.categoria === 'seguranca' ? ", corpo = '{\"titulo\":\"Aviso de segurança\",\"texto\":\"Conteúdo apagado depois do envio.\"}'" : '') + ' WHERE id = ?', [String(j.id || '').slice(0, 80), m.id]); n++; }
        else await falhou(m, String(j.message || 'HTTP ' + r.status), r.status === 429 || r.status >= 500 || [401, 403].includes(r.status));
      } catch (x) { await falhou(m, x.name, true); }
      await new Promise(k => setTimeout(k, env.RESEND_API_URL ? 0 : 550)); // respeita o limite de velocidade do Resend
    }
  } finally { rodando = false; } return n;
}
const falhou = (m, erro, repete) => db.q('UPDATE emails SET status = ?, erro = ?, proximo = NOW() + INTERVAL ? MINUTE WHERE id = ?', [repete && m.tentativas < 5 ? 'fila' : 'falha', erro.slice(0, 200), 2 ** (m.tentativas + 1), m.id]);

function webhookOk(corpo, h) { // assinatura no padrão svix
  const s = env.RESEND_WEBHOOK_SECRET, id = h['svix-id'], ts = h['svix-timestamp']; if (!s || !id || !ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const ok = crypto.createHmac('sha256', Buffer.from(s.replace(/^whsec_/, ''), 'base64')).update(`${id}.${ts}.${corpo}`).digest('base64');
  return String(h['svix-signature'] || '').split(' ').some(x => igual(x.split(',')[1] || '', ok));
}
async function evento(j) {
  const id = String(j?.data?.email_id || ''); if (!id) return;
  const novo = { 'email.delivered': 'entregue', 'email.opened': 'aberto', 'email.clicked': 'clicado', 'email.bounced': 'devolvido', 'email.complained': 'spam' }[j.type]; if (!novo) return;
  const m = await db.um('SELECT * FROM emails WHERE resend_id = ?', [id]); if (!m) return;
  const peso = ['enviando', 'enviado', 'entregue', 'aberto', 'clicado', 'devolvido', 'spam']; if (peso.indexOf(novo) > peso.indexOf(m.status)) await db.q('UPDATE emails SET status = ? WHERE id = ?', [novo, m.id]);
  if (['devolvido', 'spam'].includes(novo) && m.usuario_id) await db.q('UPDATE usuarios SET email_ruim = 1 WHERE id = ?', [m.usuario_id]);
}
module.exports = { segredo, ligado, enfileirar, processar, html, texto, webhookOk, evento, baixaOk, tokenBaixa, FIXAS };

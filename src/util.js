const crypto = require('crypto');
const db = require('./banco');
const env = process.env;
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl = s => e(s).replace(/\r?\n/g, '<br>');
const url = (p, q) => '/app/' + p + (q ? '?' + new URLSearchParams(q) : '');
const site = () => (env.SITE_URL || 'https://opkey.com.br').replace(/\/+$/, '');
const real = v => 'R$\u00a0' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ts = d => new Date(String(d).replace(' ', 'T')).getTime();
const p2 = n => String(n).padStart(2, '0');
const sql = (d, h = true) => { d = new Date(d); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` + (h ? ` ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}` : ''); };
const dataBr = (d, h) => { if (!d) return ''; const [a, b = ''] = String(d).split(' '); const [y, m, x] = a.split('-'); return `${x}/${m}/${y}` + (h ? ' às ' + b.slice(0, 5) : ''); };
const token = n => crypto.randomBytes(n).toString('hex');
const igual = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const emailOk = s => /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z]{2,}$/i.test(s) && s.length <= 190;
const senhaOk = s => typeof s === 'string' && [...s].length >= 8 && Buffer.byteLength(s) <= 200;

let aj = null, ajT = 0;
async function ajustes() { if (!aj || Date.now() - ajT > 10000) { aj = Object.fromEntries((await db.todos('SELECT chave, valor FROM ajustes')).map(x => [x.chave, x.valor])); ajT = Date.now(); } return aj; }
const limparAjustes = () => { aj = null; };

const bloqueado = async (k, max, min) => await db.valor(`SELECT COUNT(*) FROM tentativas WHERE chave = ? AND quando > NOW() - INTERVAL ${Number(min)} MINUTE`, [db.sha(k)]) >= max;
const tentativa = async k => { await db.q('INSERT INTO tentativas (chave, quando) VALUES (?, NOW())', [db.sha(k)]); if (Math.random() < .02) { await db.q('DELETE FROM tentativas WHERE quando < NOW() - INTERVAL 1 DAY'); await db.q('DELETE FROM sessoes WHERE expira < NOW()'); } };

let carteiro = null;
async function enviarEmail(para, assunto, texto) {
  if (env.EMAIL_TESTE_ARQUIVO) { require('fs').appendFileSync(env.EMAIL_TESTE_ARQUIVO, `${para}\n${assunto}\n${texto}\n---\n`); return true; }
  if (!env.SMTP_USER || !env.SMTP_PASS) { console.warn('Opkey: e-mail não enviado, faltam SMTP_USER e SMTP_PASS.'); return false; }
  const porta = Number(env.SMTP_PORT || 465);
  carteiro = carteiro || require('nodemailer').createTransport({ host: env.SMTP_HOST || 'smtp.hostinger.com', port: porta, secure: porta === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 10000 });
  try { await carteiro.sendMail({ from: { name: 'Opkey', address: env.SMTP_USER }, to: para, subject: assunto, text: texto }); return true; } catch (x) { console.error('Opkey: falha no e-mail: ' + (x.code || x.message)); return false; }
}

const DES = {painel: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z', simulados: 'M7 3h10v18H7zM10 8h4M10 12h4M10 16h2', redacao: 'M4 20h16M5 16 16 5l3 3L8 19H5z', aulas: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z', evolucao: 'M4 20V10M10 20V4M16 20v-8M21 20H3', assinatura: 'M3 6h18v12H3zM3 10h18M6 15h4', conta: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6', admin: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', sair: 'M10 4H4v16h6M14 8l4 4-4 4M18 12H9', fogo: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z', trofeu: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 20h8', cadeado: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3'};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${DES[n] || ''}"/></svg>`;
const topo = (t, c) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${e(t)} | Opkey</title><link rel="icon" href="/images/icone.svg" type="image/svg+xml"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet"><link rel="stylesheet" href="/app/app.css?v=2"></head><body class="${c}">`;
const avisoHtml = v => v ? `<p class="aviso ${v[1] === 'erro' ? 'erro' : 'ok'}" role="status">${e(v[0])}</p>` : '';
const marca = h => `<a class="marca" href="${h}"><img src="/images/icone.svg" alt="" width="34" height="34"><b>Opkey</b></a>`;
module.exports = { e, nl, url, site, real, ts, sql, dataBr, token, igual, emailOk, senhaOk, ajustes, limparAjustes, bloqueado, tentativa, enviarEmail, ic, topo, avisoHtml, marca };

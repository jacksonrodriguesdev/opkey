const express = require('express');
const path = require('path');
const db = require('./banco');
const U = require('./util');
const { e, url, ic, topo, marca, avisoHtml, token, igual } = U;
const r = express.Router();
const HTTPS = U.site().startsWith('https://');
const AS = path.join(__dirname, '..', 'assets');
for (const f of ['app.css', 'app.js']) r.get('/' + f, (q, s) => s.sendFile(path.join(AS, f), { cacheControl: false, headers: { 'Cache-Control': 'no-cache' } }));

r.use((req, res, next) => {
  res.set({ 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'" });
  next();
});
// Mostra só NOMES do que falta configurar, nunca valores.
r.get('/saude', async (req, res) => {
  const ok = await db.preparar();
  const f = [...(process.env.DATABASE_URL ? [] : ['DATABASE_URL']), 'ADMIN_EMAIL', 'ADMIN_SENHA', 'SMTP_USER', 'SMTP_PASS', 'MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET'].filter(k => !process.env[k]);
  res.status(ok ? 200 : 503).json({ banco: ok ? 'ok' : 'sem conexão', motivo: ok ? undefined : db.situacao().erro || undefined, variaveis_vazias: f });
});
const fora = (t, h, av) => topo(t, 'fora') + `<main class="cartao">${marca('/')}<h1>${e(t)}</h1>${avisoHtml(av)}${h}</main></body></html>`;
r.use(async (req, res, next) => { if (await db.preparar()) return next(); res.status(503).send(fora('Em preparação', '<p>A área do aluno da Opkey está sendo preparada e abre em breve.</p><p><a class="btn" href="/">Voltar</a></p>')); });
r.post('/webhook', (q, s) => require('./mp').webhook(q, s));
r.use(express.urlencoded({ extended: false, limit: '200kb', parameterLimit: 300 }));

const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x.length === 2));
const OP = { httpOnly: true, sameSite: 'lax', secure: HTTPS, path: '/' };
r.use(async (req, res, next) => {
  const ck = cookies(req), c = { req, res, POST: req.method === 'POST', p: req.path.slice(1), q: req.query, b: req.body || {} };
  c.id = Number.parseInt(c.q.id, 10) || 0;
  c.csrf = /^[a-f0-9]{64}$/.test(ck.opk_csrf || '') ? ck.opk_csrf : token(32);
  if (c.csrf !== ck.opk_csrf) res.cookie('opk_csrf', c.csrf, OP);
  c.campo = `<input type="hidden" name="csrf" value="${c.csrf}">`;
  c.post = (k, max = 500) => typeof c.b[k] === 'string' ? [...c.b[k].trim()].slice(0, max).join('') : '';
  c.senha = k => typeof c.b[k] === 'string' ? c.b[k] : '';
  c.sid = /^[a-f0-9]{64}$/.test(ck.opk_sessao || '') ? db.sha(ck.opk_sessao) : null;
  c.u = c.sid ? await db.um('SELECT u.* FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.id = ? AND s.expira > NOW()', [c.sid]) : null;
  c.av = null; if (ck.opk_aviso) { try { c.av = JSON.parse(Buffer.from(ck.opk_aviso, 'base64url').toString()); } catch { /* ignora */ } if (!Array.isArray(c.av)) c.av = null; }
  c.aviso = (t, k = 'ok') => { c.novo = [t, k]; };
  c.ir = u => { if (c.novo) res.cookie('opk_aviso', Buffer.from(JSON.stringify(c.novo)).toString('base64url'), OP); res.redirect(303, u); };
  c.usar = () => { if (c.av) res.clearCookie('opk_aviso', OP); return c.novo || c.av; };
  c.fora = (t, h, st) => res.status(st || 200).send(fora(t, h, c.usar()));
  c.simples = (t, x, st = 200) => c.fora(t, `<p>${e(x)}</p><p><a class="btn" href="/app/">Voltar</a></p>`, st);
  c.pagina = (t, h) => {
    const m = [['painel', 'Painel'], ['simulados', 'Simulados'], ['redacao', 'Redação'], ['aulas', 'Aulas ao vivo'], ['evolucao', 'Evolução'], ['assinatura', 'Assinatura'], ['conta', 'Minha conta']]; if (c.u.admin) m.push(['admin', 'Gestão']);
    res.send(topo(t, 'app') + `<a class="pular" href="#c">Pular para o conteúdo</a><aside class="lateral">${marca(url('painel'))}<nav aria-label="Plataforma">` + m.map(([k, n]) => `<a href="${url(k)}"${c.p.split('-')[0] === k ? ' aria-current="page"' : ''}>${ic(k)}<span>${n}</span></a>`).join('') + `</nav><form method="post" action="${url('sair')}">${c.campo}<button class="sair">${ic('sair')}<span>Sair</span></button></form></aside><main id="c"><h1>${e(t)}</h1>${avisoHtml(c.usar())}${h}</main><script src="/app/app.js?v=3"></script></body></html>`);
  };
  c.entrar = async (u, limparOutras) => {
    if (limparOutras) await db.q('DELETE FROM sessoes WHERE usuario_id = ?', [u.id]); else if (c.sid) await db.q('DELETE FROM sessoes WHERE id = ?', [c.sid]);
    const t = token(32); await db.q('INSERT INTO sessoes (id, usuario_id, expira) VALUES (?, ?, NOW() + INTERVAL 14 DAY)', [db.sha(t), u.id]);
    await db.q('UPDATE usuarios SET ultimo = NOW() WHERE id = ?', [u.id]); res.cookie('opk_sessao', t, { ...OP, maxAge: 14 * 864e5 });
  };
  c.sair = async () => { if (c.sid) await db.q('DELETE FROM sessoes WHERE id = ?', [c.sid]); res.clearCookie('opk_sessao', OP); };
  c.csrfOk = v => igual(c.csrf, v || '');
  req.c = c;
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.status(405).end();
  // o envio de áudio (multipart) confere o código dentro da própria rota
  if (c.POST && !(req.is('multipart/form-data') && c.p === 'admin-corrigir') && !c.csrfOk(c.b.csrf)) return c.simples('Sessão expirada', 'Volte, recarregue a página e tente de novo.', 403);
  next();
});
const conta = require('./conta'), aluno = require('./aluno'), admin = require('./admin');
r.use(async (req, res) => {
  const c = req.c, p = c.p;
  if (!p) return c.ir(url(c.u ? 'painel' : 'entrar'));
  if (Object.hasOwn(conta, p)) return conta[p](c);
  const g = p.startsWith('admin') ? admin : aluno;
  if (!c.u) return Object.hasOwn(g, p) ? c.ir(url('entrar')) : c.simples('Página não encontrada', 'Confira o endereço.', 404);
  if (g === admin && !c.u.admin) return c.simples('Acesso restrito', 'Esta área é da equipe Opkey.', 403);
  if (!Object.hasOwn(g, p)) return c.simples('Página não encontrada', 'Confira o endereço ou volte ao painel.', 404);
  return g[p](c);
});
r.use((x, req, res, next) => {
  if (res.headersSent) return next(x);
  if (x.type === 'entity.too.large') return res.status(413).send(fora('Envio grande demais', '<p>Volte e tente com um texto menor.</p>'));
  console.error('Opkey: ' + (x.stack || x)); res.status(500).send(fora('Algo deu errado', '<p>Tente de novo em alguns minutos.</p><p><a class="btn" href="/app/">Voltar</a></p>'));
});
module.exports = r;

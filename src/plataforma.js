const express = require('express');
const path = require('path');
const db = require('./banco');
const U = require('./util');
const { e, url, token, igual } = U;
const V = require('./ui');
const D = require('./demo');
const arquivos = require('./arquivos');
const mail = require('./email');
const r = express.Router();
const HTTPS = U.site().startsWith('https://');
const AS = path.join(__dirname, '..', 'assets');
for (const f of ['app.css', 'app.js', 'conversa.js', 'envio.js', 'prova.js', 'cadastro.js', 'sala.js', 'driver.js', 'driver.css', 'tour.js', 'tour.css', 'tour-site.js', 'sw.js', 'opkey.webmanifest']) r.get('/' + f, (q, s) => s.sendFile(path.join(AS, f), { cacheControl: false, headers: { 'Cache-Control': 'no-cache' } }));

r.use((req, res, next) => {
  res.set({ 'X-Frame-Options': 'DENY', ...(HTTPS ? { 'Strict-Transport-Security': 'max-age=15552000' } : {}), 'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=()', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self' blob:; connect-src 'self' https://*.bunnycdn.com" + (process.env.BUNNY_URL_TESTE ? ' ' + process.env.BUNNY_URL_TESTE : '') + "; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://player.mediadelivery.net https://iframe.mediadelivery.net" + (process.env.BUNNY_PLAYER_TESTE ? ' ' + process.env.BUNNY_PLAYER_TESTE : '') + "; frame-ancestors 'none'; base-uri 'none'" });
  next();
});
// Mostra só NOMES do que falta configurar, nunca valores.
r.get('/saude', async (req, res) => {
  const ok = await db.preparar() && await db.ping() !== null;
  const f = [...(process.env.DATABASE_URL ? [] : ['DATABASE_URL']), 'ADMIN_EMAIL', 'ADMIN_SENHA', 'RESEND_API_KEY', 'EMAIL_REMETENTE', 'MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'ANTHROPIC_API_KEY', 'BUNNY_LIBRARY_ID', 'BUNNY_API_KEY', 'BUNNY_TOKEN_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter(k => !process.env[k]);
  res.status(ok ? 200 : 503).json({ banco: ok ? 'ok' : 'sem conexão', motivo: ok ? undefined : db.situacao().erro || 'nao_respondeu', apresentacao: ok ? await require('./exemplos').situacao().then(s => s.andando ? 'montando' : s.feito ? 'pronta' : 'vazia').catch(() => 'erro') : undefined, variaveis_vazias: f });
});
const fora = V.fora, ME = require('./regras').meus;
const GR = '(SELECT COUNT(*) FROM grupo_pessoas gp WHERE gp.usuario_id = ? AND gp.silencio = 0 AND EXISTS (SELECT 1 FROM grupo_msgs gm WHERE gm.grupo_id = gp.grupo_id AND gm.id > gp.leu AND gm.apagada = 0 AND NOT gm.autor_id <=> gp.usuario_id))';
r.use(async (req, res, next) => { if (await db.preparar()) return next(); res.status(503).send(fora('Em preparação', '<p>A área do aluno da Opkey está sendo preparada e abre em breve.</p><p><a class="btn" href="/">Voltar</a></p>')); });
r.use((req, res, next) => { require('./automacoes').ciclo(); next(); });
r.post('/webhook', (q, s) => require('./mp').webhook(q, s));
r.post('/webhook/resend', express.raw({ type: () => true, limit: '200kb' }), async (q, s) => { const b = Buffer.isBuffer(q.body) ? q.body.toString() : ''; if (!mail.webhookOk(b, q.headers)) return s.status(401).end(); try { await mail.evento(JSON.parse(b)); } catch (x) { console.error('Opkey: aviso do Resend: ' + x.message); } s.json({ ok: true }); });
r.post('/webhook/descadastro', async (q, s) => { const { u, c, t } = q.query; if (!await mail.baixaOk(String(u || ''), String(t || ''))) return s.status(400).end(); await require('./conta').baixa(Number(u), String(c)); s.end(); });
r.use(express.urlencoded({ extended: false, limit: '200kb', parameterLimit: 3000 }));

const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x.length === 2));
// Quem abriu o link de apresentação passa a usar as tabelas de exemplo, do começo ao fim do pedido
r.use(async (req, res, next) => { const p = cookies(req).opk_demo; if (p && await D.valido(p) && (await require('./exemplos').situacao()).feito) return D.dentro(next); next(); });
const OP = { httpOnly: true, sameSite: 'lax', secure: HTTPS, path: '/' };
r.use(async (req, res, next) => {
  const ck = cookies(req), SES = D.ativo() ? 'opk_sessao_d' : 'opk_sessao', c = { req, res, POST: req.method === 'POST', p: req.path.slice(1), q: req.query, b: req.body || {} };
  c.id = Number.parseInt(c.q.id, 10) || 0;
  c.csrf = /^[a-f0-9]{64}$/.test(ck.opk_csrf || '') ? ck.opk_csrf : token(32);
  if (c.csrf !== ck.opk_csrf) res.cookie('opk_csrf', c.csrf, OP);
  c.campo = `<input type="hidden" name="csrf" value="${c.csrf}">`;
  c.post = (k, max = 500) => typeof c.b[k] === 'string' ? [...c.b[k].trim()].slice(0, max).join('') : '';
  c.senha = k => typeof c.b[k] === 'string' ? c.b[k] : '';
  c.sid = /^[a-f0-9]{64}$/.test(ck[SES] || '') ? db.sha(ck[SES]) : null;
  c.u = c.sid ? await db.um('SELECT u.* FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.id = ? AND s.expira > NOW()', [c.sid]) : null;
  c.tema = ck.opk_tema === 'escuro' ? 'escuro' : 'claro'; c.pg = Math.max(1, Number.parseInt(c.q.pg, 10) || 1);
  c.convite = /^[a-f0-9]{16,40}$/.test(ck.opk_convite || '') ? ck.opk_convite : ''; c.guardar = v => v ? res.cookie('opk_convite', v, { ...OP, maxAge: 2 * 864e5 }) : res.clearCookie('opk_convite', OP); c.depois = () => c.convite ? url('convite', { c: c.convite }) : '';
  c.av = null; if (ck.opk_aviso) { try { c.av = JSON.parse(Buffer.from(ck.opk_aviso, 'base64url').toString()); } catch { /* ignora */ } if (!Array.isArray(c.av)) c.av = null; }
  c.aviso = (t, k = 'ok') => { c.novo = [t, k]; };
  c.ir = u => { if (c.novo) res.cookie('opk_aviso', Buffer.from(JSON.stringify(c.novo)).toString('base64url'), OP); res.redirect(303, u); };
  c.usar = () => { if (c.av) res.clearCookie('opk_aviso', OP); return c.novo || c.av; };
  c.fora = (t, h, st, o = {}) => res.status(st || 200).send(fora(t, h, c.usar(), { tema: c.tema, tour: st && st >= 400 ? '' : c.p, ...o }));
  c.simples = (t, x, st = 200) => c.fora(t, `<p>${e(x)}</p><p><a class="btn" href="/app/">Voltar</a></p>`, st);
  c.pagina = async (t, h, o = {}) => {
    const n = await db.um('SELECT COALESCE(SUM(lida IS NULL), 0) n, COALESCE(MAX(id), 0) m FROM notificacoes WHERE usuario_id = ?', [c.u.id]); c.sino = Number(n.n); c.ultima = n.m;
    if (V.amb(c.p) === 'aluno') c.contas = await db.um(`SELECT (SELECT COUNT(*) FROM revisoes WHERE usuario_id = ? AND proxima <= CURDATE()) revisoes, (SELECT COUNT(*) FROM atividades a LEFT JOIN entregas e ON e.atividade_id = a.id AND e.usuario_id = ? WHERE a.publicada = 1 AND (a.prazo IS NULL OR a.prazo >= CURDATE()) AND (e.id IS NULL OR e.status = 'refazer') AND IF(a.turma_id IS NULL, a.acesso = 'gratis' OR ?, EXISTS (SELECT 1 FROM turma_pessoas tp WHERE tp.turma_id = a.turma_id AND tp.usuario_id = ?))) atividades, (SELECT COUNT(*) FROM conversas k WHERE k.aluno_id = ? AND EXISTS (SELECT 1 FROM mensagens m WHERE m.conversa_id = k.id AND m.id > k.aluno_leu AND m.autor_id = k.mentor_id)) + ${GR} conversas`, [c.u.id, c.u.id, require('./regras').pago(c.u) ? 1 : 0, c.u.id, c.u.id, c.u.id]);
    if (V.amb(c.p) === 'equipe') c.contas = await db.um(`SELECT (SELECT COUNT(*) FROM redacoes WHERE status = 'enviada') redacoes, (SELECT COUNT(*) FROM duvidas WHERE respondida IS NULL${ME(c.u, 'usuario_id')}) duvidas, (SELECT COUNT(*) FROM entregas WHERE status = 'recebida'${ME(c.u, 'usuario_id')}) entregas, (SELECT COUNT(*) FROM chamados WHERE status = 'aberto') chamados, (SELECT COUNT(*) FROM pedidos WHERE status IN ('pago', 'orcamento')) pedidos, (SELECT COUNT(*) FROM particulares WHERE status = 'pedida' AND (mentor_id IS NULL OR mentor_id = ?)) particulares, (SELECT COUNT(*) FROM conversas k WHERE k.mentor_id = ? AND EXISTS (SELECT 1 FROM mensagens m WHERE m.conversa_id = k.id AND m.id > k.mentor_leu AND m.autor_id = k.aluno_id)) + ${GR} conversas`, [c.u.id, c.u.id, c.u.id]);
    res.send(V.casca(c, t, h, o));
  };
  c.entrar = async (u, limparOutras) => {
    if (limparOutras) await db.q('DELETE FROM sessoes WHERE usuario_id = ?', [u.id]); else if (c.sid) await db.q('DELETE FROM sessoes WHERE id = ?', [c.sid]);
    const t = token(32); await db.q('INSERT INTO sessoes (id, usuario_id, expira) VALUES (?, ?, NOW() + INTERVAL 14 DAY)', [db.sha(t), u.id]);
    await db.q('UPDATE usuarios SET ultimo = NOW() WHERE id = ?', [u.id]); res.cookie(SES, t, { ...OP, maxAge: 14 * 864e5 });
  };
  c.sair = async () => { if (c.sid) await db.q('DELETE FROM sessoes WHERE id = ?', [c.sid]); res.clearCookie(SES, OP); };
  c.csrfOk = v => igual(c.csrf, v || '');
  req.c = c;
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.status(405).end();
  if (c.POST && c.u && req.is('multipart/form-data')) { try { Object.assign(c, await arquivos.ler(req)); } catch { return c.simples('Envio interrompido', 'Volte e tente de novo.', 400); } }
  if (c.POST && !c.csrfOk(c.b.csrf)) return c.simples('Sessão expirada', 'Volte, recarregue a página e tente de novo.', 403);
  next();
});
const R = {};
for (const m of ['estudar', 'aluno', 'acompanha', 'apresentacao', 'chamadas', 'particulares', 'provas', 'equipe-provas', 'cadastro', 'acervo', 'cursos', 'apoio', 'equipe', 'admin', 'video', 'conversa', 'turmas', 'etapas', 'push', 'sistema']) for (const [k, f] of Object.entries(require('./' + m))) { if (R[k]) throw new Error('rota repetida: ' + k); R[k] = f; }
const CD = require('./cadastro').pecas;
const conta = { ...require('./apresentacao').pecas.fora, ...require('./conta').rotas, ...require('./google').rotas, convite: require('./turmas').pecas.convite, confirmar: require('./etapas').pecas.confirmar, 'entrar-codigo': require('./etapas').pecas.entrarCodigo };
const ANTIGAS = { evolucao: 'desempenho', aulas: 'agenda', 'admin-redacoes': 'equipe-redacoes', 'admin-aulas': 'equipe-aulas', 'admin-questoes': 'equipe-questoes' };
r.use(async (req, res) => {
  const c = req.c, p = c.p;
  if (!p) return c.ir(url(D.ativo() && !c.u ? 'demo-entrar' : c.u ? (c.u.admin ? 'admin' : V.ehEquipe(c.u) ? 'equipe' : 'painel') : 'entrar'));
  if (D.ativo() && (D.FECHADAS.test(p) || /^(entrar|cadastro|esqueci|redefinir|sair)$/.test(p) || (p === 'conta' && c.POST && /^(senha|excluir|email|dados)$/.test(c.post('acao'))))) { if (!c.u || /^(entrar|cadastro|esqueci|redefinir|sair)$/.test(p)) return c.ir(url('demo-entrar')); c.aviso('Esta parte fica desligada na apresentação.', 'erro'); return c.ir(url(c.u.admin ? 'admin' : V.ehEquipe(c.u) ? 'equipe' : 'painel')); }
  if (Object.hasOwn(conta, p)) return conta[p](c);
  if (Object.hasOwn(ANTIGAS, p)) return c.ir(url(ANTIGAS[p]));
  if (!Object.hasOwn(R, p)) return c.simples('Página não encontrada', 'Confira o endereço ou volte ao painel.', 404);
  if (!c.u) return req.get('x-opkey') ? res.status(401).end() : c.ir(url(D.ativo() ? 'demo-entrar' : 'entrar'));
  if (!V.pode(c.u, p)) return c.simples('Acesso restrito', 'Sua conta não tem acesso a esta área.', 403);
  if (await CD.barra(c)) return c.ir(url('completar'));
  return R[p](c);
});
r.use((x, req, res, next) => {
  if (res.headersSent) return next(x);
  if (x.type === 'entity.too.large') return res.status(413).send(fora('Envio grande demais', '<p>Volte e tente com um texto menor.</p>'));
  if (db.semBanco(x)) { console.error('Opkey: banco fora: ' + (x.code || x.message)); if (req.get('x-opkey')) return res.status(503).json({ erro: 'A Opkey está voltando. Tente de novo em instantes.' }); return res.status(503).set('Retry-After', '15').send(fora('Voltamos já', '<p>A plataforma está se reconectando. Espere alguns segundos e recarregue a página.</p><p><a class="btn" href="">Recarregar</a></p>')); }
  console.error('Opkey: ' + (x.stack || x)); res.status(500).send(fora('Algo deu errado', '<p>Tente de novo em alguns minutos.</p><p><a class="btn" href="/app/">Voltar</a></p>'));
});
module.exports = r;

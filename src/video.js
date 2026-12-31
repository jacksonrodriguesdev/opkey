// Vídeos: biblioteca da equipe, envio de arquivos longos (até 3 horas) e exibição protegida.
// O arquivo vai do navegador direto para o Bunny Stream, sem passar pelo nosso servidor.
const crypto = require('crypto');
const db = require('./banco');
const { e, url, dataBr, ts, site } = require('./util');
const R = require('./regras');
const V = require('./ui');
const { notificar, auditar } = require('./notificar');
const { ic } = V, env = process.env, T = {};
const API = () => (env.BUNNY_URL_TESTE || 'https://video.bunnycdn.com');
const PLAYER = () => (env.BUNNY_PLAYER_TESTE || 'https://player.mediadelivery.net');
const ligado = () => !!(env.BUNNY_LIBRARY_ID && env.BUNNY_API_KEY && env.BUNNY_TOKEN_KEY);
const MAX_S = 3 * 3600 + 300, MAX_B = 20 * 1073741824;
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const tempo = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const embed = v => { const y = /(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/.exec(v), m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(v); return y ? `https://www.youtube-nocookie.com/embed/${y[1]}` : m ? `https://player.vimeo.com/video/${m[1]}` : ''; };
const linkOk = v => v.length <= 200 && /^https:\/\/((www\.|m\.)?youtube\.com|youtu\.be|vimeo\.com|player\.vimeo\.com)\//.test(v) && !!embed(v);

async function bunny(metodo, caminho, corpo) {
  if (require('./demo').ativo()) return null;
  try {
    const r = await fetch(`${API()}/library/${encodeURIComponent(env.BUNNY_LIBRARY_ID)}/videos${caminho}`, { method: metodo, signal: AbortSignal.timeout(20000), headers: { AccessKey: env.BUNNY_API_KEY, Accept: 'application/json', 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
    if (r.status === 404) return { sumiu: true }; if (!r.ok) { console.error(`Opkey vídeo ${metodo}: HTTP ${r.status}`); return null; }
    return await r.json().catch(() => ({}));
  } catch (x) { console.error(`Opkey vídeo ${metodo}: ${x.name}`); return null; }
}
const assinar = guid => { const exp = Math.floor(Date.now() / 1000) + 47 * 3600; return { guid, biblioteca: String(env.BUNNY_LIBRARY_ID), expira: exp, assinatura: sha(`${env.BUNNY_LIBRARY_ID}${env.BUNNY_API_KEY}${exp}${guid}`), destino: API() + '/tusupload' }; };
// Lê a situação no Bunny. Dá para assistir assim que a primeira qualidade fica pronta.
async function atualizar(v) {
  if (v.origem !== 'bunny' || !ligado()) return v; const r = await bunny('GET', '/' + v.guid); if (!r) return v;
  const st = r.sumiu || [5, 6].includes(r.status) ? 'erro' : r.status === 4 || r.availableResolutions ? 'pronto' : r.status === 0 ? v.status : 'processando';
  await db.q('UPDATE videos SET status = ?, progresso = ?, duracao = IF(? > 0, ?, duracao), atualizado = NOW() WHERE id = ?', [st, Math.min(100, Number(r.encodeProgress) || 0), Number(r.length) || 0, Number(r.length) || 0, v.id]);
  if (st !== v.status && ['pronto', 'erro'].includes(st)) {
    if (r.length > 0) await db.q('UPDATE licoes SET minutos = ? WHERE video_id = ?', [Math.max(1, Math.round(r.length / 60)), v.id]);
    if (v.enviado_por) await notificar(v.enviado_por, { categoria: 'aulas', titulo: st === 'pronto' ? 'Vídeo pronto: ' + v.titulo : 'O vídeo não pôde ser processado: ' + v.titulo, texto: st === 'pronto' ? 'Já dá para usar em aulas, gravações e conversas.' : 'Envie de novo, de preferência em MP4.', link: url('equipe-video', { id: v.id }), botao: 'Abrir vídeo', icone: 'video', canais: ['painel'], chave: `video-${st}:${v.id}` });
  }
  return db.um('SELECT * FROM videos WHERE id = ?', [v.id]);
}
async function conferir() {
  if (!ligado()) return;
  for (const v of await db.todos("SELECT * FROM videos WHERE origem = 'bunny' AND (status = 'processando' OR (status = 'enviando' AND atualizado < NOW() - INTERVAL 3 HOUR AND atualizado > NOW() - INTERVAL 4 DAY)) ORDER BY atualizado LIMIT 10")) await atualizar(v);
  for (const v of await db.todos("SELECT * FROM videos WHERE status = 'enviando' AND criado < NOW() - INTERVAL 3 DAY LIMIT 5")) if (await bunny('DELETE', '/' + v.guid)) await db.q('DELETE FROM videos WHERE id = ?', [v.id]);
}
const pega = id => db.um('SELECT * FROM videos WHERE id = ?', [id]);
// Player com endereço que expira. "aqui" recebe o ponto em que o aluno parou.
function quadro(v, { pos = 0, aqui = '', titulo = '' } = {}) {
  let src = '', tipo = '';
  if (v.origem === 'site') return `<div class="quadro"><video id="video" data-tipo="arq" data-pos="${pos}" data-url="${aqui}" src="${url('filme', { f: v.link })}#t=${pos}" title="${e(titulo || v.titulo)}" controls playsinline preload="metadata" controlslist="nodownload"></video></div>`;
  if (v.origem === 'bunny') {
    if (v.status !== 'pronto' || !ligado()) return `<div class="quadro espera">${V.vazio('relogio', v.status === 'erro' ? 'Vídeo indisponível' : 'O vídeo está sendo preparado', v.status === 'erro' ? 'A equipe já foi avisada.' : 'Volte daqui a alguns minutos.')}</div>`;
    const exp = Math.floor(Date.now() / 1000) + 8 * 3600; tipo = 'bn'; src = `${PLAYER()}/embed/${encodeURIComponent(env.BUNNY_LIBRARY_ID)}/${v.guid}?` + new URLSearchParams({ token: sha(env.BUNNY_TOKEN_KEY + v.guid + exp), expires: exp, autoplay: 'false', rememberPosition: 'false', lang: 'pt', t: pos });
  } else { const b = embed(v.link); if (!b) return ''; tipo = b.includes('youtube') ? 'yt' : 'vm'; src = b + (tipo === 'yt' ? `?enablejsapi=1&rel=0&start=${pos}&origin=${encodeURIComponent(site())}` : `?dnt=1#t=${pos}s`); }
  return `<div class="quadro"><iframe id="video" data-tipo="${tipo}" data-pos="${pos}" data-url="${aqui}" src="${e(src)}" title="${e(titulo || v.titulo || 'Vídeo')}" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${pos > 15 ? `<p class="mini">Continuando de ${tempo(pos)}.</p>` : ''}`;
}
const seloV = v => v.status === 'pronto' ? '' : V.selo({ enviando: 'sol', processando: 'azul', erro: 'erro' }[v.status], { enviando: 'Envio incompleto', processando: `Preparando${v.progresso ? ' ' + v.progresso + '%' : ''}`, erro: 'Falhou' }[v.status]);
// Lista para os campos de escolha
const escolhas = async at => [['', 'Nenhum'], ...(await db.todos("SELECT id, titulo, status, duracao FROM videos WHERE status IN ('pronto', 'processando') OR id = ? ORDER BY id DESC LIMIT 300", [at || 0])).map(v => [v.id, v.titulo + (v.duracao ? ` (${tempo(v.duracao)})` : '') + (v.status === 'processando' ? ' - preparando' : '')])];
const escolhido = async s => { const n = Number.parseInt(s, 10); return n > 0 && await db.valor("SELECT COUNT(*) FROM videos WHERE id = ? AND status <> 'erro'", [n]) ? n : null; };

// ---------- Equipe ----------
const AREAS_C = ['Humanas', 'Redação', 'TCC e pesquisa', ...R.AREAS];
const area = s => AREAS_C.includes(s) ? s : 'Humanas';
T['equipe-videos'] = async c => {
  const aqui = url(c.p), falha = t => c.res.status(400).json({ erro: t });
  if (c.POST) {
    const a = c.post('acao'), t = c.post('titulo', 160);
    if (a === 'link') {
      const l = c.post('link', 200); if (t.length < 3 || !linkOk(l)) { c.aviso('Escreva o título e use um link do YouTube ou do Vimeo.', 'erro'); return c.ir(aqui); }
      const id = (await db.q("INSERT INTO videos (titulo, area, origem, link, status, enviado_por, criado, atualizado) VALUES (?, ?, 'link', ?, 'pronto', ?, NOW(), NOW())", [t, area(c.post('area')), l, c.u.id])).insertId; c.aviso('Vídeo cadastrado.'); return c.ir(url('equipe-video', { id }));
    }
    if (!ligado()) return falha('O envio de arquivos ainda não foi ligado.');
    if (a === 'novo') {
      const s = Number(c.post('duracao')) || 0, b = Number(c.post('tamanho')) || 0; if (t.length < 3) return falha('Escreva o título.'); if (s > MAX_S) return falha('O vídeo passa de 3 horas. Divida em duas partes.'); if (b < 1 || b > MAX_B) return falha('O arquivo precisa ter até 20 GB.');
      const r = await bunny('POST', '', { title: t }); if (!r?.guid) return falha('Não consegui abrir o envio agora. Tente em alguns minutos.');
      const id = (await db.q("INSERT INTO videos (guid, titulo, area, origem, status, duracao, tamanho, enviado_por, criado, atualizado) VALUES (?, ?, ?, 'bunny', 'enviando', ?, ?, ?, NOW(), NOW())", [r.guid, t, area(c.post('area')), Math.round(s), b, c.u.id])).insertId; return c.res.json({ id, titulo: t, ...assinar(r.guid) });
    }
    const v = await db.um("SELECT * FROM videos WHERE id = ? AND origem = 'bunny' AND status = 'enviando'", [Number(c.post('id')) || 0]); if (!v) return falha('Este envio não existe mais. Comece de novo.');
    if (a === 'assinar') { await db.q('UPDATE videos SET atualizado = NOW() WHERE id = ?', [v.id]); return c.res.json({ id: v.id, titulo: v.titulo, ...assinar(v.guid) }); }
    if (a === 'enviado') { await db.q("UPDATE videos SET status = 'processando', atualizado = NOW() WHERE id = ?", [v.id]); await auditar(c, 'Enviou vídeo', v.titulo); await atualizar({ ...v, status: 'processando' }); return c.res.json({ ok: true, link: url('equipe-video', { id: v.id }) }); }
    return falha('Pedido inválido.');
  }
  const q = String(c.q.q || '').trim().slice(0, 60), w = 'v.titulo LIKE ?', k = '%' + q.replace(/[%_\\]/g, '\\$&') + '%', tot = await db.valor(`SELECT COUNT(*) FROM videos v WHERE ${w}`, [k]);
  const l = await db.todos(`SELECT v.*, u.nome autor, (SELECT COUNT(*) FROM licoes WHERE video_id = v.id) + (SELECT COUNT(*) FROM aulas WHERE gravacao_id = v.id) usos FROM videos v LEFT JOIN usuarios u ON u.id = v.enviado_por WHERE ${w} ORDER BY v.id DESC LIMIT 30 OFFSET ${(c.pg - 1) * 30}`, [k]);
  const sel = `<select name="area">${V.opcoes(AREAS_C)}</select>`;
  c.pagina('Vídeos', `<div class="gp"><div><form class="linha-f"><label><span class="so-leitor">Buscar vídeo</span><input name="q" type="search" value="${e(q)}" placeholder="Buscar vídeo"></label><button class="btn vazio-b">Buscar</button></form>${V.bloco('', V.lista(l.map(v => V.linha({ i: 'video', ac: V.area(v.area), t: v.titulo, href: url('equipe-video', { id: v.id }), s: [v.duracao ? tempo(v.duracao) : '', v.origem === 'link' ? 'Link' : '', v.autor ? e(v.autor) : '', dataBr(v.criado)].filter(Boolean).join(', '), d: seloV(v) || (Number(v.usos) ? V.selo('verde', 'Em uso') : '') })), V.vazio('video', q ? 'Nada encontrado' : 'Nenhum vídeo ainda', q ? 'Tente outra palavra.' : 'Envie o primeiro ao lado.')))}${V.paginas(c, tot, 30, c.pg)}</div>
<div>${ligado() ? V.bloco('Enviar vídeo', `<form data-envio="${aqui}">${c.campo}${V.campo('Título', V.inp('titulo', '', 'required maxlength="160"'))}${V.campo('Área', sel)}${V.campo('Arquivo', '<input type="file" name="arquivo" accept="video/*,.mkv" required>', 'Até 3 horas e 20 GB. MP4 é o mais rápido')}<button class="btn">${ic('enviar')}Enviar vídeo</button></form><div data-envio-estado hidden><p><b data-envio-nome></b></p><progress max="100" value="0" aria-label="Envio do vídeo"></progress><p class="mini" role="status" data-envio-texto></p><div class="acoes"><button class="btn vazio-b p" type="button" data-envio-pausa>Pausar</button></div></div><p class="mini">Deixe esta página aberta até terminar. Se a internet cair, o envio continua de onde parou.</p>`, { i: 'enviar' }) : V.bloco('Enviar arquivos', `<p>Para enviar vídeos do computador, a gestão precisa ligar a hospedagem de vídeos.</p>${c.u.admin ? V.btn('Ver como ligar', url('admin-videos'), { c: 'vazio-b' }) : ''}`, { i: 'enviar' })}
${V.bloco('Usar um link', V.form(c, aqui, `<input type="hidden" name="acao" value="link">${V.campo('Título', V.inp('titulo', '', 'required maxlength="160"'))}${V.campo('Área', sel)}${V.campo('Link', '<input type="url" name="link" required maxlength="200" placeholder="https://youtu.be/...">', 'YouTube não listado ou Vimeo')}<button class="btn vazio-b">Cadastrar</button>`), { i: 'link' })}</div></div>${l.some(v => v.status === 'processando') ? '<span data-espera></span>' : ''}`, { sub: 'Use nas aulas, nas gravações e nas conversas com os alunos.', js: ['envio.js'] });
};
T['equipe-video'] = async c => {
  let v = await pega(c.id); if (!v) return c.simples('Não encontrado', 'Este vídeo não existe.', 404); const id = v.id, aqui = url(c.p, { id });
  if (c.POST) {
    if (c.u.papel === 'tutor' && !c.u.admin && v.enviado_por !== c.u.id) { c.aviso('Você só muda os vídeos que enviou.', 'erro'); return c.ir(aqui); }
    if (c.post('acao') === 'apagar') {
      if (v.origem === 'bunny') { const r = ligado() && await bunny('DELETE', '/' + v.guid); if (!r) { c.aviso('Não consegui apagar na hospedagem agora. Tente de novo.', 'erro'); return c.ir(aqui); } }
      await db.q('UPDATE licoes SET video_id = NULL WHERE video_id = ?', [id]); await db.q('UPDATE aulas SET gravacao_id = NULL WHERE gravacao_id = ?', [id]); await db.q('DELETE FROM videos WHERE id = ?', [id]); await auditar(c, 'Apagou vídeo', v.titulo); c.aviso('Vídeo apagado.'); return c.ir(url('equipe-videos'));
    }
    const t = c.post('titulo', 160); if (t.length < 3) c.aviso('Escreva o título.', 'erro'); else { await db.q('UPDATE videos SET titulo = ?, area = ? WHERE id = ?', [t, area(c.post('area')), id]); c.aviso('Vídeo salvo.'); } return c.ir(aqui);
  }
  if (v.status === 'processando') v = await atualizar(v);
  const ls = await db.todos('SELECT l.id, l.titulo, k.titulo curso FROM licoes l JOIN modulos m ON m.id = l.modulo_id JOIN cursos k ON k.id = m.curso_id WHERE l.video_id = ?', [id]), as = await db.todos('SELECT id, titulo, inicio FROM aulas WHERE gravacao_id = ?', [id]), ms = await db.valor('SELECT COUNT(*) FROM mensagens WHERE video_id = ?', [id]);
  c.pagina(v.titulo, `<div class="gp"><div>${v.status === 'enviando' ? V.bloco('', V.vazio('enviar', 'O envio não terminou', 'Volte em Vídeos e escolha o mesmo arquivo para continuar.', V.btn('Continuar envio', url('equipe-videos'), { c: 'vazio-b' }))) : quadro(v)}${V.bloco('Onde aparece', V.lista([...ls.map(l => V.linha({ i: 'cursos', t: l.titulo, href: V.pode(c.u, 'equipe-cursos') ? url('equipe-licao', { id: l.id }) : '', s: e(l.curso) })), ...as.map(a => V.linha({ i: 'video', t: a.titulo, href: url('equipe-aula', { id: a.id }), s: 'Gravação de ' + dataBr(a.inicio) })), ...(ms ? [V.linha({ i: 'conversa', t: 'Conversas com alunos', s: `${ms} ${ms === 1 ? 'envio' : 'envios'}` })] : [])], '<p class="mini">Ainda não foi usado. Escolha este vídeo ao editar uma aula, uma gravação ou dentro de uma conversa.</p>'))}</div>
<div>${V.bloco('Dados', `<p>${seloV(v) || V.selo('verde', 'Pronto')}${v.duracao ? ` ${tempo(v.duracao)}` : ''}</p>${V.form(c, aqui, `${V.campo('Título', V.inp('titulo', v.titulo, 'required maxlength="160"'))}${V.campo('Área', `<select name="area">${V.opcoes(AREAS_C, v.area)}</select>`)}<button class="btn">Salvar</button>`)}`)}<details class="fim-perigo"><summary>Apagar vídeo</summary><p class="mini">Ele some de todas as aulas, gravações e conversas. Não dá para desfazer.</p>${V.form(c, aqui, '<button class="btn perigo p" name="acao" value="apagar">Apagar de vez</button>')}</details></div></div>${v.status === 'processando' ? '<span data-espera></span>' : ''}`, { volta: [url('equipe-videos'), 'Vídeos'] });
};
// ---------- Gestão ----------
T['admin-videos'] = async c => {
  const r = ligado() ? await bunny('GET', '?itemsPerPage=1') : null, ok = !!r && !r.sumiu, n = await db.um("SELECT COUNT(*) n, COALESCE(SUM(duracao), 0) s, COALESCE(SUM(origem = 'bunny'), 0) b FROM videos WHERE status = 'pronto'"), it = (k, t, s) => V.linha({ i: k ? 'certo' : 'alerta', t, s, d: V.selo(k ? 'verde' : 'sol', k ? 'Certo' : 'Falta') });
  c.pagina('Hospedagem de vídeos', `<div class="gp"><div>${V.bloco('Ligação com o Bunny Stream', V.lista([it(!!env.BUNNY_LIBRARY_ID, 'BUNNY_LIBRARY_ID', 'Número da biblioteca'), it(!!env.BUNNY_API_KEY, 'BUNNY_API_KEY', 'Chave da biblioteca, para enviar e apagar'), it(!!env.BUNNY_TOKEN_KEY, 'BUNNY_TOKEN_KEY', 'Chave que protege o player'), it(ok, 'Conexão', ok ? 'O Bunny aceitou a chave' : ligado() ? 'As chaves estão cadastradas, mas o Bunny não aceitou' : 'Aparece quando as três estiverem cadastradas')]))}
${V.bloco('Passo a passo', `<ol class="passo-n"><li>Crie uma conta em <a href="https://bunny.net" target="_blank" rel="noopener">bunny.net</a> e abra <b>Stream</b>.</li><li>Clique em <b>Add video library</b>, com o nome Opkey, e inclua a região de São Paulo se ela aparecer.</li><li>Em <b>API</b>, copie o <b>Video library ID</b> e a <b>API key</b>.</li><li>Em <b>Security</b>, ligue <b>Embed view token authentication</b> e copie a chave desse quadro. Ela é diferente da outra.</li><li>Ainda em <b>Security</b>, em <b>Allowed domains</b>, coloque <code>opkey.com.br</code>.</li><li>Na Hostinger, em Variáveis de ambiente, cadastre <code>BUNNY_LIBRARY_ID</code>, <code>BUNNY_API_KEY</code> e <code>BUNNY_TOKEN_KEY</code> e publique de novo.</li></ol><p class="mini">Nunca envie essas chaves por mensagem nem coloque no GitHub.</p>`)}</div><div>${V.bloco('Biblioteca', `<p class="preco"><b>${n.n}</b> ${n.n === 1 ? 'vídeo' : 'vídeos'}</p><p class="mini">${Math.round(n.s / 360) / 10} horas no total, ${n.b} no Bunny.</p>${V.btn('Abrir vídeos', url('equipe-videos'), { c: 'vazio-b p' })}`)}${V.bloco('Sem o Bunny', '<p class="mini">A plataforma já aceita links do YouTube (não listado) e do Vimeo. O YouTube é grátis, mas quem tiver o link consegue assistir fora daqui.</p>')}</div></div>`, { sub: 'Onde ficam os vídeos enviados pela equipe.' });
};
// ---------- Aluno ----------
async function podeVer(u, v) {
  if (V.ehEquipe(u)) return true; if (await db.valor('SELECT COUNT(*) FROM mensagens m JOIN conversas k ON k.id = m.conversa_id WHERE m.video_id = ? AND k.aluno_id = ?', [v.id, u.id])) return true;
  if (await db.valor('SELECT COUNT(*) FROM grupo_msgs m JOIN grupo_pessoas p ON p.grupo_id = m.grupo_id AND p.usuario_id = ? WHERE m.video_id = ? AND m.apagada = 0', [u.id, v.id]) || await db.valor('SELECT COUNT(*) FROM aulas a JOIN turma_pessoas p ON p.turma_id = a.turma_id AND p.usuario_id = ? WHERE a.gravacao_id = ?', [u.id, v.id])) return true;
  return await R.temAulas(u) && !!await db.valor('SELECT COUNT(*) FROM aulas WHERE gravacao_id = ? AND turma_id IS NULL', [v.id]) || !!await db.valor('SELECT COUNT(*) FROM aulas WHERE gravacao_id = ? AND turma_id IS NULL AND aberta = 1', [v.id]);
}
T.gravacoes = async c => {
  const ok = await R.temAulas(c.u), W = `(a.turma_id IS NULL OR ${R.NA_TURMA('a.turma_id', '?')})`, tot = await db.valor(`SELECT COUNT(*) FROM aulas a WHERE a.gravacao_id IS NOT NULL AND ${W}`, [c.u.id]), l = await db.todos(`SELECT a.*, v.duracao vd, p.posicao FROM aulas a JOIN videos v ON v.id = a.gravacao_id LEFT JOIN video_pos p ON p.video_id = v.id AND p.usuario_id = ? WHERE ${W} ORDER BY a.inicio DESC LIMIT 20 OFFSET ${(c.pg - 1) * 20}`, [c.u.id, c.u.id]);
  c.pagina('Gravações', `${ok || !l.some(a => !a.turma_id && !a.aberta) ? '' : `<div class="bloco trava">${ic('cadeado')}<p>As gravações fazem parte dos planos com aulas ao vivo.</p>${V.btn('Ver planos', url('assinatura'))}</div>`}${V.bloco('', V.lista(l.map(a => V.linha({ i: ok || a.turma_id || a.aberta ? 'play' : 'cadeado', ac: V.area(a.area), t: a.titulo, href: ok || a.turma_id || a.aberta ? url('video', { id: a.gravacao_id }) : '', s: `Aula de ${dataBr(a.inicio)}${a.vd ? ', ' + tempo(a.vd) : ''}`, d: a.posicao > 15 ? V.selo('azul', 'Parou em ' + tempo(a.posicao)) : '' })), V.vazio('video', 'Nenhuma gravação ainda', 'As aulas ao vivo gravadas pela equipe aparecem aqui.', V.btn('Ver agenda', url('agenda'), { c: 'vazio-b' }))))}${V.paginas(c, tot, 20, c.pg)}`, { sub: 'Perdeu a aula ao vivo? Assista quando quiser.' });
};
// Videoaulas da própria Opkey, guardadas em /videos
T.filme = c => { const f = String(c.q.f || ''); if (!/^[a-z0-9-]{3,60}$/.test(f)) return c.res.status(404).end(); const m = f === 'chamada'; c.res.sendFile(require('path').join(__dirname, '..', 'videos', f + (m ? '.mp3' : '.mp4')), { maxAge: 864e5, cacheControl: false, headers: { 'Cache-Control': 'private, max-age=86400' } }, x => { if (x && !c.res.headersSent) c.res.status(404).end(); }); };
T.video = async c => {
  const v = await pega(c.id); if (!v || !await podeVer(c.u, v)) return c.simples('Vídeo indisponível', 'Ele não existe ou não faz parte do seu plano.', 404); const aqui = url('video', { id: v.id });
  if (c.POST) { const s = Math.min(36000, Math.max(0, Math.floor(Number(c.post('s'))) || 0)); await db.q('INSERT INTO video_pos VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE posicao = VALUES(posicao)', [c.u.id, v.id, s]); return c.res.json({ ok: true }); }
  const a = await db.um('SELECT * FROM aulas WHERE gravacao_id = ? ORDER BY inicio DESC LIMIT 1', [v.id]), pos = await db.valor('SELECT posicao FROM video_pos WHERE usuario_id = ? AND video_id = ?', [c.u.id, v.id]) || 0; await R.marcarDia(c.u.id);
  c.pagina(a ? a.titulo : v.titulo, `<div class="${V.area(v.area)}">${quadro(v, { pos, aqui })}${a?.descricao ? V.bloco('Sobre a aula', `<p>${e(a.descricao)}</p>`) : ''}</div>`, { sub: a ? `Aula ao vivo de ${dataBr(a.inicio, true)}` : '', volta: a ? [url('gravacoes'), 'Gravações'] : [url('conversas'), 'Mensagens'] });
};
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { testar: async () => { const r = await bunny('GET', '?itemsPerPage=1'); return !!r && !r.sumiu; }, ligado, quadro, pega, escolhas, escolhido, linkOk, conferir, tempo }, enumerable: false });

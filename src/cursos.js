const db = require('./banco');
const { e, url, dataBr, token } = require('./util');
const R = require('./regras');
const V = require('./ui');
const { notificar, equipe } = require('./notificar');
const arquivos = require('./arquivos');
const { ic } = V;
const T = {};
const CAPA = { 'TCC e pesquisa': 'formatura', 'Redação': 'redacao', Humanas: 'cursos' };
const cartao = (c, k) => { const ab = R.verCurso(c.u, k); return `<a class="curso ${V.area(k.area)}" href="${url('curso', { id: k.id })}"><div class="capa">${e(k.area)}${ic(CAPA[k.area] || 'cursos')}</div><div><h2>${e(k.titulo)}</h2><p>${e(k.resumo)}</p><div class="pe">${k.feitas ? `${V.chave(k.pct, 'Andamento')}<span>${k.feitas} de ${k.total} aulas</span>` : `<span>${k.total} ${k.total === 1 ? 'aula' : 'aulas'}, cerca de ${k.minutos < 60 ? k.minutos + ' min' : Math.round(k.minutos / 60) + ' h'}</span>`}<span>${V.selo(k.acesso === 'gratis' ? 'verde' : ab ? 'roxo' : 'sol', k.acesso === 'gratis' ? 'Grátis' : ab ? 'No seu plano' : 'Para assinantes')}</span></div></div></a>`; };
T.cursos = async c => {
  const cs = await R.meusCursos(c.u.id), ar = [...new Set(cs.map(k => k.area))], at = ar.includes(c.q.area) ? c.q.area : '', v = cs.filter(k => !at || k.area === at);
  c.pagina('Meus cursos', (ar.length > 1 ? V.abas([['', 'Todos', url('cursos')], ...ar.map(a => [a, a, url('cursos', { area: a })])], at) : '') + (v.length ? `<div class="g3">${v.map(k => cartao(c, k)).join('')}</div>` : V.bloco('', V.vazio('cursos', 'Nenhum curso publicado', 'Os cursos novos aparecem aqui.'))), { sub: 'Aulas curtas, na ordem certa. Seu progresso fica salvo em qualquer aparelho.' });
};
const abrir = async (c, id) => { const k = (await R.meusCursos(c.u.id, id))[0]; if (!k) { c.simples('Curso não encontrado', 'Ele pode ter saído do ar.', 404); return null; } k.modulos = await db.todos('SELECT * FROM modulos WHERE curso_id = ? ORDER BY ordem, id', [k.id]); return k; };
const passos = (c, k, at) => k.modulos.map(m => `<section class="modulo"><h2>${e(m.titulo)}</h2><div class="passos">${k.licoes.filter(l => l.modulo_id === m.id).map(l => { const ab = R.verCurso(c.u, k, l); return `<a class="${l.concluida ? 'ok' : ''}" href="${ab ? url('licao', { id: l.id }) : url('assinatura')}"${l.id === at ? ' aria-current="page"' : ''}><span class="marca-p">${ic(l.concluida ? 'certo' : ab ? 'play' : 'cadeado')}</span><b>${e(l.titulo)}</b>${!ab ? '<small>Assinantes</small>' : l.livre && !R.pago(c.u) && k.acesso !== 'gratis' ? '<small>Aula aberta</small>' : `<small>${l.minutos} min</small>`}</a>`; }).join('')}</div></section>`).join('');
T.curso = async c => {
  const k = await abrir(c, c.id); if (!k) return; const cert = await db.um('SELECT codigo FROM certificados WHERE usuario_id = ? AND curso_id = ?', [c.u.id, k.id]), ab = R.verCurso(c.u, k);
  c.pagina(k.titulo, `<div class="gp ${V.area(k.area)}"><div>${passos(c, k)}</div><div>${V.bloco('Seu andamento', `${V.chave(k.pct, 'Andamento')}<p><b>${k.feitas}</b> de ${k.total} aulas</p>${k.proxima && R.verCurso(c.u, k, k.proxima) ? V.btn(k.feitas ? 'Continuar' : 'Começar', url('licao', { id: k.proxima.id }), { i: 'play' }) : cert ? V.btn('Ver certificado', url('certificado', { c: cert.codigo }), { i: 'certificados' }) : ''}`)}${ab ? '' : V.bloco('Este curso é para assinantes', `<p>As aulas abertas são livres. Para fazer o curso inteiro e receber o certificado, escolha um plano.</p>${V.btn('Ver planos', url('assinatura'))}`)}</div></div>`, { sub: e(k.resumo), volta: [url('cursos'), 'Cursos'] });
};
const pegaLicao = async c => { const l = await db.um('SELECT l.*, m.curso_id, k.publicado, k.acesso FROM licoes l JOIN modulos m ON m.id = l.modulo_id JOIN cursos k ON k.id = m.curso_id WHERE l.id = ?', [c.id]); if (!l || !l.publicado) { c.simples('Aula não encontrada', 'Ela pode ter saído do ar.', 404); return null; } if (!R.verCurso(c.u, l, l)) { c.aviso('Esta aula faz parte da assinatura.', 'erro'); c.ir(url('assinatura')); return null; } return l; };
const video = v => { const y = /(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/.exec(v), m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(v); return y ? `https://www.youtube-nocookie.com/embed/${y[1]}` : m ? `https://player.vimeo.com/video/${m[1]}` : ''; };
T.licao = async c => {
  const l = await pegaLicao(c); if (!l) return; const u = c.u, id = l.id;
  if (c.POST) {
    const ac = c.post('acao'), k = await abrir(c, l.curso_id);
    if (ac === 'anotar') { await db.q('INSERT INTO anotacoes VALUES (?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE texto = VALUES(texto), atualizado = NOW()', [u.id, id, c.post('texto', 5000)]); return c.res.json({ ok: true }); }
    if (ac === 'duvida') {
      const t = c.post('texto', 1500); if (t.length < 5) c.aviso('Escreva sua dúvida.', 'erro');
      else if (await db.valor('SELECT COUNT(*) FROM duvidas WHERE usuario_id = ? AND criado > NOW() - INTERVAL 1 DAY', [u.id]) >= 10) c.aviso('Você já mandou 10 dúvidas hoje. Use o tutor enquanto respondemos.', 'erro');
      else { const d = (await db.q('INSERT INTO duvidas (licao_id, usuario_id, texto, criado) VALUES (?, ?, ?, NOW())', [id, u.id, t])).insertId; await equipe(['mentor'], { categoria: 'redacao', titulo: 'Dúvida em ' + l.titulo, texto: `${u.nome}: ${t}`, link: url('equipe-duvidas'), botao: 'Responder', icone: 'duvida', chave: 'duvida:' + d }); c.aviso('Dúvida enviada. Você recebe um aviso quando a resposta chegar.'); }
      return c.ir(url('licao', { id }) + '#duvidas');
    }
    if (ac === 'concluir') {
      await db.q('INSERT INTO progresso VALUES (?, ?, NOW(), NOW()) ON DUPLICATE KEY UPDATE concluida = COALESCE(concluida, NOW()), vista = NOW()', [u.id, id]); await R.marcarDia(u.id); await R.cumprir(u.id, 'curso');
      const n = (await R.meusCursos(u.id, k.id))[0];
      if (n.feitas === n.total && !await db.valor('SELECT COUNT(*) FROM certificados WHERE usuario_id = ? AND curso_id = ?', [u.id, k.id])) {
        const cod = 'OPK-' + token(5).toUpperCase(); await db.q('INSERT IGNORE INTO certificados (codigo, usuario_id, curso_id, nome, titulo, minutos, emitido) VALUES (?, ?, ?, ?, ?, ?, NOW())', [cod, u.id, k.id, u.nome, k.titulo, n.minutos]);
        await notificar(u.id, { categoria: 'estudo', titulo: 'Curso concluído: ' + k.titulo, texto: 'Parabéns, {{nome}}! Seu certificado já está pronto.', link: url('certificados'), botao: 'Ver certificado', icone: 'certificados', chave: 'cert:' + k.id }); c.aviso('Você concluiu o curso. Seu certificado está pronto.'); return c.ir(url('certificados'));
      }
      const i = n.licoes.findIndex(x => x.id === id), p = n.licoes.slice(i + 1).find(x => !x.concluida) || n.proxima; c.aviso('Aula concluída.'); return c.ir(p && R.verCurso(u, k, p) ? url('licao', { id: p.id }) : url('curso', { id: k.id }));
    }
    return c.ir(url('licao', { id }));
  }
  await db.q('INSERT INTO progresso (usuario_id, licao_id, vista) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE vista = NOW()', [u.id, id]);
  const k = await abrir(c, l.curso_id), nt = await db.valor('SELECT texto FROM anotacoes WHERE usuario_id = ? AND licao_id = ?', [u.id, id]), ms = await db.todos('SELECT * FROM materiais WHERE licao_id = ?', [id]), dv = await db.todos('SELECT * FROM duvidas WHERE licao_id = ? AND (usuario_id = ? OR respondida IS NOT NULL) ORDER BY id DESC LIMIT 20', [id, u.id]), i = k.licoes.findIndex(x => x.id === id), feito = k.licoes[i].concluida, src = l.video && video(l.video);
  c.pagina(l.titulo, `<div class="gp ${V.area(k.area)}"><div>${src ? `<div class="quadro"><iframe src="${src}" title="${e(l.titulo)}" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}${l.texto ? V.bloco('', V.md(l.texto)) : ''}<div class="acoes bloco">${i > 0 ? V.btn('Aula anterior', url('licao', { id: k.licoes[i - 1].id }), { c: 'vazio-b', i: 'volta' }) : ''}${V.form(c, url('licao', { id }), `<button class="btn" name="acao" value="concluir">${ic('certo')}${feito ? 'Próxima aula' : 'Concluir e seguir'}</button>`)}</div>
${V.bloco('Dúvidas desta aula', V.form(c, url('licao', { id }), `<input type="hidden" name="acao" value="duvida">${V.campo('O que não ficou claro?', '<textarea name="texto" rows="3" maxlength="1500" required></textarea>')}<div class="acoes"><button class="btn">Perguntar</button>${V.btn('Perguntar ao tutor', url('tutor', { licao: id }), { c: 'vazio-b', i: 'tutor' })}</div>`) + (dv.length ? `<div class="conversa"><p></p>${dv.map(d => `<div class="fala eu"><small>${d.usuario_id === u.id ? 'Você' : 'Outro aluno'}, ${dataBr(d.criado)}</small><p>${e(d.texto)}</p></div>${d.resposta ? `<div class="fala"><small>Equipe Opkey</small>${V.md(d.resposta)}</div>` : '<p class="evento">Aguardando resposta</p>'}`).join('')}</div>` : ''), { i: 'duvida', id: 'duvidas' })}</div>
<div>${V.bloco('Andamento', `${V.chave(k.pct, 'Andamento do curso')}<p class="mini">${k.feitas} de ${k.total} aulas</p>`)}${V.bloco('Minhas anotações', `<label><span class="so-leitor">Anotações desta aula</span><textarea rows="8" maxlength="5000" data-anotar="${url('licao', { id })}">${e(nt || '')}</textarea></label><p class="mini" data-anotar-estado role="status">Só você vê. Salva sozinho.</p>`, { i: 'nota' })}${ms.length ? V.bloco('Materiais', V.lista(ms.map(m => material(c, m)))) : ''}${V.bloco('Neste curso', `<div class="passos">${k.licoes.slice(Math.max(0, i - 1), i + 4).map(x => `<a class="${x.concluida ? 'ok' : ''}" href="${R.verCurso(u, k, x) ? url('licao', { id: x.id }) : url('assinatura')}"${x.id === id ? ' aria-current="page"' : ''}><span class="marca-p">${ic(x.concluida ? 'certo' : R.verCurso(u, k, x) ? 'play' : 'cadeado')}</span><b>${e(x.titulo)}</b></a>`).join('')}</div>`, { a: `<a href="${url('curso', { id: k.id })}">Ver todas</a>` })}</div></div>`, { volta: [url('curso', { id: k.id }), k.titulo], secao: 'cursos' });
};
// as anotações chegam pelo script como texto, com a mesma rota da aula
const original = T.licao; T.licao = c => { if (c.POST && !c.b.acao && typeof c.b.texto === 'string') c.b.acao = 'anotar'; return original(c); };

const material = (c, m) => { const ab = m.acesso === 'gratis' || R.pago(c.u); return V.linha({ i: m.link ? 'link' : 'arquivo', ac: V.area(m.area), t: m.titulo, s: e(m.descricao), d: !ab ? V.btn('Assinantes', url('assinatura'), { c: 'vazio-b p', i: 'cadeado' }) : V.btn(m.link ? 'Abrir' : 'Baixar', m.link ? e(m.link) : url('arquivo', { id: m.arquivo_id }), { c: 'vazio-b p', i: m.link ? 'link' : 'baixar', fora: !!m.link }) }); };
T.biblioteca = async c => {
  const q = String(c.q.q || '').trim().slice(0, 60), l = await db.todos('SELECT * FROM materiais WHERE (arquivo_id IS NOT NULL OR link <> \'\') AND (titulo LIKE ? OR descricao LIKE ?) ORDER BY id DESC LIMIT 200', Array(2).fill('%' + q.replace(/[%_\\]/g, '\\$&') + '%'));
  const guias = [['Como fazer um TCC, do tema à entrega', '/guias/como-fazer-tcc.html'], ['Citações na ABNT', '/guias/citacoes-abnt.html'], ['Referências na ABNT', '/guias/referencias-abnt.html'], ['Formatação ABNT', '/guias/formatacao-abnt-tcc.html'], ['As 5 competências da redação', '/guias/competencias-redacao-enem.html'], ['Normas de TCC nas faculdades do RS', '/tcc-nas-faculdades/']];
  c.pagina('Biblioteca', `<form class="linha-f"><label><span class="so-leitor">Buscar material</span><input name="q" type="search" value="${e(q)}" placeholder="Buscar material"></label><button class="btn">Buscar</button></form><div class="gp"><div>${V.bloco('Materiais', V.lista(l.map(m => material(c, m)), V.vazio('biblioteca', q ? 'Nada encontrado' : 'A estante ainda está vazia', q ? 'Tente outra palavra.' : 'Os materiais que a equipe publicar aparecem aqui.')))}</div><div>${V.bloco('Consulta rápida', V.lista([...guias.map(([t, h]) => V.linha({ i: 'arquivo', ac: 'a-tcc-e-pesquisa', t, href: h })), V.linha({ i: 'nota', ac: 'a-tcc-e-pesquisa', t: 'Gerador de referência ABNT', href: '/#tcc' })]))}</div></div>`, { sub: 'Guias, checklists e materiais das aulas.' });
};
T.certificados = async c => {
  const l = await db.todos('SELECT * FROM certificados WHERE usuario_id = ? ORDER BY id DESC', [c.u.id]), cs = (await R.meusCursos(c.u.id)).filter(k => k.feitas && k.feitas < k.total);
  c.pagina('Certificados', V.bloco('Conquistados', V.lista(l.map(x => V.linha({ i: 'certificados', t: x.titulo, s: `Emitido em ${dataBr(x.emitido)}. Código ${x.codigo}`, d: V.btn('Abrir', url('certificado', { c: x.codigo }), { c: 'vazio-b p' }) })), V.vazio('certificados', 'Nenhum certificado ainda', 'Conclua todas as aulas de um curso e ele aparece aqui.', V.btn('Ver cursos', url('cursos'), { c: 'vazio-b' })))) + (cs.length ? V.bloco('A caminho', V.lista(cs.map(k => V.linha({ i: 'cursos', ac: V.area(k.area), t: k.titulo, href: url('curso', { id: k.id }), s: `Faltam ${k.total - k.feitas} ${k.total - k.feitas > 1 ? 'aulas' : 'aula'}` })))) : ''), { sub: 'Cada certificado tem um código que qualquer pessoa pode conferir.' });
};
T.arquivo = async c => {
  const id = c.id, u = c.u, a = await db.um('SELECT * FROM arquivos WHERE id = ?', [id]); if (!a) return c.res.status(404).end();
  let ok = a.usuario_id === u.id || V.ehEquipe(u);
  if (!ok) { const m = await db.um('SELECT acesso FROM materiais WHERE arquivo_id = ?', [id]); ok = m ? m.acesso === 'gratis' || R.pago(u) : !!await db.valor('SELECT COUNT(*) FROM chamado_msgs x JOIN chamados k ON k.id = x.chamado_id WHERE x.arquivo_id = ? AND k.usuario_id = ? AND x.interna = 0', [id, u.id]) || !!await db.valor('SELECT COUNT(*) FROM pedido_eventos x JOIN pedidos p ON p.id = x.pedido_id WHERE x.arquivo_id = ? AND p.usuario_id = ?', [id, u.id]); }
  if (!ok) return c.simples('Arquivo restrito', 'Este arquivo não está disponível para a sua conta.', 403);
  arquivos.entregar(c, await arquivos.juntar(id), a.tipo, a.nome);
};
module.exports = T;

// Revisão, atividades e o relógio de estudo do aluno.
const db = require('./banco');
const { e, nl, url, dataBr } = require('./util');
const R = require('./regras');
const V = require('./ui');
const S = require('./estudo');
const { notificar, equipe } = require('./notificar');
const arquivos = require('./arquivos');
const { ic } = V, T = {};

T.tempo = async c => { if (!c.POST) return c.ir(url('painel')); if (!V.ehEquipe(c.u)) await S.bater(c.u.id); c.res.json({ ok: true }); };
T.revisao = async c => {
  const uid = c.u.id;
  if (c.POST) {
    const d = S.lidas(c.b), ids = Object.keys(d); if (!ids.length) return c.ir(url('revisao'));
    const qs = (await db.todos(`SELECT q.* FROM revisoes r JOIN questoes q ON q.id = r.questao_id WHERE r.usuario_id = ? AND r.proxima <= CURDATE() AND q.id IN (${ids.map(() => '?').join(', ')}) ORDER BY r.proxima, q.id`, [uid, ...ids])); if (!qs.length) return c.ir(url('revisao'));
    const r = await S.responder(uid, qs, d, 'revisao'); await R.marcarDia(uid); const n = await S.pendentes(uid);
    return c.pagina('Revisão corrigida', `<section class="bloco placar"><div class="total"><b>${r.ok}/${r.total}</b><span>${r.ok === r.total ? 'Você lembrou de tudo' : 'O que errou volta amanhã'}</span></div><div>${V.chave(r.ok / r.total * 100, 'Acertos na revisão')}<p class="mini">Cada acerto adia a próxima revisão: 3 dias, 7 dias, 21 dias. Depois de quatro acertos, a questão sai da lista.</p></div></section>${qs.map((q, i) => V.questao(q, i + 1, { r: d[q.id] })).join('')}`, { volta: [url('painel'), 'Visão geral'], acoes: n ? V.btn(`Revisar mais ${n}`, url('revisao')) : V.btn('Ver agenda', url('agenda'), { c: 'vazio-b' }) });
  }
  const n = await S.pendentes(uid), qs = n ? await db.todos('SELECT q.* FROM revisoes r JOIN questoes q ON q.id = r.questao_id WHERE r.usuario_id = ? AND r.proxima <= CURDATE() ORDER BY r.erros DESC, r.proxima, q.id LIMIT 10', [uid]) : [];
  const px = await db.todos('SELECT proxima, COUNT(*) n FROM revisoes WHERE usuario_id = ? AND proxima > CURDATE() GROUP BY proxima ORDER BY proxima LIMIT 6', [uid]);
  c.pagina('Revisão', `<div class="gp"><div>${qs.length ? V.form(c, url('revisao'), `${qs.map((q, i) => V.questao(q, i + 1)).join('')}<button class="btn">Corrigir revisão</button>`, { c: 'treino' }) : V.bloco('', V.vazio('certo', 'Nada para revisar hoje', 'As questões que você errar nos simulados e nas aulas voltam aqui, na hora certa de lembrar.', V.btn('Fazer simulado', url('simulados'), { c: 'vazio-b' })))}</div><div>${V.bloco('Próximas revisões', V.lista(px.map(x => V.linha({ i: 'agenda', t: S.plural(x.n, 'questão', 'questões'), s: `${R.semanaDia(x.proxima)}, ${dataBr(x.proxima)}` })), '<p class="mini">Nenhuma marcada.</p>'), { i: 'agenda' })}${V.bloco('Como funciona', '<ul class="pontos"><li>Errou uma questão? Ela volta amanhã.</li><li>Acertou? Ela volta em 3, 7 e 21 dias.</li><li>As datas entram sozinhas na sua agenda.</li></ul>')}</div></div>`, { sub: n ? `Você tem <b>${n}</b> ${n === 1 ? 'questão' : 'questões'} para rever hoje.` : 'Rever na hora certa faz lembrar no dia da prova.' });
};

// ---------- Atividades ----------
const podeVer = (u, a) => a.turma_id ? !!a.minha || V.ehEquipe(u) : a.acesso === 'gratis' || R.pago(u);
const situ = a => a.status ? `${a.nota !== null ? `<b>${String(Number(a.nota)).replace('.', ',')}</b>` : ''}${V.selo(a.status)}` : a.prazo && a.prazo < R.dia(0) ? V.selo('cinza', 'Prazo encerrado') : V.selo('sol', 'Para fazer');
T.atividades = async c => {
  const l = await db.todos('SELECT a.*, e.status, e.nota, t.nome turma, a.turma_id minha FROM atividades a LEFT JOIN turmas t ON t.id = a.turma_id LEFT JOIN entregas e ON e.atividade_id = a.id AND e.usuario_id = ? WHERE a.publicada = 1 AND (a.turma_id IS NULL OR ' + R.NA_TURMA('a.turma_id', '?') + ') ORDER BY e.id IS NOT NULL, a.prazo IS NULL, a.prazo, a.id DESC LIMIT 100', [c.u.id, c.u.id]), ab = l.filter(a => !a.status || a.status === 'refazer'), f = l.filter(a => a.status && a.status !== 'refazer');
  const m = a => V.linha({ i: 'nota', ac: V.area(a.area), t: a.titulo, href: podeVer(c.u, a) ? url('atividade', { id: a.id }) : url('assinatura'), s: `${a.turma ? `Turma ${e(a.turma)}, ` : ''}${e(a.area)}${a.prazo ? `, entrega até ${dataBr(a.prazo)}` : ''}`, d: podeVer(c.u, a) ? situ(a) : V.selo('sol', 'Assinantes') });
  c.pagina('Atividades', V.bloco('Para fazer', V.lista(ab.map(m), V.vazio('nota', 'Nenhuma atividade aberta', 'Quando a equipe publicar uma atividade, você recebe um aviso.'))) + (f.length ? V.bloco('Entregues', V.lista(f.map(m))) : ''), { sub: 'Exercícios e trabalhos avaliados pela equipe.' });
};
T.atividade = async c => {
  const id = c.id, u = c.u, a = await db.um('SELECT a.*, ' + R.NA_TURMA('a.turma_id', '?') + ' minha FROM atividades a WHERE id = ? AND publicada = 1', [u.id, id]), aqui = url('atividade', { id }); if (!a) return c.simples('Não encontrada', 'Esta atividade saiu do ar.', 404); if (a.turma_id && !podeVer(u, a)) return c.simples('Atividade de uma turma', 'Só quem está na turma pode abrir.', 403); if (!podeVer(u, a)) { c.aviso('Esta atividade faz parte da assinatura.', 'erro'); return c.ir(url('assinatura')); }
  const en = await db.um('SELECT * FROM entregas WHERE atividade_id = ? AND usuario_id = ?', [id, u.id]), fora = a.prazo && a.prazo < R.dia(0), pode = !fora && (!en || en.status !== 'avaliada') || en?.status === 'refazer';
  if (c.POST) {
    if (!pode) { c.aviso(fora ? 'O prazo desta atividade terminou.' : 'Esta atividade já foi avaliada.', 'erro'); return c.ir(aqui); }
    const t = [...c.senha('texto').replace(/\r\n/g, '\n').trim()].slice(0, 15000).join(''), f = await arquivos.guardar(c); if (f.erro || (!t && !f.id && !en?.arquivo_id)) { c.aviso(f.erro || 'Escreva sua resposta ou anexe um arquivo.', 'erro'); return c.ir(aqui); }
    await db.q("INSERT INTO entregas (atividade_id, usuario_id, texto, arquivo_id, criado) VALUES (?, ?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE texto = VALUES(texto), arquivo_id = COALESCE(VALUES(arquivo_id), arquivo_id), status = 'recebida', criado = NOW()", [id, u.id, t, f.id || null]); const e2 = await db.um('SELECT id FROM entregas WHERE atividade_id = ? AND usuario_id = ?', [id, u.id]);
    await R.marcarDia(u.id); const av = { categoria: 'redacao', titulo: 'Atividade entregue', texto: `${u.nome}: ${a.titulo}`, link: url('equipe-entrega', { id: e2.id }), botao: 'Avaliar', icone: 'nota', chave: `entrega:${e2.id}:${Date.now()}` }; if (a.turma_id) { const eq = await db.todos("SELECT u.id FROM turma_pessoas p JOIN usuarios u ON u.id = p.usuario_id WHERE p.turma_id = ? AND (u.admin = 1 OR u.papel IN ('mentor', 'tutor'))", [a.turma_id]); if (eq.length) for (const x of eq) await notificar(x.id, { canais: ['painel'], ...av }); else await equipe(['mentor'], av); } else await equipe(['mentor'], av);
    c.aviso('Atividade entregue. Você recebe um aviso quando for avaliada.'); return c.ir(aqui);
  }
  const anx = async x => { const f = x && await db.um('SELECT * FROM arquivos WHERE id = ?', [x]); return f ? `<a class="anexo" href="${url('arquivo', { id: f.id })}">${ic('anexo')}${e(f.nome)} (${arquivos.tam(f.tamanho)})</a>` : ''; };
  c.pagina(a.titulo, `<div class="gp ${V.area(a.area)}"><div>${V.bloco('Enunciado', V.md(a.texto) + await anx(a.arquivo_id))}${en?.comentario ? V.bloco('Comentário da equipe', `${en.nota !== null ? `<div class="placar"><div class="total"><b>${String(Number(en.nota)).replace('.', ',')}</b><span>de 10</span></div><p>${nl(en.comentario)}</p></div>` : `<p>${nl(en.comentario)}</p>`}`, { i: 'conversa' }) : ''}${pode ? V.bloco(en ? 'Mudar minha entrega' : 'Sua resposta', V.form(c, aqui, `${V.campo('Resposta', `<textarea name="texto" id="texto" rows="10" maxlength="15000">${e(en?.texto)}</textarea>`)}<p class="mini" id="palavras" role="status"></p><label>Anexo (opcional)<small>${arquivos.ACEITOS}</small><input type="file" name="arquivo"></label>${await anx(en?.arquivo_id)}<button class="btn">${ic('enviar')}${en ? 'Enviar de novo' : 'Entregar'}</button>`, { arq: 1 })) : en ? V.bloco('Sua entrega', `<p class="texto">${nl(en.texto)}</p>${await anx(en.arquivo_id)}`) : V.bloco('', V.vazio('relogio', 'O prazo terminou', 'Fale com a equipe pelo suporte se precisar de mais tempo.', V.btn('Ir para o suporte', url('suporte'), { c: 'vazio-b' })))}</div><div>${V.bloco('Situação', `<p>${situ({ ...a, status: en?.status, nota: en ? en.nota : null })}</p>${a.prazo ? `<p class="mini">Entrega até ${dataBr(a.prazo)}</p>` : ''}${en ? `<p class="mini">Enviada em ${dataBr(en.criado, true)}</p>` : ''}`)}</div></div>`, { volta: [url('atividades'), 'Atividades'], sub: e(a.area) });
};
module.exports = T;

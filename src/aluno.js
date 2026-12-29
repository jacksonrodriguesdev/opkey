const db = require('./banco');
const { e, nl, url, real, ts, sql, dataBr, senhaOk, bloqueado, tentativa, ic } = require('./util');
const { hashSenha, confere } = require('./senha');
const R = require('./regras');
const M = require('./mp');
const { TIPOS, AREAS, TEMAS, COMPS, planos, planoDe, pago, pct, barras } = R;
const T = {};
const trava = t => `<div class="bloco trava">${ic('cadeado')}<p>${t}</p><a class="btn" href="${url('assinatura')}">Ver planos</a></div>`;
const meu = async (c, t) => { const r = await db.um(`SELECT * FROM ${t} WHERE id = ? AND usuario_id = ?`, [c.id, c.u.id]); if (!r) c.simples('Não encontrado', 'Este item não existe ou não é seu.', 404); return r; };
const nota = r => r.c1 + r.c2 + r.c3 + r.c4 + r.c5;
const lista = l => `<ul class="lista">${l.join('')}</ul>`;
const LETRA = 'ABCDE';

T.painel = async c => {
  const u = c.u, seq = await R.sequencia(u.id), ds = await R.diasSemana(u.id);
  let ab = await db.um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [u.id]);
  if (ab && !R.restante(ab)) { await R.finalizar(ab); ab = null; }
  const r = await db.um('SELECT COUNT(*) n, SUM(acertos) a, SUM(total) t FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL', [u.id]);
  const aula = await db.um('SELECT * FROM aulas WHERE inicio + INTERVAL duracao MINUTE > NOW() ORDER BY inicio LIMIT 1');
  const at = await M.assinaturaAtiva(u.id);
  if (at && at.pago_ate && ts(at.pago_ate) < Date.now() && !await bloqueado('rec:' + at.id, 1, 60)) { await tentativa('rec:' + at.id); await M.reconciliar(at); }
  const num = (i, v, t) => `<div class="bloco num">${ic(i)}<b>${v}</b><span>${t}</span></div>`;
  c.pagina('Olá, ' + u.nome.split(' ')[0], `<section class="destaque"><div><h2>${ab ? 'Você tem um simulado em andamento' : 'Treine 10 questões agora'}</h2><p>${ab ? 'O relógio continua correndo.' : 'São 20 minutos, com correção na hora e explicação de cada resposta.'}</p></div>${ab ? `<a class="btn claro" href="${url('simulados-fazer', { id: ab.id })}">Continuar</a>` : `<form method="post" action="${url('simulados-iniciar')}">${c.campo}<input type="hidden" name="tipo" value="rapido"><button class="btn claro">Começar</button></form>`}</section>
<div class="grade3">${num('fogo', seq, seq === 1 ? 'dia seguido' : 'dias seguidos')}${num('simulados', r.n, r.n === 1 ? 'simulado feito' : 'simulados feitos')}${num('evolucao', Number(r.t) ? pct(r.a, r.t) + '%' : '-', 'de acertos')}</div>
<div class="grade2"><section class="bloco"><h2>Meta da semana</h2><p>${ds.length} de ${u.meta} dias de estudo${ds.length >= u.meta ? '. Meta cumprida!' : ''}</p><ul class="semana">${R.semana().map((d, i) => { const f = ds.includes(d); return `<li class="${f ? 'feito' : ''}"><span aria-hidden="true">${'STQQSSD'[i]}</span><span class="so-leitor">${dataBr(d)}${f ? ': estudou' : ': sem estudo'}</span></li>`; }).join('')}</ul><p class="mini"><a href="${url('conta')}">Mudar minha meta</a></p></section>
<section class="bloco"><h2>Próxima aula ao vivo</h2>${aula ? `<p><b>${e(aula.titulo)}</b><br>${dataBr(aula.inicio, true)}</p><a class="btn vazio" href="${url('aulas')}">Ver aulas</a>` : '<p>Nenhuma aula marcada no momento.</p>'}</section></div>
<section class="bloco"><h2>Conquistas</h2><ul class="conquistas">${(await R.conquistas(u.id)).map(([n, d, ok]) => `<li class="${ok ? 'ok' : ''}">${ic(ok ? 'trofeu' : 'cadeado')}<b>${n}</b><span>${d}</span></li>`).join('')}</ul></section>`);
};

T.simulados = async c => {
  const p = pago(c.u), h = await db.todos('SELECT * FROM simulados WHERE usuario_id = ? ORDER BY id DESC LIMIT 30', [c.u.id]), hoje = await db.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE()', [c.u.id]);
  const f = (t, n, d, x = '') => p ? `<form class="bloco" method="post" action="${url('simulados-iniciar')}">${c.campo}<input type="hidden" name="tipo" value="${t}"><h2>${n}</h2><p>${d}</p>${x}<button class="btn">Começar</button></form>` : `<div class="bloco"><h2>${n}</h2><p>${d}</p><a class="btn vazio" href="${url('assinatura')}">${ic('cadeado')}Liberar</a></div>`;
  c.pagina('Simulados', `<div class="grade3"><form class="bloco" method="post" action="${url('simulados-iniciar')}">${c.campo}<input type="hidden" name="tipo" value="rapido"><h2>Rápido</h2><p>10 questões misturadas, 20 minutos.</p>${p ? '' : `<p class="mini">${hoje ? 'Você já fez o simulado grátis de hoje.' : 'Conta grátis: um por dia.'}</p>`}<button class="btn"${!p && hoje ? ' disabled' : ''}>Começar</button></form>${f('materia', 'Por matéria', '10 questões da matéria que você escolher, 20 minutos.', `<label>Matéria<select name="area">${AREAS.map(a => `<option>${a}</option>`).join('')}</select></label>`)}${f('completo', 'Completo de Humanas', '45 questões em 2h15, no ritmo da prova.')}</div>
<section class="bloco"><h2>Histórico</h2>${h.length ? lista(h.map(x => `<li><div><b>${TIPOS[x.tipo][0]}${x.area ? ': ' + e(x.area) : ''}</b><span>${dataBr(x.inicio, true)}</span></div><span>${x.fim ? `${x.acertos} de ${x.total}` : 'Em andamento'}</span><a href="${url(x.fim ? 'simulados-resultado' : 'simulados-fazer', { id: x.id })}">${x.fim ? 'Rever' : 'Continuar'}</a></li>`)) : '<p>Seu primeiro resultado vai aparecer aqui.</p>'}</section>`);
};
T['simulados-iniciar'] = async c => {
  const t = c.post('tipo'), a = t === 'materia' ? c.post('area') : null, uid = c.u.id;
  if (!c.POST || !Object.hasOwn(TIPOS, t) || (t === 'materia' && !AREAS.includes(a))) return c.ir(url('simulados'));
  c.ir(await db.tx(async d => {
    await d.um('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [uid]);
    const x = await d.um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [uid]);
    if (x) { if (R.restante(x)) { c.aviso('Termine este antes de começar outro.'); return url('simulados-fazer', { id: x.id }); } await R.finalizar(x, d); }
    if (!pago(c.u) && (t !== 'rapido' || await d.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE()', [uid]))) { c.aviso(t === 'rapido' ? 'Você já usou o simulado grátis de hoje. Amanhã tem outro, ou assine para treinar sem limite.' : 'Esse simulado faz parte da assinatura.', 'erro'); return url('assinatura'); }
    // primeiro as que o aluno ainda não viu, ou viu há mais tempo
    const qs = await d.todos(`SELECT q.id FROM questoes q LEFT JOIN (SELECT i.questao_id, MAX(s.id) visto FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? GROUP BY i.questao_id) v ON v.questao_id = q.id WHERE q.ativa = 1${a ? ' AND q.area = ?' : ''} ORDER BY COALESCE(v.visto, 0), RAND() LIMIT ${TIPOS[t][1]}`, a ? [uid, a] : [uid]);
    if (!qs.length) { c.aviso('Ainda não há questões dessa matéria.', 'erro'); return url('simulados'); }
    for (let i = qs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [qs[i], qs[j]] = [qs[j], qs[i]]; }
    const id = (await d.q('INSERT INTO simulados (usuario_id, tipo, area, total, limite, inicio) VALUES (?, ?, ?, ?, ?, NOW())', [uid, t, a, qs.length, qs.length * (t === 'completo' ? 180 : 120)])).insertId;
    await d.q('INSERT INTO itens (simulado_id, ordem, questao_id) VALUES ' + qs.map(() => '(?, ?, ?)').join(', '), qs.flatMap((x, i) => [id, i + 1, x.id]));
    return url('simulados-fazer', { id });
  }));
};
const noPrazo = s => Date.now() <= ts(s.inicio) + s.limite * 1000 + 10000;
T['simulados-responder'] = async c => { // salva cada resposta na hora
  const s = await meu(c, 'simulados'); if (!s) return;
  if (!c.POST || s.fim || !noPrazo(s) || !/^[0-4]$/.test(c.b.r || '') || !/^\d{1,3}$/.test(c.b.o || '')) return c.res.status(409).json({ ok: false });
  await db.q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ?', [Number(c.b.r), s.id, Number(c.b.o)]); c.res.json({ ok: true });
};
T['simulados-fazer'] = async c => {
  const s = await meu(c, 'simulados'); if (!s) return; const id = c.id, rs = R.restante(s);
  if (s.fim) return c.ir(url('simulados-resultado', { id }));
  if (c.POST || !rs) {
    if (c.POST && noPrazo(s)) for (const [k, v] of Object.entries(c.b)) { const m = k.match(/^r\[(\d{1,3})\]$/); if (m && /^[0-4]$/.test(v)) await db.q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ?', [Number(v), id, Number(m[1])]); }
    await R.finalizar(s); return c.ir(url('simulados-resultado', { id }));
  }
  const it = await db.todos('SELECT i.ordem, i.resposta, q.area, q.enunciado, q.alternativas FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [id]);
  c.pagina(TIPOS[s.tipo][0], `<div class="relogio"><span>Tempo <b id="tempo" data-resta="${rs}">${Math.ceil(rs / 60)} min</b></span><span><b id="feitas">0</b> de ${s.total} respondidas</span></div><form method="post" id="prova" data-salvar="${url('simulados-responder', { id })}">${c.campo}${it.map(x => `<fieldset class="bloco questao"><legend>Questão ${x.ordem} <span>${e(x.area)}</span></legend><p>${nl(x.enunciado)}</p>${JSON.parse(x.alternativas).map((a, k) => `<label><input type="radio" name="r[${x.ordem}]" value="${k}"${x.resposta === k ? ' checked' : ''}><b>${LETRA[k]}</b><span>${e(a)}</span></label>`).join('')}</fieldset>`).join('')}<p id="falta" class="mini" role="status"></p><button class="btn">Finalizar e corrigir</button></form>`);
};
T['simulados-resultado'] = async c => {
  const s = await meu(c, 'simulados'); if (!s) return; if (!s.fim) return c.ir(url('simulados-fazer', { id: c.id }));
  const it = await db.todos('SELECT i.ordem, i.resposta, q.* FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [c.id]), por = {};
  for (const x of it) { const a = por[x.area] ??= { area: x.area, total: 0, certas: 0 }; a.total++; if (x.resposta === x.correta) a.certas++; }
  c.pagina('Resultado', `<section class="bloco placar"><b>${s.acertos} de ${s.total}</b><span>${pct(s.acertos, s.total)}% de acertos em ${Math.max(1, Math.round((ts(s.fim) - ts(s.inicio)) / 60000))} min</span>${barras(Object.values(por))}<p class="mini">O ENEM calcula a nota pela Teoria de Resposta ao Item, então o percentual não equivale à nota da prova.</p><a class="btn" href="${url('simulados')}">Fazer outro</a></section>` + it.map(x => { const ok = x.resposta === x.correta; return `<article class="bloco questao"><h2>Questão ${x.ordem} <span class="selo ${ok ? 'certo' : 'errado'}">${ok ? 'Acertou' : x.resposta === null ? 'Em branco' : 'Errou'}</span></h2><p>${nl(x.enunciado)}</p><ol class="gabarito">${JSON.parse(x.alternativas).map((a, k) => `<li class="${k === x.correta ? 'certo' : k === x.resposta ? 'errado' : ''}"><b>${LETRA[k]}</b><span>${e(a)}${k === x.correta ? ' <em>(correta)</em>' : k === x.resposta ? ' <em>(sua resposta)</em>' : ''}</span></li>`).join('')}</ol><p class="porque"><b>Por quê?</b> ${e(x.explicacao)}</p></article>`; }).join(''));
};

T.redacao = async c => {
  const l = await R.correcoesLivres(c.u), t = l.plano + l.avulsas, rs = await db.todos('SELECT * FROM redacoes WHERE usuario_id = ? ORDER BY id DESC', [c.u.id]);
  c.pagina('Redação', `<section class="bloco"><h2>Escrever uma redação</h2><p>${t ? `Você tem ${t} ${t === 1 ? 'correção disponível' : 'correções disponíveis'}.` : 'Escreva e salve rascunhos à vontade. Para receber correção, assine um plano com redação.'}</p><form method="post" action="${url('redacao-nova')}">${c.campo}<label>Tema<select name="tema">${TEMAS.map((x, i) => `<option value="${i}">${e(x)}</option>`).join('')}<option value="livre">Outro tema</option></select></label><label>Se escolheu outro tema, escreva aqui<input name="livre" maxlength="240"></label><button class="btn">Começar</button></form></section><section class="bloco"><h2>Minhas redações</h2>${rs.length ? lista(rs.map(r => `<li><div><b>${e(r.tema)}</b><span>${dataBr(r.criado)}</span></div><span>${{ rascunho: 'Rascunho', enviada: 'Em correção', corrigida: 'Nota ' + nota(r) }[r.status]}</span><a href="${url('redacao-ver', { id: r.id })}">Abrir</a></li>`)) : '<p>Nenhuma redação ainda.</p>'}</section>`);
};
T['redacao-nova'] = async c => {
  if (!c.POST) return c.ir(url('redacao')); const k = c.post('tema'), t = k === 'livre' ? c.post('livre', 240) : TEMAS[k];
  if (!t || typeof t !== 'string') { c.aviso('Escreva o tema.', 'erro'); return c.ir(url('redacao')); }
  if (await db.valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND status = 'rascunho'", [c.u.id]) >= 30) { c.aviso('Você tem 30 rascunhos. Apague algum antes de criar outro.', 'erro'); return c.ir(url('redacao')); }
  c.ir(url('redacao-ver', { id: (await db.q("INSERT INTO redacoes (usuario_id, tema, texto, criado) VALUES (?, ?, '', NOW())", [c.u.id, t])).insertId }));
};
T['redacao-ver'] = async c => {
  const r = await meu(c, 'redacoes'); if (!r) return; const id = c.id, aqui = url('redacao-ver', { id });
  if (c.POST && r.status === 'rascunho') {
    const ac = c.post('acao'), tx = [...c.senha('texto').replace(/\r\n/g, '\n')].slice(0, 8000).join('');
    if (ac === 'apagar') { await db.q('DELETE FROM redacoes WHERE id = ?', [id]); c.aviso('Rascunho apagado.'); return c.ir(url('redacao')); }
    await db.q("UPDATE redacoes SET texto = ? WHERE id = ? AND status = 'rascunho'", [tx, id]); if (tx.length > 200) await R.marcarDia(c.u.id);
    if (ac !== 'enviar') { c.aviso('Rascunho salvo.'); return c.ir(aqui); }
    if ((tx.match(/\S+/g) || []).length < 100) { c.aviso('Rascunho salvo. Para enviar, escreva pelo menos 100 palavras.', 'erro'); return c.ir(aqui); }
    const ok = await db.tx(async d => {
      const l = await R.correcoesLivres(await d.um('SELECT * FROM usuarios WHERE id = ? FOR UPDATE', [c.u.id]), d), or = l.plano ? 'plano' : l.avulsas > 0 ? 'avulsa' : '';
      if (!or || await d.valor('SELECT status FROM redacoes WHERE id = ?', [id]) !== 'rascunho') return false;
      if (or === 'avulsa') await d.q('UPDATE usuarios SET creditos = creditos - 1 WHERE id = ?', [c.u.id]);
      await d.q("UPDATE redacoes SET status = 'enviada', origem = ?, enviada = NOW() WHERE id = ?", [or, id]); return true;
    });
    c.aviso(...(ok ? ['Redação enviada para correção.'] : ['Rascunho salvo. Você não tem correção disponível agora.', 'erro'])); return c.ir(ok ? aqui : url('assinatura'));
  }
  let h = `<p class="tema"><b>Tema:</b> ${e(r.tema)}</p>`;
  if (r.status === 'rascunho') h += `<form class="bloco" method="post">${c.campo}<label>Seu texto<textarea name="texto" id="texto" rows="20" maxlength="8000">${e(r.texto)}</textarea></label><p class="mini" id="palavras" role="status"></p><div class="acoes"><button class="btn" name="acao" value="salvar">Salvar rascunho</button><button class="btn vazio" name="acao" value="enviar">Enviar para correção</button></div><details><summary>Apagar rascunho</summary><p>Não dá para desfazer.</p><button class="btn perigo" name="acao" value="apagar">Apagar</button></details></form>`;
  else {
    if (r.status === 'enviada') h += `<p class="aviso ok">Enviada em ${dataBr(r.enviada, true)}. A devolutiva aparece aqui.</p>`;
    else h += `<section class="bloco placar"><b>${nota(r)}</b><span>de 1000 pontos (estimativa)</span><div class="barras">${COMPS.map((n, i) => { const v = r['c' + (i + 1)]; return `<div><span>${i + 1}. ${n}</span><span>${v} de 200</span><progress max="200" value="${v}"></progress></div>`; }).join('')}</div></section><section class="bloco"><h2>Comentário</h2><p>${nl(r.comentario)}</p>${r.audio ? `<h2>Áudio</h2><audio controls preload="none" src="${url('redacao-audio', { id })}"></audio>` : ''}</section>`;
    h += `<section class="bloco"><h2>Seu texto</h2><p class="texto">${nl(r.texto)}</p></section>`;
  }
  c.pagina(r.status === 'corrigida' ? 'Devolutiva' : 'Redação', h);
};
T['redacao-audio'] = async c => {
  const r = c.u.admin ? await db.um('SELECT * FROM redacoes WHERE id = ?', [c.id]) : await db.um('SELECT * FROM redacoes WHERE id = ? AND usuario_id = ?', [c.id, c.u.id]);
  const d = r?.audio ? Buffer.concat((await db.todos('SELECT dados FROM audios WHERE redacao_id = ? ORDER BY parte', [c.id])).map(x => x.dados)) : null;
  if (!d?.length) return c.res.status(404).end();
  let a = 0, b = d.length - 1, st = 200; const m = /^bytes=(\d*)-(\d*)$/.exec(c.req.get('range') || '');
  if (m && (m[1] || m[2])) { if (!m[1]) a = Math.max(0, d.length - Number(m[2])); else { a = Number(m[1]); if (m[2]) b = Math.min(b, Number(m[2])); } if (a > b) return c.res.status(416).set('Content-Range', `bytes */${d.length}`).end(); st = 206; c.res.set('Content-Range', `bytes ${a}-${b}/${d.length}`); }
  c.res.status(st).set({ 'Content-Type': r.audio, 'Accept-Ranges': 'bytes' }).end(d.subarray(a, b + 1));
};

T.aulas = async c => {
  const as = await db.todos('SELECT * FROM aulas WHERE inicio + INTERVAL duracao MINUTE > NOW() ORDER BY inicio LIMIT 30'), ok = await R.temAulas(c.u), MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  c.pagina('Aulas ao vivo', (ok ? '' : trava('As aulas ao vivo no Google Meet fazem parte dos planos Trilha Humanas e Mentoria Completa.')) + (as.length ? '' : '<div class="bloco"><p>Nenhuma aula marcada no momento. As próximas aparecem aqui.</p></div>') + as.map(a => `<article class="bloco aula"><div class="dia"><b>${a.inicio.slice(8, 10)}</b><span>${MES[a.inicio.slice(5, 7) - 1]}</span></div><div><h2>${e(a.titulo)}</h2><p>${a.inicio.slice(11, 16)}, ${a.duracao} minutos</p><p>${e(a.descricao)}</p></div>${!ok ? '' : ts(a.inicio) - 9e5 <= Date.now() ? `<form method="post" action="${url('aulas-entrar', { id: a.id })}">${c.campo}<button class="btn">Entrar no Meet</button></form>` : '<p class="mini">A sala abre 15 minutos antes.</p>'}</article>`).join(''));
};
T['aulas-entrar'] = async c => {
  const a = await db.um('SELECT * FROM aulas WHERE id = ? AND inicio - INTERVAL 15 MINUTE <= NOW() AND inicio + INTERVAL duracao MINUTE > NOW()', [c.id]);
  if (!c.POST || !a || !await R.temAulas(c.u)) { c.aviso('Esta sala não está aberta para você agora.', 'erro'); return c.ir(url('aulas')); }
  await db.q('INSERT IGNORE INTO presencas VALUES (?, ?)', [a.id, c.u.id]); await R.marcarDia(c.u.id); c.ir(a.link);
};

T.evolucao = async c => {
  const uid = c.u.id, s = (await db.todos('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL ORDER BY id DESC LIMIT 12', [uid])).reverse(), d = await R.desempenho(uid), rd = await db.todos("SELECT * FROM redacoes WHERE usuario_id = ? AND status = 'corrigida' ORDER BY corrigida", [uid]);
  let g = '<p>Faça pelo menos dois simulados para ver sua linha de evolução.</p>';
  if (s.length > 1) { const pt = s.map((x, i) => [(46 + i * 540 / (s.length - 1)).toFixed(1), (170 - x.acertos / x.total * 150).toFixed(1), pct(x.acertos, x.total)]), z = pt.at(-1); g = `<svg class="grafico" viewBox="0 0 640 200" role="img" aria-label="Percentual de acertos: ${pt.map(x => x[2] + '%').join(', ')}">${[0, 50, 100].map(v => `<line x1="46" x2="600" y1="${170 - v * 1.5}" y2="${170 - v * 1.5}"/><text x="38" y="${174 - v * 1.5}" text-anchor="end">${v}%</text>`).join('')}<polyline points="${pt.map(x => x[0] + ',' + x[1]).join(' ')}"/>${pt.map(x => `<circle cx="${x[0]}" cy="${x[1]}" r="5"><title>${x[2]}%</title></circle>`).join('')}<text class="fim" x="${Number(z[0]) + 10}" y="${Number(z[1]) + 5}">${z[2]}%</text></svg>`; }
  const pior = [...d].sort((a, b) => a.certas / a.total - b.certas / b.total)[0];
  c.pagina('Evolução', `<section class="bloco"><h2>Acertos nos últimos simulados</h2>${g}</section>` + (!pago(c.u) ? trava('Veja seu desempenho em cada matéria e saiba onde estudar primeiro.') : d.length ? `<section class="bloco"><h2>Por matéria</h2>${barras(d)}${d.length > 1 ? `<p>Comece por <b>${e(pior.area)}</b>, sua menor taxa de acertos.</p>` : ''}</section>` : '') + (rd.length ? `<section class="bloco"><h2>Redações corrigidas</h2>${lista(rd.map(r => `<li><div><b>${e(r.tema)}</b><span>${dataBr(r.corrigida)}</span></div><span>${nota(r)}</span><a href="${url('redacao-ver', { id: r.id })}">Abrir</a></li>`))}</section>` : ''));
};

T.assinatura = async c => {
  const uid = c.u.id;
  if (c.q.volta) {
    const a = await db.um('SELECT * FROM assinaturas WHERE usuario_id = ? AND mp_id IS NOT NULL ORDER BY id DESC LIMIT 1', [uid]); if (a?.status === 'pending') await M.reconciliar(a);
    const st = a && await db.valor('SELECT status FROM assinaturas WHERE id = ?', [a.id]); c.aviso(st === 'authorized' ? 'Assinatura ativa. Bons estudos!' : 'O Mercado Pago ainda está processando. Assim que confirmar, seu plano é liberado aqui.'); return c.ir(url('assinatura'));
  }
  const at = await M.assinaturaAtiva(uid), pk = planoDe(c.u), pl = await planos(), ab = await R.vendaAberta();
  c.pagina('Assinatura', `<section class="bloco"><h2>Seu plano: ${pk === 'gratis' ? 'Grátis' : e(pl[pk].nome)}</h2><p>${at ? `${real(at.valor)} por mês, com renovação automática no Mercado Pago.</p><details><summary>Cancelar assinatura</summary><p>A renovação para na hora e você usa o plano até ${dataBr(at.pago_ate)}. Contratou há menos de 7 dias? Cancele e peça o reembolso pelo WhatsApp (53) 99942-8130.</p><form method="post" action="${url('assinatura-cancelar')}">${c.campo}<button class="btn perigo">Confirmar cancelamento</button></form></details>` : pk !== 'gratis' ? `Acesso até ${dataBr(c.u.plano_ate)}, sem renovação automática.</p>` : 'Um simulado rápido por dia e rascunhos de redação.</p>'}</section><div class="planos">${Object.entries(pl).filter(([, x]) => x.valor > 0).map(([k, x]) => `<article class="bloco plano${k === 'completa' ? ' foco' : ''}"><h2>${e(x.nome)}</h2><p class="preco"><b>${real(x.valor)}</b> por mês</p><ul>${x.itens.map(i => `<li>${e(i)}</li>`).join('')}</ul>${at?.plano === k ? '<p class="selo certo">Seu plano</p>' : ab ? `<form method="post" action="${url('assinatura-assinar')}">${c.campo}<input type="hidden" name="plano" value="${k}"><button class="btn">${at ? 'Trocar para este' : 'Assinar'}</button></form>` : `<a class="btn vazio" href="https://wa.me/5553999428130?text=${encodeURIComponent(`Olá! Quero assinar o plano ${x.nome} da Opkey.`)}">Assinar pelo WhatsApp</a>`}</article>`).join('')}</div><p class="mini">Sem fidelidade e sem multa. ${at ? 'Na troca, a assinatura nova é cobrada na hora e a anterior é encerrada. ' : ''}Você tem 7 dias para desistir e receber o valor de volta. <a href="${url('termos')}">Termos de uso</a></p>`);
};
T['assinatura-assinar'] = async c => {
  const k = c.post('plano'), pl = await planos(), volta = url('assinatura'); if (!c.POST || !await R.vendaAberta() || !Object.hasOwn(pl, k) || !(pl[k].valor > 0)) return c.ir(volta);
  if ((await M.assinaturaAtiva(c.u.id))?.plano === k) { c.aviso('Você já assina este plano.'); return c.ir(volta); }
  if (await bloqueado('ass:' + c.u.id, 6, 60)) { c.aviso('Muitas tentativas. Aguarde um pouco.', 'erro'); return c.ir(volta); } await tentativa('ass:' + c.u.id);
  const l = await M.criarAssinatura(c.u, k); if (!l) c.aviso('Não consegui abrir o Mercado Pago agora. Tente de novo em alguns minutos.', 'erro'); c.ir(l || volta);
};
T['assinatura-cancelar'] = async c => { const a = c.POST && await M.assinaturaAtiva(c.u.id); if (a) c.aviso(...(await M.cancelarAssinatura(a) ? ['Assinatura cancelada. Seu acesso continua até o fim do período pago.'] : ['O Mercado Pago não confirmou o cancelamento. Tente de novo ou cancele direto na sua conta do Mercado Pago.', 'erro'])); c.ir(url('assinatura')); };

T.conta = async c => {
  const u = c.u, uid = u.id;
  if (c.POST) {
    const ac = c.post('acao'), volta = () => c.ir(url('conta'));
    if (ac === 'dados') { const m = Math.min(7, Math.max(1, Number.parseInt(c.post('meta'), 10) || 3)), n = c.post('nome', 80); if (n.length < 2) c.aviso('Escreva seu nome.', 'erro'); else { await db.q('UPDATE usuarios SET nome = ?, meta = ? WHERE id = ?', [n, m, uid]); c.aviso('Dados salvos.'); } return volta(); }
    if (!['senha', 'excluir'].includes(ac)) return volta();
    if (await bloqueado('conta:' + uid, 8, 15)) { c.aviso('Muitas tentativas. Aguarde 15 minutos.', 'erro'); return volta(); }
    if (!await confere(c.senha('atual').slice(0, 300), u.senha)) { await tentativa('conta:' + uid); c.aviso('Senha atual incorreta.', 'erro'); return volta(); }
    if (ac === 'senha') { const n = c.senha('nova'); if (!senhaOk(n)) c.aviso('A senha precisa ter 8 caracteres ou mais.', 'erro'); else { await db.q('UPDATE usuarios SET senha = ? WHERE id = ?', [await hashSenha(n), uid]); await c.entrar(u, true); c.aviso('Senha trocada. Os outros aparelhos foram desconectados.'); } return volta(); }
    if (u.admin) { c.aviso('A conta da equipe não pode ser excluída por aqui.', 'erro'); return volta(); }
    for (const a of await db.todos("SELECT * FROM assinaturas WHERE usuario_id = ? AND mp_id IS NOT NULL AND status IN ('authorized', 'pending', 'paused')", [uid])) if (!await M.cancelarAssinatura(a) && a.status !== 'pending') { c.aviso('Não consegui cancelar sua assinatura no Mercado Pago, então a conta não foi excluída. Tente de novo em alguns minutos.', 'erro'); return volta(); }
    await db.q('DELETE FROM usuarios WHERE id = ?', [uid]); await c.sair(); c.aviso('Conta excluída.'); return c.ir(url('entrar'));
  }
  c.pagina('Minha conta', `<div class="grade2"><form class="bloco" method="post">${c.campo}<h2>Dados e meta</h2><p>${e(u.email)}</p><label>Nome<input name="nome" value="${e(u.nome)}" maxlength="80" required></label><label>Meta de estudo por semana<select name="meta">${[1, 2, 3, 4, 5, 6, 7].map(i => `<option value="${i}"${i === u.meta ? ' selected' : ''}>${i} ${i > 1 ? 'dias' : 'dia'}</option>`).join('')}</select></label><button class="btn" name="acao" value="dados">Salvar</button></form><form class="bloco" method="post">${c.campo}<h2>Trocar senha</h2><label>Senha atual<input type="password" name="atual" required autocomplete="current-password"></label><label>Nova senha<input type="password" name="nova" minlength="8" maxlength="72" required autocomplete="new-password"></label><button class="btn" name="acao" value="senha">Trocar</button></form></div><section class="bloco"><h2>Seus dados</h2><p>Baixe uma cópia de tudo que guardamos sobre você.</p><a class="btn vazio" href="${url('conta-dados')}">Baixar meus dados</a><details><summary>Excluir minha conta</summary><p>Apaga simulados, redações e histórico, e cancela a assinatura. Não dá para desfazer.</p><form method="post">${c.campo}<label>Senha atual<input type="password" name="atual" required autocomplete="current-password"></label><button class="btn perigo" name="acao" value="excluir">Excluir de vez</button></form></details></section><p class="mini"><a href="${url('termos')}">Termos</a> e <a href="${url('privacidade')}">privacidade</a></p>`);
};
T['conta-dados'] = async c => {
  const { senha, admin, ...conta } = c.u, d = { conta };
  for (const t of ['simulados', 'redacoes', 'assinaturas', 'pagamentos', 'atividade', 'presencas']) d[t] = await db.todos(`SELECT * FROM ${t} WHERE usuario_id = ?`, [c.u.id]);
  d.respostas = await db.todos('SELECT i.* FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ?', [c.u.id]);
  c.res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="meus-dados-opkey.json"' }).send(JSON.stringify(d, null, 2));
};
module.exports = T;

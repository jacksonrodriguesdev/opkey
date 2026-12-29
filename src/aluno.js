const db = require('./banco');
const { e, nl, url, real, ts, sql, dataBr, senhaOk, bloqueado, tentativa } = require('./util');
const { hashSenha, confere } = require('./senha');
const R = require('./regras');
const M = require('./mp');
const V = require('./ui');
const { equipe, notificar, CATEGORIAS } = require('./notificar');
const arquivos = require('./arquivos');
const { FIXAS } = require('./email');
const S = require('./estudo');
const { ic } = V;
const { TIPOS, GRUPOS, AREAS, TEMAS, COMPS, planos, planoDe, pago, pct, barras } = R;
const T = {}, LETRA = 'ABCDE';
const trava = t => `<div class="bloco trava">${ic('cadeado')}<p>${t}</p>${V.btn('Ver planos', url('assinatura'))}</div>`;
const meu = async (c, t) => { const r = await db.um(`SELECT * FROM ${t} WHERE id = ? AND usuario_id = ?`, [c.id, c.u.id]); if (!r) c.simples('Não encontrado', 'Este item não existe ou não é seu.', 404); return r; };
const nota = r => r.c1 + r.c2 + r.c3 + r.c4 + r.c5;
const rapido = (c, t, k = '') => V.form(c, url('simulados-iniciar'), `<input type="hidden" name="tipo" value="rapido"><button class="btn ${k}">${t}</button>`);

// Decide o que faz mais sentido agora. É a mesma regra na visão geral, na trilha e no tutor.
async function proximo(u) {
  let ab = await db.um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [u.id]); if (ab && !R.restante(ab)) { await R.finalizar(ab); ab = null; }
  if (ab) return { rot: 'Em andamento', t: 'Você tem um simulado aberto', x: 'O relógio continua correndo.', href: url('simulados-fazer', { id: ab.id }), b: 'Continuar prova' };
  const n = await db.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL', [u.id]);
  if (!n) return { rot: 'Comece por aqui', t: 'Descubra seu ponto de partida', x: 'São 10 questões em 20 minutos. O resultado mostra por onde começar e monta sua trilha.', iniciar: 1, b: 'Fazer simulado' };
  const rv = await S.pendentes(u.id); if (rv >= 3) return { rot: 'Antes de avançar', t: `${rv} questões para rever hoje`, x: 'São as que você errou. Rever agora leva poucos minutos e fixa o conteúdo.', href: url('revisao'), b: 'Revisar agora' };
  const cs = (await R.meusCursos(u.id)).filter(k => k.proxima && R.verCurso(u, k, k.proxima)).sort((a, b) => b.ultima.localeCompare(a.ultima))[0];
  if (cs) return { rot: cs.feitas ? 'Continue de onde parou' : 'Próximo passo', t: cs.proxima.titulo, x: `${cs.titulo}. Leva cerca de ${cs.proxima.minutos} minutos.`, href: url('licao', { id: cs.proxima.id }), b: cs.feitas ? 'Continuar aula' : 'Abrir aula', pct: cs.pct, area: cs.area };
  return { rot: 'Para manter o ritmo', t: 'Treine 10 questões agora', x: 'Correção na hora e explicação de cada resposta.', iniciar: 1, b: 'Começar' };
}
const TELA = { tempo: 'Tempo de estudo', hoje: 'Tarefas de hoje', cursos: 'Seus cursos', fracos: 'O que precisa melhorar', calendario: 'Calendário', proximas: 'Próximas entregas e aulas', meta: 'Meta da semana', conquistas: 'Conquistas', ajuda: 'Ajuda' };
// aulas, tarefas e entregas de um mês, para o calendário
async function marcas(u, mes) {
  const m = {}, a = (d, k, t) => { m[d] = m[d] ? [m[d][0] === 'aula' ? 'aula' : k, m[d][1] + '; ' + t] : [k, t]; }, i = mes + '-01';
  for (const x of await db.todos('SELECT titulo, dia, tipo FROM tarefas WHERE usuario_id = ? AND feita IS NULL AND dia BETWEEN ? AND LAST_DAY(?) ORDER BY dia', [u.id, i, i])) a(x.dia, x.tipo === 'revisao' ? 'rev' : 'tarefa', x.titulo);
  for (const x of await db.todos('SELECT titulo, DATE(inicio) dia FROM aulas WHERE inicio >= ? AND inicio < CAST(? AS DATE) + INTERVAL 1 MONTH', [i, i])) a(x.dia, 'aula', x.titulo);
  for (const x of await entregasAbertas(u)) if (x.prazo && x.prazo.startsWith(mes)) a(x.prazo, 'prazo', 'Entregar: ' + x.titulo);
  return m;
}
const entregasAbertas = u => db.todos("SELECT a.id, a.titulo, a.area, a.prazo FROM atividades a LEFT JOIN entregas e ON e.atividade_id = a.id AND e.usuario_id = ? WHERE a.publicada = 1 AND (a.prazo IS NULL OR a.prazo >= CURDATE()) AND (e.id IS NULL OR e.status = 'refazer') AND (a.acesso = 'gratis' OR ?) ORDER BY a.prazo IS NULL, a.prazo LIMIT 10", [u.id, pago(u) ? 1 : 0]);
const listaFracos = l => `<div class="barras">${l.map(x => `<div class="${V.area(x.area)}"><span>${e(x.assunto)} <small>${e(x.area)}</small></span><span>${x.pct}%</span>${V.chave(x.pct, x.assunto)}</div>`).join('')}</div>`;
T.painel = async c => {
  const u = c.u, seq = await R.sequencia(u.id), ds = await R.diasSemana(u.id), px = await proximo(u), hj = R.dia(0), of = (u.oculta || '').split(','), ve = (k, h) => of.includes(k) ? '' : h;
  const m = await S.mes(u.id), td = await S.tempoDias(u.id, 7), rv = await S.pendentes(u.id), as = await db.todos('SELECT * FROM aulas WHERE inicio + INTERVAL duracao MINUTE > NOW() ORDER BY inicio LIMIT 2'), at = await M.assinaturaAtiva(u.id), en = await entregasAbertas(u);
  const tf = await db.todos('SELECT * FROM tarefas WHERE usuario_id = ? AND (dia = ? OR (dia < ? AND feita IS NULL AND dia > ? - INTERVAL 4 DAY)) ORDER BY feita IS NOT NULL, dia, id LIMIT 6', [u.id, hj, hj, hj]);
  const cs = (await R.meusCursos(u.id)).filter(k => k.feitas || k.ultima).sort((a, b) => b.ultima.localeCompare(a.ultima)).slice(0, 3), fr = await S.fracos(u.id, 4), sem = td.reduce((a, x) => a + x[1], 0);
  if (at && at.pago_ate && ts(at.pago_ate) < Date.now() && !await bloqueado('rec:' + at.id, 1, 60)) { await tentativa('rec:' + at.id); await M.reconciliar(at); }
  c.pagina('Olá, ' + u.nome.split(' ')[0], `<section class="destaque"><div><p class="rot">${px.rot}</p><h2>${e(px.t)}</h2><p>${e(px.x)}</p>${px.iniciar ? rapido(c, px.b, 'sol') : V.btn(px.b, px.href, { c: 'sol', i: 'play' })}</div></section>
<div class="g4">${V.num(seq, seq === 1 ? 'dia seguido' : 'dias seguidos', { i: 'fogo' })}${V.num(S.horas(sem), 'de estudo em 7 dias', { i: 'relogio' })}${V.num(m.pct === null ? '-' : m.pct + '%', 'de acertos em 30 dias', { i: 'desempenho', href: url('desempenho') })}${V.num(rv, rv === 1 ? 'questão para rever' : 'questões para rever', { i: 'alvo', href: url('revisao'), c: rv ? 'alerta' : '' })}</div>
<div class="gp"><div>${ve('hoje', V.bloco('Hoje', tf.length ? V.lista(tf.map(x => tarefa(c, x))) : V.vazio('agenda', 'Nada marcado para hoje', 'Monte sua semana na trilha e as tarefas aparecem aqui.', V.btn('Montar minha semana', url('trilha'), { c: 'vazio-b' })), { i: 'agenda', a: `<a href="${url('agenda')}">Ver agenda</a>` }))}
${ve('cursos', cs.length ? V.bloco('Seus cursos', V.lista(cs.map(k => V.linha({ i: 'cursos', ac: V.area(k.area), t: k.titulo, href: url('curso', { id: k.id }), s: `${k.feitas} de ${k.total} aulas</span><span class="${V.area(k.area)} fina">${V.chave(k.pct, 'Andamento')}`, d: V.btn(k.proxima ? 'Continuar' : 'Rever', k.proxima ? url('licao', { id: k.proxima.id }) : url('curso', { id: k.id }), { c: 'vazio-b p' }) }))), { i: 'cursos', a: `<a href="${url('cursos')}">Todos os cursos</a>` }) : '')}
${ve('tempo', V.bloco('Tempo de estudo', sem ? V.colunas(td.map(([d, s]) => [R.semanaDia(d).slice(0, 3), Math.round(s / 60)]), 'Minutos de estudo nos últimos 7 dias', v => v < 60 ? v + 'm' : (v / 60).toFixed(1).replace('.', ',') + 'h') : '<p class="mini">O tempo que você passa em aulas, simulados e revisões aparece aqui.</p>', { i: 'relogio' }))}
${ve('fracos', fr.length ? V.bloco('O que precisa melhorar', pago(u) ? listaFracos(fr) : `${listaFracos(fr.slice(0, 1))}<p class="mini"><a href="${url('assinatura')}">Assine para ver todos os seus pontos fracos</a></p>`, { i: 'alvo', a: `<a href="${url('desempenho')}">Detalhes</a>` }) : '')}</div>
<div>${ve('calendario', V.bloco('', V.calendario(await marcas(u, hj.slice(0, 7)), { href: d => url('agenda', { mes: d.slice(0, 7) }) + '#d' + d, nav: m => url('agenda', { mes: m }) })))}
${ve('proximas', V.bloco('A seguir', V.lista([...as.map(a => V.linha({ i: 'video', ac: V.area(a.area), t: a.titulo, href: url('agenda'), s: dataBr(a.inicio, true) })), ...en.slice(0, 3).map(a => V.linha({ i: 'nota', ac: V.area(a.area), t: a.titulo, href: url('atividade', { id: a.id }), s: a.prazo ? `Entregar até ${dataBr(a.prazo)}` : 'Sem prazo' }))], '<p class="mini">Nenhuma aula ou entrega marcada. Você recebe um aviso quando houver.</p>')))}
${ve('meta', V.bloco('Meta da semana', `<p><b>${ds.length} de ${u.meta}</b> dias de estudo${ds.length >= u.meta ? '. Meta cumprida!' : ''}</p>${V.chave(ds.length / u.meta * 100, 'Meta da semana', 14)}<ul class="semana">${R.semana().map((x, i) => { const f = ds.includes(x); return `<li class="${f ? 'feito' : ''} ${x === hj ? 'hoje' : ''}"><span aria-hidden="true">${'STQQSSD'[i]}</span><span class="so-leitor">${dataBr(x)}${f ? ': estudou' : ': sem estudo'}</span></li>`; }).join('')}</ul><p class="mini"><a href="${url('conta')}">Mudar minha meta</a></p>`, { i: 'alvo' }))}
${ve('ajuda', V.bloco('Precisa de ajuda?', `<p class="mini">Tire dúvidas de conteúdo com o tutor. Para conta, pagamento ou aulas, fale com a gente.</p><div class="acoes">${V.btn('Tutor', url('tutor'), { c: 'vazio-b p', i: 'tutor' })}${V.btn('Suporte', url('suporte'), { c: 'vazio-b p', i: 'suporte' })}</div>`))}</div></div>
${ve('conquistas', V.bloco('Conquistas', `<ul class="conquistas">${(await R.conquistas(u.id)).map(([n, x, ok]) => `<li class="${ok ? 'ok' : ''}">${ic(ok ? 'trofeu' : 'cadeado')}<b>${n}</b><span>${x}</span></li>`).join('')}</ul>`))}
<details class="bloco arruma"><summary>${ic('ajustes')}Personalizar esta tela</summary>${V.form(c, url('conta'), `<p class="mini">Escolha o que aparece aqui.</p><div class="campos tres">${Object.entries(TELA).map(([k, t]) => `<label class="marcar"><input type="checkbox" name="v_${k}" value="1"${of.includes(k) ? '' : ' checked'}> ${t}</label>`).join('')}</div><button class="btn vazio-b" name="acao" value="tela">Salvar tela</button>`)}</details>`);
};
const ICT = { curso: 'cursos', simulado: 'simulados', redacao: 'redacao', revisao: 'alvo', pessoal: 'nota' };
const tarefa = (c, x) => V.linha({ c: x.feita ? 'feita' : '', i: ICT[x.tipo] || 'nota', t: x.titulo, href: x.link && !x.feita ? e(x.link) : '', s: x.dia < R.dia(0) && !x.feita ? 'Ficou de ' + R.semanaDia(x.dia).toLowerCase() : '', d: x.link === '/app/revisao' ? (x.feita ? V.selo('verde', 'Feita') : x.dia <= R.dia(0) ? `<a href="${url('revisao')}">Revisar</a>` : '') : V.form(c, url('agenda'), `<input type="hidden" name="acao" value="${x.feita ? 'refazer' : 'feita'}"><input type="hidden" name="id" value="${x.id}"><button class="link">${x.feita ? 'Desfazer' : 'Concluir'}</button>`) });

// Trilha: monta a semana a partir da meta, dos cursos e da matéria com menos acertos
T.trilha = async c => {
  const u = c.u, hj = R.dia(0), d = await R.desempenho(u.id), fraca = [...d].sort((a, b) => a.certas / a.total - b.certas / b.total)[0];
  if (c.POST) {
    const obj = c.post('objetivo'), meta = Math.min(7, Math.max(1, Number.parseInt(c.post('meta'), 10) || u.meta)); if (['enem', 'tcc', 'ambos'].includes(obj)) await db.q('UPDATE usuarios SET objetivo = ?, meta = ? WHERE id = ?', [obj, meta, u.id]);
    const o = ['enem', 'tcc', 'ambos'].includes(obj) ? obj : u.objetivo || 'enem';
    const cs = (await R.meusCursos(u.id)).filter(k => o === 'ambos' || (k.area === 'TCC e pesquisa') === (o === 'tcc')), fila = cs.flatMap(k => k.licoes.filter(l => !l.concluida && R.verCurso(u, k, l)).map(l => ({ titulo: `Aula: ${l.titulo}`, tipo: 'curso', link: url('licao', { id: l.id }) })));
    const extra = o === 'tcc' ? [{ titulo: 'Escreva 30 minutos do seu trabalho', tipo: 'pessoal', link: '' }] : [{ titulo: fraca && pago(u) ? `Simulado de ${fraca.area}` : 'Simulado rápido de 10 questões', tipo: 'simulado', link: url('simulados') }, { titulo: 'Escreva uma redação ou avance no rascunho', tipo: 'redacao', link: url('redacao') }, { titulo: 'Entregue uma atividade ou treine seus pontos fracos', tipo: 'simulado', link: url('desempenho') }];
    const salto = 7 / meta, dias = Array.from({ length: meta }, (_, i) => R.dia(Math.floor(i * salto)));
    await db.tx(async t => { await t.q("DELETE FROM tarefas WHERE usuario_id = ? AND dia >= ? AND feita IS NULL AND tipo <> 'pessoal'", [u.id, hj]); for (const [i, x] of dias.entries()) for (const k of [fila.shift(), extra[i % extra.length]].filter(Boolean)) if (k.tipo !== 'pessoal' || !await t.valor('SELECT COUNT(*) FROM tarefas WHERE usuario_id = ? AND dia = ? AND titulo = ?', [u.id, x, k.titulo])) await t.q('INSERT INTO tarefas (usuario_id, titulo, dia, tipo, link) VALUES (?, ?, ?, ?, ?)', [u.id, k.titulo.slice(0, 160), x, k.tipo, k.link]); });
    await S.agendar(u.id); c.aviso('Sua semana está pronta.'); return c.ir(url('trilha'));
  }
  const tf = await db.todos('SELECT * FROM tarefas WHERE usuario_id = ? AND dia BETWEEN ? AND ? ORDER BY dia, id', [u.id, hj, R.dia(6)]), feitas = tf.filter(x => x.feita).length;
  c.pagina('Minha trilha', `<div class="gp"><div>${tf.length ? V.bloco('Próximos 7 dias', `${V.chave(pct(feitas, tf.length), 'Semana concluída')}<p class="mini">${feitas} de ${tf.length} tarefas feitas</p>${[...new Set(tf.map(x => x.dia))].map(x => `<div class="dia-g ${x === hj ? 'hj' : ''}"><div><b>${x.slice(8)}</b><span>${x === hj ? 'Hoje' : R.semanaDia(x)}</span></div>${V.lista(tf.filter(y => y.dia === x).map(y => tarefa(c, y)))}</div>`).join('')}`, { i: 'trilha' }) : V.bloco('', V.vazio('trilha', 'Sua semana começa aqui', 'Diga seu objetivo e quantos dias quer estudar. A trilha escolhe as aulas e os treinos para você.'))}</div>
<div>${V.bloco(tf.length ? 'Refazer minha semana' : 'Montar minha semana', V.form(c, url('trilha'), V.campo('Meu objetivo', `<select name="objetivo">${V.opcoes([['enem', 'ENEM e redação'], ['tcc', 'TCC e faculdade'], ['ambos', 'Os dois']], u.objetivo || 'enem')}</select>`) + V.campo('Dias de estudo por semana', `<select name="meta">${V.opcoes([1, 2, 3, 4, 5, 6, 7], u.meta)}</select>`) + `<button class="btn">${tf.length ? 'Refazer' : 'Montar'}</button>`), { i: 'alvo' })}${V.bloco('Como a trilha decide', `<ul class="pontos"><li>As aulas seguem a ordem dos cursos.</li><li>${fraca ? `O treino prioriza ${e(fraca.area)}, sua menor taxa de acertos.` : 'Depois do primeiro simulado, o treino prioriza a matéria em que você mais erra.'}</li><li>Ao terminar uma aula ou simulado, a tarefa do dia é marcada sozinha.</li><li>O que você errar vira revisão, já com data.</li></ul>`)}</div></div>`, { sub: 'Um plano de sete dias que se ajusta ao seu desempenho.' });
};
T.agenda = async c => {
  const u = c.u;
  if (c.POST) {
    const a = c.post('acao'), id = Number.parseInt(c.post('id'), 10) || 0;
    if (a === 'feita') { const r = await db.q('UPDATE tarefas SET feita = NOW() WHERE id = ? AND usuario_id = ? AND feita IS NULL', [id, u.id]); if (r.affectedRows) await R.marcarDia(u.id); }
    else if (a === 'refazer') await db.q('UPDATE tarefas SET feita = NULL WHERE id = ? AND usuario_id = ?', [id, u.id]);
    else if (a === 'apagar') await db.q('DELETE FROM tarefas WHERE id = ? AND usuario_id = ?', [id, u.id]);
    else if (a === 'nova') { const t = c.post('titulo', 160), d = c.post('dia'); if (!t || !/^20\d\d-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d))) c.aviso('Escreva a tarefa e escolha o dia.', 'erro'); else if (await db.valor('SELECT COUNT(*) FROM tarefas WHERE usuario_id = ? AND feita IS NULL', [u.id]) >= 200) c.aviso('Você já tem 200 tarefas abertas.', 'erro'); else { await db.q('INSERT INTO tarefas (usuario_id, titulo, dia) VALUES (?, ?, ?)', [u.id, t, d]); c.aviso('Tarefa marcada.'); } }
    const v = c.req.get('referer') || ''; return c.ir(/\/app\/(painel|trilha)$/.test(v) ? v.slice(v.indexOf('/app/')) : url('agenda'));
  }
  const hj = R.dia(0), mes = /^20\d\d-(0[1-9]|1[0-2])$/.test(c.q.mes || '') ? c.q.mes : hj.slice(0, 7), atual = mes === hj.slice(0, 7), ini = atual ? hj : mes + '-01';
  const ok = await R.temAulas(u), as = await db.todos(`SELECT * FROM aulas WHERE ${atual ? 'inicio + INTERVAL duracao MINUTE > NOW()' : 'inicio >= ? AND inicio < CAST(? AS DATE) + INTERVAL 1 MONTH'} ORDER BY inicio LIMIT 30`, atual ? [] : [ini, ini]), tf = await db.todos(`SELECT * FROM tarefas WHERE usuario_id = ? AND ${atual ? '(dia >= CURDATE() OR (feita IS NULL AND dia > CURDATE() - INTERVAL 14 DAY))' : 'dia >= ? AND dia < CAST(? AS DATE) + INTERVAL 1 MONTH'} ORDER BY dia, id LIMIT 200`, atual ? [u.id] : [u.id, ini, ini]), en = (await entregasAbertas(u)).filter(a => a.prazo && (atual || a.prazo.startsWith(mes)));
  const dias = [...new Set([...as.map(a => a.inicio.slice(0, 10)), ...tf.map(x => x.dia), ...en.map(x => x.prazo)])].sort(), M3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  c.pagina('Agenda', `${ok || !as.length ? '' : trava('As aulas ao vivo no Google Meet fazem parte dos planos Trilha Humanas e Mentoria Completa.')}<div class="gp"><div>${V.bloco('', dias.length ? dias.map(x => `<div class="dia-g ${x === hj ? 'hj' : ''}" id="d${x}"><div><b>${x.slice(8)}</b><span>${x === hj ? 'Hoje' : M3[x.slice(5, 7) - 1]}</span></div>${V.lista([...as.filter(a => a.inicio.startsWith(x)).map(a => V.linha({ i: 'video', ac: V.area(a.area), t: a.titulo, s: `${a.inicio.slice(11, 16)}, ${a.duracao} minutos${a.descricao ? '. ' + e(a.descricao) : ''}`, d: !ok ? '' : ts(a.inicio) + a.duracao * 6e4 < Date.now() ? '<span class="mini">Encerrada</span>' : ts(a.inicio) - 9e5 <= Date.now() ? V.form(c, url('aulas-entrar', { id: a.id }), '<button class="btn p">Entrar no Meet</button>') : '<span class="mini">A sala abre 15 minutos antes</span>' })), ...en.filter(a => a.prazo === x).map(a => V.linha({ i: 'nota', ac: V.area(a.area), t: 'Entregar: ' + a.titulo, href: url('atividade', { id: a.id }), s: 'Último dia' })), ...tf.filter(y => y.dia === x).map(y => tarefa(c, y))])}</div>`).join('') : V.vazio('agenda', atual ? 'Agenda livre' : 'Nada neste mês', 'Marque uma tarefa ou monte sua semana na trilha.', V.btn('Ir para a trilha', url('trilha'), { c: 'vazio-b' })))}</div>
<div>${V.bloco('', V.calendario(await marcas(u, mes), { mes, nav: m => url('agenda', { mes: m }) }) + '<ul class="legenda"><li class="c-aula">Aula ao vivo</li><li class="c-rev">Revisão</li><li class="c-prazo">Entrega</li><li class="c-tarefa">Tarefa</li></ul>')}${V.bloco('Nova tarefa', V.form(c, url('agenda'), `<input type="hidden" name="acao" value="nova">${V.campo('O que você vai fazer?', V.inp('titulo', '', 'required maxlength="160"'))}${V.campo('Dia', `<input type="date" name="dia" value="${hj}" required>`)}<button class="btn">Marcar</button>`), { i: 'mais' })}</div></div>`, { sub: 'Aulas ao vivo, entregas, revisões e tarefas no mesmo lugar.' });
};
T['aulas-entrar'] = async c => {
  const a = await db.um('SELECT * FROM aulas WHERE id = ? AND inicio - INTERVAL 15 MINUTE <= NOW() AND inicio + INTERVAL duracao MINUTE > NOW()', [c.id]);
  if (!c.POST || !a || !await R.temAulas(c.u)) { c.aviso('Esta sala não está aberta para você agora.', 'erro'); return c.ir(url('agenda')); }
  await db.q('INSERT IGNORE INTO presencas VALUES (?, ?)', [a.id, c.u.id]); await R.marcarDia(c.u.id); c.ir(a.link);
};

T.simulados = async c => {
  const p = pago(c.u), h = await db.todos('SELECT * FROM simulados WHERE usuario_id = ? ORDER BY id DESC LIMIT 30', [c.u.id]), hoje = await db.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE()', [c.u.id]);
  const f = (t, n, x, i, m = '') => p || t === 'rapido' ? V.form(c, url('simulados-iniciar'), `<h2>${n}</h2><p>${x}</p>${m}<input type="hidden" name="tipo" value="${t}"><button class="btn"${!p && hoje ? ' disabled' : ''}>Começar</button>`, { c: 'bloco cresce' }) : `<div class="bloco cresce"><h2>${n}</h2><p>${x}</p>${V.btn('Liberar', url('assinatura'), { c: 'vazio-b', i: 'cadeado' })}</div>`;
  c.pagina('Simulados', `<div class="g3">${f('rapido', 'Rápido', '10 questões, 20 minutos.', '', V.campo('Áreas', `<select name="area">${V.opcoes([['', 'Todas as áreas'], ...Object.keys(GRUPOS).map(x => [x, x === 'Natureza' ? 'Ciências da Natureza' : x === 'Humanas' ? 'Ciências Humanas' : x])])}</select>`) + (p ? '' : `<p class="mini">${hoje ? 'Você já fez o simulado grátis de hoje.' : 'Conta grátis: um por dia.'}</p>`))}${f('materia', 'Por matéria', '10 questões da matéria que você escolher, 20 minutos.', '', V.campo('Matéria', `<select name="area">${V.opcoes(AREAS, c.q.area)}</select>`))}${f('fracos', 'Pontos fracos', '10 questões dos assuntos em que você mais erra, 20 minutos.')}${f('enem', 'ENEM, todas as áreas', '40 questões em 2 horas: 10 de cada área da prova.')}${f('completo', 'Completo de Humanas', '45 questões em 2h15, no ritmo da prova.')}</div>
${V.bloco('Histórico', V.lista(h.map(x => V.linha({ i: 'simulados', ac: x.area ? V.area(x.area) : '', t: TIPOS[x.tipo][0] + (x.area ? ': ' + x.area : ''), s: dataBr(x.inicio, true), d: `${x.fim ? `${x.acertos} de ${x.total}` : V.selo('sol', 'Em andamento')}<a href="${url(x.fim ? 'simulados-resultado' : 'simulados-fazer', { id: x.id })}">${x.fim ? 'Rever' : 'Continuar'}</a>` })), V.vazio('simulados', 'Nenhum simulado ainda', 'Seu primeiro resultado aparece aqui.')))}`, { sub: 'Suas respostas são salvas na hora, e a correção explica cada questão.' });
};
T['simulados-iniciar'] = async c => {
  const t = c.post('tipo'), a = t === 'materia' ? c.post('area') : t === 'rapido' && Object.hasOwn(GRUPOS, c.post('area')) ? c.post('area') : null, uid = c.u.id;
  if (!c.POST || !Object.hasOwn(TIPOS, t) || (t === 'materia' && !AREAS.includes(a))) return c.ir(url('simulados'));
  c.ir(await db.tx(async d => {
    await d.um('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [uid]);
    const x = await d.um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [uid]);
    if (x) { if (R.restante(x)) { c.aviso('Termine este antes de começar outro.'); return url('simulados-fazer', { id: x.id }); } await R.finalizar(x, d); }
    if (!pago(c.u) && (t !== 'rapido' || await d.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE()', [uid]))) { c.aviso(t === 'rapido' ? 'Você já usou o simulado grátis de hoje. Amanhã tem outro, ou assine para treinar sem limite.' : 'Esse simulado faz parte da assinatura.', 'erro'); return url('assinatura'); }
    // primeiro as que o aluno ainda não viu, ou viu há mais tempo
    const pega = (areas, n, extra = '', xp = []) => d.todos(`SELECT q.id FROM questoes q LEFT JOIN (SELECT i.questao_id, MAX(s.id) visto FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? GROUP BY i.questao_id) v ON v.questao_id = q.id WHERE q.ativa = 1 AND q.licao_id IS NULL AND q.area IN (${areas.map(() => '?').join(', ')}) ORDER BY ${extra}COALESCE(v.visto, 0), RAND() LIMIT ${n}`, [uid, ...areas, ...xp]);
    let qs = [];
    if (t === 'enem') for (const g of Object.values(GRUPOS)) qs.push(...await pega(g, 10));
    else if (t === 'fracos') { const l = await S.fracos(uid, 8); qs = await pega(AREAS, 10, l.length ? `q.assunto NOT IN (${l.map(() => '?').join(', ')}), q.area NOT IN (${l.map(() => '?').join(', ')}), ` : '', [...l.map(x => x.assunto), ...l.map(x => x.area)]); }
    else qs = await pega(t === 'materia' ? [a] : t === 'completo' ? GRUPOS.Humanas : a ? GRUPOS[a] : AREAS, TIPOS[t][1]);
    if (!qs.length) { c.aviso('Ainda não há questões dessa matéria.', 'erro'); return url('simulados'); }
    for (let i = qs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [qs[i], qs[j]] = [qs[j], qs[i]]; }
    const id = (await d.q('INSERT INTO simulados (usuario_id, tipo, area, total, limite, inicio) VALUES (?, ?, ?, ?, ?, NOW())', [uid, t, a, qs.length, qs.length * (['completo', 'enem'].includes(t) ? 180 : 120)])).insertId;
    await d.q('INSERT INTO itens (simulado_id, ordem, questao_id) VALUES ' + qs.map(() => '(?, ?, ?)').join(', '), qs.flatMap((x, i) => [id, i + 1, x.id]));
    return url('simulados-fazer', { id });
  }));
};
const noPrazo = s => Date.now() <= ts(s.inicio) + s.limite * 1000 + 10000;
T['simulados-responder'] = async c => { // salva cada resposta ou marcação na hora
  const s = await meu(c, 'simulados'); if (!s) return; const { o, r, v } = c.b;
  if (!c.POST || s.fim || !noPrazo(s) || !/^\d{1,3}$/.test(o || '') || !(/^[0-4]$/.test(r || '') || /^[01]$/.test(v || ''))) return c.res.status(409).json({ ok: false });
  if (r) await db.q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ?', [Number(r), s.id, Number(o)]); else await db.q('UPDATE itens SET revisar = ? WHERE simulado_id = ? AND ordem = ?', [Number(v), s.id, Number(o)]);
  c.res.json({ ok: true });
};
T['simulados-fazer'] = async c => {
  const s = await meu(c, 'simulados'); if (!s) return; const id = c.id, rs = R.restante(s);
  if (s.fim) return c.ir(url('simulados-resultado', { id }));
  if (c.POST || !rs) {
    if (c.POST && noPrazo(s)) for (const [k, v] of Object.entries(c.b)) { const m = k.match(/^r\[(\d{1,3})\]$/); if (m && /^[0-4]$/.test(v)) await db.q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ?', [Number(v), id, Number(m[1])]); }
    await R.finalizar(s); return c.ir(url('simulados-resultado', { id }));
  }
  const it = await db.todos('SELECT i.ordem, i.resposta, i.revisar, q.area, q.enunciado, q.alternativas FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [id]);
  c.pagina(TIPOS[s.tipo][0], `<div class="prova-g"><form method="post" id="prova" data-salvar="${url('simulados-responder', { id })}">${c.campo}${it.map(x => `<fieldset class="bloco questao" id="q${x.ordem}" data-o="${x.ordem}"><legend>Questão ${x.ordem} <span class="selo s-area ${V.area(x.area)}">${e(x.area)}</span></legend><p>${nl(x.enunciado)}</p>${JSON.parse(x.alternativas).map((a, k) => `<label class="op"><input type="radio" name="r[${x.ordem}]" value="${k}"${x.resposta === k ? ' checked' : ''}><b>${LETRA[k]}</b><span>${e(a)}</span></label>`).join('')}<label class="marcar"><input type="checkbox" data-revisar${x.revisar ? ' checked' : ''}> Marcar para revisar</label></fieldset>`).join('')}<div class="passa" hidden><button class="btn vazio-b" type="button" data-passa="-1">${ic('volta')}Anterior</button><button class="btn" type="button" data-passa="1">Próxima${ic('seta')}</button></div></form><aside class="painel-p"><div class="relogio"><span>Tempo <b id="tempo" data-resta="${rs}">${Math.ceil(rs / 60)} min</b></span><span><b id="feitas">0</b> de ${s.total} respondidas</span></div>${V.bloco('Mapa da prova', `<nav class="mapa" aria-label="Questões">${it.map(x => `<a href="#q${x.ordem}">${x.ordem}</a>`).join('')}</nav><ul class="legenda"><li class="l-resp">Respondida</li><li class="l-rev">Para revisar</li></ul>`)}<p id="falta" class="mini" role="status"></p><button class="btn" form="prova">Finalizar e corrigir</button><p class="mini">Tudo é salvo na hora. Se fechar a página, o relógio continua.</p></aside></div>`, { largo: 1 });
};
T['simulados-resultado'] = async c => {
  const s = await meu(c, 'simulados'); if (!s) return; if (!s.fim) return c.ir(url('simulados-fazer', { id: c.id }));
  const it = await db.todos('SELECT i.ordem, i.resposta, q.* FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [c.id]), por = {};
  for (const x of it) { const a = por[x.area] ??= { area: x.area, total: 0, certas: 0 }; a.total++; if (x.resposta === x.correta) a.certas++; }
  const so = c.q.ver === 'erros', ver = so ? it.filter(x => x.resposta !== x.correta) : it, er = it.length - s.acertos;
  c.pagina('Resultado', `<section class="bloco placar"><div class="total"><b>${s.acertos}/${s.total}</b><span>${pct(s.acertos, s.total)}% de acertos em ${Math.max(1, Math.round((ts(s.fim) - ts(s.inicio)) / 60000))} min</span></div>${barras(Object.values(por))}</section>${er ? `<p class="aviso ok">${ic('agenda')}<span>O que você errou já está na sua agenda de revisão, a partir de amanhã.</span></p>` : ''}<p class="mini">O ENEM calcula a nota pela Teoria de Resposta ao Item, então o percentual não equivale à nota da prova.</p>${V.abas([['t', 'Todas', url('simulados-resultado', { id: c.id }), it.length], ['e', 'Só os erros', url('simulados-resultado', { id: c.id, ver: 'erros' }), er]], so ? 'e' : 't')}` + ver.map(x => { const ok = x.resposta === x.correta; return `<article class="bloco questao ${V.area(x.area)}"><header class="cab"><h2>Questão ${x.ordem}${x.assunto ? ` <span class="selo s-area ${V.area(x.area)}">${e(x.assunto)}</span>` : ''}</h2>${V.selo(ok ? 'certo' : 'errado', ok ? 'Acertou' : x.resposta === null ? 'Em branco' : 'Errou')}</header><p>${nl(x.enunciado)}</p><ol class="gabarito">${JSON.parse(x.alternativas).map((a, k) => `<li class="${k === x.correta ? 'certo' : k === x.resposta ? 'errado' : ''}"><b>${LETRA[k]}</b><span>${e(a)}${k === x.correta ? ' <em>(correta)</em>' : k === x.resposta ? ' <em>(sua resposta)</em>' : ''}</span></li>`).join('')}</ol><p class="porque"><b>Por quê?</b> ${e(x.explicacao)}</p>${ok ? '' : `<p>${V.btn('Pedir outra explicação', url('tutor', { questao: x.id }), { c: 'vazio-b p', i: 'tutor' })}</p>`}</article>`; }).join('') + (ver.length ? '' : V.bloco('', V.vazio('trofeu', 'Nenhum erro', 'Você acertou todas as questões.'))), { volta: [url('simulados'), 'Simulados'], acoes: `${er ? V.btn('Ver revisão', url('revisao'), { c: 'vazio-b', i: 'alvo' }) : ''}${V.btn('Fazer outro', url('simulados'))}` });
};

T.redacao = async c => {
  const l = await R.correcoesLivres(c.u), t = l.plano + l.avulsas, rs = await db.todos('SELECT * FROM redacoes WHERE usuario_id = ? ORDER BY id DESC', [c.u.id]), nt = rs.filter(x => x.status === 'corrigida').map(nota);
  c.pagina('Redação', `<div class="gp"><div>${V.bloco('Minhas redações', V.lista(rs.map(r => V.linha({ i: 'redacao', ac: 'a-redacao', t: r.tema, s: dataBr(r.criado), d: `${r.status === 'corrigida' ? `<b>${nota(r)}</b>` : V.selo(r.status)}<a href="${url('redacao-ver', { id: r.id })}">Abrir</a>` })), V.vazio('redacao', 'Nenhuma redação ainda', 'Escolha um tema e comece por um rascunho.')))}</div><div>${V.bloco('Escrever', `<p>${t ? `Você tem <b>${t}</b> ${t === 1 ? 'correção disponível' : 'correções disponíveis'}.` : 'Rascunhos são livres. Para receber correção, assine um plano com redação ou compre uma avulsa.'}</p>${V.form(c, url('redacao-nova'), V.campo('Tema', `<select name="tema">${V.opcoes([...TEMAS.map((x, i) => [i, x]), ['livre', 'Outro tema']])}</select>`) + V.campo('Se escolheu outro tema, escreva aqui', V.inp('livre', '', 'maxlength="240"')) + '<button class="btn">Começar rascunho</button>')}${t ? '' : `<p class="mini"><a href="${url('servico', { s: 'correcao-avulsa' })}">Ver correção avulsa</a></p>`}`, { i: 'mais' })}${nt.length ? V.bloco('Média das notas', `<div class="placar"><div class="total"><b>${Math.round(nt.reduce((a, b) => a + b) / nt.length)}</b><span>${nt.length} ${nt.length === 1 ? 'corrigida' : 'corrigidas'}</span></div></div>`) : ''}</div></div>`);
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
    if (ok) { await R.cumprir(c.u.id, 'redacao'); await equipe(['mentor'], { categoria: 'redacao', titulo: 'Redação para corrigir', texto: `${c.u.nome}: ${r.tema}`, link: url('equipe-corrigir', { id }), botao: 'Corrigir', icone: 'redacao', chave: 'redacao-enviada:' + id }); }
    c.aviso(...(ok ? ['Redação enviada para correção.'] : ['Rascunho salvo. Você não tem correção disponível agora.', 'erro'])); return c.ir(ok ? aqui : url('assinatura'));
  }
  let h = `<p class="tema"><b>Tema:</b> ${e(r.tema)}</p>`;
  if (r.status === 'rascunho') h += `<form class="bloco" method="post">${c.campo}<label>Seu texto<textarea name="texto" id="texto" rows="20" maxlength="8000">${e(r.texto)}</textarea></label><p class="mini" id="palavras" role="status"></p><div class="acoes"><button class="btn" name="acao" value="salvar">Salvar rascunho</button><button class="btn vazio-b" name="acao" value="enviar">Enviar para correção</button></div><details class="fim-perigo"><summary>Apagar rascunho</summary><p>Não dá para desfazer.</p><button class="btn perigo" name="acao" value="apagar">Apagar</button></details></form>`;
  else {
    if (r.status === 'enviada') h += `<p class="aviso ok">Enviada em ${dataBr(r.enviada, true)}. A devolutiva aparece aqui.</p>`;
    else h += `<section class="bloco placar a-redacao"><div class="total"><b>${nota(r)}</b><span>de 1000 pontos (estimativa)</span></div><div class="barras">${COMPS.map((n, i) => { const v = r['c' + (i + 1)]; return `<div><span>${i + 1}. ${n}</span><span>${v} de 200</span>${V.chave(v / 2, n)}</div>`; }).join('')}</div></section>${V.bloco('O que você pode melhorar', `<p>${nl(r.comentario)}</p>${r.audio ? `<audio controls preload="none" src="${url('redacao-audio', { id })}"></audio>` : ''}`, { i: 'conversa' })}`;
    h += `<section class="bloco"><h2>Seu texto</h2><p class="texto">${nl(r.texto)}</p></section>`;
  }
  c.pagina(r.status === 'corrigida' ? 'Devolutiva' : 'Redação', h, { volta: [url('redacao'), 'Redação'] });
};
T['redacao-audio'] = async c => {
  const r = V.pode(c.u, 'equipe-redacoes') ? await db.um('SELECT * FROM redacoes WHERE id = ?', [c.id]) : await db.um('SELECT * FROM redacoes WHERE id = ? AND usuario_id = ?', [c.id, c.u.id]);
  arquivos.entregar(c, r?.audio ? Buffer.concat((await db.todos('SELECT dados FROM audios WHERE redacao_id = ? ORDER BY parte', [c.id])).map(x => x.dados)) : null, r?.audio);
};

T.desempenho = async c => {
  const u = c.u, uid = u.id, pg = pago(u), s = (await db.todos('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL ORDER BY id DESC LIMIT 12', [uid])).reverse(), d = await R.desempenho(uid), rd = await db.todos("SELECT * FROM redacoes WHERE usuario_id = ? AND status = 'corrigida' ORDER BY corrigida", [uid]), m = await S.mes(uid), fr = await S.fracos(uid, 6), rv = await S.pendentes(uid), ts8 = await S.tempoDias(uid, 56);
  const sem = Array.from({ length: 8 }, (_, i) => { const x = ts8.slice(i * 7, i * 7 + 7); return [x[6][0].slice(8) + '/' + x[6][0].slice(5, 7), Math.round(x.reduce((a, y) => a + y[1], 0) / 60)]; });
  let g = V.vazio('desempenho', 'Falta um pouco para a linha aparecer', 'Faça pelo menos dois simulados para comparar.', V.btn('Fazer simulado', url('simulados'), { c: 'vazio-b' }));
  if (s.length > 1) { const pt = s.map((x, i) => [(46 + i * 540 / (s.length - 1)).toFixed(1), (170 - x.acertos / x.total * 150).toFixed(1), pct(x.acertos, x.total)]), z = pt.at(-1); g = `<svg class="grafico" viewBox="0 0 640 200" role="img" aria-label="Percentual de acertos: ${pt.map(x => x[2] + '%').join(', ')}">${[0, 50, 100].map(v => `<line x1="46" x2="600" y1="${170 - v * 1.5}" y2="${170 - v * 1.5}"/><text x="38" y="${174 - v * 1.5}" text-anchor="end">${v}%</text>`).join('')}<polyline points="${pt.map(x => x[0] + ',' + x[1]).join(' ')}"/>${pt.map(x => `<circle cx="${x[0]}" cy="${x[1]}" r="5"><title>${x[2]}%</title></circle>`).join('')}<text class="fim" x="${Number(z[0]) + 10}" y="${Number(z[1]) + 5}">${z[2]}%</text></svg>`; }
  const cm = COMPS.map((n, i) => [n, rd.length ? Math.round(rd.reduce((a, r) => a + r['c' + (i + 1)], 0) / rd.length) : 0]), pior = [...d].sort((a, b) => a.certas / a.total - b.certas / b.total)[0], v = (t, k) => t ? `</span><span class="varia ${k}">${t}` : '';
  const sobe = (a, b) => a === null || b === null || a === b ? '' : a > b ? 'mais' : 'menos', kpi = (n, t, i, a, b, un, f) => `<div class="num">${ic(i)}<b>${n}</b><span>${t}${v(V.varia(a, b, un, f), sobe(a, b))}</span></div>`;
  c.pagina('Desempenho', `<div class="g4">${kpi(m.pct === null ? '-' : m.pct + '%', 'de acertos em 30 dias', 'desempenho', m.pct, m.antes, ' pontos')}${kpi(m.respondidas, 'questões respondidas', 'questoes', m.respondidas, m.respondidas0 || null, '')}${kpi(S.horas(m.tempo), 'de estudo', 'relogio', m.tempo, m.tempo0 || null, '', S.horas)}${kpi(rd.length ? Math.round(rd.reduce((a, r) => a + nota(r), 0) / rd.length) : '-', 'de média na redação', 'redacao', null, null)}</div>
<div class="gp"><div>${V.bloco('Acertos nos últimos simulados', g)}${pg ? d.length ? V.bloco('Por matéria', `${barras(d)}${d.length > 1 ? `<p class="porque">Comece por <b>${e(pior.area)}</b>, sua menor taxa de acertos.</p>` : ''}`) : '' : trava('Veja seu desempenho em cada matéria e saiba onde estudar primeiro.')}${V.bloco('Minutos de estudo por semana', V.colunas(sem, 'Minutos de estudo nas últimas 8 semanas'))}${rd.length ? V.bloco('Redação por competência', `<div class="barras a-redacao">${cm.map(([n, x]) => `<div><span>${n}</span><span>${x} de 200</span>${V.chave(x / 2, n)}</div>`).join('')}</div>`) : ''}</div>
<div>${V.bloco('Precisa melhorar', fr.length ? `${pg ? listaFracos(fr) : listaFracos(fr.slice(0, 1))}${pg ? V.form(c, url('simulados-iniciar'), '<input type="hidden" name="tipo" value="fracos"><button class="btn">Treinar estes assuntos</button>', { c: 'depois' }) : `<p class="mini depois"><a href="${url('assinatura')}">Assine para ver todos</a></p>`}` : '<p class="mini">Os assuntos em que você mais erra aparecem aqui depois de algumas respostas.</p>', { i: 'alerta', c: fr.length ? 'atencao' : '' })}${V.bloco('Treino de hoje', V.lista([...(rv ? [V.linha({ i: 'alvo', t: S.plural(rv, 'questão para rever', 'questões para rever'), href: url('revisao'), d: V.btn('Rever', url('revisao'), { c: 'vazio-b p' }) })] : []), V.linha({ i: 'simulados', t: 'Simulado rápido', s: '10 questões, 20 minutos', d: V.btn('Abrir', url('simulados'), { c: 'vazio-b p' }) }), V.linha({ i: 'tutor', t: 'Entender um erro', s: 'Peça ao tutor', d: V.btn('Abrir', url('tutor'), { c: 'vazio-b p' }) })]), { i: 'raio' })}${V.bloco('Histórico', V.lista([...s].reverse().slice(0, 5).map(x => V.linha({ t: TIPOS[x.tipo][0], href: url('simulados-resultado', { id: x.id }), s: dataBr(x.inicio), d: `${pct(x.acertos, x.total)}%` })), '<p class="mini">Nenhum simulado ainda.</p>'), { a: `<a href="${url('simulados')}">Todos</a>` })}</div></div>`, { sub: 'Últimos 30 dias, comparados com os 30 anteriores.' });
};

T.assinatura = async c => {
  const uid = c.u.id;
  if (c.q.volta) {
    const a = await db.um('SELECT * FROM assinaturas WHERE usuario_id = ? AND mp_id IS NOT NULL ORDER BY id DESC LIMIT 1', [uid]); if (a?.status === 'pending') await M.reconciliar(a);
    const st = a && await db.valor('SELECT status FROM assinaturas WHERE id = ?', [a.id]); c.aviso(st === 'authorized' ? 'Assinatura ativa. Bons estudos!' : 'O Mercado Pago ainda está processando. Assim que confirmar, seu plano é liberado aqui.'); return c.ir(url('assinatura'));
  }
  const pg = await db.todos('SELECT * FROM pagamentos WHERE usuario_id = ? ORDER BY id DESC LIMIT 12', [uid]), at = await M.assinaturaAtiva(uid), pk = planoDe(c.u), pl = await planos(), ab = await R.vendaAberta(), cp = c.q.cupom ? await R.cupom(String(c.q.cupom), 'planos') : null, cx = c.q.cupom && !cp;
  c.pagina('Assinatura', `<section class="bloco"><h2>Seu plano: ${pk === 'gratis' ? 'Grátis' : e(pl[pk].nome)}</h2><p>${at ? `${real(at.valor)} por mês, com renovação automática no Mercado Pago.</p><details class="fim-perigo"><summary>Cancelar assinatura</summary><p>A renovação para na hora e você usa o plano até ${dataBr(at.pago_ate)}. Contratou há menos de 7 dias? Cancele e abra um chamado pedindo o reembolso.</p><form method="post" action="${url('assinatura-cancelar')}">${c.campo}<button class="btn perigo">Confirmar cancelamento</button></form></details>` : pk !== 'gratis' ? `Acesso até ${dataBr(c.u.plano_ate)}, sem renovação automática.</p>` : 'Um simulado rápido por dia e rascunhos de redação.</p>'}</section><form class="linha-f"><label>Tem um cupom?${V.inp('cupom', c.q.cupom || '', 'maxlength="30"')}</label><button class="btn vazio-b">Aplicar</button>${cp ? V.selo('verde', 'Desconto aplicado') : cx ? V.selo('erro', 'Cupom inválido ou vencido') : ''}</form><div class="g2">${Object.entries(pl).filter(([, x]) => x.valor > 0).map(([k, x]) => `<article class="bloco plano${k === 'completa' ? ' foco' : ''}"><h2>${e(x.nome)}</h2><p class="preco">${cp ? `<s>${real(x.valor)}</s>` : ''}<b>${real(R.desconto(x.valor, cp))}</b> por mês</p><ul>${x.itens.map(i => `<li>${e(i)}</li>`).join('')}</ul>${at?.plano === k ? '<p class="selo certo">Seu plano</p>' : ab ? `<form method="post" action="${url('assinatura-assinar')}">${c.campo}<input type="hidden" name="plano" value="${k}">${cp ? `<input type="hidden" name="cupom" value="${e(cp.codigo)}">` : ''}<button class="btn">${at ? 'Trocar para este' : 'Assinar'}</button></form>` : `<a class="btn vazio-b" href="https://wa.me/5553999428130?text=${encodeURIComponent(`Olá! Quero assinar o plano ${x.nome} da Opkey.`)}">Assinar pelo WhatsApp</a>`}</article>`).join('')}</div><p class="mini">Sem fidelidade e sem multa. ${at ? 'Na troca, a assinatura nova é cobrada na hora e a anterior é encerrada. ' : ''}Você tem 7 dias para desistir e receber o valor de volta. <a href="${url('termos')}">Termos de uso</a></p>${pg.length ? V.bloco('Pagamentos', V.lista(pg.map(x => V.linha({ i: 'dinheiro', t: real(x.valor), s: dataBr(x.criado), d: V.selo(x.status) })))) : ''}`);
};
T['assinatura-assinar'] = async c => {
  const k = c.post('plano'), pl = await planos(), volta = url('assinatura'); if (!c.POST || !await R.vendaAberta() || !Object.hasOwn(pl, k) || !(pl[k].valor > 0)) return c.ir(volta);
  if ((await M.assinaturaAtiva(c.u.id))?.plano === k) { c.aviso('Você já assina este plano.'); return c.ir(volta); }
  if (await bloqueado('ass:' + c.u.id, 6, 60)) { c.aviso('Muitas tentativas. Aguarde um pouco.', 'erro'); return c.ir(volta); } await tentativa('ass:' + c.u.id);
  const cp = c.post('cupom') ? await R.cupom(c.post('cupom'), 'planos') : null, v = R.desconto(pl[k].valor, cp); if (v < 1) { c.aviso('Este cupom não vale para assinatura.', 'erro'); return c.ir(volta); }
  const l = await M.criarAssinatura(c.u, k, v, cp?.id); if (!l) c.aviso('Não consegui abrir o Mercado Pago agora. Tente de novo em alguns minutos.', 'erro'); c.ir(l || volta);
};
T['assinatura-cancelar'] = async c => { const a = c.POST && await M.assinaturaAtiva(c.u.id); if (a) c.aviso(...(await M.cancelarAssinatura(a) ? ['Assinatura cancelada. Seu acesso continua até o fim do período pago.'] : ['O Mercado Pago não confirmou o cancelamento. Tente de novo ou cancele direto na sua conta do Mercado Pago.', 'erro'])); c.ir(url('assinatura')); };

T.conta = async c => {
  const u = c.u, uid = u.id;
  if (c.POST) {
    const ac = c.post('acao'), volta = () => c.ir(url('conta'));
    if (ac === 'dados') { const m = Math.min(7, Math.max(1, Number.parseInt(c.post('meta'), 10) || 3)), n = c.post('nome', 80); if (n.length < 2) c.aviso('Escreva seu nome.', 'erro'); else { await db.q('UPDATE usuarios SET nome = ?, meta = ? WHERE id = ?', [n, m, uid]); c.aviso('Dados salvos.'); } return volta(); }
    if (ac === 'tela') { await db.q('UPDATE usuarios SET oculta = ? WHERE id = ?', [Object.keys(TELA).filter(k => !c.b['v_' + k]).join(','), uid]); c.aviso('Sua tela inicial foi atualizada.'); return c.ir(url('painel')); }
    if (ac === 'avisos') { for (const k of Object.keys(CATEGORIAS)) if (!FIXAS.includes(k)) await db.q('REPLACE INTO preferencias VALUES (?, ?, ?, ?)', [uid, k, c.b['p_' + k] ? 1 : 0, c.b['e_' + k] ? 1 : 0]); c.aviso('Preferências salvas.'); return volta(); }
    if (!['senha', 'excluir'].includes(ac)) return volta();
    if (await bloqueado('conta:' + uid, 8, 15)) { c.aviso('Muitas tentativas. Aguarde 15 minutos.', 'erro'); return volta(); }
    if (!await confere(c.senha('atual').slice(0, 300), u.senha)) { await tentativa('conta:' + uid); c.aviso('Senha atual incorreta.', 'erro'); return volta(); }
    if (ac === 'senha') { const n = c.senha('nova'); if (!senhaOk(n)) c.aviso('A senha precisa ter 8 caracteres ou mais.', 'erro'); else { await db.q('UPDATE usuarios SET senha = ? WHERE id = ?', [await hashSenha(n), uid]); await c.entrar(u, true); await notificar(uid, { categoria: 'seguranca', titulo: 'Sua senha foi trocada', texto: 'Se não foi você, redefina a senha agora e fale com o suporte.', link: url('suporte'), botao: 'Falar com o suporte', icone: 'escudo' }); c.aviso('Senha trocada. Os outros aparelhos foram desconectados.'); } return volta(); }
    if (V.ehEquipe(u)) { c.aviso('A conta da equipe não pode ser excluída por aqui.', 'erro'); return volta(); }
    for (const a of await db.todos("SELECT * FROM assinaturas WHERE usuario_id = ? AND mp_id IS NOT NULL AND status IN ('authorized', 'pending', 'paused')", [uid])) if (!await M.cancelarAssinatura(a) && a.status !== 'pending') { c.aviso('Não consegui cancelar sua assinatura no Mercado Pago, então a conta não foi excluída. Tente de novo em alguns minutos.', 'erro'); return volta(); }
    await db.tx(async d => { await d.q('DELETE FROM arquivos WHERE usuario_id = ?', [uid]); await d.q("DELETE e FROM pedido_eventos e JOIN pedidos p ON p.id = e.pedido_id WHERE p.usuario_id = ?", [uid]); await d.q("UPDATE pedidos SET detalhes = '' WHERE usuario_id = ?", [uid]); await d.q('DELETE FROM usuarios WHERE id = ?', [uid]); });
    await c.sair(); c.aviso('Conta excluída.'); return c.ir(url('entrar'));
  }
  const pf = Object.fromEntries((await db.todos('SELECT * FROM preferencias WHERE usuario_id = ?', [uid])).map(x => [x.categoria, x]));
  c.pagina('Meu perfil', `<div class="g2">${V.bloco('Dados e meta', V.form(c, url('conta'), `<p class="mini">${e(u.email)}</p>${V.campo('Nome', V.inp('nome', u.nome, 'maxlength="80" required'), 'Aparece nos seus certificados')}${V.campo('Meta de estudo por semana', `<select name="meta">${V.opcoes([1, 2, 3, 4, 5, 6, 7].map(i => [i, i + (i > 1 ? ' dias' : ' dia')]), u.meta)}</select>`)}<button class="btn" name="acao" value="dados">Salvar</button>`), { i: 'conta' })}${V.bloco('Trocar senha', V.form(c, url('conta'), `${V.campo('Senha atual', '<input type="password" name="atual" required autocomplete="current-password">')}${V.campo('Nova senha', '<input type="password" name="nova" minlength="8" maxlength="72" required autocomplete="new-password">')}<button class="btn" name="acao" value="senha">Trocar</button>`), { i: 'escudo' })}</div>
${V.bloco('Avisos', `${u.email_ruim ? '<p class="aviso erro">Os e-mails para o seu endereço estão voltando. Fale com o suporte para corrigir.</p>' : ''}${V.form(c, url('conta'), `<div class="rola"><table><thead><tr><th>Assunto</th><th>No painel</th><th>Por e-mail</th></tr></thead><tbody>${Object.entries(CATEGORIAS).map(([k, [n, x]]) => { const fx = FIXAS.includes(k), m = (p, r) => `<input type="checkbox" name="${p}_${k}" value="1" aria-label="${n}: ${r}"${fx || !pf[k] || pf[k][p === 'p' ? 'painel' : 'email'] ? ' checked' : ''}${fx ? ' disabled' : ''}>`; return `<tr><td><b>${n}</b><br><span class="mini">${x}</span></td><td>${m('p', 'painel')}</td><td>${m('e', 'e-mail')}</td></tr>`; }).join('')}</tbody></table></div><p></p><button class="btn" name="acao" value="avisos">Salvar avisos</button>`)}`, { i: 'sino', id: 'avisos' })}
${V.bloco('Seus dados', `<p>Baixe uma cópia de tudo que guardamos sobre você.</p>${V.btn('Baixar meus dados', url('conta-dados'), { c: 'vazio-b', i: 'baixar' })}<details class="fim-perigo"><summary>Excluir minha conta</summary><p>Apaga cursos, simulados, redações e histórico, e cancela a assinatura. Não dá para desfazer.</p>${V.form(c, url('conta'), `${V.campo('Senha atual', '<input type="password" name="atual" required autocomplete="current-password">')}<button class="btn perigo" name="acao" value="excluir">Excluir de vez</button>`)}</details>`)}<p class="mini"><a href="${url('termos')}">Termos</a> e <a href="${url('privacidade')}">privacidade</a></p>`);
};
T['conta-dados'] = async c => {
  const { senha, admin, papel, ...conta } = c.u, d = { conta };
  for (const t of ['simulados', 'redacoes', 'assinaturas', 'pagamentos', 'atividade', 'presencas', 'progresso', 'anotacoes', 'duvidas', 'tarefas', 'certificados', 'chamados', 'pedidos', 'notificacoes', 'preferencias', 'tutor_msgs', 'respostas', 'revisoes', 'entregas', 'tempo_estudo']) d[t] = await db.todos(`SELECT * FROM ${t} WHERE usuario_id = ?`, [c.u.id]);
  d.respostas_simulados = await db.todos('SELECT i.* FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ?', [c.u.id]);
  d.mensagens_suporte = await db.todos('SELECT m.chamado_id, m.equipe, m.texto, m.criado FROM chamado_msgs m JOIN chamados k ON k.id = m.chamado_id WHERE k.usuario_id = ? AND m.interna = 0', [c.u.id]);
  c.res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="meus-dados-opkey.json"' }).send(JSON.stringify(d, null, 2));
};
module.exports = T;
Object.defineProperty(T, 'proximo', { value: proximo, enumerable: false });

// Provas virtuais do aluno: edições do ENEM, prova montada, treinos rápidos e provas da turma.
const db = require('./banco');
const { e, url, ts, dataBr, bloqueado, tentativa } = require('./util');
const R = require('./regras');
const V = require('./ui');
const S = require('./estudo');
const EN = require('./enem');
const TRI = require('./tri');
const tutor = require('./tutor');
const { ic } = V;
const { TIPOS, GRUPOS, AREAS, pago, pct, barras } = R;
const T = {}, LETRA = 'ABCDE', LINGUAS = { ingles: 'Inglês', espanhol: 'Espanhol' };
const meu = async c => { const r = await db.um('SELECT * FROM simulados WHERE id = ? AND usuario_id = ?', [c.id, c.u.id]); if (!r) c.simples('Não encontrado', 'Esta prova não existe ou não é sua.', 404); return r; };
const horas = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
const relogio = s => s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}` : s >= 60 ? `${Math.floor(s / 60)} min${s % 60 && s < 600 ? ` ${s % 60} s` : ''}` : `${s} s`;
const notaT = n => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const lerNotas = s => { try { return JSON.parse(s.notas || '{}') || {}; } catch { return {}; } };
const campoLingua = u => V.campo('Língua estrangeira', `<select name="lingua">${V.opcoes(Object.entries(LINGUAS), u.lingua)}</select>`);
const segredo = s => s.oculto ? 1 : 0;

// ---------- lista ----------
const provasTurma = u => db.todos(`SELECT p.*, t.nome turma, s.id sid, s.fim, s.acertos, s.total, s.oculto FROM provas p JOIN turmas t ON t.id = p.turma_id AND t.ativa = 1 LEFT JOIN simulados s ON s.prova_id = p.id AND s.usuario_id = ? WHERE p.publicada = 1 AND ${R.NA_TURMA('p.turma_id', '?')} AND p.fecha > NOW() - INTERVAL 30 DAY ORDER BY p.fecha`, [u.id, u.id]);
function linhaTurma(c, p) {
  const ab = ts(p.abre) <= Date.now(), fe = ts(p.fecha) <= Date.now();
  const d = p.fim ? `${p.oculto ? V.selo('azul', 'Entregue') : `${p.acertos} de ${p.total}`}<a href="${url('simulados-resultado', { id: p.sid })}">Ver</a>` : p.sid && !fe ? V.btn('Continuar', url('simulados-fazer', { id: p.sid }), { c: 'p' }) : fe ? V.selo('cinza', 'Encerrada') : ab ? V.btn('Começar', url('prova-enem', { turma: p.id }), { c: 'p' }) : V.selo('sol', 'Abre ' + dataBr(p.abre, true));
  return V.linha({ i: 'usuarios', t: p.titulo, s: `${e(p.turma)}. ${horas(p.minutos)}, até ${dataBr(p.fecha, true)}`, d });
}
T.simulados = async c => {
  const u = c.u, p = pago(u), ver = ['montar', 'historico'].includes(c.q.ver) ? c.q.ver : '', hoje = p ? 0 : await db.valor("SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE() AND tipo <> 'turma' AND passe = 0", [u.id]), px = p ? 0 : await R.passes(u.id);
  const abas = V.abas([['', 'Provas', url('simulados')], ['montar', 'Montar minha prova', url('simulados', { ver: 'montar' })], ['historico', 'Histórico', url('simulados', { ver: 'historico' })]], ver);
  const aberto = await db.um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [u.id]), segue = aberto && R.restante(aberto) ? `<section class="bloco destaque-p">${ic('relogio')}<div><b>${e(R.nomeSim(aberto))}</b><span>Em andamento. Faltam ${horas(Math.ceil(R.restante(aberto) / 60))}.</span></div>${V.btn('Continuar prova', url('simulados-fazer', { id: aberto.id }))}</section>` : '';
  const op = { sub: 'Questões oficiais do ENEM, com correção na hora e nota estimada.' };
  if (ver === 'historico') return c.pagina('Provas e simulados', abas + segue + await historico(c), op);
  if (ver === 'montar') return c.pagina('Provas e simulados', abas + segue + await montar(c, p), op);
  const f = (t, n, x, m = '') => p || t === 'rapido' || (t === 'completo' && px) ? V.form(c, url('simulados-iniciar'), `<h2>${n}</h2><p>${x}</p>${m}<input type="hidden" name="tipo" value="${t}"><button class="btn"${!p && hoje && t === 'rapido' ? ' disabled' : ''}>Começar</button>`, { c: 'bloco cresce' }) : `<div class="bloco cresce"><h2>${n}</h2><p>${x}</p>${V.btn('Liberar', url('assinatura'), { c: 'vazio-b', i: 'cadeado' })}</div>`;
  const pt = await provasTurma(u), nq = await db.todos('SELECT ano, COUNT(*) n FROM questoes WHERE ano IS NOT NULL AND ativa = 1 GROUP BY ano ORDER BY ano DESC'), fz = await db.todos("SELECT ano, parte, MAX(acertos / total) m FROM simulados WHERE usuario_id = ? AND tipo = 'edicao' AND fim IS NOT NULL GROUP BY ano, parte", [u.id]);
  c.pagina('Provas e simulados', `${abas}${segue}${pt.length ? V.bloco('Provas da turma', V.lista(pt.map(x => linhaTurma(c, x))), { i: 'usuarios' }) : ''}
${nq.length ? `<section class="edicoes"><header class="cab"><h2>Provas do ENEM</h2><span class="mini">Edições de 2021 a 2025, com gabarito oficial</span></header><div class="ed-g">${nq.map(x => { const k = fz.filter(y => y.ano === x.ano); return `<a class="ed" href="${url('prova-enem', { a: x.ano })}"><span>ENEM</span><b>${x.ano}</b><small>${k.length ? `${S.plural(k.length, 'parte feita', 'partes feitas')}, melhor ${Math.round(Math.max(...k.map(y => Number(y.m))) * 100)}%` : `${x.n - 5} questões`}</small>${p ? '' : ic('cadeado')}</a>`; }).join('')}</div></section>` : ''}
<h2 class="sep">Treinos rápidos</h2><div class="g3">${f('rapido', 'Rápido', '10 questões, 20 minutos.', V.campo('Áreas', `<select name="area">${V.opcoes([['', 'Todas as áreas'], ...Object.keys(GRUPOS).map(x => [x, x === 'Natureza' ? 'Ciências da Natureza' : x === 'Humanas' ? 'Ciências Humanas' : x])])}</select>`) + (p ? '' : `<p class="mini">${hoje ? 'Você já fez o simulado grátis de hoje.' : 'Conta grátis: um por dia.'}</p>`))}${f('materia', 'Por matéria', '10 questões da matéria que você escolher, 20 minutos.', V.campo('Matéria', `<select name="area">${V.opcoes(AREAS, c.q.area)}</select>`))}${f('fracos', 'Pontos fracos', '10 questões dos assuntos em que você mais erra, 20 minutos.')}${f('enem', 'ENEM, todas as áreas', '40 questões em 2 horas: 10 de cada área da prova.')}${f('completo', 'Completo de Humanas', '45 questões em 2h15, no ritmo da prova.', px ? `<p class="mini">Do seu combo: ${px === 1 ? 'falta 1 simulação' : `faltam ${px} simulações`}.</p>` : '')}<div class="bloco cresce"><h2>Do seu jeito</h2><p>Escolha matérias, assunto, edição, dificuldade e quantidade.</p>${V.btn('Montar minha prova', url('simulados', { ver: 'montar' }), { c: 'vazio-b' })}</div></div>`, op);
};
async function historico(c) {
  const n = await db.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ?', [c.u.id]), h = await db.todos(`SELECT * FROM simulados WHERE usuario_id = ? ORDER BY id DESC LIMIT 20 OFFSET ${(c.pg - 1) * 20}`, [c.u.id]);
  return V.bloco('', V.lista(h.map(x => { const nt = Object.entries(lerNotas(x)); return V.linha({ i: x.tipo === 'edicao' ? 'bandeira' : x.tipo === 'turma' ? 'usuarios' : 'simulados', ac: x.area ? V.area(x.area) : '', t: R.nomeSim(x) + (x.area && !x.nome ? ': ' + x.area : ''), s: dataBr(x.inicio, true) + (nt.length && !x.oculto ? `. Nota estimada: ${nt.map(([k, v]) => `${EN.NOMES[k]} ${notaT(v)}`).join(', ')}` : ''), d: `${x.fim ? x.oculto ? V.selo('azul', 'Entregue') : `${x.acertos} de ${x.total}` : V.selo('sol', 'Em andamento')}<a href="${url(x.fim ? 'simulados-resultado' : 'simulados-fazer', { id: x.id })}">${x.fim ? 'Rever' : 'Continuar'}</a>` }); }), V.vazio('simulados', 'Nenhuma prova ainda', 'Seu primeiro resultado aparece aqui.'))) + V.paginas(c, n, 20, c.pg);
}
const campoAssunto = async (at = '') => { const l = await db.todos("SELECT area, assunto, COUNT(*) n FROM questoes WHERE ativa = 1 AND licao_id IS NULL AND assunto <> '' GROUP BY area, assunto ORDER BY assunto"); return `<select name="assunto"><option value="">Todos os assuntos</option>${AREAS.map(a => { const k = l.filter(x => x.area === a); return k.length ? `<optgroup label="${e(a)}">${k.map(x => `<option value="${e(a + '|' + x.assunto)}"${at === a + '|' + x.assunto ? ' selected' : ''}>${e(x.assunto)} (${x.n})</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`; };
const campoMaterias = () => `<fieldset class="escolhe"><legend>Matérias</legend>${AREAS.map(a => `<label class="marcar ${V.area(a)}"><input type="checkbox" name="m" value="${e(a)}"> ${e(a)}</label>`).join('')}</fieldset>`;
const campoAno = () => V.campo('Edição', `<select name="ano">${V.opcoes([['', 'Todas'], ...EN.ANOS.map(a => [a, 'ENEM ' + a]), ['opkey', 'Só as da Opkey']])}</select>`);
const campoNivel = () => V.campo('Dificuldade', `<select name="nivel">${V.opcoes([['', 'Todas'], ...TRI.NIVEIS])}</select>`);
async function montar(c, p) {
  if (!p) return V.bloco('', V.vazio('cadeado', 'Monte provas do seu jeito', 'Com a assinatura, você escolhe matérias, assunto, edição, dificuldade e quantidade.', V.btn('Ver planos', url('assinatura'))));
  return `<div class="gp"><div>${V.bloco('Escolha as questões', V.form(c, url('simulados-iniciar'), `<input type="hidden" name="tipo" value="montada">${campoMaterias()}<p class="mini">Sem marcar nada, entram todas.</p>${V.campo('Assunto', await campoAssunto(), 'Se escolher um, ele vale no lugar das matérias')}<div class="campos">${campoAno()}${campoNivel()}${V.campo('Quantidade', `<select name="qtd">${V.opcoes([5, 10, 15, 20, 30, 45, 60, 90], 20)}</select>`)}${V.campo('Tempo', `<select name="ritmo">${V.opcoes([['prova', '3 minutos por questão'], ['calmo', '5 minutos por questão'], ['rapido', '2 minutos por questão']])}</select>`)}${campoLingua(c.u)}</div><label class="marcar"><input type="checkbox" name="novas" value="1"> Só questões que ainda não fiz</label><button class="btn">Começar</button>`))}</div><div>${V.bloco('Como a dificuldade é medida', '<p>Cada questão do ENEM tem um grau de dificuldade publicado pelo Inep, calculado com as respostas de quem fez a prova. É ele que separamos em fácil, média e difícil.</p><p class="mini">As questões criadas pela Opkey não têm esse dado e só entram quando a dificuldade fica em “Todas”.</p>', { i: 'info' })}</div></div>`;
}

// ---------- antes de começar ----------
T['prova-enem'] = async c => {
  const u = c.u, p = pago(u), regras = (min, red) => `<ul class="pontos"><li>O relógio não para se você fechar a página. São ${min}.</li><li>Cada resposta é salva na hora. Se a internet cair, fica guardada no aparelho e segue quando voltar.</li><li>Dá para riscar alternativas, marcar para revisar e mudar o tamanho da letra.</li><li>Teclado: A a E responde, setas mudam de questão.</li>${red ? '<li>A redação entra no tempo do 1º dia. Escreva no papel ou em Redação.</li>' : ''}</ul>`;
  if (c.q.turma) {
    const x = (await provasTurma(u)).find(y => y.id === Number(c.q.turma)); if (!x) return c.simples('Não encontrada', 'Esta prova não existe ou não é da sua turma.', 404); if (x.sid) return c.ir(url(x.fim ? 'simulados-resultado' : 'simulados-fazer', { id: x.sid }));
    const ab = ts(x.abre) <= Date.now() && ts(x.fecha) > Date.now(), ling = x.fonte === 'enem' && ['dia1', 'LC'].includes(x.parte), min = Math.min(x.minutos, Math.floor((ts(x.fecha) - Date.now()) / 60000));
    return c.pagina(x.titulo, `<div class="gp"><div>${V.bloco('Antes de começar', `${x.texto ? `<p>${e(x.texto)}</p>` : ''}${regras(horas(Math.max(1, min)))}<p>Você pode fazer <b>uma vez</b>. ${x.gabarito === 'hora' ? 'O gabarito aparece assim que você entregar.' : `O gabarito sai em ${dataBr(x.fecha, true)}, quando a prova fecha para todos.`}</p>${ab ? V.form(c, url('simulados-iniciar'), `<input type="hidden" name="tipo" value="turma"><input type="hidden" name="prova" value="${x.id}">${ling ? campoLingua(u) : ''}<button class="btn">Começar prova</button>`) : `<p>${V.selo('sol', ts(x.abre) > Date.now() ? 'Abre em ' + dataBr(x.abre, true) : 'Encerrada')}</p>`}`)}</div><div>${V.bloco('Sobre a prova', V.lista([V.linha({ i: 'usuarios', t: x.turma, s: 'Turma' }), V.linha({ i: 'relogio', t: horas(x.minutos), s: 'Duração' }), V.linha({ i: 'agenda', t: dataBr(x.fecha, true), s: 'Entregue até' })]))}</div></div>`, { volta: [url('simulados'), 'Provas e simulados'] });
  }
  const ano = EN.ANOS.includes(Number(c.q.a)) ? Number(c.q.a) : 0; if (!ano) return c.ir(url('simulados'));
  const n = Object.fromEntries((await db.todos("SELECT prova, SUM(lingua <> 'espanhol' AND ativa = 1) n, SUM(anulada = 1 AND lingua <> 'espanhol') x FROM questoes WHERE ano = ? GROUP BY prova", [ano])).map(x => [x.prova, [Number(x.n), Number(x.x)]])), h = await db.todos("SELECT * FROM simulados WHERE usuario_id = ? AND ano = ? AND tipo = 'edicao' AND fim IS NOT NULL ORDER BY id DESC LIMIT 12", [u.id, ano]);
  const op = (k, i) => { const [t, s, ar, m] = EN.PARTES[k], q = ar.reduce((a, x) => a + (n[x]?.[0] || 0), 0); return `<label class="op ${ar.length === 1 ? V.area(EN.PROVAS[k]) : ''}"><input type="radio" name="parte" value="${k}" required${i ? '' : ' checked'}><span><b>${t}</b><small>${ar.length > 1 ? s + ', ' : ''}${q} questões, ${horas(m)}</small></span></label>`; }, an = Object.values(n).reduce((a, x) => a + x[1], 0);
  c.pagina('ENEM ' + ano, `<div class="gp"><div>${V.bloco('O que você quer fazer?', p ? V.form(c, url('simulados-iniciar'), `<input type="hidden" name="tipo" value="edicao"><input type="hidden" name="ano" value="${ano}"><fieldset class="partes"><legend>Um dia inteiro</legend>${op('dia1', 0)}${op('dia2', 1)}</fieldset><fieldset class="partes"><legend>Só uma área</legend>${['LC', 'CH', 'CN', 'MT'].map(k => op(k, 1)).join('')}</fieldset><div class="campos">${campoLingua(u)}</div><label class="marcar"><input type="checkbox" name="redacao" value="1"> Vou escrever a redação no 1º dia (mais 1 hora, total de 5h30)</label><button class="btn">Começar prova</button>`) : V.vazio('cadeado', 'Prova completa na assinatura', 'Na conta grátis você treina todo dia com 10 questões, muitas delas do ENEM.', V.btn('Ver planos', url('assinatura'))))}${h.length ? V.bloco('Suas tentativas', V.lista(h.map(x => V.linha({ i: 'simulados', t: EN.PARTES[x.parte]?.[0] || x.nome, href: url('simulados-resultado', { id: x.id }), s: dataBr(x.fim, true) + Object.entries(lerNotas(x)).map(([k, v]) => `. ${EN.NOMES[k]}: ${notaT(v)}`).join(''), d: `${x.acertos} de ${x.total}` })))) : ''}</div>
<div>${V.bloco('Como funciona', regras('4h30 no 1º dia sem a redação e 5 horas no 2º', 1), { i: 'info' })}${V.bloco('Redação de ' + ano, `<p><b>${e(EN.TEMAS_ANO[ano])}</b></p>${V.form(c, url('redacao-nova'), `<input type="hidden" name="tema" value="livre"><input type="hidden" name="livre" value="${e(EN.TEMAS_ANO[ano])}"><button class="btn vazio-b p">Escrever sobre este tema</button>`)}`, { i: 'redacao', c: 'a-redacao' })}<p class="mini">Questões do Inep, caderno azul, reproduzidas sem alteração.${an ? ` ${S.plural(an, 'questão anulada ficou', 'questões anuladas ficaram')} de fora.` : ''}</p></div></div>`, { volta: [url('simulados'), 'Provas e simulados'], sub: '1ª aplicação, com o gabarito oficial.' });
};

// ---------- começar ----------
const embaralha = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const daEdicao = (d, ano, parte, lingua) => { const ar = EN.PARTES[parte][2]; return d.todos(`SELECT id FROM questoes WHERE ano = ? AND ativa = 1 AND prova IN (${ar.map(() => '?').join(', ')}) AND lingua IN ('', ?) ORDER BY numero`, [ano, ...ar, lingua]); };
// Transforma as escolhas da tela em condição de busca. Usado pelo aluno e por quem monta prova de turma.
function filtro(c, lingua) {
  const [aa, as] = c.post('assunto', 100).split('|'), ms = [].concat(c.b.m || []).filter(x => AREAS.includes(x)), ano = c.post('ano'), nv = c.post('nivel'), w = ["q.ativa = 1 AND q.licao_id IS NULL AND q.lingua IN ('', ?)"], v = [{ 'Inglês': 'ingles', Espanhol: 'espanhol' }[as] || lingua];
  if (as && AREAS.includes(aa)) { w.push('q.area = ? AND q.assunto = ?'); v.push(aa, as); } else if (ms.length) { w.push(`q.area IN (${ms.map(() => '?').join(', ')})`); v.push(...ms); }
  if (EN.ANOS.includes(Number(ano))) { w.push('q.ano = ?'); v.push(Number(ano)); } else if (ano === 'opkey') w.push('q.ano IS NULL');
  if (Object.hasOwn(TRI.NIVEL_SQL, nv)) w.push(TRI.NIVEL_SQL[nv]);
  return { w: w.join(' AND '), v, nome: as && AREAS.includes(aa) ? as : ms.length && ms.length < 4 ? ms.join(', ') : '' };
}
T['simulados-iniciar'] = async c => {
  const t = c.post('tipo'), a = t === 'materia' ? c.post('area') : t === 'rapido' && Object.hasOwn(GRUPOS, c.post('area')) ? c.post('area') : null, uid = c.u.id, ano = Number(c.post('ano')), parte = c.post('parte');
  const lingua = Object.hasOwn(LINGUAS, c.post('lingua')) ? c.post('lingua') : c.u.lingua;
  if (!c.POST || !Object.hasOwn(TIPOS, t) || (t === 'materia' && !AREAS.includes(a)) || (t === 'edicao' && (!EN.ANOS.includes(ano) || !Object.hasOwn(EN.PARTES, parte)))) return c.ir(url('simulados'));
  let passe = 0;
  c.ir(await db.tx(async d => {
    await d.um('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [uid]); if (lingua !== c.u.lingua) await d.q('UPDATE usuarios SET lingua = ? WHERE id = ?', [lingua, uid]);
    const x = await d.um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [uid]);
    if (x) { if (R.restante(x)) { c.aviso('Termine este antes de começar outro.'); return url('simulados-fazer', { id: x.id }); } await R.finalizar(x, d); }
    if (t !== 'turma' && !pago(c.u) && !(t === 'completo' && (passe = await R.passes(uid, d) ? 1 : 0)) && (t !== 'rapido' || await d.valor("SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE() AND tipo <> 'turma' AND passe = 0", [uid]))) { c.aviso(t === 'rapido' ? 'Você já usou o simulado grátis de hoje. Amanhã tem outro, ou assine para treinar sem limite.' : 'Esse simulado faz parte da assinatura.', 'erro'); return url('assinatura'); }
    // primeiro as que o aluno ainda não viu, ou viu há mais tempo
    const VISTO = 'LEFT JOIN (SELECT i.questao_id, MAX(s.id) visto FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? GROUP BY i.questao_id) v ON v.questao_id = q.id';
    const pega = (areas, n, extra = '', xp = []) => d.todos(`SELECT q.id FROM questoes q ${VISTO} WHERE q.ativa = 1 AND q.licao_id IS NULL AND q.lingua IN ('', ?) AND q.area IN (${areas.map(() => '?').join(', ')}) ORDER BY ${extra}COALESCE(v.visto, 0), RAND() LIMIT ${n}`, [uid, lingua, ...areas, ...xp]);
    let qs = [], nome = '', limite = 0, pv = null, partes = '', edic = null, oculto = 0, ordem = false;
    if (t === 'turma') {
      pv = await d.um(`SELECT p.* FROM provas p JOIN turmas t ON t.id = p.turma_id AND t.ativa = 1 WHERE p.id = ? AND p.publicada = 1 AND p.abre <= NOW() AND p.fecha > NOW() AND ${R.NA_TURMA('p.turma_id', '?')}`, [Number(c.post('prova')) || 0, uid]); if (!pv) { c.aviso('Esta prova não está aberta para você.', 'erro'); return url('simulados'); }
      const ja = await d.um('SELECT id FROM simulados WHERE prova_id = ? AND usuario_id = ?', [pv.id, uid]); if (ja) return url('simulados-resultado', { id: ja.id });
      qs = pv.fonte === 'enem' ? await daEdicao(d, pv.ano, pv.parte, lingua) : await d.todos('SELECT questao_id id FROM prova_questoes WHERE prova_id = ? ORDER BY ordem', [pv.id]);
      nome = pv.titulo; limite = Math.max(60, Math.min(pv.minutos * 60, Math.floor((ts(pv.fecha) - Date.now()) / 1000))); oculto = pv.gabarito === 'fecha' ? 1 : 0; ordem = true; if (pv.fonte === 'enem') { edic = pv.ano; partes = pv.parte; }
    } else if (t === 'edicao') { qs = await daEdicao(d, ano, parte, lingua); nome = `ENEM ${ano}: ${EN.PARTES[parte][0]}`; limite = (EN.PARTES[parte][3] + (parte === 'dia1' && c.b.redacao ? 60 : 0)) * 60; edic = ano; partes = parte; ordem = true; }
    else if (t === 'montada') {
      const f = filtro(c, lingua), n = Math.min(90, Math.max(5, Number.parseInt(c.post('qtd'), 10) || 20));
      qs = await d.todos(`SELECT q.id FROM questoes q ${VISTO} WHERE ${f.w}${c.b.novas ? ' AND v.visto IS NULL' : ''} ORDER BY COALESCE(v.visto, 0), RAND() LIMIT ${n}`, [uid, ...f.v]); nome = 'Minha prova' + (f.nome ? ': ' + f.nome : '');
      limite = qs.length * ({ calmo: 300, rapido: 120 }[c.post('ritmo')] || 180); if (qs.length && qs.length < n) c.aviso(`Com essas escolhas há ${S.plural(qs.length, 'questão', 'questões')}. A prova ficou desse tamanho.`);
      if (!qs.length) { c.aviso('Nenhuma questão com essas escolhas. Tente outro assunto, edição ou dificuldade.', 'erro'); return url('simulados', { ver: 'montar' }); }
    } else if (t === 'enem') for (const g of Object.values(GRUPOS)) qs.push(...await pega(g, 10));
    else if (t === 'fracos') { const l = await S.fracos(uid, 8); qs = await pega(AREAS, 10, l.length ? `q.assunto NOT IN (${l.map(() => '?').join(', ')}), q.area NOT IN (${l.map(() => '?').join(', ')}), ` : '', [...l.map(x => x.assunto), ...l.map(x => x.area)]); }
    else qs = await pega(t === 'materia' ? [a] : t === 'completo' ? GRUPOS.Humanas : a ? GRUPOS[a] : AREAS, TIPOS[t][1]);
    if (!qs.length) { c.aviso('Ainda não há questões para esta prova.', 'erro'); return url('simulados'); }
    if (!ordem) embaralha(qs); limite ||= qs.length * (['completo', 'enem'].includes(t) ? 180 : 120);
    const id = (await d.q('INSERT INTO simulados (usuario_id, tipo, area, total, limite, inicio, nome, ano, parte, prova_id, oculto, passe) VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?)', [uid, t, a, qs.length, limite, nome.slice(0, 160), edic, partes, pv?.id || null, oculto, passe])).insertId;
    await d.q('INSERT INTO itens (simulado_id, ordem, questao_id) VALUES ' + qs.map(() => '(?, ?, ?)').join(', '), qs.flatMap((x, i) => [id, i + 1, x.id]));
    return url('simulados-fazer', { id });
  }));
};

// ---------- fazer ----------
const noPrazo = s => Date.now() <= ts(s.inicio) + s.limite * 1000 + 30000;
T['simulados-responder'] = async c => { // salva na hora: resposta, marcação, riscos e tempo, juntos ou separados
  const s = await meu(c); if (!s) return; const { o, r, v, x, t } = c.b, set = [], val = [];
  if (/^[0-4]$/.test(r || '')) { set.push('resposta = ?'); val.push(Number(r)); } else if (r === '-') set.push('resposta = NULL');
  if (/^[01]$/.test(v || '')) { set.push('revisar = ?'); val.push(Number(v)); }
  if (/^\d{1,2}$/.test(x || '') && Number(x) < 32) { set.push('riscos = ?'); val.push(Number(x)); }
  if (/^\d{1,5}$/.test(t || '') && Number(t)) { set.push('segundos = LEAST(segundos + ?, ?)'); val.push(Number(t), s.limite); }
  if (!c.POST || s.fim || !noPrazo(s) || !/^\d{1,3}$/.test(o || '') || !set.length) return c.res.status(409).json({ ok: false });
  await db.q(`UPDATE itens SET ${set.join(', ')} WHERE simulado_id = ? AND ordem = ?`, [...val, s.id, Number(o)]); c.res.json({ ok: true });
};
T['simulados-fazer'] = async c => {
  const s = await meu(c); if (!s) return; const id = c.id, rs = R.restante(s);
  if (s.fim) return c.ir(url('simulados-resultado', { id }));
  if (c.POST || !rs) {
    if (c.POST && noPrazo(s)) for (const [k, v] of Object.entries(c.b)) { const m = k.match(/^r\[(\d{1,3})\]$/); if (m && /^[0-4]$/.test(v)) await db.q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ? AND NOT resposta <=> ?', [Number(v), id, Number(m[1]), Number(v)]); }
    await R.finalizar(s); return c.ir(url('simulados-resultado', { id }));
  }
  const it = await db.todos('SELECT i.ordem, i.resposta, i.revisar, i.riscos, q.id, q.area, q.enunciado, q.comando, q.alternativas, q.ano, q.numero, q.lingua, q.prova FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [id]), ofi = !!s.ano, n = x => ofi ? x.numero : x.ordem, partes = ofi ? [...new Set(it.map(x => x.prova))] : [''];
  const ft = (nm, i, t, a = '') => `<button class="fer" type="button" data-fer="${nm}" aria-label="${t}" title="${t}"${a}>${i}</button>`;
  c.pagina(R.nomeSim(s), `<div class="prova-g"><form method="post" id="prova" data-id="${id}" data-salvar="${url('simulados-responder', { id })}">${c.campo}<div class="ferram" role="toolbar" aria-label="Ferramentas da prova"><span data-onde></span>${ft('menor', 'A−', 'Diminuir a letra')}${ft('maior', 'A+', 'Aumentar a letra')}${ft('foco', ic('cheia'), 'Tela cheia', ' aria-pressed="false"')}</div>${it.map(x => `<fieldset class="bloco questao" id="q${x.ordem}" data-o="${x.ordem}" data-n="${n(x)}"><legend>Questão ${n(x)} <span class="selo s-area ${V.area(ofi ? EN.PROVAS[x.prova] : x.area)}">${e(ofi ? EN.NOMES[x.prova] : x.area)}</span></legend>${V.corpo(x)}${JSON.parse(x.alternativas).map((a, k) => `<div class="op-l${x.riscos & 1 << k ? ' riscada' : ''}"><label class="op"><input type="radio" name="r[${x.ordem}]" value="${k}"${x.resposta === k ? ' checked' : ''}><b>${LETRA[k]}</b><span>${V.alt(x, a)}</span></label><button class="risca" type="button" data-risca="${k}" aria-label="Riscar alternativa ${LETRA[k]}" aria-pressed="${x.riscos & 1 << k ? 'true' : 'false'}" title="Riscar">${ic('riscar')}</button></div>`).join('')}<div class="rodape-q"><label class="marcar"><input type="checkbox" data-revisar${x.revisar ? ' checked' : ''}> Marcar para revisar</label><button class="link" type="button" data-limpa hidden>Limpar resposta</button></div>${ofi ? '' : V.credito(x)}</fieldset>`).join('')}<div class="passa" hidden><button class="btn vazio-b" type="button" data-passa="-1">${ic('volta')}Anterior</button><button class="btn" type="button" data-passa="1">Próxima${ic('seta')}</button></div></form><aside class="painel-p"><div class="relogio"><span>Tempo <b id="tempo" data-resta="${rs}">${Math.ceil(rs / 60)} min</b></span><span><b id="feitas">0</b> de ${s.total} respondidas</span><button class="link" type="button" data-fer="relogio">Esconder relógio</button></div>${V.bloco('Mapa da prova', `${partes.map(p => `${p ? `<h3 class="mapa-t">${EN.NOMES[p]}</h3>` : ''}<nav class="mapa" aria-label="Questões${p ? ' de ' + EN.NOMES[p] : ''}">${it.filter(x => !p || x.prova === p).map(x => `<a href="#q${x.ordem}">${n(x)}</a>`).join('')}</nav>`).join('')}<ul class="legenda"><li class="l-resp">Respondida</li><li class="l-rev">Para revisar</li></ul>`)}<p id="falta" class="mini" role="status"></p><button class="btn" form="prova">Finalizar e corrigir</button><p class="mini" data-salvo>Tudo é salvo na hora. Se fechar a página, o relógio continua.</p></aside></div>`, { largo: 1, js: ['prova.js'], sub: ofi ? `Inep, caderno azul${s.parte === 'dia1' || s.parte === 'LC' ? `, ${LINGUAS[it.find(x => x.lingua)?.lingua] || ''}` : ''}.` : '' });
};

// ---------- resultado ----------
const cartaoNotas = (s, por) => { const nt = lerNotas(s), k = Object.keys(nt); if (!k.length) return ''; return V.bloco('Nota estimada', `<div class="notas-g">${k.map(p => { const [, , mn, mx] = TRI.ESCALA[p], a = por[p]; return `<div class="${V.area(EN.PROVAS[p])}"><span>${EN.NOMES[p]}</span><b>${notaT(nt[p])}</b>${V.chave((nt[p] - mn) / (mx - mn) * 100, EN.NOMES[p])}<small>${a[0]} de ${a[1]} acertos</small></div>`; }).join('')}</div><p class="mini">Estimativa da Opkey com a Teoria de Resposta ao Item, o método do ENEM, e os parâmetros publicados pelo Inep. Nesse método, a nota depende de quais questões você acertou, e não só de quantas. A nota oficial só o Inep calcula.</p>`, { i: 'grafico' }); };
T['simulados-resultado'] = async c => {
  const s = await meu(c); if (!s) return; if (!s.fim) return c.ir(url('simulados-fazer', { id: c.id })); const volta = [url('simulados'), 'Provas e simulados'];
  if (segredo(s)) { const p = await db.um('SELECT fecha FROM provas WHERE id = ?', [s.prova_id]); return c.pagina('Prova entregue', V.bloco('', V.vazio('certo', 'Recebemos sua prova', `O resultado e o gabarito saem quando a prova fechar para todos${p ? ', em ' + dataBr(p.fecha, true) : ''}. Você recebe um aviso.`, V.btn('Voltar', url('simulados'), { c: 'vazio-b' }))), { volta, sub: e(s.nome) }); }
  const it = await db.todos('SELECT i.ordem, i.resposta, i.revisar, i.segundos, q.* FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [c.id]), por = {}, nv = {}, pr = {}, ofi = !!s.ano, n = x => ofi ? x.numero : x.ordem;
  for (const x of it) { const ok = x.resposta === x.correta, a = por[x.area] ??= { area: x.area, total: 0, certas: 0 }, v = TRI.nivel(x.tri_b); a.total++; if (ok) a.certas++; if (v) { const k = nv[v] ??= [0, 0]; k[1]++; if (ok) k[0]++; } if (x.prova) { const k = pr[x.prova] ??= [0, 0]; k[1]++; if (ok) k[0]++; } }
  const F = { erros: x => x.resposta !== null && x.resposta !== x.correta, branco: x => x.resposta === null, marcadas: x => x.revisar }, q = c.q.ver === 'erros' ? x => x.resposta !== x.correta : F[c.q.ver], at = q ? c.q.ver : 't', ver = q ? it.filter(q) : it, er = it.length - s.acertos, br = it.filter(F.branco).length, mc = it.filter(F.marcadas).length, seg = it.reduce((a, x) => a + x.segundos, 0), curto = it.length > 20, resp = it.length - br;
  const dem = [...it].filter(x => x.segundos).sort((a, b) => b.segundos - a.segundos).slice(0, 3), fe = it.filter(x => TRI.nivel(x.tri_b) === 'facil' && x.resposta !== x.correta).length, aba = (k, t, m) => [k, t, url('simulados-resultado', { id: c.id, ...(k === 't' ? {} : { ver: k }) }) + '#lista', m];
  const uma = x => { const ok = x.resposta === x.correta, sel = V.selo(ok ? 'certo' : 'errado', ok ? 'Acertou' : x.resposta === null ? 'Em branco' : 'Errou'), as = x.assunto ? ` <span class="selo s-area ${V.area(x.area)}">${e(x.assunto)}</span>` : '', dn = [TRI.NIVEIS.find(y => y[0] === TRI.nivel(x.tri_b))?.[1], x.segundos ? relogio(x.segundos) : ''].filter(Boolean).join(', '), dentro = `${V.corpo(x)}${V.gabarito(x, x.resposta)}${V.porque(x)}${V.credito(x)}${ok ? '' : `<p class="depois">${V.btn('Pedir outra explicação', url('tutor', { questao: x.id }), { c: 'vazio-b p', i: 'tutor' })}</p>`}`; return curto ? `<details class="bloco questao q-d ${V.area(x.area)}" id="r${x.ordem}"><summary><b>Questão ${n(x)}</b>${as}<span class="mini">${dn}</span>${sel}</summary>${dentro}</details>` : `<article class="bloco questao ${V.area(x.area)}" id="r${x.ordem}"><header class="cab"><h2>Questão ${n(x)}${as}</h2>${sel}</header>${dn ? `<p class="mini">${dn}</p>` : ''}${dentro}</article>`; };
  c.pagina('Resultado', `<section class="bloco placar"><div class="total"><b>${s.acertos}/${s.total}</b><span>${pct(s.acertos, s.total)}% de acertos em ${horas(Math.max(1, Math.round((ts(s.fim) - ts(s.inicio)) / 60000)))}</span></div>${barras(Object.values(por))}</section>${cartaoNotas(s, pr)}${er ? `<p class="aviso ok">${ic('agenda')}<span>O que você errou já está na sua agenda de revisão, a partir de amanhã.</span></p>` : ''}
${Object.keys(nv).length || seg ? `<div class="g2">${Object.keys(nv).length ? V.bloco('Por dificuldade', `<div class="barras">${TRI.NIVEIS.filter(([k]) => nv[k]).map(([k, t]) => `<div><span>${t}</span><span>${nv[k][0]} de ${nv[k][1]} (${pct(...nv[k])}%)</span>${V.chave(pct(...nv[k]), t)}</div>`).join('')}</div>${fe ? `<p class="mini depois">Comece revendo ${fe === 1 ? 'a questão fácil que você errou' : `as ${fe} questões fáceis que você errou`}. No método do ENEM, errar as fáceis pesa bastante na nota.</p>` : ''}`, { i: 'alvo' }) : ''}${seg ? V.bloco('Seu tempo', `<p><b>${relogio(Math.round(seg / Math.max(1, it.filter(x => x.segundos).length)))}</b> por questão, em média.${br ? ` ${S.plural(br, 'questão ficou', 'questões ficaram')} em branco.` : ''}</p><p class="mini">Onde você ficou mais tempo:</p>${V.lista(dem.map(x => V.linha({ t: `Questão ${n(x)}`, s: e(x.assunto || x.area), href: '#r' + x.ordem, d: `${relogio(x.segundos)} ${V.selo(x.resposta === x.correta ? 'certo' : 'errado', x.resposta === x.correta ? 'Acertou' : 'Errou')}` })))}`, { i: 'relogio' }) : ''}</div>` : ''}
${ofi ? '' : '<p class="mini">O ENEM calcula a nota pela Teoria de Resposta ao Item, então o percentual não equivale à nota da prova.</p>'}${curto ? V.bloco('Folha de respostas', `<ol class="folha">${it.map(x => `<li class="${x.resposta === x.correta ? 'certo' : x.resposta === null ? '' : 'errado'}"><a href="#r${x.ordem}"><b>${n(x)}</b> ${x.resposta === null ? '–' : LETRA[x.resposta]}${x.resposta === x.correta ? '' : `<small>${LETRA[x.correta]}</small>`}</a></li>`).join('')}</ol><p class="mini">Sua resposta. Embaixo, a correta quando você errou.</p>`) : ''}
<div id="lista">${V.abas([aba('t', 'Todas', it.length), aba('erros', 'Só os erros', er), ...(br && resp ? [aba('branco', 'Em branco', br)] : []), ...(mc ? [aba('marcadas', 'Marcadas', mc)] : [])], at)}</div>` + ver.map(uma).join('') + (ver.length ? '' : V.bloco('', V.vazio('trofeu', 'Nada nesta lista', at === 'erros' ? 'Você acertou todas as questões.' : 'Nenhuma questão com este filtro.'))), { volta, js: ['prova.js'], sub: s.nome ? e(s.nome) : '', acoes: `${er ? V.btn('Ver revisão', url('revisao'), { c: 'vazio-b', i: 'alvo' }) : ''}${V.btn('Fazer outra', url('simulados'))}` });
};

// ---------- figuras e resolução ----------
T.figura = async c => { const b = /^\d{4}$/.test(c.q.a || '') && /^\d{1,3}$/.test(c.q.k || '') ? await EN.figura(c.q.a, Number(c.q.k)) : null; if (!b) return c.res.status(404).end(); c.res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable' }).end(b); };
T.resolucao = async c => {
  const id = Number(c.b.id) || 0, eq = V.pode(c.u, 'equipe-questoes'), q = c.POST && await db.um('SELECT * FROM questoes WHERE id = ?', [id]), no = (t, st = 400) => c.res.status(st).json({ erro: t });
  if (!q) return no('Questão não encontrada.', 404);
  if (!eq && !await db.valor('SELECT COUNT(*) FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE i.questao_id = ? AND s.usuario_id = ? AND s.fim IS NOT NULL AND s.oculto = 0', [id, c.u.id]) && !await db.valor('SELECT COUNT(*) FROM respostas WHERE questao_id = ? AND usuario_id = ?', [id, c.u.id])) return no('Responda a questão antes de ver a resolução.', 403);
  if (!q.explicacao && !q.explicacao_ia) {
    if (!tutor.ligado()) return no('A resolução por IA ainda não está ligada. Pergunte a um mentor.', 503);
    if (await bloqueado('resolve:' + c.u.id, pago(c.u) ? 60 : 10, 1440)) return no('Você já pediu muitas resoluções hoje. Amanhã tem mais.', 429); await tentativa('resolve:' + c.u.id);
    const t = await tutor.resolver(q); if (!t) return no('O tutor não respondeu agora. Tente de novo em instantes.', 502);
    await db.q('UPDATE questoes SET explicacao_ia = ? WHERE id = ? AND explicacao_ia IS NULL', [t, id]); q.explicacao_ia = await db.valor('SELECT explicacao_ia FROM questoes WHERE id = ?', [id]);
  }
  c.res.json({ html: V.porque(q) });
};
// Fecha as provas de turma que passaram do prazo, libera o gabarito e avisa. Roda na rotina da plataforma.
async function fecharProvas() {
  const { notificar } = require('./notificar');
  for (const p of await db.todos('SELECT * FROM provas WHERE publicada = 1 AND encerrada = 0 AND fecha <= NOW() - INTERVAL 1 MINUTE')) {
    if (!(await db.q('UPDATE provas SET encerrada = 1 WHERE id = ? AND encerrada = 0', [p.id])).affectedRows) continue;
    for (const s of await db.todos('SELECT * FROM simulados WHERE prova_id = ?', [p.id])) {
      if (!s.fim) await R.finalizar({ ...s, oculto: 1 }); if (s.oculto) { await db.q('UPDATE simulados SET oculto = 0 WHERE id = ?', [s.id]); }
      if (s.oculto || !s.fim) await R.reveErros(s);
      await notificar(s.usuario_id, { categoria: 'estudo', titulo: 'Saiu o resultado: ' + p.titulo, texto: 'Veja sua nota, o gabarito e o que rever.', link: url('simulados-resultado', { id: s.id }), botao: 'Ver resultado', icone: 'simulados', chave: 'prova-fim:' + s.id });
    }
    if (p.por) await notificar(p.por, { categoria: 'estudo', titulo: 'Prova encerrada: ' + p.titulo, texto: 'O relatório da turma está pronto.', link: url('equipe-prova', { id: p.id }), botao: 'Ver relatório', icone: 'simulados', chave: 'prova-rel:' + p.id });
  }
}
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { filtro, daEdicao, campoAssunto, campoMaterias, campoAno, campoNivel, horas, relogio, notaT, lerNotas, provasTurma, linhaTurma, fecharProvas }, enumerable: false });

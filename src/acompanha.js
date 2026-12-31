// O que cada aluno tem direito, quem cuida dele e como a equipe acompanha. É a única fonte dessas regras em texto.
const db = require('./banco');
const { e, nl, url, real, ts, dataBr, quando, ajustes } = require('./util');
const R = require('./regras');
const V = require('./ui');
const { notificar, equipe, auditar } = require('./notificar');
const { ic } = V, T = {};
const primeiro = n => String(n || '').split(' ')[0];
const ZAP = t => 'https://wa.me/5553999428130?text=' + encodeURIComponent(t);
const HORARIO = 'de segunda a sábado, das 8h às 20h';
const n1 = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// ---------- Comparação dos planos ----------
// true = tem, '' = não tem, texto = tem com essa medida
async function tabela(u) {
  const pl = await R.planos(), at = R.planoDe(u), L = require('./tutor').LIMITE, cs = ['gratis', ...Object.keys(pl).filter(k => pl[k].valor > 0 || k === at)];
  const aula = k => !!pl[k]?.aulas, pg = k => k !== 'gratis', sim = k => ['humanas', 'completa'].includes(k);
  const linhas = [
    ['Cursos', k => pg(k) ? 'Todos' : 'TCC sem travar e aulas de demonstração'],
    ['Provas e simulados', k => pg(k) ? 'Sem limite, com ENEM 2021 a 2025' : '1 rápido por dia'],
    ['Exemplos de redação e TCC', () => true],
    ['Rascunhos de redação', () => true],
    ['Correção de redação', k => pl[k]?.correcoes ? `${pl[k].correcoes} por mês, com áudio` : 'Avulsa, paga à parte'],
    ['Desempenho', k => pg(k) ? 'Por matéria e assunto' : 'Resumo'],
    ['Tutor com IA', k => `${pg(k) ? L.plano : L.gratis} perguntas por dia`],
    ['Dúvidas nas aulas', k => pg(k) ? 'Em todos os cursos' : 'Nas aulas liberadas'],
    ['Mentor responsável', k => pg(k)],
    ['Mensagens e chamada com o mentor', k => pg(k)],
    ['Aulas particulares', k => pg(k) ? 'Conforme a agenda do mentor' : 'Avulsas, sob orçamento'],
    ['Aulas ao vivo no Google Meet', k => aula(k) ? '4 por mês' : 'Só as abertas a todos'],
    ['Gravações das aulas', k => aula(k) ? true : 'Só as abertas a todos'],
    ['Simulação do mês com revisão', k => sim(k)],
    ['Dúvidas no WhatsApp', k => ['completa', 'vip'].includes(k)],
    ['Suporte', () => true],
  ];
  const cel = v => v === true ? `<span class="tem">${ic('certo')}<span class="so-leitor">Tem</span></span>` : v ? e(v) : '<span class="nao-tem" aria-label="Não tem">-</span>';
  return `<div class="rola compara"><table><thead><tr><th scope="col"><span class="so-leitor">Recurso</span></th>${cs.map(k => `<th scope="col"${k === at ? ' class="eu"' : ''}>${e(k === 'gratis' ? 'Grátis' : pl[k].nome)}<small>${k === 'gratis' ? 'R$ 0' : pl[k].valor > 0 ? real(pl[k].valor) + ' por mês' : 'Sob consulta'}</small></th>`).join('')}</tr></thead><tbody>${linhas.map(([t, f]) => `<tr><th scope="row">${t}</th>${cs.map(k => `<td${k === at ? ' class="eu"' : ''}>${cel(f(k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// ---------- Mentor responsável ----------
const mentorDe = u => u.responsavel ? db.um("SELECT id, nome, papel, admin FROM usuarios WHERE id = ? AND (admin = 1 OR papel = 'mentor')", [u.responsavel]) : null;
const ATIVO = `(u.admin = 0 AND u.papel = 'aluno' AND ((u.plano <> 'gratis' AND u.plano_ate > NOW()) OR ${R.PEDIDO_MENTOR('u.id')}))`;
async function definir(aluno, mentor) {
  await db.q('UPDATE usuarios SET responsavel = ? WHERE id = ?', [mentor.id, aluno.id]); const dia = R.dia(0);
  await notificar(aluno.id, { categoria: 'conversas', titulo: `${primeiro(mentor.nome)} vai acompanhar seus estudos`, texto: 'Conte seu objetivo e sua data. Dá para mandar mensagem, áudio e arquivo, ou pedir uma chamada.', link: url('beneficios'), botao: 'Conhecer meu plano', icone: 'equipe', chave: `responsavel:${mentor.id}:${dia}` });
  await notificar(mentor.id, { categoria: 'conversas', titulo: 'Aluno novo com você: ' + aluno.nome, texto: 'Faça o primeiro contato e combine o ritmo da semana.', link: url('equipe-aluno', { id: aluno.id }), botao: 'Abrir ficha', icone: 'conta', chave: `meu-aluno:${aluno.id}:${dia}` });
}
// Roda a cada minuto: quem começou um plano recebe o mentor com menos alunos
async function distribuir() {
  await db.q("UPDATE usuarios SET ciclo = NULL WHERE ciclo IS NOT NULL AND (plano = 'gratis' OR plano_ate IS NULL OR plano_ate <= NOW())");
  await db.q("UPDATE usuarios u LEFT JOIN usuarios m ON m.id = u.responsavel AND (m.admin = 1 OR m.papel = 'mentor') SET u.responsavel = NULL WHERE u.responsavel IS NOT NULL AND m.id IS NULL");
  if ((await ajustes()).resp_auto === '0') return;
  for (const a of await db.todos(`SELECT u.id, u.nome FROM usuarios u WHERE u.responsavel IS NULL AND ${ATIVO} ORDER BY u.id LIMIT 50`)) {
    const m = await db.um(`SELECT m.id, m.nome, (SELECT COUNT(*) FROM usuarios u WHERE u.responsavel = m.id AND ${ATIVO}) n FROM usuarios m WHERE m.papel = 'mentor' AND m.admin = 0 ORDER BY n, m.id LIMIT 1`); if (!m) return; await definir(a, m);
  }
}

// ---------- Aluno: o que eu tenho ----------
async function situacao(u) {
  const pl = await R.planos(), k = R.planoDe(u), pg = R.pago(u), aulas = await R.temAulas(u), cor = await R.correcoesLivres(u), NT = '(a.turma_id IS NULL AND (a.aberta = 1 OR ?)) OR ' + R.NA_TURMA('a.turma_id', '?');
  const prox = await db.todos(`SELECT a.* FROM aulas a WHERE a.inicio + INTERVAL a.duracao MINUTE > NOW() AND (${NT}) ORDER BY a.inicio LIMIT 3`, [aulas ? 1 : 0, u.id]);
  const n = await db.um(`SELECT (SELECT COUNT(*) FROM cursos WHERE publicado = 1) cursos, (SELECT COUNT(*) FROM cursos k WHERE publicado = 1 AND (? OR acesso = 'gratis' OR ${R.COMPRADO('k.id')})) meus, (SELECT COUNT(*) FROM licoes l JOIN modulos m ON m.id = l.modulo_id JOIN cursos k ON k.id = m.curso_id WHERE k.publicado = 1 AND (l.video <> '' OR l.video_id IS NOT NULL) AND (? OR k.acesso = 'gratis' OR l.livre = 1 OR ${R.COMPRADO('k.id')})) videos, (SELECT COUNT(*) FROM aulas a WHERE a.gravacao_id IS NOT NULL AND (${NT})) grav, (SELECT COUNT(*) FROM aulas a WHERE a.inicio >= DATE_FORMAT(NOW(), '%Y-%m-01') AND a.inicio < DATE_FORMAT(NOW(), '%Y-%m-01') + INTERVAL 1 MONTH AND (${NT})) mes, (SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE() AND tipo <> 'turma') hoje, (SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND fim >= DATE_FORMAT(NOW(), '%Y-%m-01') AND tipo IN ('completo', 'enem', 'edicao')) grande`, [pg ? 1 : 0, u.id, pg ? 1 : 0, u.id, aulas ? 1 : 0, u.id, aulas ? 1 : 0, u.id, u.id, u.id]);
  return { pl, k, pg, aulas, cor, prox, n, passes: await R.passes(u.id), mentor: await mentorDe(u), direto: await R.comMentor(u) };
}
const falar = (c, m, t = 'Conversar', k = '') => V.form(c, url('conversas'), `<input type="hidden" name="mentor" value="${m.id}"><button class="btn ${k}">${ic('conversa')}${e(t)}</button>`);
function quemCuida(c, s) {
  if (s.mentor && s.direto) return V.bloco('Quem cuida de você', `<p class="pessoa"><span class="avatar" aria-hidden="true">${e(s.mentor.nome.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase())}</span><span><b>${e(s.mentor.nome)}</b><small>Mentor responsável</small></span></p><p class="mini">Atende ${HORARIO}. Fora disso, deixe a mensagem.</p>${falar(c, s.mentor)}`, { i: 'equipe' });
  if (s.direto) return V.bloco('Quem cuida de você', `<p>A equipe está escolhendo seu mentor. Você recebe um aviso com o nome.</p><p class="mini">Já dá para escrever: a mensagem chega a quem está atendendo.</p>${V.btn('Abrir mensagens', url('conversas'), { i: 'conversa' })}`, { i: 'equipe' });
  return V.bloco('Com quem você fala', `<p>Na conta grátis, a equipe da Opkey atende pelo <b>Suporte</b>, ${HORARIO}.</p><div class="acoes">${V.btn('Falar com a equipe', url('suporte', { cat: 'planos' }), { i: 'suporte' })}</div><p class="mini depois">O mentor responsável, com mensagens e chamada, começa quando você assina.</p>`, { i: 'equipe' });
}
T.beneficios = async c => {
  const u = c.u, s = await situacao(u), { pl, k, pg, n, cor } = s, P = pl[k], on = require('./tutor').ligado(), L = require('./tutor'), us = await L.usadas(u.id), lim = L.LIMITE[pg ? 'plano' : 'gratis'], as = await require('./mp').assinaturaAtiva(u.id);
  const sim = ['humanas', 'completa'].includes(k), it = (ok, i, t, x, d, href) => V.linha({ c: ok ? '' : 'fora-p', i: ok ? i : 'cadeado', t, s: x, d: d || '', href });
  const avul = cor.avulsas ? `${n1(cor.avulsas, 'avulsa', 'avulsas')}, sem prazo para usar` : '';
  const tem = [
    it(true, 'cursos', 'Cursos', pg ? `Todos os ${n.cursos}, com exercícios e certificado.` : `${n1(n.meus, 'curso completo', 'cursos completos')} e a aula de demonstração dos outros.`, `${n.meus} de ${n.cursos}`, url('cursos')),
    it(true, 'simulados', 'Provas e simulados', pg ? 'Sem limite. ENEM de 2021 a 2025, por matéria, pontos fracos e prova montada por você.' : 'Um simulado rápido por dia, com correção na hora.', pg ? V.selo('verde', 'Sem limite') : V.selo(n.hoje ? 'cinza' : 'verde', n.hoje ? 'Volta amanhã' : 'Disponível hoje'), url('simulados')),
    ...(s.passes ? [it(true, 'cupom', 'Simulações do combo', 'Prova completa de Humanas, 45 questões em 2h15.', V.selo('verde', n1(s.passes, 'para fazer', 'para fazer')), url('simulados'))] : []),
    cor.total || cor.avulsas ? it(true, 'redacao', 'Correção de redação', `${cor.total ? `Renova em ${dataBr(cor.renova)} e não acumula.${avul ? ` Mais ${avul}.` : ''}` : avul + '.'} Devolutiva em até ${R.PRAZO_REDACAO} horas, com nota por competência e áudio.`, cor.total ? `<span class="junto"><b>${cor.plano}</b> de ${cor.total}</span>` : `<b>${cor.avulsas}</b>`, url('redacao')) : it(false, '', 'Correção de redação', `Você escreve rascunhos à vontade. A correção vem nos planos de redação ou <a href="${url('servico', { s: 'correcao-avulsa' })}">avulsa</a>.`),
    s.direto ? it(true, 'conversa', 'Mentor direto', 'Mensagem, áudio, arquivo e chamada de voz ou vídeo.', V.selo('verde', 'Liberado'), url('conversas')) : it(false, '', 'Mentor direto', 'Uma pessoa da equipe responsável por você, com mensagens e chamada.'),
    s.direto ? it(true, 'formatura', 'Aulas particulares', 'Peça por categoria. O mentor marca conforme a agenda dele.', '', url('particulares')) : it(false, '', 'Aulas particulares', `Individuais, por vídeo. Vêm com os planos ou <a href="${url('servico', { s: 'aula-particular' })}">avulsas, sob orçamento</a>.`),
    s.aulas ? it(true, 'video', 'Aulas ao vivo', `Quatro por mês, no Google Meet. ${n.mes ? `${n1(n.mes, 'marcada', 'marcadas')} neste mês.` : 'As datas deste mês ainda vão ser marcadas. Você recebe um aviso.'}`, '', url('agenda')) : s.prox.length ? it(true, 'video', 'Aulas ao vivo', s.prox.some(a => a.turma_id) ? 'As da sua turma e as abertas a todos.' : 'As abertas a todos.', '', url('agenda')) : it(false, '', 'Aulas ao vivo', 'Quatro por mês nos planos Trilha Humanas e Mentoria Completa. Quando houver uma aula aberta a todos, você recebe um aviso.'),
    n.videos + n.grav ? it(true, 'play', 'Vídeos', [n.videos ? n1(n.videos, 'aula em vídeo nos cursos', 'aulas em vídeo nos cursos') : '', n.grav ? n1(n.grav, 'aula ao vivo gravada', 'aulas ao vivo gravadas') : ''].filter(Boolean).join(' e ') + '. O vídeo continua de onde você parou.', '', url(n.grav ? 'gravacoes' : 'cursos')) : it(true, 'play', 'Vídeos', 'As aulas dos cursos têm texto e exercícios. Quando a equipe publica um vídeo, ele aparece na própria aula. As aulas ao vivo gravadas ficam em Gravações.'),
    sim ? it(true, 'alvo', 'Simulação do mês', n.grande ? 'Feita. Combine a revisão com seu mentor nas mensagens.' : 'Faça uma prova completa neste mês e revise o resultado com seu mentor.', V.selo(n.grande ? 'verde' : 'sol', n.grande ? 'Feita' : 'Falta fazer'), url('simulados')) : '',
    it(true, 'tutor', 'Tutor com IA', on ? 'Responde na hora. Orienta, mas não escreve por você.' : 'Abre em breve. Por enquanto, mande a dúvida na própria aula.', on ? `<span class="junto"><b>${Math.max(0, lim - us)}</b> de ${lim} hoje</span>` : '', url('tutor')),
    ['completa', 'vip'].includes(k) ? it(true, 'telefone', 'Dúvidas no WhatsApp', `Atendimento ${HORARIO}.`, V.btn('Abrir', ZAP(`Olá! Sou aluno do plano ${P.nome} e tenho uma dúvida.`), { c: 'vazio-b p', fora: 1 })) : '',
    it(true, 'suporte', 'Suporte', 'Conta, pagamento e problemas técnicos.', '', url('suporte')),
  ].filter(Boolean);
  const enc = await db.todos("SELECT m.quando, m.link, m.texto, k.id, x.nome FROM mensagens m JOIN conversas k ON k.id = m.conversa_id JOIN usuarios x ON x.id = k.mentor_id WHERE k.aluno_id = ? AND m.tipo = 'meet' AND m.apagada = 0 AND m.quando > NOW() - INTERVAL 1 HOUR ORDER BY m.quando LIMIT 5", [u.id]);
  const comb = await db.todos('SELECT a.*, m.nome FROM acompanhamentos a LEFT JOIN usuarios m ON m.id = a.mentor_id WHERE a.aluno_id = ? AND a.visivel = 1 ORDER BY a.id DESC LIMIT 5', [u.id]);
  const prox = [...s.prox.map(a => [a.inicio, V.linha({ i: 'video', ac: V.area(a.area), t: a.titulo, href: url('agenda'), s: `Aula ao vivo, ${dataBr(a.inicio, true)}` })]), ...enc.map(x => [x.quando, V.linha({ i: 'conversa', t: `Encontro com ${primeiro(x.nome)}`, href: url('conversa', { id: x.id }), s: `${dataBr(x.quando, true)}${x.texto ? '. ' + e(x.texto) : ''}` })])].sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]);
  const passos = pg || s.direto ? [`<b>Conte seu objetivo.</b> Escreva para ${s.mentor ? e(primeiro(s.mentor.nome)) : 'seu mentor'}: qual prova ou entrega, qual data e quantos dias você estuda.`, `<b>Monte sua semana.</b> A <a href="${url('trilha')}">trilha</a> escolhe aulas e treinos a partir do seu resultado.`, ...(cor.total ? [`<b>Escreva.</b> Mande suas redações ao longo do mês. A devolutiva chega em até ${R.PRAZO_REDACAO} horas.`] : []), ...(s.aulas ? ['<b>Venha às aulas ao vivo.</b> A sala abre 15 minutos antes, na agenda. Se perder, veja em Gravações.'] : []), '<b>Travou? Peça uma chamada.</b> O pedido fica no topo da conversa. O mentor chama ou marca um horário no Meet.', '<b>Seu mentor acompanha.</b> Ele vê seus acertos, suas redações e quando você ficou parado, e anota os próximos passos aqui.'] : [`<b>Faça o simulado de hoje.</b> São 10 questões em 20 minutos.`, `<b>Veja onde errou.</b> As questões voltam em <a href="${url('revisao')}">Revisão</a>, no dia certo.`, '<b>Monte sua semana.</b> A trilha usa o que está liberado para você.', '<b>Quer alguém junto?</b> Ao assinar, você recebe um mentor responsável e o acesso muda na hora.'];
  c.pagina('Meu plano', `<section class="destaque"><div><p class="rot">${pg ? 'Seu plano' : 'Sua conta'}</p><h2>${k === 'gratis' ? pg ? 'Acesso da equipe' : 'Grátis' : e(P.nome)}</h2><p>${k === 'gratis' ? pg ? 'Quem é da equipe abre todo o conteúdo.' : 'Não vence e não pede cartão.' : as ? `Renova sozinho todo mês. Período atual até ${dataBr(u.plano_ate)}.` : `Vale até ${dataBr(u.plano_ate)} e não renova sozinho.`}</p>${V.btn(k === 'gratis' ? 'Ver planos' : 'Pagamento e renovação', url('assinatura'), { c: 'sol' })}</div></section>
<div class="gp"><div>${V.bloco('O que você tem', V.lista(tem))}${V.bloco(pg || s.direto ? 'Como funciona seu acompanhamento' : 'Como aproveitar a conta grátis', `<ol class="passo-n">${passos.map(x => `<li>${x}</li>`).join('')}</ol>`, { i: 'trilha' })}</div><div>${quemCuida(c, s)}${comb.length ? V.bloco('Combinados com seu mentor', comb.map(x => `<div class="nota-m"><p>${nl(x.texto)}</p><small>${e(primeiro(x.nome) || 'Equipe')}, ${dataBr(x.criado)}</small></div>`).join(''), { i: 'nota' }) : ''}${V.bloco('Próximos encontros', V.lista(prox, `<p class="mini">${s.aulas || s.direto ? 'Nada marcado agora. Você recebe um aviso quando houver.' : 'Nenhuma aula aberta marcada agora.'}</p>`), { i: 'agenda' })}${V.bloco('Compare os planos', `<p class="mini">Veja lado a lado o que muda em cada um.</p>${V.btn('Comparar', url('assinatura') + '#comparar', { c: 'vazio-b p' })}`)}</div></div>`, { sub: 'Tudo o que está liberado para você, e com quem falar.' });
};
// Resumo na visão geral
async function resumo(c) {
  const u = c.u, s = await situacao(u), l = [];
  if (!s.pg) l.push(V.linha({ i: 'simulados', t: 'Simulado rápido', d: V.selo(s.n.hoje ? 'cinza' : 'verde', s.n.hoje ? 'Volta amanhã' : 'Disponível') }));
  if (s.passes) l.push(V.linha({ i: 'cupom', t: 'Simulações do combo', href: url('simulados'), d: `<b>${s.passes}</b>` }));
  if (s.cor.total || s.cor.avulsas) l.push(V.linha({ i: 'redacao', t: 'Correções', href: url('redacao'), d: `<b>${s.cor.plano + s.cor.avulsas}</b>` }));
  if (s.direto) l.push(V.linha({ i: 'equipe', t: s.mentor ? s.mentor.nome : 'Mensagens', s: s.mentor ? 'Seu mentor' : 'A equipe está escolhendo seu mentor', d: s.mentor ? falar(c, s.mentor, 'Conversar', 'vazio-b p') : V.btn('Abrir', url('conversas'), { c: 'vazio-b p' }) }));
  return V.bloco(s.k === 'gratis' ? 'Conta grátis' : s.pl[s.k].nome, V.lista(l) + `<p class="mini depois">${s.pg ? '' : 'Cursos completos, provas do ENEM e mentor vêm com a assinatura.'}</p>`, { i: 'assinatura', a: `<a class="junto" href="${url('beneficios')}">Meu plano</a>` });
}

// ---------- Equipe: acompanhamento ----------
async function meusAlunos(m) {
  const l = await db.todos(`SELECT u.*, m.nome mentor, (SELECT MAX(dia) FROM atividade a WHERE a.usuario_id = u.id) estudo, (SELECT MAX(x.criado) FROM mensagens x JOIN conversas k ON k.id = x.conversa_id JOIN usuarios q ON q.id = x.autor_id WHERE k.aluno_id = u.id AND x.autor_id <> u.id AND x.apagada = 0) contato, (SELECT MAX(x.criado) FROM mensagens x JOIN conversas k ON k.id = x.conversa_id WHERE k.aluno_id = u.id AND x.autor_id = u.id AND x.apagada = 0) pediu, (SELECT MIN(r.enviada) FROM redacoes r WHERE r.usuario_id = u.id AND r.status = 'enviada') texto, EXISTS (SELECT 1 FROM assinaturas s WHERE s.usuario_id = u.id AND s.status = 'authorized') renova FROM usuarios u LEFT JOIN usuarios m ON m.id = u.responsavel WHERE ${ATIVO}${m === null ? '' : m ? ' AND u.responsavel = ' + Number(m) : ' AND u.responsavel IS NULL'} ORDER BY u.id DESC LIMIT 300`), h = 36e5, ag = Date.now();
  return l.map(a => { const s = []; const add = (p, k, t) => s.push([p, k, t]);
    if (a.pediu && (!a.contato || a.pediu > a.contato)) add(4, 'erro', 'Esperando resposta'); else if (!a.contato) add(4, 'sol', 'Falta o primeiro contato');
    if (a.texto && ag - ts(a.texto) > R.PRAZO_REDACAO * h) add(5, 'erro', 'Redação atrasada');
    if (!a.estudo || ag - ts(a.estudo + ' 12:00:00') > 7 * 24 * h) { if (ag - ts(a.criado) > 3 * 24 * h) add(3, 'sol', a.estudo ? 'Parado há mais de 7 dias' : 'Ainda não estudou'); }
    if (!a.renova && R.planoDe(a) !== 'gratis' && ts(a.plano_ate) - ag < 7 * 24 * h) add(2, 'cinza', 'Plano acaba em ' + dataBr(a.plano_ate));
    return { ...a, s, peso: s.reduce((x, y) => x + y[0], 0) }; }).sort((a, b) => b.peso - a.peso);
}
const mentoresL = () => db.todos("SELECT id, nome FROM usuarios WHERE papel = 'mentor' AND admin = 0 ORDER BY nome");
T['equipe-acompanhar'] = async c => {
  const adm = !!c.u.admin, ms = adm ? await mentoresL() : [], q = String(c.q.m ?? ''), alvo = !adm ? c.u.id : q === 'sem' ? 0 : /^\d+$/.test(q) ? Number(q) : null, l = await meusAlunos(alvo), pl = await R.planos(), so = c.q.ver !== 'todos', v = so ? l.filter(a => a.s.length) : l, base = x => url(c.p, { ...(q ? { m: q } : {}), ...x });
  c.pagina('Acompanhamento', `${adm ? `<form class="linha-f"><label>Mentor<select name="m">${V.opcoes([['', 'Todos os alunos'], ['sem', 'Sem mentor'], [c.u.id, 'Comigo'], ...ms.map(m => [m.id, m.nome])], q)}</select></label><button class="btn vazio-b">Filtrar</button></form>` : ''}${V.abas([['', 'Precisam de você', base({}), l.filter(a => a.s.length).length], ['todos', 'Todos', base({ ver: 'todos' })]], so ? '' : 'todos')}<div class="gp"><div>${V.bloco('', V.lista(v.map(a => V.linha({ i: 'conta', t: a.nome, href: url('equipe-aluno', { id: a.id }), s: `${e(R.planoDe(a) === 'gratis' ? 'Serviço contratado' : pl[R.planoDe(a)].nome)}${adm ? `, ${a.mentor ? 'com ' + e(a.mentor) : 'sem mentor'}` : ''}. ${a.contato ? 'Último contato ' + quando(a.contato) : 'Nenhum contato'}`, d: a.s.map(x => V.selo(x[1], x[2])).join('') })), V.vazio('certo', so ? 'Todo mundo em dia' : 'Nenhum aluno por aqui', so ? 'Ninguém precisa de contato agora.' : 'Os alunos chegam quando um plano ou uma mentoria começa.')))}</div><div>${V.bloco('Como acompanhar', `<ol class="passo-n"><li>No primeiro dia, escreva e pergunte o objetivo, a data e os dias livres.</li><li>Uma vez por semana, olhe esta lista e chame quem parou.</li><li>Depois de cada conversa, anote o combinado na ficha. O aluno vê em Meu plano.</li><li>Corrija as redações em até ${R.PRAZO_REDACAO} horas.</li><li>Uma vez por mês, revise a simulação junto com o aluno.</li></ol>`, { i: 'info' })}</div></div>`, { sub: 'Quem está com você e o que precisa de atenção.' });
};
// Bloco que entra na ficha do aluno
async function naFicha(c, a) {
  if (a.papel !== 'aluno' || !V.pode(c.u, 'equipe-acompanhar')) return ''; const m = await mentorDe(a), l = await db.todos('SELECT x.*, m.nome FROM acompanhamentos x LEFT JOIN usuarios m ON m.id = x.mentor_id WHERE x.aluno_id = ? ORDER BY x.id DESC LIMIT 20', [a.id]), x = url('equipe-nota', { id: a.id }), h = k => `<input type="hidden" name="acao" value="${k}">`;
  return V.bloco('Acompanhamento', `<p>${m ? `Mentor responsável: <b>${e(m.nome)}</b>` : 'Sem mentor responsável.'}</p>${c.u.admin ? V.form(c, x, `${h('mentor')}<label>Trocar mentor<select name="mentor">${V.opcoes([['', 'Nenhum'], [c.u.id, `${c.u.nome} (gestão)`], ...(await mentoresL()).map(y => [y.id, y.nome])], m?.id ?? '')}</select></label><button class="btn vazio-b p">Salvar</button>`, { c: 'linha-f' }) : m?.id === c.u.id ? '' : V.form(c, x, `${h('mentor')}<input type="hidden" name="mentor" value="${c.u.id}"><button class="btn vazio-b p">Assumir este aluno</button>`)}
${V.form(c, x, `${h('nota')}${V.campo('Anotar', '<textarea name="texto" rows="3" maxlength="1500" required placeholder="Próximo passo, data combinada, dificuldade"></textarea>')}<label class="marcar"><input type="checkbox" name="visivel" value="1" checked> Mostrar ao aluno em Meu plano</label><button class="btn p">Salvar anotação</button>`, { c: 'depois' })}${l.map(y => `<div class="nota-m"><p>${nl(y.texto)}</p><small>${e(y.nome || 'Equipe')}, ${dataBr(y.criado, true)} ${V.selo(y.visivel ? 'verde' : 'cinza', y.visivel ? 'O aluno vê' : 'Só a equipe')}</small>${y.mentor_id === c.u.id || c.u.admin ? V.form(c, x, `${h('apagar')}<input type="hidden" name="nota" value="${y.id}"><button class="link no">Apagar</button>`) : ''}</div>`).join('')}`, { i: 'equipe' });
}
T['equipe-nota'] = async c => {
  const a = await db.um("SELECT * FROM usuarios u WHERE id = ? AND admin = 0 AND papel = 'aluno'", [c.id]); if (!a) return c.simples('Não encontrado', 'Este aluno não existe.', 404); const volta = url('equipe-aluno', { id: a.id }), k = c.post('acao'); if (!c.POST) return c.ir(volta);
  if (k === 'mentor') {
    const q = Number(c.post('mentor')) || 0, m = q && await db.um("SELECT id, nome FROM usuarios WHERE id = ? AND (papel = 'mentor' OR admin = 1)", [q]); if (q && (!m || (!c.u.admin && m.id !== c.u.id))) { c.aviso('Escolha um mentor da lista.', 'erro'); return c.ir(volta); }
    if ((m?.id || null) !== a.responsavel) { if (m) await definir(a, m); else await db.q('UPDATE usuarios SET responsavel = NULL WHERE id = ?', [a.id]); await auditar(c, 'Mudou mentor', `${a.nome}: ${m ? m.nome : 'nenhum'}`); } c.aviso(m ? `${primeiro(m.nome)} agora acompanha ${primeiro(a.nome)}.` : 'Aluno sem mentor.');
  } else if (k === 'nota') {
    const t = c.post('texto', 1500); if (t.length < 3) { c.aviso('Escreva a anotação.', 'erro'); return c.ir(volta); } const vis = c.post('visivel') === '1' ? 1 : 0, id = (await db.q('INSERT INTO acompanhamentos (aluno_id, mentor_id, texto, visivel, criado) VALUES (?, ?, ?, ?, NOW())', [a.id, c.u.id, t, vis])).insertId;
    if (vis) await notificar(a.id, { categoria: 'conversas', titulo: `${primeiro(c.u.nome)} anotou um combinado`, texto: t.slice(0, 200), link: url('beneficios'), botao: 'Ver', icone: 'nota', chave: 'combinado:' + id }); c.aviso(vis ? 'Anotação salva. O aluno foi avisado.' : 'Anotação salva, só para a equipe.');
  } else if (k === 'apagar') { await db.q('DELETE FROM acompanhamentos WHERE id = ? AND aluno_id = ?' + (c.u.admin ? '' : ' AND mentor_id = ' + Number(c.u.id)), [Number(c.post('nota')) || 0, a.id]); c.aviso('Anotação apagada.'); }
  return c.ir(volta);
};
// Resumo para a gestão: o que foi prometido e o que falta entregar
async function entrega() {
  const n = await db.um(`SELECT (SELECT COUNT(*) FROM usuarios u WHERE ${ATIVO}) ativos, (SELECT COUNT(*) FROM usuarios u WHERE ${ATIVO} AND u.responsavel IS NULL) sem, (SELECT COUNT(*) FROM usuarios u WHERE u.admin = 0 AND u.papel = 'aluno' AND u.plano IN ('humanas', 'completa') AND u.plano_ate > NOW()) comaula, (SELECT COUNT(*) FROM aulas WHERE turma_id IS NULL AND inicio >= DATE_FORMAT(NOW(), '%Y-%m-01') AND inicio < DATE_FORMAT(NOW(), '%Y-%m-01') + INTERVAL 1 MONTH) aulas, (SELECT COUNT(*) FROM redacoes WHERE status = 'enviada' AND enviada < NOW() - INTERVAL ${R.PRAZO_REDACAO} HOUR) atraso, (SELECT COUNT(*) FROM redacoes WHERE status = 'enviada') fila`);
  const it = (ok, t, s, h) => V.linha({ i: ok ? 'certo' : 'alerta', t, s, href: h, d: V.selo(ok ? 'verde' : 'sol', ok ? 'Em dia' : 'Atenção') });
  return V.bloco('Entrega dos planos', V.lista([it(!n.sem, 'Mentor responsável', n.sem ? `${n1(n.sem, 'aluno pagante sem mentor', 'alunos pagantes sem mentor')}. Convide um mentor em Equipe ou escolha na ficha.` : `${n1(n.ativos, 'aluno acompanhado', 'alunos acompanhados')}`, url('equipe-acompanhar', n.sem ? { m: 'sem', ver: 'todos' } : null)), it(!n.comaula || n.aulas >= 4, 'Aulas ao vivo do mês', `${n.aulas} de 4 marcadas${n.comaula ? `, para ${n1(n.comaula, 'aluno', 'alunos')}` : '. Ninguém tem plano com aulas agora'}`, url('equipe-aulas')), it(!n.atraso, 'Redações no prazo', n.atraso ? `${n1(n.atraso, 'passou', 'passaram')} de ${R.PRAZO_REDACAO} horas` : n1(n.fila, 'na fila', 'na fila'), url('equipe-redacoes'))]), { i: 'alvo' });
}
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { tabela, distribuir, resumo, naFicha, entrega, mentorDe, falar }, enumerable: false });

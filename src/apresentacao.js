// Telas do modo apresentação: painel do dono, escolha de papel, sala simulada e pagamento simulado.
const db = require('./banco');
const D = require('./demo');
const { e, url, site, real, dataBr, ts } = require('./util');
const V = require('./ui');
const { ic } = V, T = {}, F = {};
const EX = () => require('./exemplos');
const primeiro = n => String(n || '').split(' ')[0], inic = n => String(n || '').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
const PAPEIS = [['gestao', 'Gestão', 'Alunos, faturamento, relatórios e entrega dos planos', 'grafico'], ['mentor', 'Mentora', 'Marina: redações, turmas, aulas e acompanhamento', 'equipe'], ['tutor', 'Tutor', 'Lucas: só as turmas dele', 'usuarios'], ['aluno', 'Aluna com plano', 'Júlia: Mentoria Completa, com tudo liberado', 'formatura'], ['gratis', 'Aluno grátis', 'Pedro: conta sem plano, criada há 6 dias', 'conta']];
const COOKIE = { httpOnly: true, sameSite: 'lax', secure: site().startsWith('https://'), path: '/app' };
// ---------- Gestão, no sistema de verdade ----------
T['admin-apresentacao'] = async c => {
  if (c.POST) {
    const a = c.post('acao');
    if (a === 'criar') { await EX().marca('demo_auto', '1'); EX().semear().catch(x => { console.error('Opkey: exemplos: ' + (x.stack || x)); }); await new Promise(k => setTimeout(k, 400)); c.aviso('Montando os dados de exemplo. Leva cerca de um minuto.'); }
    if (a === 'apagar') { if ((await EX().situacao()).andando) c.aviso('Espere a montagem terminar.', 'erro'); else { await EX().apagar(); c.aviso('Dados de exemplo apagados.'); } }
    if (a === 'link') { await D.novoSegredo(); c.aviso('Os links antigos pararam de funcionar.'); }
    return c.ir(url(c.p));
  }
  const s = await EX().situacao(), lk = s.feito ? site() + url('demo', { p: await D.passe(7) }) : '', acao = (k, t, cl = '') => V.form(c, url(c.p), `<button class="btn ${cl}" name="acao" value="${k}">${t}</button>`);
  c.pagina('Apresentação', `<div class="gp"><div>${V.bloco('Plataforma com dados de exemplo', s.andando ? `${V.vazio('relogio', 'Montando os dados', (s.etapa || 'Começando') + '. Esta página atualiza sozinha.')}<span data-espera></span>` : s.feito ? `<p>Pronta desde ${dataBr(s.feito, true)}. São 236 alunos inventados, com turmas, trabalhos, provas, redações, conversas e um ano de pagamentos.</p><p class="mini">As datas se renovam sozinhas a cada 7 dias, de madrugada. Se alguém mexeu nos dados, toque em Atualizar.</p><div class="acoes"><a class="btn" href="${lk}" target="_blank" rel="noopener">${ic('play')}Abrir apresentação</a>${acao('criar', 'Atualizar os dados', 'vazio-b')}</div>` : `<p>Cria uma cópia da plataforma cheia de alunos, turmas e pagamentos inventados, para você mostrar a clientes e parceiros.</p>${acao('criar', 'Criar dados de exemplo')}`)}
${s.feito && !s.andando ? V.bloco('Link para enviar', `<p>Quem abrir entra direto na apresentação, sem senha, e escolhe o papel que quer ver. Vale por 7 dias.</p><label>Link<input value="${e(lk)}" readonly data-seleciona></label>${acao('link', 'Cancelar links antigos', 'vazio-b p')}`, { i: 'link' }) : ''}</div><div>${V.bloco('Bom saber', '<ul class="pontos"><li>Os exemplos ficam separados. Seus alunos, pagamentos e relatórios de verdade não mudam.</li><li>Nada sai da apresentação: não envia e-mail, não cobra e não chama o Google.</li><li>Uma faixa no topo avisa que os dados são de exemplo. Ela não pode ser retirada, para ninguém confundir com resultado real.</li></ul>', { i: 'info' })}${s.feito && !s.andando ? `<details class="fim-perigo"><summary>Apagar os exemplos</summary>${acao('apagar', 'Apagar', 'perigo p')}</details>` : ''}</div></div>`, { sub: 'Mostre a Opkey cheia, sem mexer nos dados reais.' });
};
// ---------- Entrada ----------
const cartoes = (c, at = '') => `<div class="papeis">${PAPEIS.map(([k, t, x, i]) => V.form(c, url('demo-entrar'), `<button name="quem" value="${k}"${k === at ? ' aria-current="true"' : ''}><span class="bola">${ic(i)}</span><span><b>${t}</b><small>${x}</small></span></button>`)).join('')}</div>`;
F.demo = async c => {
  const p = String(c.q.p || ''); if (!await D.valido(p) || !(await EX().situacao()).feito) return c.simples('Link vencido', 'Peça um link novo para quem mostrou a plataforma.', 404);
  c.res.cookie('opk_demo', p, { ...COOKIE, maxAge: 7 * 864e5 }); return c.ir(url('demo-entrar'));
};
F['demo-entrar'] = async c => {
  if (!D.ativo()) return c.ir('/app/'); const id = EX().PESSOAS[c.post('quem')];
  if (c.POST && id) { const u = await db.um('SELECT * FROM usuarios WHERE id = ?', [id]); if (u) { await c.entrar(u); return c.ir(url(u.admin ? 'admin' : V.ehEquipe(u) ? 'equipe' : 'painel')); } }
  c.fora('Quem você quer ser?', `<p>Esta é uma apresentação da Opkey, com alunos, valores e conversas inventados. Troque de papel quando quiser, pela faixa do topo.</p>${cartoes(c)}`, 200, { c: 'larga' });
};
F['demo-sair'] = async c => { c.res.clearCookie('opk_demo', COOKIE); c.res.clearCookie('opk_sessao_d', { path: '/' }); return c.res.redirect(303, '/'); };
const faixa = c => !D.ativo() ? '' : `<div class="faixa"><b>Apresentação</b><span>Dados de exemplo</span><details><summary>Trocar de papel</summary>${cartoes(c, Object.entries(EX().PESSOAS).find(x => x[1] === c.u?.id)?.[0])}</details><a href="${url('demo-sair')}">Sair</a></div>`;
// ---------- Pagamento simulado ----------
T['demo-pagar'] = async c => {
  if (!D.ativo()) return c.ir(url('assinatura')); const [t, n] = String(c.q.ref || '').split('-'), id = Number(n) || 0, tab = { compra: 'compras', pedido: 'pedidos', assina: 'assinaturas' }[t], x = tab && await db.um(`SELECT * FROM ${tab} WHERE id = ? AND usuario_id = ?`, [id, c.u.id]); if (!x) return c.ir(url('assinatura'));
  if (c.POST) { await require('./mp').simular(t, x, c.post('meio')); return c.ir(t === 'compra' ? url('pagamento', { id }) : t === 'pedido' ? url('pedido', { id }) : url('beneficios')); }
  c.pagina('Pagamento simulado', `<div class="gp"><div>${V.bloco('Escolha como pagar', V.form(c, url(c.p, { ref: c.q.ref }), `<div class="opcoes">${(t === 'assina' ? [['cartão', 'Cartão, com renovação automática']] : [['Pix', 'Pix'], ['cartão', 'Cartão'], ['boleto', 'Boleto']]).map(([k, n], i) => `<label class="op"><input type="radio" name="meio" value="${k}"${i ? '' : ' checked'}><b>${n}</b></label>`).join('')}</div><button class="btn">Simular pagamento aprovado</button>`))}</div><div>${V.bloco('Resumo', `<p><b>${e(x.nome || 'Assinatura mensal')}</b></p><p class="preco"><b>${real(x.valor)}</b></p><p class="mini">No sistema real, esta etapa acontece no Mercado Pago.</p>`)}</div></div>`);
};
// ---------- Sala de aula e chamada simuladas ----------
const FALAS_AULA = [[4, 'a', 'Boa noite!'], [9, 'a', 'O áudio está ótimo'], [15, 'm', 'Boa noite, turma! Podem mandar dúvidas por aqui.'], [24, 'a', 'Finalidade é a mesma coisa que objetivo?'], [31, 'm', 'Isso: para que a ação serve.'], [44, 'a', 'O detalhamento pode ser do agente?'], [52, 'm', 'Pode, sim. De qualquer um dos quatro.'], [64, 'a', 'Agora entendi por que perdi 40 pontos'], [75, 'm', 'Vou deixar o exercício na agenda da turma.'], [90, 'a', 'Obrigada, Marina!']];
const VID = { Redação: 'proposta-de-intervencao', História: 'era-vargas', Geografia: 'urbanizacao', Filosofia: 'contratualistas', 'TCC e pesquisa': 'tema-do-tcc', Matemática: 'porcentagem', Biologia: 'fotossintese' };
T.sala = async c => {
  if (!D.ativo()) return c.ir(url('agenda')); let d, volta;
  if (c.q.k) {
    const k = await db.um('SELECT k.*, a.nome aluno, m.nome mentor FROM conversas k JOIN usuarios a ON a.id = k.aluno_id JOIN usuarios m ON m.id = k.mentor_id WHERE k.id = ? AND ? IN (k.aluno_id, k.mentor_id)', [Number(c.q.k) || 0, c.u.id]); if (!k) return c.ir(url('conversas')); const ment = k.mentor_id === c.u.id, outro = ment ? k.aluno : k.mentor; volta = url(ment ? 'equipe-conversa' : 'conversa', { id: k.id });
    if (c.POST) { const s = Math.min(7200, Math.max(5, Number(c.post('s')) || 60)), m = Math.max(1, Math.round(s / 60)); await db.q("INSERT INTO mensagens (conversa_id, tipo, texto, criado) VALUES (?, 'evento', ?, NOW())", [k.id, `Chamada de vídeo, ${m} min`]); await db.q('UPDATE conversas SET atualizado = NOW() WHERE id = ?', [k.id]); await db.q("INSERT INTO chamadas (conversa_id, de_id, tipo, status, criado, atendida, fim) VALUES (?, ?, 'video', 'encerrada', NOW() - INTERVAL ? SECOND, NOW() - INTERVAL ? SECOND, NOW())", [k.id, k.mentor_id, s, s]); return c.ir(volta); }
    d = { um: 1, titulo: `Chamada com ${primeiro(outro)}`, outro: { nome: outro, ini: inic(outro) }, audio: ment ? '' : url('filme', { f: 'chamada' }), falas: ment ? [[4, 'a', 'Oi! Consegue me ouvir?'], [12, 'a', 'Fiquei com dúvida na introdução']] : [[3, 'm', 'Já te mando o modelo aqui no chat'], [18, 'm', 'Repertório, tema e tese. Nessa ordem.']], gente: [outro] };
  } else {
    const a = await db.um('SELECT * FROM aulas WHERE id = ?', [Number(c.q.a) || 0]), m = await db.um("SELECT nome FROM usuarios WHERE id = COALESCE((SELECT p.usuario_id FROM turma_pessoas p JOIN usuarios u ON u.id = p.usuario_id AND u.papel = 'mentor' WHERE p.turma_id = ? LIMIT 1), IF(? = 'Matemática', 5, IF(? = 'Biologia', 6, IF(? = 'Redação', 2, 3))))", [a?.turma_id || 0, a?.area || '', a?.area || '', a?.area || '']); volta = url(V.ehEquipe(c.u) ? 'equipe-aulas' : 'agenda'); if (c.POST) return c.ir(volta);
    const g = await db.todos(a?.turma_id ? 'SELECT u.nome FROM turma_pessoas p JOIN usuarios u ON u.id = p.usuario_id WHERE p.turma_id = ? AND u.papel = \'aluno\' AND u.id <> ? ORDER BY u.id LIMIT 23' : "SELECT nome FROM usuarios WHERE papel = 'aluno' AND admin = 0 AND plano IN ('humanas', 'completa') AND ? = 0 AND id <> ? ORDER BY id LIMIT 23", [a?.turma_id || 0, c.u.id]);
    d = { titulo: a?.titulo || 'Sala de teste', video: url('filme', { f: VID[a?.area] || 'proposta-de-intervencao' }), mentor: { nome: m?.nome || 'Marina Alves', ini: inic(m?.nome || 'Marina Alves') }, falas: FALAS_AULA.map(([t, q, x]) => [t, q, x.replace('Marina', primeiro(m?.nome || 'Marina'))]), gente: g.map(x => x.nome) };
  }
  const b = (n, i, t, cl = '') => `<button type="button" class="ch-b ${cl}" data-s="${n}" aria-pressed="false">${ic(i)}<span>${t}</span></button>`;
  c.fora(d.titulo, `<div class="sala${d.um ? ' dois' : ''}" data-sala="${e(JSON.stringify({ ...d, eu: { nome: c.u.nome, ini: inic(c.u.nome) } }))}"><header><div><b>${e(d.titulo)}</b><small>Sala simulada, para apresentação</small></div><span data-tempo>0:00</span></header><div class="palco">${d.um ? `<div class="grande" data-fala><span class="avatar">${d.outro.ini}</span><b>${e(d.outro.nome)}</b></div>${d.audio ? `<audio src="${d.audio}" data-midia></audio>` : ''}` : `<video src="${d.video}" data-midia playsinline></video><p class="quem">${ic('tela')}${e(d.mentor.nome)} está mostrando a tela</p>`}<button type="button" class="btn sol entra" data-entra>${ic('play')}Entrar na sala</button></div><div class="tiras" data-tiras></div><aside class="papo-s" data-papo-s><h2>Conversa</h2><div data-falas aria-live="polite"></div><form data-manda><label><span class="so-leitor">Mensagem</span><input maxlength="200" placeholder="Escreva para a sala" autocomplete="off"></label><button class="btn" aria-label="Enviar">${ic('enviar')}</button></form></aside><nav class="ch-n" aria-label="Controles da sala">${b('mic', 'mic', 'Microfone')}${b('cam', 'video', 'Câmera')}${b('mao', 'alvo', 'Mão')}${b('papo', 'conversa', 'Conversa')}<form method="post" action="${url('sala', c.q.k ? { k: c.q.k } : { a: c.q.a || 0 })}">${c.campo}<input type="hidden" name="s" value="0"><button class="ch-b ch-f">${ic('telefone')}<span>Sair</span></button></form></nav></div><script src="/app/sala.js?v=${V.VERSAO}"></script>`, 200, { c: 'em-chamada em-sala', semMarca: 1, semTitulo: 1, tema: 'escuro' });
};
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { fora: F, faixa }, enumerable: false });

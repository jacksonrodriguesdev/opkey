const db = require('./banco');
const { e, nl, url, real, dataBr, quando, bloqueado, tentativa } = require('./util');
const R = require('./regras');
const M = require('./mp');
const V = require('./ui');
const { notificar, equipe, naoLidas } = require('./notificar');
const arquivos = require('./arquivos');
const tutor = require('./tutor');
const { ic } = V;
const T = {};
const CATS = [['conta', 'Conta e acesso'], ['pagamentos', 'Pagamentos'], ['conteudo', 'Cursos e simulados'], ['redacao', 'Redação'], ['aulas', 'Aulas ao vivo'], ['outro', 'Outro assunto']];
const anexo = async id => { const a = id && await db.um('SELECT * FROM arquivos WHERE id = ?', [id]); return a ? `<a class="anexo" href="${url('arquivo', { id })}">${ic('anexo')}${e(a.nome)} (${arquivos.tam(a.tamanho)})</a>` : ''; };
const campoArq = `<label>Anexo (opcional)<small>${arquivos.ACEITOS}</small><input type="file" name="arquivo"></label>`;

// ---------- Notificações ----------
const itemNt = (c, n) => `<li class="nt ${n.lida ? '' : 'nova'}"><span class="bola">${ic(n.icone)}</span><div><b>${e(n.titulo)}</b><p>${e(n.texto)}</p><div class="faz"><time>${quando(n.criado)}</time>${n.link ? `<a href="${url('notificacoes-abrir', { id: n.id })}">${e(n.botao || 'Abrir')}</a>` : ''}${V.form(c, url('notificacoes'), `<input type="hidden" name="id" value="${n.id}">${n.lida ? '' : '<button class="link" name="acao" value="lida">Marcar como lida</button> '}<button class="link" name="acao" value="apagar">Apagar</button>`)}</div></div></li>`;
T.notificacoes = async c => {
  const uid = c.u.id;
  if (c.POST) {
    const a = c.post('acao'), id = Number.parseInt(c.post('id'), 10) || 0;
    if (a === 'todas') await db.q('UPDATE notificacoes SET lida = NOW() WHERE usuario_id = ? AND lida IS NULL', [uid]); else if (a === 'lida') await db.q('UPDATE notificacoes SET lida = NOW() WHERE id = ? AND usuario_id = ? AND lida IS NULL', [id, uid]);
    // com chave, só some da lista: a chave precisa ficar para o aviso não voltar
    else if (a === 'apagar') { await db.q('DELETE FROM notificacoes WHERE id = ? AND usuario_id = ? AND chave IS NULL', [id, uid]); await db.q("UPDATE notificacoes SET lida = COALESCE(lida, NOW()), categoria = 'oculta' WHERE id = ? AND usuario_id = ?", [id, uid]); }
    return c.req.get('x-opkey') ? c.res.json({ ok: true }) : c.ir(url('notificacoes', c.q.ver ? { ver: c.q.ver } : null));
  }
  const so = c.q.ver === 'novas', n = await naoLidas(uid), w = "usuario_id = ? AND categoria <> 'oculta'" + (so ? ' AND lida IS NULL' : ''), tot = await db.valor(`SELECT COUNT(*) FROM notificacoes WHERE ${w}`, [uid]), l = await db.todos(`SELECT * FROM notificacoes WHERE ${w} ORDER BY id DESC LIMIT 20 OFFSET ${(c.pg - 1) * 20}`, [uid]);
  c.pagina('Notificações', V.abas([['', 'Todas', url('notificacoes')], ['novas', 'Não lidas', url('notificacoes', { ver: 'novas' }), n]], so ? 'novas' : '') + (l.length ? `<ul class="bloco">${l.map(x => itemNt(c, x)).join('')}</ul>${V.paginas(c, tot, 20, c.pg)}` : V.bloco('', V.vazio('sino', so ? 'Tudo lido' : 'Nenhuma notificação', 'As novidades dos seus estudos aparecem aqui.'))), { acoes: `${n ? V.form(c, url('notificacoes'), '<button class="btn vazio-b" name="acao" value="todas">Marcar todas como lidas</button>') : ''}${V.btn('Escolher o que recebo', url('conta') + '#avisos', { c: 'vazio-b', i: 'ajustes' })}` });
};
T['notificacoes-json'] = async c => {
  const uid = c.u.id, d = Number.parseInt(c.q.desde, 10) || 0, f = x => ({ id: x.id, titulo: x.titulo, texto: x.texto, link: x.link, botao: x.botao, lida: !!x.lida, quando: quando(x.criado) });
  const l = await db.todos("SELECT * FROM notificacoes WHERE usuario_id = ? AND categoria <> 'oculta' ORDER BY id DESC LIMIT 12", [uid]);
  c.res.json({ naoLidas: await naoLidas(uid), ultima: l[0]?.id || 0, novas: l.filter(x => x.id > d && !x.lida).map(f), lista: l.map(f) });
};
T['notificacoes-abrir'] = async c => { const n = await db.um('SELECT * FROM notificacoes WHERE id = ? AND usuario_id = ?', [c.id, c.u.id]); if (n) await db.q('UPDATE notificacoes SET lida = COALESCE(lida, NOW()) WHERE id = ?', [n.id]); c.ir(n?.link || url('notificacoes')); };

// ---------- Suporte ----------
T.suporte = async c => {
  if (c.POST) {
    const a = c.post('assunto', 140), t = c.post('texto', 4000), k = CATS.some(x => x[0] === c.post('categoria')) ? c.post('categoria') : 'outro'; if (a.length < 3 || t.length < 5) { c.aviso('Escreva o assunto e conte o que aconteceu.', 'erro'); return c.ir(url('suporte')); }
    if (await db.valor('SELECT COUNT(*) FROM chamados WHERE usuario_id = ? AND criado > NOW() - INTERVAL 1 DAY', [c.u.id]) >= 8) { c.aviso('Você já abriu vários chamados hoje. Continue em um deles.', 'erro'); return c.ir(url('suporte')); }
    const f = await arquivos.guardar(c); if (f.erro) { c.aviso(f.erro, 'erro'); return c.ir(url('suporte')); }
    const id = (await db.q('INSERT INTO chamados (usuario_id, assunto, categoria, criado, atualizado) VALUES (?, ?, ?, NOW(), NOW())', [c.u.id, a, k])).insertId; await db.q('INSERT INTO chamado_msgs (chamado_id, usuario_id, texto, arquivo_id, criado) VALUES (?, ?, ?, ?, NOW())', [id, c.u.id, t, f.id || null]);
    await equipe(['atendimento'], { categoria: 'suporte', titulo: 'Chamado novo: ' + a, texto: `${c.u.nome}: ${t}`, link: url('equipe-chamado', { id }), botao: 'Responder', icone: 'suporte', canais: ['painel', 'email'], chave: 'chamado:' + id }); c.aviso('Chamado aberto. Você recebe um aviso quando respondermos.'); return c.ir(url('chamado', { id }));
  }
  const l = await db.todos('SELECT * FROM chamados WHERE usuario_id = ? ORDER BY atualizado DESC LIMIT 50', [c.u.id]), aj = await db.todos('SELECT * FROM ajuda ORDER BY ordem, id');
  c.pagina('Suporte', `<div class="gp"><div>${V.bloco('Respostas rápidas', aj.map(x => `<details><summary>${e(x.titulo)}</summary>${V.md(x.texto)}</details>`).join(''), { i: 'info' })}${l.length ? V.bloco('Seus chamados', V.lista(l.map(x => V.linha({ i: 'conversa', t: x.assunto, href: url('chamado', { id: x.id }), s: `Atualizado ${quando(x.atualizado)}`, d: V.selo(x.status === 'respondido' ? 'sol' : x.status, x.status === 'respondido' ? 'Resposta nova' : '') })))) : ''}</div><div>${V.bloco('Abrir chamado', V.form(c, url('suporte'), `${V.campo('Assunto', V.inp('assunto', '', 'required maxlength="140"'))}${V.campo('Categoria', `<select name="categoria">${V.opcoes(CATS, c.q.cat)}</select>`)}${V.campo('O que aconteceu?', '<textarea name="texto" rows="5" required maxlength="4000"></textarea>')}${campoArq}<button class="btn">Enviar</button>`, { arq: 1 }), { i: 'suporte' })}<p class="mini">Atendimento de segunda a sábado, das 8h às 20h.</p></div></div>`, { sub: 'Resolva por aqui, sem sair da plataforma.' });
};
const conversa = async (ms, equipeVe) => `<div class="conversa" data-conversa>${(await Promise.all(ms.map(async m => m.tipo === 'status' ? `<p class="evento">${e(m.texto)}, ${dataBr(m.criado, true)}</p>` : `<div class="fala ${m.interna ? 'interna' : (equipeVe ? m.equipe : !m.equipe) ? 'eu' : ''}"><small>${m.equipe ? (equipeVe ? e(m.nome || 'Equipe') : 'Equipe Opkey') : equipeVe ? e(m.nome || 'Aluno') : 'Você'}${m.interna ? ', nota interna' : ''}, ${dataBr(m.criado, true)}</small><p>${nl(m.texto)}</p>${await anexo(m.arquivo_id)}</div>`))).join('')}<span data-fim></span></div>`;
T.chamado = async c => {
  const id = c.id, k = await db.um('SELECT * FROM chamados WHERE id = ? AND usuario_id = ?', [id, c.u.id]); if (!k) return c.simples('Não encontrado', 'Este chamado não existe ou não é seu.', 404); const aqui = url('chamado', { id });
  if (c.POST) {
    const a = c.post('acao');
    if (a === 'resolver') { await db.q("UPDATE chamados SET status = 'fechado', atualizado = NOW() WHERE id = ?", [id]); c.aviso('Chamado resolvido. Como foi o atendimento?'); return c.ir(aqui); }
    if (a === 'avaliar') { const n = Number.parseInt(c.post('nota'), 10); if (n >= 1 && n <= 5) await db.q('UPDATE chamados SET avaliacao = ? WHERE id = ?', [n, id]); c.aviso('Obrigado pela avaliação.'); return c.ir(aqui); }
    const t = c.post('texto', 4000), f = await arquivos.guardar(c); if (f.erro || (!t && !f.id)) { c.aviso(f.erro || 'Escreva sua mensagem.', 'erro'); return c.ir(aqui); }
    const m = (await db.q('INSERT INTO chamado_msgs (chamado_id, usuario_id, texto, arquivo_id, criado) VALUES (?, ?, ?, ?, NOW())', [id, c.u.id, t, f.id || null])).insertId; await db.q("UPDATE chamados SET status = 'aberto', atualizado = NOW() WHERE id = ?", [id]);
    await equipe(['atendimento'], { categoria: 'suporte', titulo: 'Resposta em: ' + k.assunto, texto: `${c.u.nome}: ${t || 'enviou um arquivo'}`, link: url('equipe-chamado', { id }), botao: 'Abrir', icone: 'conversa', chave: 'chamado-msg:' + m }); return c.ir(aqui);
  }
  const ms = await db.todos('SELECT * FROM chamado_msgs WHERE chamado_id = ? AND interna = 0 ORDER BY id', [id]);
  c.pagina(k.assunto, `${await conversa(ms)}${k.status === 'fechado' ? V.bloco('Chamado resolvido', k.avaliacao ? `<p>Você avaliou com ${k.avaliacao} de 5. Se precisar, escreva para reabrir.</p>` : V.form(c, aqui, `<input type="hidden" name="acao" value="avaliar">${V.campo('Como foi o atendimento?', `<select name="nota">${V.opcoes([[5, 'Ótimo'], [4, 'Bom'], [3, 'Regular'], [2, 'Ruim'], [1, 'Péssimo']])}</select>`)}<button class="btn vazio-b">Avaliar</button>`)) : ''}${V.bloco('', V.form(c, aqui, `${V.campo('Sua mensagem', '<textarea name="texto" rows="4" maxlength="4000"></textarea>')}${campoArq}<button class="btn">${ic('enviar')}Enviar</button>`, { arq: 1 }))}`, { volta: [url('suporte'), 'Suporte'], sub: V.selo(k.status === 'respondido' ? 'azul' : k.status), acoes: k.status === 'fechado' ? '' : V.form(c, aqui, `<button class="btn vazio-b" name="acao" value="resolver">${ic('certo')}Já resolvi</button>`) });
};

// ---------- Serviços e pedidos ----------
const precoDe = s => s.preco === null ? 'Sob consulta' : real(s.preco);
T.servicos = async c => {
  const l = await db.todos('SELECT * FROM servicos WHERE ativo = 1 ORDER BY ordem, id'), p = await db.todos('SELECT * FROM pedidos WHERE usuario_id = ? ORDER BY id DESC LIMIT 50', [c.u.id]);
  c.pagina('Serviços', (p.length ? V.bloco('Meus pedidos', V.lista(p.map(x => V.linha({ i: 'pedido', t: x.nome, href: url('pedido', { id: x.id }), s: `Pedido ${x.id}, ${dataBr(x.criado)}`, d: `${x.valor !== null ? real(x.valor) : ''}${V.selo(x.status)}` })))) : '') + `<div class="g3">${l.map(s => `<article class="bloco cresce ${V.area(s.area)}">${V.selo('area', s.area).replace('selo ', `selo ${V.area(s.area)} `)}<h2>${e(s.nome)}</h2><p>${e(s.resumo)}</p><p class="preco"><b>${precoDe(s)}</b></p>${s.prazo_dias ? `<p class="mini">Prazo: até ${s.prazo_dias} ${s.prazo_dias > 1 ? 'dias' : 'dia'}</p>` : ''}${V.btn(s.preco === null ? 'Pedir orçamento' : 'Contratar', url('servico', { id: s.id }), { c: 'vazio-b' })}</article>`).join('')}</div>`, { sub: 'Contrate avulso, sem mensalidade, e acompanhe cada etapa por aqui.' });
};
T.servico = async c => {
  const s = c.q.s ? await db.um('SELECT * FROM servicos WHERE slug = ? AND ativo = 1', [String(c.q.s)]) : await db.um('SELECT * FROM servicos WHERE id = ? AND ativo = 1', [c.id]); if (!s) return c.simples('Serviço indisponível', 'Veja os outros serviços da Opkey.', 404); const aqui = url('servico', { id: s.id });
  if (c.POST) {
    const t = c.post('detalhes', 4000); if (s.pede && !s.creditos && t.length < 5) { c.aviso('Conte um pouco do que você precisa.', 'erro'); return c.ir(aqui); }
    if (await bloqueado('ped:' + c.u.id, 10, 60)) { c.aviso('Muitos pedidos seguidos. Aguarde um pouco.', 'erro'); return c.ir(aqui); } await tentativa('ped:' + c.u.id);
    const cod = c.post('cupom', 30), k = cod && s.preco !== null ? await R.cupom(cod, 'servicos') : null; if (cod && s.preco !== null && !k) { c.aviso('Cupom inválido ou vencido.', 'erro'); return c.ir(aqui); }
    const f = await arquivos.guardar(c); if (f.erro) { c.aviso(f.erro, 'erro'); return c.ir(aqui); }
    const v = s.preco === null ? null : R.desconto(Number(s.preco), k), id = (await db.q('INSERT INTO pedidos (usuario_id, servico_id, nome, valor, cupom_id, status, detalhes, prazo, creditos, criado, atualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())', [c.u.id, s.id, s.nome, v, k?.id || null, v === null ? 'orcamento' : 'aguardando_pagamento', t, s.prazo_dias ? R.dia(s.prazo_dias) : null, s.creditos])).insertId;
    await db.q("INSERT INTO pedido_eventos (pedido_id, usuario_id, tipo, texto, arquivo_id, criado) VALUES (?, ?, 'mensagem', ?, ?, NOW())", [id, c.u.id, t || 'Pedido feito.', f.id || null]);
    if (v === null) await equipe(['mentor', 'atendimento'], { categoria: 'suporte', titulo: 'Orçamento pedido: ' + s.nome, texto: `${c.u.nome}: ${t}`, link: url('equipe-pedido', { id }), botao: 'Montar proposta', icone: 'pedido', canais: ['painel', 'email'], chave: 'pedido-novo:' + id });
    else if (v === 0) await M.pagoPedido(id);
    c.aviso(v === null ? 'Pedido enviado. Você recebe a proposta por aqui.' : v === 0 ? 'Pedido confirmado com o cupom.' : 'Pedido criado. Falta o pagamento.'); return c.ir(url('pedido', { id }));
  }
  c.pagina(s.nome, `<div class="gp"><div>${V.bloco('Seu pedido', V.form(c, aqui, `${V.campo('Detalhes', `<textarea name="detalhes" rows="6" maxlength="4000"${s.pede && !s.creditos ? ' required' : ''}></textarea>`, s.pede)}${campoArq}${s.preco === null ? '' : V.campo('Cupom (opcional)', V.inp('cupom', '', 'maxlength="30"'))}<button class="btn">${s.preco === null ? 'Pedir orçamento' : 'Continuar'}</button>`, { arq: 1 }))}</div><div class="${V.area(s.area)}">${V.bloco('Resumo', `<p>${e(s.resumo)}</p><p class="preco"><b>${precoDe(s)}</b></p><ul class="pontos">${s.prazo_dias ? `<li>Prazo de até ${s.prazo_dias} ${s.prazo_dias > 1 ? 'dias' : 'dia'} depois do pagamento</li>` : ''}<li>Você acompanha tudo na página do pedido</li><li>7 dias para desistir, conforme a lei</li></ul>`)}</div></div>`, { volta: [url('servicos'), 'Serviços'] });
};
const ETAPAS = ['aguardando_pagamento', 'pago', 'em_andamento', 'entregue', 'concluido'];
const trilho = p => p.status === 'cancelado' ? '' : `${V.chave(p.status === 'orcamento' ? 5 : (ETAPAS.indexOf(p.status) + 1) * 20, 'Andamento do pedido')}<p class="mini">${V.NOME[p.status]}${p.prazo && !['entregue', 'concluido'].includes(p.status) ? `. Prazo: ${dataBr(p.prazo)}` : ''}</p>`;
T.pedido = async c => {
  const id = c.id, p = await db.um('SELECT * FROM pedidos WHERE id = ? AND usuario_id = ?', [id, c.u.id]); if (!p) return c.simples('Não encontrado', 'Este pedido não existe ou não é seu.', 404); const aqui = url('pedido', { id });
  if (c.POST) {
    const a = c.post('acao');
    if (a === 'pagar') { const l = p.status === 'aguardando_pagamento' && await R.vendaAberta() ? await M.pagarPedido(c.u, p) : null; if (!l) c.aviso('Não consegui abrir o pagamento agora. Tente de novo em alguns minutos.', 'erro'); return c.ir(l || aqui); }
    if (a === 'cancelar') { if ((await db.q("UPDATE pedidos SET status = 'cancelado', atualizado = NOW() WHERE id = ? AND status IN ('orcamento', 'aguardando_pagamento')", [id])).affectedRows) { await db.q("INSERT INTO pedido_eventos (pedido_id, tipo, texto, criado) VALUES (?, 'status', 'Pedido cancelado pelo aluno', NOW())", [id]); c.aviso('Pedido cancelado.'); } return c.ir(aqui); }
    if (a === 'concluir') { if ((await db.q("UPDATE pedidos SET status = 'concluido', atualizado = NOW() WHERE id = ? AND status = 'entregue'", [id])).affectedRows) { await db.q("INSERT INTO pedido_eventos (pedido_id, tipo, texto, criado) VALUES (?, 'status', 'Entrega confirmada', NOW())", [id]); await equipe(['mentor'], { categoria: 'suporte', titulo: 'Entrega confirmada', texto: `${c.u.nome}: ${p.nome}`, link: url('equipe-pedido', { id }), icone: 'certo', chave: 'pedido-ok:' + id }); c.aviso('Obrigado por confirmar.'); } return c.ir(aqui); }
    const t = c.post('texto', 4000), f = await arquivos.guardar(c); if (f.erro || (!t && !f.id)) { c.aviso(f.erro || 'Escreva sua mensagem.', 'erro'); return c.ir(aqui); }
    const m = (await db.q("INSERT INTO pedido_eventos (pedido_id, usuario_id, texto, arquivo_id, criado) VALUES (?, ?, ?, ?, NOW())", [id, c.u.id, t, f.id || null])).insertId; await db.q('UPDATE pedidos SET atualizado = NOW() WHERE id = ?', [id]);
    await equipe(['mentor', 'atendimento'], { categoria: 'suporte', titulo: `Mensagem no pedido ${id}`, texto: `${c.u.nome}: ${t || 'enviou um arquivo'}`, link: url('equipe-pedido', { id }), botao: 'Abrir', icone: 'conversa', chave: 'pedido-msg:' + m }); return c.ir(aqui);
  }
  const ev = await db.todos('SELECT * FROM pedido_eventos WHERE pedido_id = ? ORDER BY id', [id]), ab = await R.vendaAberta();
  c.pagina(p.nome, `<div class="gp"><div>${await conversa(ev)}${['cancelado', 'concluido'].includes(p.status) ? '' : V.bloco('', V.form(c, aqui, `${V.campo('Mensagem para a equipe', '<textarea name="texto" rows="4" maxlength="4000"></textarea>')}${campoArq}<button class="btn vazio-b">${ic('enviar')}Enviar</button>`, { arq: 1 }))}</div><div>${V.bloco('Andamento', `${trilho(p)}${p.valor !== null ? `<p class="preco"><b>${real(p.valor)}</b></p>` : '<p>A equipe está preparando sua proposta.</p>'}${p.status === 'aguardando_pagamento' ? (ab ? V.form(c, aqui, '<button class="btn" name="acao" value="pagar">Pagar com Mercado Pago</button>') : V.btn('Pagar pelo WhatsApp', `https://wa.me/5553999428130?text=${encodeURIComponent(`Olá! Quero pagar o pedido ${id} da Opkey: ${p.nome}.`)}`, { fora: 1 })) : ''}${p.status === 'entregue' ? V.form(c, aqui, `<button class="btn" name="acao" value="concluir">${ic('certo')}Confirmar entrega</button>`) : ''}${p.creditos && p.creditado ? V.btn('Enviar minha redação', url('redacao')) : ''}${['orcamento', 'aguardando_pagamento'].includes(p.status) ? `<details class="fim-perigo"><summary>Cancelar pedido</summary>${V.form(c, aqui, '<button class="btn perigo p" name="acao" value="cancelar">Cancelar</button>')}</details>` : ''}`)}</div></div>`, { volta: [url('servicos'), 'Serviços'], sub: `Pedido ${id}, feito em ${dataBr(p.criado)} ${V.selo(p.status)}` });
};

// ---------- Tutor ----------
T.tutor = async c => {
  const u = c.u, lim = tutor.LIMITE[R.pago(u) ? 'plano' : 'gratis'], n = await tutor.usadas(u.id), q = { ...(c.q.licao ? { licao: c.q.licao } : {}), ...(c.q.questao ? { questao: c.q.questao } : {}) }, aqui = url('tutor', Object.keys(q).length ? q : null);
  if (c.POST) {
    if (c.post('acao') === 'limpar') { await db.q('DELETE FROM tutor_msgs WHERE usuario_id = ? AND papel = \'assistant\'', [u.id]); await db.q("UPDATE tutor_msgs SET texto = '' WHERE usuario_id = ?", [u.id]); c.aviso('Conversa apagada.'); return c.ir(url('tutor')); }
    const t = c.post('texto', 2000); if (!tutor.ligado() || t.length < 2) return c.ir(aqui); if (n >= lim) { c.aviso('Você usou suas perguntas de hoje. Amanhã tem mais.', 'erro'); return c.ir(aqui); }
    if (await bloqueado('tutor:' + u.id, 6, 1)) { c.aviso('Uma pergunta por vez. Aguarde um instante.', 'erro'); return c.ir(aqui); } await tentativa('tutor:' + u.id);
    const r = await tutor.perguntar(u, t, q); if (!r) { c.aviso('O tutor não respondeu agora. Tente de novo em instantes. Sua pergunta não foi descontada.', 'erro'); return c.ir(aqui); }
    await db.q("INSERT INTO tutor_msgs (usuario_id, papel, texto, criado) VALUES (?, 'user', ?, NOW()), (?, 'assistant', ?, NOW())", [u.id, t, u.id, r]); await R.marcarDia(u.id); return c.ir(aqui);
  }
  const ms = (await db.todos("SELECT * FROM tutor_msgs WHERE usuario_id = ? AND texto <> '' ORDER BY id DESC LIMIT 30", [u.id])).reverse(), px = await require('./aluno').proximo(u), d = await R.desempenho(u.id), f = [...d].sort((a, b) => a.certas / a.total - b.certas / b.total)[0];
  const sug = q.questao ? ['Por que a minha resposta está errada?', 'Explique esta questão de um jeito mais simples'] : q.licao ? ['Resuma esta aula em cinco pontos', 'Crie duas perguntas para eu testar se entendi'] : [f ? `Me explique o que mais cai de ${f.area}` : 'Por onde começo a estudar para o ENEM?', 'Como delimito o tema do meu TCC?', 'Me faça uma pergunta de Humanas'];
  c.pagina('Tutor', `<div class="gp"><div>${ms.length ? `<div class="conversa">${ms.map(m => m.papel === 'user' ? `<div class="fala eu"><p>${nl(m.texto)}</p></div>` : `<div class="fala"><small>Tutor</small>${V.md(m.texto)}</div>`).join('')}<span data-fim></span></div>` : ''}${tutor.ligado() ? V.bloco('', `${q.questao ? '<p class="mini">O tutor está vendo a questão que você errou.</p>' : q.licao ? '<p class="mini">O tutor está vendo a aula que você abriu.</p>' : ''}${V.form(c, aqui, `${V.campo('Sua pergunta', '<textarea name="texto" rows="3" maxlength="2000" required></textarea>')}<div class="acoes"><button class="btn">${ic('enviar')}Perguntar</button><span class="mini">${Math.max(0, lim - n)} de ${lim} perguntas hoje</span></div>`)}`) + (ms.length ? '' : V.bloco('Experimente', sug.map(s => V.form(c, aqui, `<input type="hidden" name="texto" value="${e(s)}"><button class="link">${e(s)}</button>`)).join(''))) : V.bloco('', V.vazio('tutor', 'O tutor abre em breve', 'Enquanto isso, mande sua dúvida na própria aula. A equipe responde e você recebe um aviso.', V.btn('Ir para os cursos', url('cursos'), { c: 'vazio-b' })))}</div><div>${V.bloco('Recomendado para você', `<p><b>${e(px.t)}</b></p><p class="mini">${e(px.x)}</p>${px.href ? V.btn(px.b, px.href, { c: 'vazio-b p' }) : V.btn('Ver simulados', url('simulados'), { c: 'vazio-b p' })}`, { i: 'alvo' })}${V.bloco('Bom saber', `<ul class="pontos"><li>O tutor é uma inteligência artificial e pode errar.</li><li>Ele orienta, mas não escreve redação nem TCC por você.</li><li>Não envie dados pessoais.</li></ul>${ms.length ? V.form(c, url('tutor'), '<button class="link" name="acao" value="limpar">Apagar conversa</button>') : ''}`)}</div></div>`, { sub: 'Tira dúvidas de conteúdo usando suas aulas e seu desempenho.' });
};

// ---------- Busca ----------
T.busca = async c => {
  const q = String(c.q.q || '').trim().slice(0, 60), k = '%' + q.replace(/[%_\\]/g, '\\$&') + '%', u = c.u, g = []; if (q.length < 2) return c.pagina('Busca', V.bloco('', V.vazio('busca', 'O que você procura?', 'Digite pelo menos duas letras.')));
  const add = (t, l) => { if (l.length) g.push(V.bloco(t, V.lista(l))); };
  add('Cursos e aulas', [...(await db.todos('SELECT * FROM cursos WHERE publicado = 1 AND (titulo LIKE ? OR resumo LIKE ?) LIMIT 8', [k, k])).map(x => V.linha({ i: 'cursos', ac: V.area(x.area), t: x.titulo, href: url('curso', { id: x.id }), s: 'Curso' })), ...(await db.todos('SELECT l.id, l.titulo, c.titulo curso, c.area FROM licoes l JOIN modulos m ON m.id = l.modulo_id JOIN cursos c ON c.id = m.curso_id WHERE c.publicado = 1 AND (l.titulo LIKE ? OR l.texto LIKE ?) LIMIT 12', [k, k])).map(x => V.linha({ i: 'play', ac: V.area(x.area), t: x.titulo, href: url('licao', { id: x.id }), s: e(x.curso) }))]);
  add('Biblioteca', (await db.todos('SELECT * FROM materiais WHERE titulo LIKE ? OR descricao LIKE ? LIMIT 8', [k, k])).map(x => V.linha({ i: 'arquivo', ac: V.area(x.area), t: x.titulo, href: url('biblioteca', { q }) })));
  add('Minhas anotações', (await db.todos('SELECT a.texto, l.id, l.titulo FROM anotacoes a JOIN licoes l ON l.id = a.licao_id WHERE a.usuario_id = ? AND a.texto LIKE ? LIMIT 8', [u.id, k])).map(x => V.linha({ i: 'nota', t: x.titulo, href: url('licao', { id: x.id }), s: e(x.texto.slice(0, 120)) })));
  add('Serviços', (await db.todos('SELECT * FROM servicos WHERE ativo = 1 AND (nome LIKE ? OR resumo LIKE ?) LIMIT 6', [k, k])).map(x => V.linha({ i: 'servicos', ac: V.area(x.area), t: x.nome, href: url('servico', { id: x.id }), s: precoDe(x) })));
  add('Ajuda', (await db.todos('SELECT * FROM ajuda WHERE titulo LIKE ? OR texto LIKE ? LIMIT 6', [k, k])).map(x => V.linha({ i: 'info', t: x.titulo, href: url('suporte') })));
  if (V.pode(u, 'equipe-turma')) add('Alunos', (await db.todos("SELECT id, nome, email FROM usuarios WHERE admin = 0 AND (nome LIKE ? OR email LIKE ?) LIMIT 10", [k, k])).map(x => V.linha({ i: 'usuarios', t: x.nome, href: url(u.admin ? 'admin-aluno' : 'equipe-aluno', { id: x.id }), s: e(x.email) })));
  if (V.pode(u, 'equipe-chamados')) add('Chamados', (await db.todos('SELECT * FROM chamados WHERE assunto LIKE ? ORDER BY id DESC LIMIT 8', [k])).map(x => V.linha({ i: 'suporte', t: x.assunto, href: url('equipe-chamado', { id: x.id }), d: V.selo(x.status) })));
  c.pagina('Busca', g.join('') || V.bloco('', V.vazio('busca', `Nada encontrado para “${q}”`, 'Tente outra palavra ou pergunte no suporte.', V.btn('Ir para o suporte', url('suporte'), { c: 'vazio-b' }))), { sub: `Resultados para <b>${e(q)}</b>` });
};
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { conversa, campoArq, trilho, CATS, ETAPAS }, enumerable: false });

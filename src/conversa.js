// Conversa entre mentor e aluno: mensagens, anexos, áudio, vídeos, links do Meet e chamadas 1 a 1.
const db = require('./banco');
const { e, nl, url, dataBr, quando, ts, bloqueado, tentativa } = require('./util');
const R = require('./regras');
const V = require('./ui');
const arquivos = require('./arquivos');
const VD = require('./video').pecas;
const { notificar, equipe, auditar } = require('./notificar');
const { ic } = V, env = process.env, T = {};
const primeiro = n => String(n || '').split(' ')[0];
const ehMentor = u => V.pode(u, 'equipe-conversas');
const SQL = 'SELECT k.*, a.nome aluno, a.plano aluno_plano, m.nome mentor, m.papel mentor_papel, m.admin mentor_admin FROM conversas k JOIN usuarios a ON a.id = k.aluno_id JOIN usuarios m ON m.id = k.mentor_id';
// Só os dois participantes entram. Quem deixou de ser mentor perde o acesso.
async function minha(u, id) { const k = await db.um(SQL + ' WHERE k.id = ?', [id]); if (!k) return null; const l = k.aluno_id === u.id ? 'aluno' : k.mentor_id === u.id && ehMentor(u) ? 'mentor' : ''; return l ? { ...k, lado: l, outro: l === 'aluno' ? 'mentor' : 'aluno', outroId: l === 'aluno' ? k.mentor_id : k.aluno_id, outroNome: l === 'aluno' ? k.mentor : k.aluno, aqui: url(l === 'aluno' ? 'conversa' : 'equipe-conversa', { id: k.id }) } : null; }
const linkDe = (k, l) => url(l === 'aluno' ? 'conversa' : 'equipe-conversa', { id: k.id });
// Quem está na turma do mentor ou tutor pode escrever para ele, mesmo sem plano
const juntos = (a, m) => db.valor('SELECT COUNT(*) FROM turma_pessoas x JOIN turma_pessoas y ON y.turma_id = x.turma_id JOIN turmas t ON t.id = x.turma_id AND t.ativa = 1 WHERE x.usuario_id = ? AND y.usuario_id = ?', [a, m]);
// Mentor que saiu da equipe não lê mais, e tutor só fala com quem ainda está em uma turma dele.
const mentorAtende = async k => !!k.mentor_admin || k.mentor_papel === 'mentor' || (k.mentor_papel === 'tutor' && !!await juntos(k.aluno_id, k.mentor_id));
const podeEscrever = async (u, k) => !k.bloqueada && await mentorAtende(k) && (k.lado === 'mentor' || k.iniciou === 'mentor' || R.pago(u) || !!await juntos(k.aluno_id, k.mentor_id));
const mentores = async uid => { const l = await db.todos("SELECT id, nome FROM usuarios WHERE papel = 'mentor' AND admin = 0 AND id <> ? ORDER BY nome", [uid]); const tt = await db.todos("SELECT DISTINCT u.id, u.nome, 'Tutor' cargo FROM turma_pessoas x JOIN turma_pessoas y ON y.turma_id = x.turma_id JOIN usuarios u ON u.id = y.usuario_id WHERE x.usuario_id = ? AND u.admin = 0 AND u.papel = 'tutor' ORDER BY u.nome", [uid]); return l.length || tt.length ? [...tt, ...l] : db.todos('SELECT id, nome FROM usuarios WHERE admin = 1 AND id <> ? ORDER BY id LIMIT 3', [uid]); };
async function abrir(aluno, mentor, iniciou) { await db.q('INSERT IGNORE INTO conversas (aluno_id, mentor_id, iniciou, criado, atualizado) VALUES (?, ?, ?, NOW(), NOW())', [aluno, mentor, iniciou]); return db.valor('SELECT id FROM conversas WHERE aluno_id = ? AND mentor_id = ?', [aluno, mentor]); }
async function enviar(k, m) {
  const id = (await db.q('INSERT INTO mensagens (conversa_id, autor_id, tipo, texto, link, arquivo_id, video_id, quando, cid, criado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())', [k.id, m.autor || null, m.tipo || 'texto', m.texto || '', m.link || '', m.arquivo || null, m.video || null, m.quando || null, m.cid || ''])).insertId;
  await db.q('UPDATE conversas SET atualizado = NOW() WHERE id = ?', [k.id]); if (!m.autor) return id;
  await db.q(`UPDATE conversas SET ${k.lado}_leu = GREATEST(${k.lado}_leu, ?) WHERE id = ?`, [id, k.id]);
  // Um aviso por vez: quem está com a conversa aberta ou já tem um aviso sem ler não recebe outro.
  const vis = await db.valor(`SELECT ${k.outro}_visto > NOW() - INTERVAL 12 SECOND FROM conversas WHERE id = ?`, [k.id]), lk = linkDe(k, k.outro), de = k.lado === 'mentor' ? k.mentor : k.aluno;
  if (m.tipo === 'meet' || (!Number(vis) && !await db.valor("SELECT COUNT(*) FROM notificacoes WHERE usuario_id = ? AND categoria = 'conversas' AND link = ? AND lida IS NULL", [k.outroId, lk]))) await notificar(k.outroId, { categoria: 'conversas', titulo: m.tipo === 'meet' ? (m.quando ? `Encontro marcado com ${primeiro(de)}` : `${primeiro(de)} chamou você no Meet`) : `Mensagem de ${primeiro(de)}`, texto: m.tipo === 'meet' ? (m.quando ? `Dia ${dataBr(m.quando, true)}. ` : '') + (m.texto || 'O link está na conversa.') : m.texto ? m.texto.slice(0, 200) : m.video ? 'Enviou um vídeo.' : 'Enviou um arquivo.', link: lk, botao: 'Abrir conversa', icone: 'conversa', chave: 'msg:' + id });
  return id;
}
async function corpo(m) {
  let x = m.texto ? `<p>${nl(m.texto)}</p>` : '';
  if (m.tipo === 'meet') x = `<p class="cartao-m">${ic('video')}<b>${m.quando ? 'Encontro no Google Meet' : 'Chamada no Google Meet'}</b>${m.quando ? `<span>${dataBr(m.quando, true)}</span>` : ''}</p>${x}${m.quando && ts(m.quando) < Date.now() - 3 * 36e5 ? '<p class="mini">Encerrado</p>' : `<p><a class="btn p" href="${e(m.link)}" target="_blank" rel="noopener">Entrar no Meet</a></p>`}`;
  if (m.video_id) { const v = await VD.pega(m.video_id); x += v ? `<p><a class="anexo" href="${url('video', { id: v.id })}">${ic('play')}${e(v.titulo)}${v.duracao ? ` (${VD.tempo(v.duracao)})` : ''}</a></p>` : ''; }
  if (m.arquivo_id) { const a = await db.um('SELECT * FROM arquivos WHERE id = ?', [m.arquivo_id]), h = url('arquivo', { id: m.arquivo_id }); x += !a ? '<p class="mini">Arquivo apagado</p>' : a.tipo.startsWith('audio/') ? `<audio controls preload="none" src="${h}"></audio>` : a.tipo.startsWith('image/') ? `<a href="${h}" target="_blank" rel="noopener"><img class="foto" src="${h}" alt="${e(a.nome)}" loading="lazy"></a>` : `<a class="anexo" href="${h}">${ic('anexo')}${e(a.nome)} (${arquivos.tam(a.tamanho)})</a>`; }
  return x || '<p class="mini">Mensagem removida</p>';
}
// Código que o navegador dá a cada mensagem. Se a internet cair e ele reenviar, não duplica.
const cidDe = c => /^[a-z0-9]{8,24}$/.test(c.post('cid')) ? c.post('cid') : '';
const opcoes = (c, x, id) => `<details class="mais-m"><summary aria-label="Opções da mensagem">${ic('menu')}</summary>${V.form(c, x, `<input type="hidden" name="msg" value="${id}"><button class="link no" name="acao" value="apagar">Apagar</button>`)}</details>`;
const antigas = '<button class="btn vazio-b p antigas" type="button" data-antigas>Ver mensagens anteriores</button>';
async function bolha(m, u, c, k) {
  if (m.apagada) return `<p class="evento" data-m="${m.id}">Mensagem apagada</p>`;
  if (m.tipo === 'evento') return `<p class="evento" data-m="${m.id}">${e(m.texto)}, ${dataBr(m.criado, true)}</p>`;
  return `<div class="fala ${m.autor_id === u.id ? 'eu' : ''}" data-m="${m.id}">${await corpo(m)}<small>${dataBr(m.criado, true)}${c && k && m.autor_id === u.id ? opcoes(c, url('conversa-enviar', { id: k.id }), m.id) : ''}</small></div>`;
}
const leu = async (k, ate) => { await db.q(`UPDATE conversas SET ${k.lado}_leu = GREATEST(${k.lado}_leu, ?), ${k.lado}_visto = NOW() WHERE id = ?`, [ate || 0, k.id]); await db.q("UPDATE notificacoes SET lida = NOW() WHERE usuario_id = ? AND categoria = 'conversas' AND link = ? AND lida IS NULL", [k.lado === 'aluno' ? k.aluno_id : k.mentor_id, k.aqui]); };
const lista = async (u, l) => db.todos(`SELECT k.*, a.nome aluno, m.nome mentor, (SELECT IF(apagada, 'Mensagem apagada', IF(texto <> '', texto, IF(video_id IS NULL, 'Arquivo', 'Vídeo'))) FROM mensagens x WHERE x.conversa_id = k.id ORDER BY id DESC LIMIT 1) ult, (SELECT COUNT(*) FROM mensagens x WHERE x.conversa_id = k.id AND x.id > k.${l}_leu AND x.apagada = 0 AND x.autor_id = k.${l === 'aluno' ? 'mentor' : 'aluno'}_id) novas FROM conversas k JOIN usuarios a ON a.id = k.aluno_id JOIN usuarios m ON m.id = k.mentor_id WHERE k.${l}_id = ? ORDER BY k.atualizado DESC LIMIT 100`, [u.id]);
const TU = () => require('./turmas').pecas;
const fichas = (ks, l, at, gs = []) => `<nav class="fichas" aria-label="Conversas">${[...ks.map(k => ({ href: linkDe(k, l), chave: 'c' + k.id, nome: l === 'aluno' ? k.mentor : k.aluno, ult: k.ult || 'Conversa nova', atualizado: k.atualizado, novas: k.novas })), ...gs].sort((a, b) => String(b.atualizado).localeCompare(String(a.atualizado))).map(k => `<a href="${k.href}"${k.chave === at ? ' aria-current="page"' : ''}><b>${k.grupo ? ic('usuarios') : ''}${e(k.nome)}</b><span>${e(String(k.ult).slice(0, 60))}</span><span class="sl"><span>${quando(k.atualizado)}</span>${Number(k.novas) && k.chave !== at ? V.selo('roxo', `${k.novas} ${Number(k.novas) === 1 ? 'nova' : 'novas'}`) : ''}</span></a>`).join('')}</nav>`;
const ladoTodo = async (u, at) => { const l = V.ehEquipe(u) ? 'mentor' : 'aluno'; return fichas(await lista(u, l), l, at, await TU().meusGrupos(u)); };
// Formulários de link do Meet e de vídeo, iguais na conversa e no grupo
const extras = (c, x, hd, vs) => `<div class="extras"><details class="anexa"><summary>${ic('video')}Link do Google Meet</summary>${V.form(c, x, `${hd}meet"><p class="mini"><a href="https://meet.google.com/new" target="_blank" rel="noopener">Criar uma sala no Meet</a> e colar o link aqui.</p>${V.campo('Link', '<input type="url" name="link" required maxlength="200" placeholder="https://meet.google.com/abc-defg-hij">')}<div class="campos">${V.campo('Dia e hora', '<input type="datetime-local" name="quando">', 'Vazio chama agora')}${V.campo('Assunto', V.inp('texto', '', 'maxlength="200"'), 'Opcional')}</div><button class="btn p">Enviar link</button>`)}</details><details class="anexa"><summary>${ic('play')}Vídeo da biblioteca</summary>${V.form(c, x, `${hd}video">${V.campo('Vídeo', `<select name="video" required>${V.opcoes(vs)}</select>`)}${V.campo('Recado', V.inp('texto', '', 'maxlength="500"'))}<div class="acoes"><button class="btn p">Enviar vídeo</button>${V.btn('Subir outro', url('equipe-videos'), { c: 'vazio-b p' })}</div>`)}</details></div>`;
function lerMeet(c) {
  const l = c.post('link', 200).split('?')[0], q = c.post('quando'), m = /^(20\d\d-\d\d-\d\d)T([01]\d|2[0-3]):([0-5]\d)$/.exec(q); if (!/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(l) || /\/new$/.test(l)) return { erro: 'Use um link no formato https://meet.google.com/abc-defg-hij.' };
  const d = m ? `${m[1]} ${m[2]}:${m[3]}:00` : null; if (q && (!m || Number.isNaN(ts(d)) || ts(d) < Date.now() - 6e5)) return { erro: 'Escolha um dia e horário que ainda não passaram.' }; return { link: l, quando: d };
}

T.conversas = async c => {
  if (c.POST) {
    const m = (await mentores(c.u.id)).find(x => x.id === Number(c.post('mentor'))); if (!m || !(R.pago(c.u) || await juntos(c.u.id, m.id))) { c.aviso('Conversar com um mentor faz parte da assinatura.', 'erro'); return c.ir(url('conversas')); }
    return c.ir(url('conversa', { id: await abrir(c.u.id, m.id, 'aluno') }));
  }
  const ks = await lista(c.u, 'aluno'), gs = await TU().meusGrupos(c.u), pg = R.pago(c.u), ms = []; for (const m of await mentores(c.u.id)) if (!ks.some(k => k.mentor_id === m.id) && (pg || await juntos(c.u.id, m.id))) ms.push(m);
  c.pagina('Mensagens', `<div class="gp"><div>${V.bloco('Suas conversas', ks.length || gs.length ? fichas(ks, 'aluno', 0, gs) : V.vazio('conversa', 'Nenhuma conversa ainda', pg ? 'Escolha um mentor ao lado e mande sua pergunta.' : 'Quando um mentor escrever para você, a conversa aparece aqui.'))}</div><div>${V.bloco('Falar com um mentor', !pg && !ms.length ? `<p>A conversa direta com a equipe faz parte dos planos pagos.</p>${V.btn('Ver planos', url('assinatura'))}` : V.lista(ms.map(m => V.linha({ i: 'equipe', t: m.nome, s: m.cargo || 'Mentor', d: V.form(c, url('conversas'), `<input type="hidden" name="mentor" value="${m.id}"><button class="btn vazio-b p">Conversar</button>`) })), `<p class="mini">${ks.length ? 'Você já tem conversa com todos os mentores.' : 'Nenhum mentor disponível agora.'}</p>`), { i: 'conversa' })}${V.bloco('Outros caminhos', V.lista([V.linha({ i: 'tutor', t: 'Tutor com IA', href: url('tutor'), s: 'Responde na hora' }), V.linha({ i: 'suporte', t: 'Suporte', href: url('suporte'), s: 'Pagamento, conta e problemas técnicos' }), V.linha({ i: 'sino', t: 'Avisos no celular', href: url('conta') + '#aparelho', s: 'Saiba na hora quando alguém responder' })]))}</div></div>`, { sub: 'Tire dúvidas direto com quem acompanha seus estudos.' });
};
T['equipe-conversas'] = async c => {
  if (c.POST) { const a = await db.um("SELECT id FROM usuarios WHERE id = ? AND admin = 0 AND papel = 'aluno'" + R.meus(c.u, 'id'), [Number(c.post('aluno')) || 0]); if (!a) return c.ir(url(c.p)); return c.ir(url('equipe-conversa', { id: await abrir(a.id, c.u.id, 'mentor') })); }
  const ks = await lista(c.u, 'mentor'), gs = await TU().meusGrupos(c.u), tms = await TU().escolha(c.u), b = String(c.q.b || '').trim().slice(0, 80), l = b ? await db.todos("SELECT id, nome FROM usuarios WHERE admin = 0 AND papel = 'aluno' AND nome LIKE ?" + R.meus(c.u, 'id') + ' ORDER BY nome LIMIT 20', ['%' + b.replace(/[%_\\]/g, '\\$&') + '%']) : [];
  c.pagina('Mensagens', `<div class="gp"><div>${V.bloco('Conversas e grupos', ks.length || gs.length ? fichas(ks, 'mentor', 0, gs) : V.vazio('conversa', 'Nenhuma conversa ainda', 'Procure um aluno ao lado para começar.'))}</div><div>${V.bloco('Nova conversa', `<form class="linha-f"><label>Nome do aluno<input name="b" type="search" value="${e(b)}"></label><button class="btn vazio-b">Buscar</button></form>${b ? V.lista(l.map(a => V.linha({ i: 'conta', t: a.nome, d: V.form(c, url(c.p), `<input type="hidden" name="aluno" value="${a.id}"><button class="btn vazio-b p">Conversar</button>`) })), '<p class="mini">Nenhum aluno com esse nome.</p>') : ''}`, { i: 'mais' })}${V.bloco('Novo grupo', V.form(c, url('equipe-grupo-dados'), `${V.campo('Nome do grupo', V.inp('nome', '', 'required maxlength="80"'))}${V.campo('Começar com', `<select name="turma">${V.opcoes([['', 'Grupo vazio, escolho depois'], ...tms])}</select>`)}<button class="btn vazio-b">Criar grupo</button>`), { i: 'usuarios' })}</div></div>`, { sub: 'Alunos e grupos, com arquivos, vídeos e chamadas.' });
};

const tela = async c => {
  const u = c.u, k = await minha(u, c.id); if (!k || (k.lado === 'mentor') !== c.p.startsWith('equipe')) return c.simples('Não encontrada', 'Esta conversa não existe ou não é sua.', 404);
  const id = k.id, ms = (await db.todos('SELECT * FROM mensagens WHERE conversa_id = ? ORDER BY id DESC LIMIT 100', [id])).reverse(), pode = await podeEscrever(u, k), fora = !pode && !k.bloqueada && !await mentorAtende(k), ment = k.lado === 'mentor', x = url('conversa-enviar', { id }), fim = ms.at(-1)?.id || 0; await leu(k, fim);
  const hd = '<input type="hidden" name="acao" value="';
  c.pagina('Mensagens', `<div class="duas"><div class="lado-l">${await ladoTodo(u, 'c' + id)}</div><section class="chat papo" data-papo="${url('conversa-json', { id })}" data-ultimo="${fim}" data-leu="${k[k.outro + '_leu']}"><header class="chat-c"><div><h2>${ment ? `<a href="${url('equipe-aluno', { id: k.aluno_id })}">${e(k.outroNome)}</a>` : e(k.outroNome)}</h2><p class="mini" data-papo-on>${ment ? 'Aluno' : 'Mentor'}</p></div><div class="acoes">${!pode ? '' : ment ? V.form(c, url('chamar'), `<input type="hidden" name="id" value="${id}"><button class="btn vazio-b p" name="tipo" value="voz">${ic('telefone')}Voz</button><button class="btn p" name="tipo" value="video">${ic('video')}Vídeo</button>`, { c: 'acoes' }) : V.form(c, x, `${hd}pedir"><button class="btn vazio-b p">${ic('video')}Pedir chamada</button>`)}</div></header>
<div class="chat-m"><div class="conversa" data-papo-l aria-live="polite">${ms.length > 99 ? antigas : ''}${ms.length ? (await Promise.all(ms.map(m => bolha(m, u, c, k)))).join('') : `<p class="evento" data-m="0">Escreva a primeira mensagem.</p>`}</div><p class="mini visto" data-papo-v hidden>Visto</p></div>
<div class="chat-e">${pode ? `${V.form(c, x, `<div class="escreve"><label><span class="so-leitor">Mensagem</span><textarea name="texto" rows="2" maxlength="4000" placeholder="Escreva sua mensagem" data-enter></textarea></label><button class="btn vazio-b redondo" type="button" data-grava hidden aria-label="Gravar áudio">${ic('mic')}</button><button class="btn" aria-label="Enviar">${ic('enviar')}</button></div><details class="anexa"><summary>${ic('anexo')}Anexar arquivo</summary><label><small>${arquivos.ACEITOS}</small><input type="file" name="arquivo"></label></details><p class="mini" data-papo-e role="status"></p>`, { arq: 1, c: 'papo-f' })}${ment ? extras(c, x, hd, await VD.escolhas()) : ''}` : `<p>${k.bloqueada ? 'Esta conversa foi encerrada pela equipe da Opkey.' : fora ? (ment ? 'Este aluno não está mais em uma turma sua. A conversa fica só para leitura.' : `${e(primeiro(k.outroNome))} não atende mais por aqui. <a href="${url('conversas')}">Fale com outra pessoa da equipe</a>.`) : `Seu plano terminou. Para voltar a escrever, <a href="${url('assinatura')}">renove a assinatura</a>.`}</p>`}</div></section></div>
<details class="fim-perigo relata"><summary>Relatar um problema nesta conversa</summary><p class="mini">A gestão recebe seu relato e passa a poder ler esta conversa para analisar o caso.</p>${V.form(c, x, `${hd}relatar">${V.campo('O que aconteceu?', '<textarea name="texto" rows="3" maxlength="500" required></textarea>')}<button class="btn vazio-b p">Enviar relato</button>`)}</details>`, { volta: [url(ment ? 'equipe-conversas' : 'conversas'), 'Todas as conversas'], largo: 1, js: ['conversa.js'] });
};
T.conversa = tela; T['equipe-conversa'] = tela;
T['conversa-enviar'] = async c => {
  const js = c.req.get('x-opkey'), k = c.POST && await minha(c.u, c.id), no = t => { if (js) return c.res.status(400).json({ erro: t }); c.aviso(t, 'erro'); return c.ir(k ? k.aqui : url('conversas')); }; if (!k) return no('Conversa não encontrada.');
  const a = c.post('acao'), t = c.post('texto', a === 'relatar' || a === 'video' ? 500 : 4000), sim = () => js ? c.res.json({ ok: true }) : c.ir(k.aqui);
  if (a === 'relatar') { if (t.length < 5) return no('Conte o que aconteceu.'); await db.q('UPDATE conversas SET relatada = NOW(), relato = ?, relatou = ? WHERE id = ?', [t, c.u.id, k.id]); await equipe([], { categoria: 'suporte', titulo: 'Relato em uma conversa', texto: `${c.u.nome}: ${t}`, link: url('admin-conversa', { id: k.id }), botao: 'Analisar', icone: 'alerta', canais: ['painel', 'email'] }); c.aviso('Relato enviado. A gestão vai analisar.'); return c.ir(k.aqui); }
  if (a === 'apagar') { const r = await db.q("UPDATE mensagens SET apagada = 1, apagada_em = NOW(), quando = NULL WHERE id = ? AND conversa_id = ? AND autor_id = ? AND apagada = 0", [Number(c.post('msg')) || 0, k.id, c.u.id]); return r.affectedRows ? sim() : no('Você não pode apagar esta mensagem.'); }
  if (!await podeEscrever(c.u, k)) return no('Esta conversa não aceita novas mensagens.');
  const cid = cidDe(c); if (cid && await db.valor('SELECT COUNT(*) FROM mensagens WHERE conversa_id = ? AND autor_id = ? AND cid = ? AND criado > NOW() - INTERVAL 1 DAY', [k.id, c.u.id, cid])) return sim();
  if (await bloqueado('msg:' + c.u.id, 150, 10)) return no('Você enviou muitas mensagens. Aguarde um pouco.'); await tentativa('msg:' + c.u.id);
  if (a === 'pedir') { if (k.lado !== 'aluno') return sim(); if (await bloqueado('pede:' + k.id, 2, 30)) return no('Seu pedido já foi enviado. O mentor chama quando puder.'); await tentativa('pede:' + k.id); await enviar(k, { autor: c.u.id, texto: 'Podemos fazer uma chamada?' }); c.aviso('Pedido enviado. Quando o mentor chamar, o convite aparece na tela.'); return c.ir(k.aqui); }
  if (a === 'meet') {
    const m = k.lado === 'mentor' ? lerMeet(c) : { erro: 'Use um link no formato https://meet.google.com/abc-defg-hij.' }; if (m.erro) return no(m.erro);
    const id = await enviar(k, { autor: c.u.id, tipo: 'meet', texto: t.slice(0, 200), link: m.link, quando: m.quando }); if (m.quando) await db.q('INSERT INTO tarefas (usuario_id, titulo, dia) VALUES (?, ?, ?)', [k.aluno_id, `Encontro no Meet com ${primeiro(k.mentor)} às ${m.quando.slice(11, 16)}`, m.quando.slice(0, 10)]); return sim(id);
  }
  if (a === 'video') { const v = k.lado === 'mentor' && await VD.escolhido(c.post('video')); if (!v) return no('Escolha um vídeo.'); await enviar(k, { autor: c.u.id, texto: t, video: v }); return sim(); }
  const f = await arquivos.guardar(c); if (f.erro) return no(f.erro); if (!t && !f.id) return no('Escreva sua mensagem.');
  await enviar(k, { autor: c.u.id, texto: t, arquivo: f.id, cid }); return sim();
};
T['conversa-json'] = async c => {
  const k = await minha(c.u, c.id); if (!k) return c.res.status(404).json({}); const an = Number.parseInt(c.q.antes, 10) || 0; if (an) { const l = (await db.todos('SELECT * FROM mensagens WHERE conversa_id = ? AND id < ? ORDER BY id DESC LIMIT 50', [k.id, an])).reverse(); return c.res.json({ html: (await Promise.all(l.map(m => bolha(m, c.u, c, k)))).join(''), mais: l.length > 49 }); }
  const d = Number.parseInt(c.q.desde, 10) || 0, ms = await db.todos('SELECT * FROM mensagens WHERE conversa_id = ? AND id > ? ORDER BY id LIMIT 50', [k.id, d]);
  await leu(k, ms.at(-1)?.id); c.res.json({ html: (await Promise.all(ms.map(m => bolha(m, c.u, c, k)))).join(''), apagadas: (await db.todos('SELECT id FROM mensagens WHERE conversa_id = ? AND apagada = 1 AND apagada_em > NOW() - INTERVAL 1 MINUTE', [k.id])).map(x => x.id), ultimo: ms.at(-1)?.id || d, leu: k[k.outro + '_leu'], online: !!k[k.outro + '_visto'] && ts(k[k.outro + '_visto']) > Date.now() - 15000 });
};

// ---------- Chamada 1 a 1, direto entre os navegadores ----------
const chamadaMinha = async (u, id) => { const h = await db.um('SELECT * FROM chamadas WHERE id = ?', [id]), k = h && await minha(u, h.conversa_id); return k ? { h, k } : null; };
async function encerrar(h, st) {
  if (!(await db.q("UPDATE chamadas SET status = ?, fim = NOW() WHERE id = ? AND status IN ('tocando', 'ativa')", [st, h.id])).affectedRows) return; await db.q('DELETE FROM sinais WHERE chamada_id = ?', [h.id]);
  const k = await db.um(SQL + ' WHERE k.id = ?', [h.conversa_id]), min = h.atendida ? Math.max(1, Math.round((Date.now() - ts(h.atendida)) / 60000)) : 0, n = h.tipo === 'voz' ? 'Chamada de voz' : 'Chamada de vídeo';
  await enviar(k, { tipo: 'evento', texto: st === 'encerrada' && min ? `${n}, ${min} min` : st === 'recusada' ? `${n} recusada` : `${n} não atendida` });
  await db.q('UPDATE notificacoes SET lida = COALESCE(lida, NOW()) WHERE usuario_id = ? AND chave = ?', [k.aluno_id, 'chamada:' + h.id]);
  if (st === 'perdida') await notificar(k.aluno_id, { categoria: 'conversas', titulo: `Chamada perdida de ${primeiro(k.mentor)}`, texto: 'Responda na conversa para combinar outro horário.', link: linkDe(k, 'aluno'), botao: 'Abrir conversa', icone: 'telefone', chave: 'perdida:' + h.id });
}
async function vencer(h) { if (h.status === 'tocando' && ts(h.criado) < Date.now() - 60000) { await encerrar(h, 'perdida'); return true; } if (h.status === 'ativa' && Math.max(ts(h.de_visto || h.criado), ts(h.para_visto || h.criado)) < Date.now() - 90000) { await encerrar(h, 'encerrada'); return true; } return false; }
T.chamar = async c => {
  const k = c.POST && await minha(c.u, Number(c.post('id')) || 0); if (!k || k.lado !== 'mentor' || !await podeEscrever(c.u, k)) return c.ir(url('conversas'));
  for (const h of await db.todos("SELECT h.* FROM chamadas h JOIN conversas k ON k.id = h.conversa_id WHERE h.status IN ('tocando', 'ativa') AND (h.conversa_id = ? OR k.mentor_id = ?)", [k.id, c.u.id])) await encerrar(h, h.status === 'ativa' ? 'encerrada' : 'perdida');
  if (await db.valor("SELECT COUNT(*) FROM chamadas h JOIN conversas k ON k.id = h.conversa_id WHERE k.aluno_id = ? AND h.status IN ('tocando', 'ativa')", [k.aluno_id])) { c.aviso(`${primeiro(k.aluno)} está em outra chamada. Tente daqui a pouco.`, 'erro'); return c.ir(k.aqui); }
  const id = (await db.q('INSERT INTO chamadas (conversa_id, de_id, tipo, criado) VALUES (?, ?, ?, NOW())', [k.id, c.u.id, c.post('tipo') === 'voz' ? 'voz' : 'video'])).insertId;
  await notificar(k.aluno_id, { categoria: 'conversas', titulo: `${primeiro(k.mentor)} está chamando você`, texto: 'Toque para atender.', link: url('chamada', { id }), botao: 'Atender', icone: 'telefone', canais: ['painel'], chave: 'chamada:' + id }); c.ir(url('chamada', { id }));
};
T.chamada = async c => {
  const x = await chamadaMinha(c.u, c.id); if (!x) return c.simples('Chamada não encontrada', 'Ela não existe ou não é sua.', 404); const { h, k } = x;
  if (c.POST) { await encerrar(h, c.post('acao') === 'recusar' && h.status === 'tocando' ? 'recusada' : h.status === 'ativa' ? 'encerrada' : 'perdida'); return c.req.get('x-opkey') ? c.res.json({ ok: true }) : c.ir(k.aqui); }
  if (!['tocando', 'ativa'].includes(h.status) || await vencer(h)) { c.aviso('Esta chamada já terminou.'); return c.ir(k.aqui); }
  const ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, ...(env.TURN_URL ? [{ urls: env.TURN_URL.split(',').map(s => s.trim()), username: env.TURN_USUARIO || '', credential: env.TURN_SENHA || '' }] : [])], b = (n, i, t, cl = '') => `<button type="button" class="ch-b ${cl}" data-ch="${n}">${ic(i)}<span>${t}</span></button>`;
  c.fora('Chamada', `<div class="ch" data-chamada="${h.id}" data-chamou="${h.de_id === c.u.id ? 1 : 0}" data-tipo="${h.tipo}" data-ice="${e(JSON.stringify(ice))}" data-volta="${k.aqui}">${c.campo}<video class="ch-o" autoplay playsinline></video><div class="ch-c"><span class="avatar">${e(k.outroNome.split(' ').map(y => y[0]).slice(0, 2).join('').toUpperCase())}</span><h1>${e(k.outroNome)}</h1><p data-ch-t role="status">Abrindo câmera e microfone…</p><p class="ch-a" data-ch-a hidden></p></div><video class="ch-e" autoplay playsinline muted></video><nav class="ch-n" aria-label="Controles da chamada">${b('mic', 'mic', 'Microfone')}${b('cam', 'video', 'Câmera')}${b('tela', 'tela', 'Mostrar tela', 'so-pc')}${b('fim', 'telefone', 'Encerrar', 'ch-f')}</nav></div><script src="/app/conversa.js?v=${V.VERSAO}"></script>`, 200, { c: 'em-chamada', semMarca: 1, semTitulo: 1, tema: 'escuro' });
};
T['chamada-json'] = async c => {
  const x = await chamadaMinha(c.u, c.id); if (!x) return c.res.status(404).json({}); let { h } = x; const de = h.de_id === c.u.id, d = Number.parseInt(c.q.desde, 10), eu = de ? 'de_visto' : 'para_visto', ele = de ? h.para_visto : h.de_visto;
  if (!['tocando', 'ativa'].includes(h.status) || await vencer(h)) return c.res.json({ fim: await db.valor('SELECT status FROM chamadas WHERE id = ?', [h.id]) });
  await db.q(`UPDATE chamadas SET ${eu} = NOW()${!de && h.status === 'tocando' ? ", status = 'ativa', atendida = NOW()" : ''} WHERE id = ? AND status IN ('tocando', 'ativa')`, [h.id]); if (!de && h.status === 'tocando') await db.q('UPDATE notificacoes SET lida = COALESCE(lida, NOW()) WHERE usuario_id = ? AND chave = ?', [c.u.id, 'chamada:' + h.id]);
  const max = await db.valor('SELECT COALESCE(MAX(id), 0) FROM sinais WHERE chamada_id = ?', [h.id]); if (!(d >= 0)) return c.res.json({ ultimo: max, sinais: [] });
  const s = await db.todos('SELECT id, dados FROM sinais WHERE chamada_id = ? AND id > ? AND de_id <> ? ORDER BY id LIMIT 60', [h.id, d, c.u.id]); c.res.json({ sinais: s.map(y => y.dados), ultimo: s.at(-1)?.id || d, outro: !!ele && ts(ele) > Date.now() - 12000 });
};
T['chamada-sinal'] = async c => {
  const x = c.POST && await chamadaMinha(c.u, c.id), d = c.senha('dados'); if (!x || !['tocando', 'ativa'].includes(x.h.status)) return c.res.status(404).json({}); if (!d || d.length > 60000 || await db.valor('SELECT COUNT(*) FROM sinais WHERE chamada_id = ?', [x.h.id]) > 1500) return c.res.status(400).json({});
  await db.q('INSERT INTO sinais (chamada_id, de_id, dados, criado) VALUES (?, ?, ?, NOW())', [x.h.id, c.u.id, d]); c.res.json({ ok: true });
};
// Convite que aparece em qualquer página da plataforma
const tocando = async uid => { const h = await db.um("SELECT h.id, h.tipo, m.nome FROM chamadas h JOIN conversas k ON k.id = h.conversa_id JOIN usuarios m ON m.id = k.mentor_id WHERE k.aluno_id = ? AND h.status = 'tocando' AND h.criado > NOW() - INTERVAL 60 SECOND ORDER BY h.id DESC LIMIT 1", [uid]); return h ? { id: h.id, tipo: h.tipo, nome: primeiro(h.nome) } : null; };
async function conferir() {
  for (const h of await db.todos("SELECT * FROM chamadas WHERE status IN ('tocando', 'ativa')")) await vencer(h);
  for (const m of await db.todos("SELECT m.id, m.link, m.quando, k.aluno_id, k.mentor_id, a.nome aluno, t.nome mentor FROM mensagens m JOIN conversas k ON k.id = m.conversa_id JOIN usuarios a ON a.id = k.aluno_id JOIN usuarios t ON t.id = k.mentor_id WHERE m.tipo = 'meet' AND m.quando BETWEEN NOW() AND NOW() + INTERVAL 15 MINUTE")) for (const [u, n] of [[m.aluno_id, m.mentor], [m.mentor_id, m.aluno]]) await notificar(u, { categoria: 'conversas', titulo: `Seu encontro com ${primeiro(n)} já vai começar`, texto: `Às ${m.quando.slice(11, 16)}, no Google Meet.`, link: m.link, botao: 'Entrar no Meet', icone: 'video', chave: 'meet15:' + m.id });
}
// ---------- Relatos, para a gestão ----------
T['admin-conversas'] = async c => {
  const l = await db.todos('SELECT k.*, a.nome aluno, m.nome mentor FROM conversas k JOIN usuarios a ON a.id = k.aluno_id JOIN usuarios m ON m.id = k.mentor_id WHERE k.relatada IS NOT NULL OR k.bloqueada = 1 ORDER BY k.relatada DESC LIMIT 100');
  c.pagina('Relatos', V.bloco('', V.lista(l.map(k => V.linha({ i: 'alerta', t: `${k.aluno} e ${k.mentor}`, href: url('admin-conversa', { id: k.id }), s: e(k.relato || ''), d: k.bloqueada ? V.selo('cinza', 'Encerrada') : V.selo('erro', 'Analisar') })), V.vazio('certo', 'Nenhum relato', 'Quando alguém relatar um problema em uma conversa, ele aparece aqui.'))), { sub: 'A gestão só lê uma conversa quando um dos dois pede ajuda.' });
};
T['admin-conversa'] = async c => {
  const k = await db.um(SQL + ' WHERE k.id = ? AND (k.relatada IS NOT NULL OR k.bloqueada = 1)', [c.id]); if (!k) return c.simples('Não encontrada', 'Esta conversa não tem relato aberto.', 404); const aqui = url(c.p, { id: k.id });
  if (c.POST) { const a = c.post('acao'); if (a === 'bloquear' || a === 'liberar') await db.q('UPDATE conversas SET bloqueada = ? WHERE id = ?', [a === 'bloquear' ? 1 : 0, k.id]); if (a === 'resolver') await db.q('UPDATE conversas SET relatada = NULL WHERE id = ?', [k.id]); await auditar(c, { bloquear: 'Encerrou conversa', liberar: 'Reabriu conversa', resolver: 'Resolveu relato' }[a] || 'Conversa', `${k.aluno} e ${k.mentor}`); c.aviso('Feito.'); return c.ir(a === 'resolver' ? url('admin-conversas') : aqui); }
  await auditar(c, 'Leu conversa relatada', `${k.aluno} e ${k.mentor}`); const ms = (await db.todos('SELECT m.*, u.nome FROM mensagens m LEFT JOIN usuarios u ON u.id = m.autor_id WHERE conversa_id = ? ORDER BY id DESC LIMIT 200', [k.id])).reverse(), q = k.relatou === k.aluno_id ? k.aluno : k.mentor;
  c.pagina(`${k.aluno} e ${k.mentor}`, `<div class="gp"><div>${V.bloco('Conversa', `<div class="conversa">${(await Promise.all(ms.map(async m => (m.nome ? `<p class="mini">${e(m.nome)}${m.apagada ? ', apagou esta mensagem' : ''}</p>` : '') + await bolha({ ...m, apagada: 0 }, { id: k.mentor_id })))).join('') || '<p class="mini">Sem mensagens.</p>'}</div>`)}</div><div>${k.relatada ? V.bloco('Relato', `<p>${nl(k.relato)}</p><p class="mini">${e(q)}, ${dataBr(k.relatada, true)}</p>`, { i: 'alerta' }) : ''}${V.bloco('Decisão', V.form(c, aqui, `<div class="acoes">${k.bloqueada ? '<button class="btn vazio-b" name="acao" value="liberar">Reabrir conversa</button>' : '<button class="btn perigo" name="acao" value="bloquear">Encerrar conversa</button>'}${k.relatada ? '<button class="btn vazio-b" name="acao" value="resolver">Marcar como resolvido</button>' : ''}</div>`))}</div></div>`, { volta: [url('admin-conversas'), 'Relatos'] });
};
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { cidDe, antigas, tocando, conferir, corpo, ladoTodo, extras, lerMeet }, enumerable: false });

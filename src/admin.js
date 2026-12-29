const busboy = require('busboy');
const db = require('./banco');
const { e, nl, url, site, real, sql, dataBr, ajustes, limparAjustes, enviarEmail } = require('./util');
const R = require('./regras');
const M = require('./mp');
const { AREAS, COMPS, planos, planoDe, pct, barras } = R;
const T = {}, LETRA = 'ABCDE', env = process.env;
const menu = c => '<nav class="abas" aria-label="Gestão">' + Object.entries({ admin: 'Resumo', 'admin-redacoes': 'Redações', 'admin-aulas': 'Aulas', 'admin-alunos': 'Alunos', 'admin-questoes': 'Questões', 'admin-ajustes': 'Ajustes' }).map(([k, n]) => `<a href="${url(k)}"${k === c.p ? ' aria-current="page"' : ''}>${n}</a>`).join('') + '</nav>';
const pg = (c, t, h) => c.pagina(t, menu(c) + h);
const lista = (l, vazio) => l.length ? `<ul class="lista">${l.join('')}</ul>` : `<p>${vazio}</p>`;
const inteiro = (s, a, b, d) => { const n = Number.parseInt(s, 10); return Number.isNaN(n) ? d : Math.min(b, Math.max(a, n)); };
const dataOk = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T12:00').toISOString().slice(0, 10) === s;

T.admin = async c => {
  const m = await db.um("SELECT (SELECT COUNT(*) FROM usuarios WHERE admin = 0) alunos, (SELECT COUNT(*) FROM usuarios WHERE admin = 0 AND criado > NOW() - INTERVAL 7 DAY) novos, (SELECT COUNT(DISTINCT usuario_id) FROM atividade WHERE dia > CURDATE() - INTERVAL 7 DAY) ativos, (SELECT COUNT(*) FROM assinaturas WHERE status = 'authorized') assin, (SELECT COALESCE(SUM(valor), 0) FROM assinaturas WHERE status = 'authorized') mrr, (SELECT COUNT(*) FROM assinaturas WHERE status = 'cancelled' AND atualizado >= DATE_FORMAT(NOW(), '%Y-%m-01')) canc, (SELECT COUNT(*) FROM redacoes WHERE status = 'enviada') fila");
  const f = []; if (!await R.empresaOk()) f.push('Preencha os dados da empresa em Ajustes.'); if (!env.MP_ACCESS_TOKEN || !env.MP_WEBHOOK_SECRET) f.push('Cadastre MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET nas variáveis de ambiente.'); if (!env.SMTP_USER || !env.SMTP_PASS) f.push('Cadastre SMTP_USER e SMTP_PASS para o site enviar e-mails.'); if (!(await planos()).plus.valor) f.push('Defina o preço do Opkey Plus em Ajustes, se quiser vender só a plataforma.');
  pg(c, 'Gestão', `<div class="grade3">${[[m.alunos, `alunos (${m.novos} novos em 7 dias)`], [m.ativos, 'estudaram nos últimos 7 dias'], [m.assin, 'assinaturas ativas'], [real(m.mrr), 'por mês em assinaturas'], [m.canc, 'cancelamentos no mês'], [m.fila, 'redações para corrigir']].map(([v, t]) => `<div class="bloco num"><b>${v}</b><span>${t}</span></div>`).join('')}</div>${f.length ? `<section class="bloco"><h2>${await R.vendaAberta() ? 'Pendências' : 'Falta para abrir a venda'}</h2><ul class="pontos">${f.map(x => `<li>${x}</li>`).join('')}</ul></section>` : ''}`);
};
T['admin-redacoes'] = async c => pg(c, 'Redações', `<section class="bloco">${lista((await db.todos("SELECT r.*, u.nome FROM redacoes r JOIN usuarios u ON u.id = r.usuario_id WHERE r.status <> 'rascunho' ORDER BY r.status = 'corrigida', IF(r.status = 'enviada', r.enviada, NULL), r.corrigida DESC LIMIT 100")).map(r => `<li><div><b>${e(r.tema)}</b><span>${e(r.nome)}, ${dataBr(r.enviada, true)}</span></div><span>${r.status === 'enviada' ? 'Aguardando' : 'Corrigida'}</span><a href="${url('admin-corrigir', { id: r.id })}">${r.status === 'enviada' ? 'Corrigir' : 'Rever'}</a></li>`), 'Nenhuma redação enviada.')}</section>`);

const MAX = 12 * 1048576;
const lerForm = req => new Promise((ok, no) => { // formulário com arquivo, até 12 MB
  const b = {}, ps = []; let grande = false, bb;
  try { bb = busboy({ headers: req.headers, limits: { fileSize: MAX, files: 1, fields: 20, fieldSize: 40000 } }); } catch (x) { return no(x); }
  bb.on('field', (k, v) => { b[k] = v; }); bb.on('file', (k, f) => { f.on('data', d => ps.push(d)); f.on('limit', () => { grande = true; }); });
  bb.on('close', () => ok({ b, arq: Buffer.concat(ps), grande })); bb.on('error', no); req.pipe(bb);
});
function tipoAudio(d) { // olha o conteúdo, não o nome do arquivo
  const t = (a, b) => d.toString('latin1', a, b);
  if (t(0, 3) === 'ID3' || (d[0] === 0xff && (d[1] & 0xe6) === 0xe2)) return 'audio/mpeg';
  if (t(4, 8) === 'ftyp') return 'audio/mp4'; if (t(0, 4) === 'OggS') return 'audio/ogg';
  if (t(0, 4) === 'RIFF' && t(8, 12) === 'WAVE') return 'audio/wav'; if (d.readUInt32BE(0) === 0x1a45dfa3) return 'audio/webm'; return null;
}
T['admin-corrigir'] = async c => {
  const id = c.id, aqui = url('admin-corrigir', { id });
  const r = await db.um("SELECT r.*, u.nome, u.email FROM redacoes r JOIN usuarios u ON u.id = r.usuario_id WHERE r.id = ? AND r.status <> 'rascunho'", [id]);
  if (!r) return c.simples('Não encontrada', 'Esta redação não existe.', 404);
  if (c.POST) {
    const erro = t => { c.aviso(t, 'erro'); c.ir(aqui); };
    let arq = Buffer.alloc(0), grande = false;
    if (c.req.is('multipart/form-data')) { ({ b: c.b, arq, grande } = await lerForm(c.req)); if (!c.csrfOk(c.b.csrf)) return c.simples('Sessão expirada', 'Volte, recarregue a página e tente de novo.', 403); }
    const n = [1, 2, 3, 4, 5].map(i => Number(c.post('c' + i))); if (n.some((v, i) => !c.post('c' + (i + 1)) || ![0, 40, 80, 120, 160, 200].includes(v))) return erro('Cada competência vai de 0 a 200, de 40 em 40.');
    const cm = c.post('comentario', 6000); if (!cm) return erro('Escreva o comentário.');
    if (grande) return erro('O áudio passou de 12 MB. Grave em MP3 ou M4A.');
    const tp = arq.length ? (arq.length > 12 && tipoAudio(arq)) : null; if (arq.length && !tp) return erro('Áudio não aceito. Use MP3, M4A, OGG, WAV ou WebM de até 12 MB.');
    await db.tx(async d => {
      if (tp) { await d.q('DELETE FROM audios WHERE redacao_id = ?', [id]); for (let i = 0, k = 0; i < arq.length; i += 524288, k++) await d.q('INSERT INTO audios VALUES (?, ?, ?)', [id, k, arq.subarray(i, i + 524288)]); }
      await d.q("UPDATE redacoes SET c1 = ?, c2 = ?, c3 = ?, c4 = ?, c5 = ?, comentario = ?, audio = ?, status = 'corrigida', corrigida = COALESCE(corrigida, NOW()) WHERE id = ?", [...n, cm, tp || r.audio, id]);
    });
    const ok = r.status !== 'enviada' || await enviarEmail(r.email, 'Sua redação foi corrigida', `Olá, ${r.nome}.\n\nA devolutiva da sua redação já está na Opkey, com nota por competência e comentário:\n${site()}${url('redacao-ver', { id })}\n\nOpkey`);
    c.aviso(ok ? 'Devolutiva publicada.' : 'Devolutiva publicada, mas o e-mail de aviso não saiu.'); return c.ir(url('admin-redacoes'));
  }
  pg(c, 'Corrigir redação', `<p class="tema"><b>${e(r.nome)}.</b> Tema: ${e(r.tema)}</p><div class="grade2"><section class="bloco"><p class="texto">${nl(r.texto)}</p></section><form class="bloco" method="post" enctype="multipart/form-data">${c.campo}${COMPS.map((n, i) => `<label>${i + 1}. ${n}<select name="c${i + 1}">${[0, 40, 80, 120, 160, 200].map(v => `<option${(r['c' + (i + 1)] ?? 120) === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}<label>Comentário<textarea name="comentario" rows="8" required maxlength="6000">${e(r.comentario)}</textarea></label><label>Áudio (opcional, até 12 MB)<input type="file" name="audio" accept="audio/*"></label>${r.audio ? `<audio controls preload="none" src="${url('redacao-audio', { id })}"></audio>` : ''}<button class="btn">Publicar devolutiva</button></form></div>`);
};
T['admin-aulas'] = async c => {
  if (c.POST) {
    if (c.post('acao') === 'apagar') { await db.q('DELETE FROM aulas WHERE id = ?', [inteiro(c.post('id'), 0, 4e9, 0)]); c.aviso('Aula apagada.'); return c.ir(url(c.p)); }
    const m = /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):([0-5]\d)$/.exec(c.post('inicio')), l = c.post('link', 200);
    if (!c.post('titulo') || !m || !dataOk(m[1]) || !/^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(l)) c.aviso('Preencha título, data e um link no formato https://meet.google.com/abc-defg-hij.', 'erro');
    else { await db.q('INSERT INTO aulas (titulo, descricao, inicio, duracao, link) VALUES (?, ?, ?, ?, ?)', [c.post('titulo', 120), c.post('descricao', 400), `${m[1]} ${m[2]}:${m[3]}:00`, inteiro(c.post('duracao'), 15, 300, 60), l]); c.aviso('Aula marcada.'); } return c.ir(url(c.p));
  }
  const as = await db.todos('SELECT a.*, (SELECT COUNT(*) FROM presencas WHERE aula_id = a.id) n FROM aulas a ORDER BY inicio DESC LIMIT 60');
  pg(c, 'Aulas ao vivo', `<form class="bloco" method="post">${c.campo}<h2>Marcar aula</h2><div class="campos"><label>Título<input name="titulo" required maxlength="120"></label><label>Data e hora<input type="datetime-local" name="inicio" required></label><label>Duração em minutos<input type="number" name="duracao" value="60" min="15" max="300" required></label><label>Link do Google Meet<input type="url" name="link" placeholder="https://meet.google.com/abc-defg-hij" required></label></div><label>Descrição<input name="descricao" maxlength="400"></label><button class="btn">Marcar</button></form><section class="bloco"><h2>Agenda</h2>${lista(as.map(a => `<li><div><b>${e(a.titulo)}</b><span>${dataBr(a.inicio, true)}</span></div><span>${a.n} presentes</span><form method="post">${c.campo}<input type="hidden" name="id" value="${a.id}"><button class="link" name="acao" value="apagar">Apagar</button></form></li>`), 'Nenhuma aula.')}</section>`);
};
T['admin-alunos'] = async c => {
  const b = String(c.q.b || '').trim().slice(0, 80), k = '%' + b.replace(/[%_\\]/g, '\\$&') + '%', as = await db.todos('SELECT * FROM usuarios WHERE admin = 0 AND (nome LIKE ? OR email LIKE ?) ORDER BY id DESC LIMIT 100', [k, k]), pl = await planos();
  pg(c, 'Alunos', `<form class="busca"><input name="b" value="${e(b)}" aria-label="Buscar por nome ou e-mail" placeholder="Nome ou e-mail"><button class="btn">Buscar</button></form><section class="bloco">${lista(as.map(a => `<li><div><b>${e(a.nome)}</b><span>${e(a.email)}</span></div><span>${planoDe(a) === 'gratis' ? 'Grátis' : e(pl[planoDe(a)].nome)}</span><a href="${url('admin-aluno', { id: a.id })}">Abrir</a></li>`), 'Nenhum aluno encontrado.')}</section>`);
};
T['admin-aluno'] = async c => {
  const id = c.id, a = await db.um('SELECT * FROM usuarios WHERE id = ? AND admin = 0', [id]), pl = await planos(); if (!a) return c.simples('Não encontrado', 'Este aluno não existe.', 404);
  if (c.POST) { const k = c.post('plano'), d = c.post('ate'); if (k !== 'gratis' && (!Object.hasOwn(pl, k) || !dataOk(d))) c.aviso('Escolha o plano e a data final.', 'erro'); else { await db.q('UPDATE usuarios SET plano = ?, plano_ate = ?, creditos = ? WHERE id = ?', [k, k === 'gratis' ? null : d + ' 23:59:59', inteiro(c.post('creditos'), 0, 100, 0), id]); c.aviso('Aluno atualizado.'); } return c.ir(url(c.p, { id })); }
  const s = await db.um('SELECT COUNT(*) n, SUM(acertos) a, SUM(total) t FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL', [id]), as = await M.assinaturaAtiva(id), mes = new Date(); mes.setMonth(mes.getMonth() + 1);
  pg(c, a.nome, `<div class="grade2"><section class="bloco"><h2>Resumo</h2><p>${e(a.email)}<br>Desde ${dataBr(a.criado)}<br>${s.n} simulados${Number(s.t) ? `, ${pct(s.a, s.t)}% de acertos` : ''}<br>${await R.sequencia(id)} dias seguidos</p>${barras(await R.desempenho(id))}</section><form class="bloco" method="post">${c.campo}<h2>Liberar acesso</h2><p>${as ? 'Este aluno assina pelo Mercado Pago. Mudar aqui não altera a cobrança dele.' : 'Para quem pagou por outro meio, como Pix.'}</p><label>Plano<select name="plano"><option value="gratis">Grátis</option>${Object.entries(pl).map(([k, x]) => `<option value="${k}"${planoDe(a) === k ? ' selected' : ''}>${e(x.nome)}</option>`).join('')}</select></label><label>Válido até<input type="date" name="ate" value="${a.plano_ate ? a.plano_ate.slice(0, 10) : sql(mes, false)}"></label><label>Correções avulsas<input type="number" name="creditos" min="0" max="100" value="${a.creditos}"></label><button class="btn">Salvar</button></form></div>`);
};
T['admin-questoes'] = async c => {
  const qs = await db.todos('SELECT q.*, (SELECT COUNT(i.resposta) FROM itens i WHERE i.questao_id = q.id) n, (SELECT SUM(i.resposta = q.correta) FROM itens i WHERE i.questao_id = q.id) c FROM questoes q ORDER BY area, id');
  pg(c, 'Questões', `<p><a class="btn" href="${url('admin-questao')}">Nova questão</a></p><section class="bloco"><p>${qs.length} questões</p>${lista(qs.map(x => `<li><div><b>${e(x.enunciado.length > 110 ? x.enunciado.slice(0, 109) + '…' : x.enunciado)}</b><span>${e(x.area)}${x.ativa ? '' : ', fora dos simulados'}</span></div><span>${x.n ? pct(x.c, x.n) + '% acertam' : 'Sem respostas'}</span><a href="${url('admin-questao', { id: x.id })}">Editar</a></li>`), 'Nenhuma questão.')}</section>`);
};
T['admin-questao'] = async c => {
  const id = c.id, x = id ? await db.um('SELECT * FROM questoes WHERE id = ?', [id]) : null; if (id && !x) return c.simples('Não encontrada', 'Esta questão não existe.', 404);
  if (c.POST) {
    const al = [0, 1, 2, 3, 4].map(i => c.post('a' + i)), k = c.post('correta'); if (!AREAS.includes(c.post('area')) || !c.post('enunciado') || !c.post('explicacao') || al.includes('') || !/^[0-4]$/.test(k)) { c.aviso('Preencha tudo, com as cinco alternativas.', 'erro'); return c.ir(url(c.p, id ? { id } : null)); }
    const v = [c.post('area'), c.post('enunciado', 4000), JSON.stringify(al), Number(k), c.post('explicacao', 2000), c.b.ativa ? 1 : 0];
    if (id) await db.q('UPDATE questoes SET area = ?, enunciado = ?, alternativas = ?, correta = ?, explicacao = ?, ativa = ? WHERE id = ?', [...v, id]); else await db.q('INSERT INTO questoes (area, enunciado, alternativas, correta, explicacao, ativa) VALUES (?, ?, ?, ?, ?, ?)', v); c.aviso('Questão salva.'); return c.ir(url('admin-questoes'));
  }
  const al = x ? JSON.parse(x.alternativas) : ['', '', '', '', ''];
  pg(c, x ? 'Editar questão' : 'Nova questão', `<form class="bloco" method="post">${c.campo}<label>Matéria<select name="area">${AREAS.map(a => `<option${x?.area === a ? ' selected' : ''}>${a}</option>`).join('')}</select></label><label>Enunciado<textarea name="enunciado" rows="5" required>${e(x?.enunciado)}</textarea></label>${al.map((t, i) => `<label>Alternativa ${LETRA[i]}<input name="a${i}" value="${e(t)}" required maxlength="500"></label>`).join('')}<label>Correta<select name="correta">${[0, 1, 2, 3, 4].map(i => `<option value="${i}"${x?.correta === i ? ' selected' : ''}>${LETRA[i]}</option>`).join('')}</select></label><label>Explicação<textarea name="explicacao" rows="3" required>${e(x?.explicacao)}</textarea></label><label class="marcar"><input type="checkbox" name="ativa" value="1"${!x || x.ativa ? ' checked' : ''}> Usar nos simulados</label><button class="btn">Salvar</button></form>`);
};
T['admin-ajustes'] = async c => {
  const C = { empresa_nome: 'Nome ou razão social', empresa_doc: 'CPF ou CNPJ', empresa_endereco: 'Endereço completo', empresa_email: 'E-mail de atendimento', preco_plus: 'Preço mensal do Opkey Plus em reais (vazio esconde o plano)' };
  if (c.POST) { const pr = c.post('preco_plus').replace(',', '.'); if (pr && !(/^\d{1,4}(\.\d{1,2})?$/.test(pr) && Number(pr) >= 1)) { c.aviso('Preço inválido. Exemplo: 39,90.', 'erro'); return c.ir(url(c.p)); } for (const k in C) await db.q('REPLACE INTO ajustes VALUES (?, ?)', [k, k === 'preco_plus' ? pr : c.post(k, 300)]); limparAjustes(); c.aviso('Ajustes salvos.'); return c.ir(url(c.p)); }
  const a = await ajustes(); pg(c, 'Ajustes', `<form class="bloco" method="post">${c.campo}<p>Os dados da empresa aparecem nos termos de uso, como a lei exige para vender pela internet.</p>${Object.entries(C).map(([k, n]) => `<label>${n}<input name="${k}" value="${e(k === 'preco_plus' ? (a[k] || '').replace('.', ',') : a[k])}" maxlength="300"></label>`).join('')}<button class="btn">Salvar</button></form>`);
};
module.exports = T;

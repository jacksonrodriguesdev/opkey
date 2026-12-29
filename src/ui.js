// Peças visuais da Opkey. Todos os painéis usam só estas, para falar a mesma língua.
const { e, url, slug } = require('./util');
const IC = require('./icones.json');
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || IC.info}</svg>`;
const area = a => 'a-' + slug(a || 'geral');
// Assinatura da marca: o progresso é o perfil de uma chave.
const DENTES = [10, 16, 8, 14, 18, 11, 15, 9, 17, 12, 14, 8, 18, 10, 15, 13];
const chave = (pct, rotulo = '', n = 16) => { pct = Math.max(0, Math.min(100, Math.round(pct || 0))); const f = pct ? Math.max(1, Math.round(pct / 100 * n)) : 0; return `<svg class="chave" viewBox="0 0 ${n * 12 + 2} 22" preserveAspectRatio="none" role="img" aria-label="${e(rotulo ? rotulo + ': ' : '')}${pct}%"><rect class="haste" x="0" y="0" width="${n * 12 + 2}" height="4" rx="2"/>${Array.from({ length: n }, (_, i) => `<rect class="${i < f ? 'cheio' : ''}" x="${i * 12 + 2}" y="3" width="9" height="${DENTES[i % 16]}" rx="1.5"/>`).join('')}</svg>`; };
const btn = (t, href, o = {}) => `<a class="btn ${o.c || ''}" href="${href}"${o.fora ? ' target="_blank" rel="noopener"' : ''}>${o.i ? ic(o.i) : ''}${e(t)}</a>`;
const form = (c, acao, h, o = {}) => `<form method="post" action="${acao}" class="${o.c || ''}"${o.arq ? ' enctype="multipart/form-data"' : ''}>${c.campo}${h}</form>`;
const bloco = (t, h, o = {}) => `<section class="bloco ${o.c || ''}"${o.id ? ` id="${o.id}"` : ''}>${t ? `<header class="cab"><h2>${o.i ? ic(o.i) : ''}${e(t)}</h2>${o.a || ''}</header>` : ''}${h}</section>`;
const vazio = (i, t, x, a = '') => `<div class="vazio">${ic(i)}<b>${e(t)}</b><p>${e(x)}</p>${a}</div>`;
const num = (v, t, o = {}) => `${o.href ? `<a href="${o.href}"` : '<div'} class="num ${o.c || ''}">${o.i ? ic(o.i) : ''}<b>${v}</b><span>${e(t)}</span>${o.href ? '</a>' : '</div>'}`;
const COR = { aberto: 'roxo', respondido: 'azul', aguardando: 'sol', fechado: 'cinza', aguardando_pagamento: 'sol', orcamento: 'sol', pago: 'azul', em_andamento: 'roxo', entregue: 'verde', concluido: 'verde', cancelado: 'cinza', enviada: 'sol', corrigida: 'verde', rascunho: 'cinza', fila: 'sol', enviando: 'sol', enviado: 'azul', aberto_mail: 'verde', clicado: 'verde', falha: 'erro', devolvido: 'erro', spam: 'erro', vencido: 'cinza', bloqueado: 'cinza', authorized: 'verde', pending: 'sol', cancelled: 'cinza', paused: 'sol', erro: 'erro', approved: 'verde' };
const NOME = { aberto: 'Aberto', respondido: 'Respondido', aguardando: 'Aguardando você', fechado: 'Resolvido', aguardando_pagamento: 'Aguardando pagamento', orcamento: 'Em orçamento', pago: 'Pago', em_andamento: 'Em andamento', entregue: 'Entregue', concluido: 'Concluído', cancelado: 'Cancelado', enviada: 'Em correção', corrigida: 'Corrigida', rascunho: 'Rascunho', fila: 'Na fila', enviando: 'Enviando', enviado: 'Enviado', clicado: 'Clicado', falha: 'Falhou', devolvido: 'Devolvido', spam: 'Marcado como spam', vencido: 'Não enviado a tempo', bloqueado: 'Bloqueado', authorized: 'Ativa', pending: 'Pendente', cancelled: 'Cancelada', paused: 'Pausada', erro: 'Erro', approved: 'Aprovado' };
const selo = (k, t) => `<span class="selo s-${COR[k] || k}">${e(t || NOME[k] || k)}</span>`;
const linha = (o) => `<li class="${o.c || ''}">${o.i ? `<span class="bola ${o.ac || ''}">${ic(o.i)}</span>` : ''}<div><b>${o.href ? `<a href="${o.href}">${e(o.t)}</a>` : e(o.t)}</b>${o.s ? `<span>${o.s}</span>` : ''}</div>${o.d ? `<div class="dir">${o.d}</div>` : ''}</li>`;
const lista = (l, v = '') => l.length ? `<ul class="lista">${l.join('')}</ul>` : v;
const abas = (l, at) => `<nav class="abas" aria-label="Filtro">${l.map(([k, t, h, n]) => `<a href="${h}"${k === at ? ' aria-current="page"' : ''}>${e(t)}${n ? ` <i>${n}</i>` : ''}</a>`).join('')}</nav>`;
const opcoes = (l, at) => l.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${e(v)}"${String(v) === String(at ?? '') ? ' selected' : ''}>${e(t)}</option>`; }).join('');
const campo = (r, h, d = '') => `<label>${e(r)}${d ? `<small>${e(d)}</small>` : ''}${h}</label>`;
const inp = (n, v = '', a = '') => `<input name="${n}" value="${e(v)}" ${a}>`;
const paginas = (c, total, por, at) => { const n = Math.ceil(total / por); if (n < 2) return ''; const q = p => '?' + new URLSearchParams({ ...c.q, pg: p }); return `<nav class="paginas" aria-label="Páginas">${at > 1 ? `<a class="btn vazio-b" href="${q(at - 1)}">Anterior</a>` : '<span></span>'}<span>${at} de ${n}</span>${at < n ? `<a class="btn vazio-b" href="${q(at + 1)}">Próxima</a>` : '<span></span>'}</nav>`; };

// Texto das aulas e da ajuda: markdown simples, sempre escapado.
const LINKS = { '@tcc': '/#tcc', '@redacao': '/app/redacao', '@faculdades': '/tcc-nas-faculdades/' };
const inline = s => e(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(“])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, h) => { h = LINKS[h] || h; return /^(https:\/\/|\/(?!\/)|#)/.test(h) ? `<a href="${h}"${h.startsWith('https') ? ' target="_blank" rel="noopener"' : ''}>${t}</a>` : t; });
function md(s) {
  const L = String(s || '').replace(/\r/g, '').split('\n'), o = []; let i = 0;
  const enq = (r, f) => { const x = []; while (i < L.length && r.test(L[i])) x.push(f(L[i++])); return x; };
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    if (/^#{2,4} /.test(l)) { const n = l.match(/^#+/)[0].length; o.push(`<h${n}>${inline(l.slice(n + 1))}</h${n}>`); i++; }
    else if (/^[-*] /.test(l)) o.push('<ul>' + enq(/^[-*] /, x => `<li>${inline(x.slice(2))}</li>`).join('') + '</ul>');
    else if (/^\d+\. /.test(l)) o.push('<ol>' + enq(/^\d+\. /, x => `<li>${inline(x.replace(/^\d+\. /, ''))}</li>`).join('') + '</ol>');
    else if (/^> ?/.test(l)) o.push('<blockquote>' + enq(/^> ?/, x => inline(x.replace(/^> ?/, ''))).join('<br>') + '</blockquote>');
    else if (/^\|/.test(l)) { const r = enq(/^\|/, x => x.replace(/^\||\|\s*$/g, '').split('|').map(y => y.trim())).filter(x => !x.every(y => /^:?-+:?$/.test(y))); o.push(`<div class="rola"><table><thead><tr>${r[0].map(x => `<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>${r.slice(1).map(x => `<tr>${x.map(y => `<td>${inline(y)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); }
    else o.push('<p>' + enq(/^(?!#{2,4} |[-*] |\d+\. |> ?|\|)\S/, inline).join('<br>') + '</p>') && L[i] === l && i++;
  }
  return `<div class="prosa">${o.join('')}</div>`;
}

// Navegação de cada ambiente: [rota, nome, ícone, contador]
const NAV = {
  aluno: [['Estudar', [['painel', 'Visão geral', 'painel'], ['cursos', 'Meus cursos', 'cursos'], ['trilha', 'Minha trilha', 'trilha'], ['simulados', 'Simulados', 'simulados'], ['redacao', 'Redação', 'redacao'], ['tutor', 'Tutor', 'tutor']]],
    ['Acompanhar', [['agenda', 'Agenda', 'agenda'], ['desempenho', 'Desempenho', 'desempenho'], ['biblioteca', 'Biblioteca', 'biblioteca'], ['certificados', 'Certificados', 'certificados']]],
    ['Sua conta', [['servicos', 'Serviços', 'servicos'], ['assinatura', 'Assinatura', 'assinatura'], ['suporte', 'Suporte', 'suporte'], ['conta', 'Meu perfil', 'conta']]]],
  equipe: [['Hoje', [['equipe', 'Visão geral', 'painel']]],
    ['Ensino', [['equipe-redacoes', 'Redações', 'redacao', 'redacoes'], ['equipe-duvidas', 'Dúvidas', 'duvida', 'duvidas'], ['equipe-cursos', 'Cursos', 'cursos'], ['equipe-aulas', 'Aulas ao vivo', 'video'], ['equipe-questoes', 'Questões', 'questoes'], ['equipe-biblioteca', 'Biblioteca', 'biblioteca'], ['equipe-turma', 'Alunos', 'formatura']]],
    ['Atendimento', [['equipe-chamados', 'Chamados', 'suporte', 'chamados'], ['equipe-pedidos', 'Pedidos', 'pedido', 'pedidos'], ['equipe-ajuda', 'Central de ajuda', 'info']]]],
  gestao: [['Empresa', [['admin', 'Indicadores', 'grafico'], ['admin-alunos', 'Alunos', 'usuarios'], ['admin-financeiro', 'Financeiro', 'dinheiro'], ['admin-servicos', 'Serviços', 'servicos'], ['admin-cupons', 'Cupons', 'cupom']]],
    ['Comunicação', [['admin-comunicar', 'Enviar aviso', 'megafone'], ['admin-automacoes', 'Automações', 'raio'], ['admin-emails', 'E-mails', 'email']]],
    ['Sistema', [['admin-equipe', 'Equipe', 'equipe'], ['admin-auditoria', 'Auditoria', 'auditoria'], ['admin-ajustes', 'Ajustes', 'ajustes']]]],
};
const AMB = { aluno: ['Aluno', 'painel', 'formatura'], equipe: ['Equipe', 'equipe', 'equipe'], gestao: ['Gestão', 'admin', 'grafico'] };
const PERM = { mentor: ['equipe', 'equipe-redacoes', 'equipe-duvidas', 'equipe-cursos', 'equipe-aulas', 'equipe-questoes', 'equipe-biblioteca', 'equipe-turma', 'equipe-chamados', 'equipe-pedidos'], atendimento: ['equipe', 'equipe-chamados', 'equipe-pedidos', 'equipe-ajuda', 'equipe-turma'] };
const FILHAS = { curso: 'cursos', licao: 'cursos', servico: 'servicos', pedido: 'servicos', chamado: 'suporte', ajuda: 'suporte', 'equipe-corrigir': 'equipe-redacoes', 'equipe-curso': 'equipe-cursos', 'equipe-licao': 'equipe-cursos', 'equipe-questao': 'equipe-questoes', 'equipe-aluno': 'equipe-turma', 'equipe-chamado': 'equipe-chamados', 'equipe-pedido': 'equipe-pedidos', 'admin-aluno': 'admin-alunos', 'admin-servico': 'admin-servicos', 'admin-email': 'admin-emails' };
const secao = p => FILHAS[p] || (p.startsWith('equipe') || p.startsWith('admin') ? p : p.split('-')[0]);
const ehEquipe = u => !!u.admin || ['mentor', 'atendimento'].includes(u.papel);
const pode = (u, p) => { if (p.startsWith('admin')) return !!u.admin; if (p.startsWith('equipe')) return !!u.admin || (PERM[u.papel] || []).includes(secao(p)); return true; };
const ambientes = u => ['aluno', ...(ehEquipe(u) ? ['equipe'] : []), ...(u.admin ? ['gestao'] : [])];
const amb = p => p.startsWith('admin') ? 'gestao' : p.startsWith('equipe') ? 'equipe' : 'aluno';

const cabeca = (t, c, tema) => `<!DOCTYPE html><html lang="pt-BR" data-tema="${tema}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark"><title>${e(t)} | Opkey</title><link rel="icon" href="/images/icone.svg" type="image/svg+xml"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&amp;family=Inter:wght@400;500;600;700&amp;display=swap" rel="stylesheet"><link rel="stylesheet" href="/app/app.css?v=11"></head><body class="${c}">`;
const avisoHtml = v => v ? `<p class="aviso ${v[1] === 'erro' ? 'erro' : 'ok'}" role="status">${ic(v[1] === 'erro' ? 'alerta' : 'certo')}<span>${e(v[0])}</span></p>` : '';
const marca = h => `<a class="marca" href="${h}"><img src="/images/icone.svg" alt="" width="34" height="34"><b>Opkey</b></a>`;
function casca(c, t, h, o = {}) {
  const u = c.u, A = amb(c.p), s = o.secao || secao(c.p), N = c.contas || {}, ini = u.nome.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const item = ([k, n, i, q]) => !pode(u, k) ? '' : `<a href="${url(k)}"${s === k ? ' aria-current="page"' : ''}>${ic(i)}<span>${n}</span>${q && N[q] ? `<i>${N[q]}</i>` : ''}</a>`;
  const tb = { aluno: ['painel', 'cursos', 'simulados', 'agenda'], equipe: ['equipe', 'equipe-redacoes', 'equipe-chamados', 'equipe-pedidos'], gestao: ['admin', 'admin-alunos', 'admin-financeiro', 'admin-comunicar'] }[A], todos = NAV[A].flatMap(g => g[1]);
  const am = ambientes(u);
  return cabeca(t, 'app amb-' + A, c.tema) + `<a class="pular" href="#c">Pular para o conteúdo</a><aside class="lateral" id="menu"><div class="lat-topo">${marca(url(AMB[A][1]))}<button class="so-cel redondo" type="button" data-menu aria-label="Fechar menu">${ic('fechar')}</button></div>${am.length > 1 ? `<nav class="ambientes" aria-label="Trocar de painel">${am.map(k => `<a href="${url(AMB[k][1])}"${k === A ? ' aria-current="true"' : ''}>${AMB[k][0]}</a>`).join('')}</nav>` : ''}<nav class="menu" aria-label="${AMB[A][0]}">${NAV[A].map(([g, l]) => { const x = l.map(item).join(''); return x ? `<div><h2>${g}</h2>${x}</div>` : ''; }).join('')}</nav><form method="post" action="${url('sair')}">${c.campo}<button class="sair">${ic('sair')}<span>Sair</span></button></form></aside><div class="veu" data-menu></div>
<div class="corpo"><header class="topo"><button class="so-cel redondo" type="button" data-menu aria-label="Abrir menu" aria-controls="menu">${ic('menu')}</button><form class="busca-topo" action="${url('busca')}" role="search">${ic('busca')}<input name="q" type="search" placeholder="Buscar" aria-label="Buscar na plataforma" value="${e(c.p === 'busca' ? c.q.q : '')}"><kbd>/</kbd></form><button class="redondo" type="button" data-tema-troca aria-label="Trocar tema claro ou escuro">${ic('lua', 'i-lua')}${ic('sol', 'i-sol')}</button><div class="sino" data-sino data-id="${c.ultima || 0}"><a class="redondo" href="${url('notificacoes')}" aria-label="Notificações: ${c.sino || 0} não lidas" aria-haspopup="true">${ic('sino')}<i data-conta${c.sino ? '' : ' hidden'}>${c.sino > 99 ? '99+' : c.sino || 0}</i></a><div class="gaveta" data-gaveta hidden></div></div><a class="avatar" href="${url('conta')}" aria-label="Meu perfil">${e(ini)}</a></header>
<main id="c"><div class="titulo"><div>${o.volta ? `<a class="voltar" href="${o.volta[0]}">${ic('volta')}${e(o.volta[1])}</a>` : ''}<h1>${e(t)}</h1>${o.sub ? `<p>${o.sub}</p>` : ''}</div>${o.acoes ? `<div class="acoes">${o.acoes}</div>` : ''}</div>${avisoHtml(c.usar())}${h}</main></div><nav class="barra" aria-label="Atalhos">${tb.map(k => todos.find(x => x[0] === k)).filter(x => x && pode(u, x[0])).map(item).join('')}<button type="button" data-menu>${ic('menu')}<span>Menu</span></button></nav><div class="torradas" data-torradas aria-live="polite"></div><script src="/app/app.js?v=11"></script></body></html>`;
}
const fora = (t, h, av, o = {}) => cabeca(t, 'fora ' + (o.c || ''), o.tema || 'claro') + `<main class="cartao">${o.semMarca ? '' : marca('/')}${o.semTitulo ? '' : `<h1>${e(t)}</h1>`}${avisoHtml(av)}${h}</main></body></html>`;
module.exports = { ic, area, chave, btn, form, bloco, vazio, num, selo, NOME, linha, lista, abas, opcoes, campo, inp, paginas, md, casca, fora, pode, ehEquipe, amb, secao, e };

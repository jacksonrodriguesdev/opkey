// Centro de notificações: um só lugar decide o que chega no painel e o que chega por e-mail.
const db = require('./banco');
const { ajustes } = require('./util');
const email = require('./email');
const CATEGORIAS = {
  estudo: ['Estudo e metas', 'Lembretes, sequência, tarefas e resumo da semana'],
  aulas: ['Aulas ao vivo', 'Aulas marcadas e avisos antes de começar'],
  redacao: ['Redação, atividades e dúvidas', 'Devolutivas, atividades novas e respostas às suas perguntas'],
  conversas: ['Mensagens e chamadas', 'Quando um mentor escreve, chama ou marca um encontro'],
  suporte: ['Suporte e pedidos', 'Respostas de chamados e andamento dos serviços'],
  novidades: ['Novidades e ofertas', 'Cursos novos, cupons e comunicados'],
  pagamentos: ['Pagamentos', 'Assinatura e cobranças. Sempre ativo'],
  seguranca: ['Segurança', 'Senha e acesso. Sempre ativo'],
};
// n = { categoria, titulo, texto, link, botao, icone, chave, canais: ['painel','email'], assunto, codigo, origem, campanha_id }
// "chave" evita aviso repetido: o mesmo aluno nunca recebe duas vezes a mesma chave.
async function notificar(uid, n, c = db) {
  const u = await c.um('SELECT id, nome, email, email_ruim FROM usuarios WHERE id = ?', [uid]); if (!u) return false;
  const fixo = email.FIXAS.includes(n.categoria), p = fixo ? null : await c.um('SELECT painel, email FROM preferencias WHERE usuario_id = ? AND categoria = ?', [uid, n.categoria]);
  const nome = u.nome.split(' ')[0], t = s => String(s || '').replace(/\{\{\s*nome\s*\}\}/g, nome).replace(/\{\{\s*cupom\s*\}\}/g, n.codigo || '');
  const canais = n.canais || ['painel', 'email'], link = /^\/(?!\/)/.test(n.link || '') || /^https:\/\//.test(n.link || '') ? n.link : '';
  const painel = canais.includes('painel') && (!p || p.painel), mail = canais.includes('email') && !(p && !p.email) && !(u.email_ruim && n.categoria !== 'seguranca');
  // a linha é gravada mesmo com o painel desligado (já lida), para a chave valer nos dois canais
  const r = await c.q('INSERT IGNORE INTO notificacoes (usuario_id, categoria, titulo, texto, link, botao, icone, chave, lida, criado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ' + (painel ? 'NULL' : 'NOW()') + ', NOW())', [uid, n.categoria, t(n.titulo).slice(0, 160), t(n.texto).replace(/\*\*/g, '').slice(0, 500), link, n.botao || '', n.icone || 'sino', n.chave || null]);
  if (!r.affectedRows) return false;
  if (painel) require('./push').pecas.mandar(uid, { titulo: t(n.titulo), texto: t(n.texto).replace(/\*\*/g, ''), link: link.startsWith('/app/chamada') || !link ? link : '/app/notificacoes-abrir?id=' + r.insertId, chamada: link.startsWith('/app/chamada?') });
  if (mail) await email.enfileirar({ usuario_id: uid, para: u.email, categoria: n.categoria, origem: n.origem || '', campanha_id: n.campanha_id, assunto: t(n.assunto || n.titulo), titulo: t(n.titulo), texto: t(n.texto), link, botao: n.botao, codigo: n.codigo }, c);
  return true;
}
// Avisa a equipe no painel. O e-mail da equipe só sai para o que pede ação rápida.
async function equipe(papeis, n) {
  for (const x of await db.todos(`SELECT id FROM usuarios WHERE admin = 1${papeis.length ? ` OR papel IN (${papeis.map(() => '?').join(',')})` : ''}`, papeis)) await notificar(x.id, { canais: ['painel'], ...n });
}
const naoLidas = uid => db.valor('SELECT COUNT(*) FROM notificacoes WHERE usuario_id = ? AND lida IS NULL', [uid]);
const auditar = (c, acao, alvo = '') => db.q('INSERT INTO auditoria (usuario_id, acao, alvo, criado) VALUES (?, ?, ?, NOW())', [c.u?.id || null, acao.slice(0, 60), String(alvo).slice(0, 160)]);
module.exports = { notificar, equipe, naoLidas, auditar, CATEGORIAS };

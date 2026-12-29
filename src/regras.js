const db = require('./banco');
const { ajustes, ts, sql, e } = require('./util');
const env = process.env;
const TIPOS = { rapido: ['Simulado rápido', 10], materia: ['Simulado por matéria', 10], completo: ['Simulado completo de Humanas', 45] };
const AREAS = ['História', 'Geografia', 'Filosofia', 'Sociologia'];
const TEMAS = ['Desafios para combater a desinformação nas redes sociais no Brasil', 'Caminhos para ampliar o acesso à leitura entre jovens brasileiros', 'O turismo sustentável como ferramenta de desenvolvimento regional no Brasil', 'Impactos do uso excessivo de telas na aprendizagem', 'Desafios da mobilidade urbana nas cidades brasileiras', 'A preservação do patrimônio histórico e a identidade nacional'];
const COMPS = ['Norma-padrão', 'Tema e repertório', 'Argumentação', 'Coesão', 'Proposta de intervenção'];

// Planos. "correcoes" é por mês. O Plus só aparece quando o preço é definido em Gestão > Ajustes.
async function planos() {
  const a = await ajustes();
  return {
    plus: { nome: 'Opkey Plus', valor: Number(a.preco_plus || 0), correcoes: 0, aulas: false, itens: ['Simulados sem limite, por matéria e completos', 'Evolução detalhada por matéria', 'Rascunhos de redação ilimitados'] },
    redacao: { nome: 'Mentoria Redação 4x', valor: 119.90, correcoes: 4, aulas: false, itens: ['4 correções de redação por mês', 'Devolutiva em áudio', 'Simulados sem limite'] },
    humanas: { nome: 'Trilha Humanas + ENEM', valor: 169.00, correcoes: 0, aulas: true, itens: ['4 aulas ao vivo por mês', 'Simulação mensal com revisão', 'Simulados sem limite'] },
    completa: { nome: 'Mentoria Completa ENEM', valor: 239.00, correcoes: 5, aulas: true, itens: ['Redação semanal com áudio', '4 encontros ao vivo por mês', 'Simulados sem limite', 'Dúvidas no WhatsApp'] },
  };
}
const CHAVES = ['plus', 'redacao', 'humanas', 'completa'];
const planoDe = u => u.plano && u.plano !== 'gratis' && CHAVES.includes(u.plano) && u.plano_ate && ts(u.plano_ate) > Date.now() ? u.plano : 'gratis';
const pago = u => !!u.admin || planoDe(u) !== 'gratis';
const temAulas = async u => !!u.admin || !!(await planos())[planoDe(u)]?.aulas;
async function correcoesLivres(u, c = db) {
  const l = (await planos())[planoDe(u)]?.correcoes || 0;
  const usadas = await c.valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND origem = 'plano' AND enviada >= DATE_FORMAT(NOW(), '%Y-%m-01')", [u.id]);
  return { plano: Math.max(0, l - usadas), avulsas: u.creditos };
}
async function empresaOk() { const a = await ajustes(); return !!(a.empresa_nome && a.empresa_doc && a.empresa_endereco && a.empresa_email); }
const vendaAberta = async () => !!(env.MP_ACCESS_TOKEN && env.MP_WEBHOOK_SECRET) && await empresaOk();

const marcarDia = uid => db.q('INSERT IGNORE INTO atividade (usuario_id, dia) VALUES (?, CURDATE())', [uid]);
const dia = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return sql(d, false); };
async function sequencia(uid) {
  const d = new Set((await db.todos('SELECT dia FROM atividade WHERE usuario_id = ? ORDER BY dia DESC LIMIT 400', [uid])).map(x => x.dia));
  let k = d.has(dia(0)) ? 0 : -1, n = 0; while (d.has(dia(k))) { n++; k--; } return n;
}
const semana = () => { const s = (new Date().getDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => dia(i - s)); };
const diasSemana = async uid => (await db.todos('SELECT dia FROM atividade WHERE usuario_id = ? AND dia >= ?', [uid, semana()[0]])).map(x => x.dia);
async function conquistas(uid) {
  const s = await db.um('SELECT COUNT(*) n, MAX(acertos / total) m FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL', [uid]);
  const qs = await db.valor('SELECT COUNT(*) FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? AND s.fim IS NOT NULL AND i.resposta IS NOT NULL', [uid]);
  const r = await db.valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND status <> 'rascunho'", [uid]);
  const d = await db.valor('SELECT COUNT(*) FROM atividade WHERE usuario_id = ?', [uid]);
  return [['Primeiro simulado', 'Termine um simulado', s.n >= 1], ['Mira certa', 'Acerte 80% em um simulado', Number(s.m) >= .8], ['Cem questões', 'Responda 100 questões', qs >= 100], ['Primeira redação', 'Envie uma redação', r >= 1], ['Uma semana', 'Estude 7 dias seguidos', await sequencia(uid) >= 7], ['Constância', 'Estude em 30 dias diferentes', d >= 30]];
}
const desempenho = async uid => (await db.todos("SELECT q.area, COUNT(*) total, SUM(i.resposta <=> q.correta) certas FROM itens i JOIN questoes q ON q.id = i.questao_id JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? AND s.fim IS NOT NULL GROUP BY q.area ORDER BY FIELD(q.area, 'História', 'Geografia', 'Filosofia', 'Sociologia')", [uid])).map(x => ({ ...x, certas: Number(x.certas) }));
async function finalizar(s, c = db) { // corrige no servidor; o fim nunca passa do limite
  await c.q('UPDATE simulados SET fim = LEAST(NOW(), inicio + INTERVAL limite SECOND), acertos = (SELECT COUNT(*) FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = simulados.id AND i.resposta = q.correta) WHERE id = ? AND fim IS NULL', [s.id]);
  if (await c.valor('SELECT COUNT(*) FROM itens WHERE simulado_id = ? AND resposta IS NOT NULL', [s.id]) > 0) await c.q('INSERT IGNORE INTO atividade (usuario_id, dia) VALUES (?, CURDATE())', [s.usuario_id]);
}
const restante = s => Math.max(0, Math.round((ts(s.inicio) + s.limite * 1000 - Date.now()) / 1000));
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const barras = l => '<div class="barras">' + l.map(d => `<div><span>${e(d.area)}</span><span>${d.certas} de ${d.total} (${pct(d.certas, d.total)}%)</span><progress max="100" value="${pct(d.certas, d.total)}"></progress></div>`).join('') + '</div>';
module.exports = { TIPOS, AREAS, TEMAS, COMPS, planos, planoDe, pago, temAulas, correcoesLivres, empresaOk, vendaAberta, marcarDia, sequencia, semana, diasSemana, conquistas, desempenho, finalizar, restante, pct, barras };

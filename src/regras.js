const db = require('./banco');
const { ajustes, ts, sql, e } = require('./util');
const env = process.env;
const TIPOS = { rapido: ['Simulado rápido', 10], materia: ['Simulado por matéria', 10], completo: ['Simulado completo de Humanas', 45], enem: ['Simulado ENEM, todas as áreas', 40], fracos: ['Treino dos pontos fracos', 10], edicao: ['Prova do ENEM', 45], montada: ['Minha prova', 20], turma: ['Prova da turma', 20] };
const nomeSim = s => s.nome || TIPOS[s.tipo]?.[0] || 'Simulado';
const GRUPOS = { Humanas: ['História', 'Geografia', 'Filosofia', 'Sociologia'], Linguagens: ['Linguagens'], Natureza: ['Biologia', 'Física', 'Química'], 'Matemática': ['Matemática'] };
const AREAS = Object.values(GRUPOS).flat();
const COMPS = ['Norma-padrão', 'Tema e repertório', 'Argumentação', 'Coesão', 'Proposta de intervenção'];

// Planos. "correcoes" é por mês. O Plus só aparece quando o preço é definido em Gestão > Ajustes.
async function planos() {
  const a = await ajustes();
  return {
    plus: { nome: 'Opkey Plus', valor: Number(a.preco_plus || 0), correcoes: 0, aulas: false, itens: ['Todos os cursos e a biblioteca', 'Simulados sem limite, por matéria e completos', 'Desempenho detalhado e trilha semanal'] },
    redacao: { nome: 'Mentoria Redação 4x', valor: 119.90, correcoes: 4, aulas: false, itens: ['4 correções de redação por mês', 'Devolutiva em áudio, em até 48 horas', 'Mentor responsável por você', 'Todos os cursos e simulados sem limite'] },
    humanas: { nome: 'Trilha Humanas + ENEM', valor: 169.00, correcoes: 0, aulas: true, itens: ['4 aulas ao vivo por mês, com gravação', 'Simulação mensal com revisão', 'Mentor responsável por você', 'Todos os cursos e simulados sem limite'] },
    completa: { nome: 'Mentoria Completa ENEM', valor: 239.00, correcoes: 5, aulas: true, itens: ['Redação semanal com áudio, em até 48 horas', '4 encontros ao vivo por mês, com gravação', 'Mentor responsável por você', 'Simulação do mês com revisão', 'Todos os cursos e simulados sem limite', 'Dúvidas no WhatsApp'] },
    // sob consulta: só a gestão libera, depois da proposta
    vip: { nome: 'Acompanhamento Completo', valor: 0, correcoes: 0, aulas: false, itens: ['Agenda própria com o mentor', 'Todos os cursos e simulados sem limite', 'Suporte prioritário no WhatsApp'] },
  };
}
const CHAVES = ['plus', 'redacao', 'humanas', 'completa', 'vip'];
const PRAZO_REDACAO = 48; // horas prometidas no site
const planoDe = u => u.plano && u.plano !== 'gratis' && CHAVES.includes(u.plano) && u.plano_ate && ts(u.plano_ate) > Date.now() ? u.plano : 'gratis';
const pago = u => !!u.admin || (u.papel && u.papel !== 'aluno') || planoDe(u) !== 'gratis';
const temAulas = async u => !!u.admin || (u.papel && u.papel !== 'aluno') || !!(await planos())[planoDe(u)]?.aulas;
async function correcoesLivres(u, c = db) {
  const l = (await planos())[planoDe(u)]?.correcoes || 0;
  if (!l) return { plano: 0, avulsas: u.creditos, total: 0, renova: null };
  // O mês de correções conta do dia em que o plano começou, não do dia 1º. Quem assina no dia 28 não ganha o dobro.
  let ini = u.ciclo; if (!ini) { await c.q('UPDATE usuarios SET ciclo = NOW() WHERE id = ? AND ciclo IS NULL', [u.id]); ini = await c.valor('SELECT ciclo FROM usuarios WHERE id = ?', [u.id]); }
  const m = n => { const x = new Date(ts(ini)), d = x.getDate(); x.setMonth(x.getMonth() + n); if (x.getDate() !== d) x.setDate(0); return x; }; let k = 0; while (m(k + 1) <= Date.now()) k++;
  const usadas = await c.valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND origem = 'plano' AND enviada >= ?", [u.id, sql(m(k))]);
  return { plano: Math.max(0, l - usadas), avulsas: u.creditos, total: l, renova: sql(m(k + 1)) };
}
// Serviços longos também dão conversa direta com um mentor, enquanto o pedido está em andamento
const PEDIDO_MENTOR = col => `EXISTS (SELECT 1 FROM pedidos pm JOIN servicos sm ON sm.id = pm.servico_id WHERE pm.usuario_id = ${col} AND pm.pago_em IS NOT NULL AND pm.devolvido IS NULL AND pm.status IN ('pago', 'em_andamento', 'entregue') AND sm.slug IN ('acompanhamento', 'mentoria-tcc', 'intensivo-tcc', 'aula-particular'))`;
const comMentor = async u => pago(u) || !!Number(await db.valor('SELECT ' + PEDIDO_MENTOR('?'), [u.id]));
// Combo Simulado: duas provas completas para quem não assina
const passes = async (uid, c = db) => Math.max(0, 2 * await c.valor("SELECT COUNT(*) FROM pedidos p JOIN servicos s ON s.id = p.servico_id WHERE p.usuario_id = ? AND s.slug = 'combo-simulado' AND p.pago_em IS NOT NULL AND p.devolvido IS NULL AND p.status <> 'cancelado'", [uid]) - await c.valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND passe = 1', [uid]));
async function empresaOk() { const a = await ajustes(); return !!(a.empresa_nome && a.empresa_doc && a.empresa_endereco && a.empresa_email); }
const vendaAberta = async () => require('./demo').ativo() || !!(env.MP_ACCESS_TOKEN && env.MP_WEBHOOK_SECRET) && await empresaOk();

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
const desempenho = async uid => (await db.todos("SELECT q.area, COUNT(*) total, SUM(i.resposta <=> q.correta) certas FROM itens i JOIN questoes q ON q.id = i.questao_id JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? AND s.fim IS NOT NULL GROUP BY q.area", [uid])).sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area)).map(x => ({ ...x, certas: Number(x.certas) }));
async function finalizar(s, c = db) { // corrige no servidor; o fim nunca passa do limite
  await c.q('UPDATE simulados SET fim = LEAST(NOW(), inicio + INTERVAL limite SECOND), acertos = (SELECT COUNT(*) FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = simulados.id AND i.resposta = q.correta) WHERE id = ? AND fim IS NULL', [s.id]);
  if (s.ano && s.parte) await c.q('UPDATE simulados SET notas = ? WHERE id = ?', [JSON.stringify(await notasDe(s, c)), s.id]);
  if (await c.valor('SELECT COUNT(*) FROM itens WHERE simulado_id = ? AND resposta IS NOT NULL', [s.id]) > 0) { await c.q('INSERT IGNORE INTO atividade (usuario_id, dia) VALUES (?, CURDATE())', [s.usuario_id]); await cumprir(s.usuario_id, 'simulado', c); if (!s.oculto) await reveErros(s, c); }
}
async function notasDe(s, c = db) { // uma nota por área, só quando a área foi feita inteira
  const l = await c.todos('SELECT q.prova, q.tri_a a, q.tri_b b, q.tri_c c, q.correta, i.resposta FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ?', [s.id]), o = {};
  for (const p of new Set(l.map(x => x.prova))) { const k = l.filter(x => x.prova === p); if (p && k.length >= 38) o[p] = require('./tri').nota(p, k.map(x => ({ ...x, certo: x.resposta === x.correta }))); }
  return o;
}
const reveErros = async (s, c = db) => require('./estudo').errou(s.usuario_id, (await c.todos('SELECT i.questao_id id FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? AND i.resposta IS NOT NULL AND i.resposta <> q.correta', [s.id])).map(x => x.id), c);
const restante = s => Math.max(0, Math.round((ts(s.inicio) + s.limite * 1000 - Date.now()) / 1000));
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const V = require('./ui');
const barras = l => '<div class="barras">' + l.map(d => `<div class="${V.area(d.area)}"><span>${e(d.area)}</span><span>${d.certas} de ${d.total} (${pct(d.certas, d.total)}%)</span>${V.chave(pct(d.certas, d.total), d.area)}</div>`).join('') + '</div>';
// Curso comprado, ou liberado por uma turma ativa. Recebe só o id do aluno.
const COMPRADO = (curso, quem = '?') => `EXISTS (SELECT 1 FROM usuarios z WHERE z.id = ${quem} AND (EXISTS (SELECT 1 FROM acessos a WHERE a.curso_id = ${curso} AND a.usuario_id = z.id) OR EXISTS (SELECT 1 FROM turma_cursos tc JOIN turma_pessoas tp ON tp.turma_id = tc.turma_id AND tp.usuario_id = z.id JOIN turmas tt ON tt.id = tc.turma_id AND tt.ativa = 1 WHERE tc.curso_id = ${curso})))`;
const NA_TURMA = (turma, quem) => `EXISTS (SELECT 1 FROM turma_pessoas tp WHERE tp.turma_id = ${turma} AND tp.usuario_id = ${quem})`;
// Tutor só enxerga alunos das turmas dele. Para os outros papéis não muda nada.
const meus = (u, col) => u.papel === 'tutor' && !u.admin ? ` AND ${col} IN (SELECT x1.usuario_id FROM turma_pessoas x1 JOIN turma_pessoas x2 ON x2.turma_id = x1.turma_id AND x2.usuario_id = ${Number(u.id)})` : '';
const verCurso = (u, k, l) => k.acesso === 'gratis' || !!k.comprado || !!l?.livre || pago(u);
// Cursos com andamento e a próxima aula do aluno
async function meusCursos(uid, so) {
  const cs = await db.todos('SELECT k.*, ' + COMPRADO('k.id') + ' comprado FROM cursos k WHERE publicado = 1' + (so ? ' AND id = ?' : '') + ' ORDER BY ordem, id', so ? [uid, so] : [uid]);
  const ls = await db.todos('SELECT l.id, l.titulo, l.minutos, l.livre, m.curso_id, m.id modulo_id, p.vista, p.concluida FROM licoes l JOIN modulos m ON m.id = l.modulo_id LEFT JOIN progresso p ON p.licao_id = l.id AND p.usuario_id = ? ORDER BY m.ordem, m.id, l.ordem, l.id', [uid]);
  return cs.map(k => { const x = ls.filter(l => l.curso_id === k.id), f = x.filter(l => l.concluida).length; return { ...k, licoes: x, total: x.length, feitas: f, pct: pct(f, x.length), minutos: x.reduce((a, l) => a + l.minutos, 0), proxima: x.find(l => !l.concluida) || null, ultima: x.reduce((a, l) => l.vista && l.vista > a ? l.vista : a, '') }; });
}
// Marca como feita a tarefa de hoje que combina com o que o aluno acabou de fazer
const cumprir = (uid, tipo, c = db) => c.q('UPDATE tarefas SET feita = NOW() WHERE usuario_id = ? AND dia = CURDATE() AND tipo = ? AND feita IS NULL LIMIT 1', [uid, tipo]);
const semanaDia = d => ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][new Date(d + 'T12:00').getDay()];
// Cada aluno usa um cupom uma vez. "limite" é o total de usos, somando todos.
async function cupomGasto(id, uid, d = db) {
  const k = await d.um('SELECT limite FROM cupons WHERE id = ?', [id]), n = await d.um("SELECT COUNT(*) t, COALESCE(SUM(z.u <=> ?), 0) meu FROM (SELECT usuario_id u FROM pedidos WHERE cupom_id = ? AND pago_em IS NOT NULL UNION ALL SELECT usuario_id FROM assinaturas WHERE cupom_id = ? AND (status = 'authorized' OR id IN (SELECT assinatura_id FROM pagamentos WHERE status = 'approved' AND assinatura_id IS NOT NULL)) UNION ALL SELECT usuario_id FROM compras WHERE cupom_id = ? AND status = 'pago') z", [uid || 0, id, id, id]);
  return Number(n.meu) > 0 || (k?.limite > 0 && Number(n.t) >= k.limite);
}
async function cupom(cod, para, uid) {
  const k = cod && await db.um('SELECT * FROM cupons WHERE codigo = ? AND ativo = 1 AND (validade IS NULL OR validade >= CURDATE())', [cod.toUpperCase()]); if (!k || !['tudo', para].includes(k.vale_para)) return null;
  return await cupomGasto(k.id, uid) ? null : k;
}
// Preço de um plano por período, com o desconto que a gestão escolheu para cada prazo
const PERIODOS = [1, 3, 6, 12];
const descPeriodo = async m => { const n = Number((await ajustes())['desc_' + m] || 0); return n > 0 && n <= 60 ? n : 0; };
const precoPeriodo = async (v, m) => Math.round(v * m * (100 - await descPeriodo(m))) / 100;
const desconto = (v, k) => !k ? v : Math.max(0, Math.round((k.tipo === 'pct' ? v * (1 - k.valor / 100) : v - k.valor) * 100) / 100);
module.exports = { PRAZO_REDACAO, PEDIDO_MENTOR, comMentor, passes, COMPRADO, NA_TURMA, meus, PERIODOS, descPeriodo, precoPeriodo, TIPOS, nomeSim, reveErros, GRUPOS, AREAS, COMPS, planos, planoDe, pago, temAulas, correcoesLivres, empresaOk, vendaAberta, marcarDia, sequencia, semana, diasSemana, conquistas, desempenho, finalizar, restante, pct, barras, dia, verCurso, meusCursos, cumprir, semanaDia, cupom, cupomGasto, desconto };

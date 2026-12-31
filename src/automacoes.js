// Avisos automáticos. Rodam a cada minuto; a "chave" impede repetição mesmo com o servidor reiniciando.
const { sql } = require('./util-data');
const LISTA = {
  boas_vindas: { nome: 'Boas-vindas', quando: 'Assim que a conta é criada', titulo: 'Bem-vindo à Opkey, {{nome}}', texto: 'Comece pelo simulado rápido: são 10 questões, com correção na hora. Com o resultado, a plataforma monta sua primeira semana de estudo.' },
  tarefas_dia: { nome: 'Tarefas do dia', quando: 'De manhã, para quem tem tarefa na agenda', titulo: 'Seu estudo de hoje, {{nome}}', texto: 'Hoje tem: {{lista}}.' },
  sequencia: { nome: 'Sequência em risco', quando: 'À noite, para quem estudou ontem e ainda não hoje', titulo: 'Sua sequência de {{dias}} dias termina hoje', texto: 'Dez questões bastam para manter o ritmo, {{nome}}.' },
  ausente_3: { nome: 'Três dias sem estudar', quando: 'No terceiro dia parado', titulo: 'Vamos retomar, {{nome}}?', texto: 'Seu progresso está guardado. Volte por algo pequeno: uma aula curta ou um simulado de 10 questões.' },
  ausente_10: { nome: 'Dez dias sem estudar', quando: 'No décimo dia parado', titulo: 'Quer ajuda para reorganizar os estudos?', texto: 'Se a rotina apertou, diminua a meta da semana em vez de parar. E se algo atrapalhou, conte para o suporte.' },
  aula_amanha: { nome: 'Aula ao vivo amanhã', quando: 'Um dia antes, para quem tem acesso às aulas', titulo: 'Amanhã tem aula: {{aula}}', texto: 'Começa às {{hora}}, pelo Google Meet. A sala abre 15 minutos antes, na sua agenda.' },
  aula_agora: { nome: 'Sala aberta', quando: 'Quinze minutos antes da aula', titulo: 'A sala está aberta: {{aula}}', texto: 'A aula começa às {{hora}}. Entre pela agenda.' },
  revisao: { nome: 'Revisão dos erros', quando: 'Dois dias depois de um simulado abaixo de 60%', titulo: 'Hora de rever seus erros', texto: 'Faz dois dias que você fez um simulado com {{pct}}% de acertos. Rever as explicações agora ajuda a fixar.' },
  revisao_dia: { nome: 'Revisão do dia', quando: 'À tarde, para quem ainda tem questões para rever hoje', titulo: '{{questoes}} esperando sua revisão', texto: 'São questões que você errou, na hora certa de lembrar. Leva poucos minutos, {{nome}}.' },
  atividade_prazo: { nome: 'Entrega perto do prazo', quando: 'Um dia antes, para quem ainda não entregou', titulo: 'Último dia amanhã: {{atividade}}', texto: 'Você ainda não entregou esta atividade. O prazo termina amanhã.' },
  plano_vencendo: { nome: 'Plano perto do fim', quando: 'Três dias antes, para quem não tem renovação automática', titulo: 'Seu plano vai até {{data}}', texto: 'Para continuar com simulados sem limite e os cursos completos, renove em Assinatura.' },
  resumo: { nome: 'Resumo da semana', quando: 'Segunda de manhã, para quem estudou na semana anterior', titulo: 'Sua semana na Opkey', texto: 'Você estudou em {{dias}} dias, respondeu {{questoes}} questões e acertou {{pct}}%.' },
};
const CAT = { atividade_prazo: 'redacao', aula_amanha: 'aulas', aula_agora: 'aulas', plano_vencendo: 'pagamentos', boas_vindas: 'estudo' };
const troca = (s, v) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => k in v ? v[k] : m);
let ultimo = 0, rodando = false;

async function mandar(chave, uid, sufixo, v, n) {
  const db = require('./banco'), a = await db.um('SELECT * FROM automacoes WHERE chave = ? AND ativo = 1', [chave]); if (!a) return;
  if (await require('./notificar').notificar(uid, { categoria: CAT[chave] || 'estudo', titulo: troca(a.titulo, v), texto: troca(a.texto, v), chave: `auto:${chave}:${sufixo}`, origem: chave, ...n })) await db.q('UPDATE automacoes SET enviados = enviados + 1 WHERE chave = ?', [chave]);
}
async function rodar(agora = new Date()) {
  const db = require('./banco'); if (rodando) return; rodando = true;
  try {
    const hj = sql(agora, false), h = agora.getHours(), ativas = new Set((await db.todos('SELECT chave FROM automacoes WHERE ativo = 1')).map(x => x.chave)), t = sql(agora);
    const dia = async (k, f) => { if (ativas.has(k)) try { await f(); await db.q('UPDATE automacoes SET rodou = NOW() WHERE chave = ?', [k]); } catch (x) { console.error(`Opkey: automação ${k}: ${x.message}`); await falhou(k, x); } };
    const br = d => d.slice(0, 10).split('-').reverse().join('/');
    // quem pode entrar nas aulas ao vivo
    const COM_AULA = "u.admin = 0 AND u.papel = 'aluno' AND u.plano IN ('humanas', 'completa') AND u.plano_ate > ?";
    // aula de turma vai para a turma; aula aberta, para quem tem plano com aulas
    const PUBLICO = `((a.turma_id IS NULL AND ((a.aberta = 1 AND u.admin = 0 AND u.papel = 'aluno') OR (${COM_AULA}))) OR (a.turma_id IS NOT NULL AND u.admin = 0 AND u.papel = 'aluno' AND EXISTS (SELECT 1 FROM turma_pessoas tp WHERE tp.turma_id = a.turma_id AND tp.usuario_id = u.id)))`;
    await dia('aula_amanha', async () => { for (const x of await db.todos(`SELECT u.id uid, a.* FROM aulas a JOIN usuarios u ON ${PUBLICO} WHERE a.inicio BETWEEN CAST(? AS DATETIME) + INTERVAL 20 HOUR AND CAST(? AS DATETIME) + INTERVAL 24 HOUR`, [t, t, t])) await mandar('aula_amanha', x.uid, x.id, { aula: x.titulo, hora: x.inicio.slice(11, 16) }, { link: '/app/agenda', botao: 'Ver agenda', icone: 'video' }); });
    await dia('aula_agora', async () => { for (const x of await db.todos(`SELECT u.id uid, a.* FROM aulas a JOIN usuarios u ON ${PUBLICO} WHERE a.inicio BETWEEN CAST(? AS DATETIME) AND CAST(? AS DATETIME) + INTERVAL 15 MINUTE`, [t, t, t])) await mandar('aula_agora', x.uid, x.id, { aula: x.titulo, hora: x.inicio.slice(11, 16) }, { link: '/app/agenda', botao: 'Entrar', icone: 'video' }); });
    if (h >= 7 && h < 12) await dia('tarefas_dia', async () => { for (const x of await db.todos("SELECT usuario_id uid, GROUP_CONCAT(titulo ORDER BY id SEPARATOR '; ') lista FROM tarefas WHERE dia = ? AND feita IS NULL GROUP BY usuario_id", [hj])) await mandar('tarefas_dia', x.uid, hj, { lista: x.lista.slice(0, 300) }, { link: '/app/agenda', botao: 'Ver agenda', icone: 'agenda' }); });
    if (h >= 8 && h < 12 && agora.getDay() === 1) await dia('resumo', async () => { for (const x of await db.todos('SELECT usuario_id uid, COUNT(*) dias FROM atividade WHERE dia >= CAST(? AS DATE) - INTERVAL 7 DAY AND dia < ? GROUP BY usuario_id', [hj, hj])) { const s = await db.um('SELECT COUNT(i.resposta) q, SUM(i.resposta = q.correta) c FROM itens i JOIN simulados s ON s.id = i.simulado_id JOIN questoes q ON q.id = i.questao_id WHERE s.usuario_id = ? AND s.fim >= CAST(? AS DATE) - INTERVAL 7 DAY AND s.fim < ?', [x.uid, hj, hj]); await mandar('resumo', x.uid, hj, { dias: x.dias, questoes: s.q, pct: s.q ? Math.round(s.c / s.q * 100) : 0 }, { link: '/app/desempenho', botao: 'Ver desempenho', icone: 'desempenho' }); } });
    if (h >= 9 && h < 20) {
      for (const [k, n] of [['ausente_3', 3], ['ausente_10', 10]]) await dia(k, async () => { for (const x of await db.todos("SELECT u.id uid, COALESCE((SELECT MAX(dia) FROM atividade a WHERE a.usuario_id = u.id), DATE(u.criado)) ult FROM usuarios u WHERE u.admin = 0 AND u.papel = 'aluno' HAVING ult = CAST(? AS DATE) - INTERVAL ? DAY", [hj, n])) await mandar(k, x.uid, x.ult, {}, { link: n === 3 ? '/app/painel' : '/app/suporte', botao: n === 3 ? 'Voltar a estudar' : 'Falar com o suporte', icone: n === 3 ? 'play' : 'suporte' }); });
      await dia('revisao', async () => { for (const x of await db.todos('SELECT * FROM simulados WHERE DATE(fim) = CAST(? AS DATE) - INTERVAL 2 DAY AND acertos / total < 0.6', [hj])) await mandar('revisao', x.usuario_id, hj, { pct: Math.round(x.acertos / x.total * 100) }, { link: '/app/simulados-resultado?id=' + x.id, botao: 'Rever erros', icone: 'alvo' }); });
      await dia('plano_vencendo', async () => { for (const x of await db.todos("SELECT u.id uid, u.plano_ate FROM usuarios u WHERE u.plano <> 'gratis' AND DATE(u.plano_ate) = CAST(? AS DATE) + INTERVAL 3 DAY AND NOT EXISTS (SELECT 1 FROM assinaturas a WHERE a.usuario_id = u.id AND a.status = 'authorized')", [hj])) await mandar('plano_vencendo', x.uid, x.plano_ate.slice(0, 10), { data: br(x.plano_ate) }, { link: '/app/assinatura', botao: 'Ver planos', icone: 'assinatura' }); });
    }
    if (h >= 14 && h < 20) await dia('revisao_dia', async () => { for (const x of await db.todos("SELECT r.usuario_id uid, COUNT(*) n FROM revisoes r JOIN usuarios u ON u.id = r.usuario_id WHERE r.proxima <= ? AND u.admin = 0 AND u.papel = 'aluno' GROUP BY r.usuario_id", [hj])) await mandar('revisao_dia', x.uid, hj, { questoes: x.n === 1 ? '1 questão' : x.n + ' questões' }, { link: '/app/revisao', botao: 'Revisar agora', icone: 'alvo' }); });
    if (h >= 9 && h < 20) await dia('atividade_prazo', async () => { for (const x of await db.todos("SELECT u.id uid, a.id, a.titulo FROM atividades a JOIN usuarios u ON u.admin = 0 AND u.papel = 'aluno' AND IF(a.turma_id IS NULL, a.acesso = 'gratis' OR (u.plano <> 'gratis' AND u.plano_ate > NOW()), EXISTS (SELECT 1 FROM turma_pessoas tp WHERE tp.turma_id = a.turma_id AND tp.usuario_id = u.id)) LEFT JOIN entregas e ON e.atividade_id = a.id AND e.usuario_id = u.id WHERE a.publicada = 1 AND a.prazo = CAST(? AS DATE) + INTERVAL 1 DAY AND (e.id IS NULL OR e.status = 'refazer')", [hj])) await mandar('atividade_prazo', x.uid, x.id, { atividade: x.titulo }, { link: '/app/atividade?id=' + x.id, botao: 'Abrir atividade', icone: 'nota' }); });
    if (h >= 18 && h < 22) await dia('sequencia', async () => { const { sequencia } = require('./regras'); for (const x of await db.todos('SELECT usuario_id uid FROM atividade WHERE dia = CAST(? AS DATE) - INTERVAL 1 DAY AND usuario_id NOT IN (SELECT usuario_id FROM atividade WHERE dia = ?)', [hj, hj])) { const n = await sequencia(x.uid); if (n >= 2) await mandar('sequencia', x.uid, hj, { dias: n }, { link: '/app/simulados', botao: 'Manter sequência', icone: 'fogo' }); } });
  } finally { rodando = false; }
}
const falhou = (n, x) => require('./banco').q('REPLACE INTO ajustes VALUES (?, ?)', ['rotina_erro', JSON.stringify({ parte: n, texto: String(x.code || x.message).slice(0, 160), quando: sql(new Date()) })]).catch(() => {});
// Um processo por vez, mesmo que a hospedagem suba dois.
async function ciclo() {
  if (Date.now() - ultimo < 55000) return; ultimo = Date.now();
  const db = require('./banco'); if (!db.situacao().pronto) return;
  try {
    const dono = await db.q("UPDATE ajustes SET valor = ? WHERE chave = 'ciclo' AND CAST(valor AS UNSIGNED) < ?", [String(Math.floor(Date.now() / 1000)), Math.floor(Date.now() / 1000) - 50]);
    if (!dono.affectedRows && (await db.q("INSERT IGNORE INTO ajustes (chave, valor) VALUES ('ciclo', ?)", [String(Math.floor(Date.now() / 1000))])).affectedRows === 0) return;
    // cada parte é independente: uma falha não para as outras
    for (const [n, f] of [['lembretes', rodar], ['pagamentos', () => require('./mp').conferir()], ['vídeos', () => require('./video').pecas.conferir()], ['conversas', () => require('./conversa').pecas.conferir()], ['particulares', () => require('./particulares').pecas.conferir()], ['mentores', () => require('./acompanha').pecas.distribuir()], ['turmas', () => require('./turmas').pecas.conferir()], ['provas', () => require('./provas').pecas.fecharProvas()], ['cópia', () => require('./copia').diaria()], ['apresentação', () => { require('./exemplos').manter().catch(x => console.error('Opkey: exemplos: ' + (x.stack || x))); }], ['e-mails', () => require('./email').processar(40)]]) try { await f(); } catch (x) { console.error(`Opkey: rotina ${n}: ${x.message}`); await falhou(n, x); }
  } catch (x) { console.error('Opkey: automações: ' + x.message); }
}
const ligar = () => { setInterval(ciclo, 60000).unref(); };
module.exports = { LISTA, CAT, mandar, rodar, ciclo, ligar };

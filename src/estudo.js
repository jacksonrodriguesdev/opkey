// O caminho do aluno: erro vira revisão, revisão vira tarefa na agenda, e tudo alimenta o desempenho.
const db = require('./banco');
const { sql } = require('./util');
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const PASSOS = [1, 3, 7, 21]; // dias até a próxima revisão, a cada acerto
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// Refaz as tarefas de revisão a partir das datas marcadas
async function agendar(uid, c = db) {
  await c.q("DELETE FROM tarefas WHERE usuario_id = ? AND link = '/app/revisao' AND feita IS NULL", [uid]);
  const l = await c.todos("SELECT GREATEST(r.proxima, CURDATE()) d, COUNT(*) n, GROUP_CONCAT(DISTINCT NULLIF(q.assunto, '') SEPARATOR ', ') a FROM revisoes r JOIN questoes q ON q.id = r.questao_id WHERE r.usuario_id = ? GROUP BY d ORDER BY d LIMIT 30", [uid]);
  for (const x of l) await c.q("INSERT INTO tarefas (usuario_id, titulo, dia, tipo, link) VALUES (?, ?, ?, 'revisao', '/app/revisao')", [uid, [...`Revisar ${plural(x.n, 'questão', 'questões')}${x.a ? ': ' + x.a : ''}`].slice(0, 120).join(''), x.d]);
}
async function errou(uid, ids, c = db) {
  if (!ids.length) return;
  // muitos erros de uma vez, como numa prova inteira: 15 por dia, das mais fáceis para as mais difíceis
  if (ids.length > 15) ids = (await c.todos(`SELECT id FROM questoes WHERE id IN (${ids.map(() => '?').join(', ')}) ORDER BY COALESCE(tri_b, 1), id`, ids)).map(x => x.id);
  await c.q(`INSERT INTO revisoes (usuario_id, questao_id, proxima) VALUES ${ids.map(() => '(?, ?, CURDATE() + INTERVAL ? DAY)').join(', ')} ON DUPLICATE KEY UPDATE nivel = 0, erros = erros + 1, proxima = VALUES(proxima)`, ids.flatMap((x, i) => [uid, x, 1 + Math.floor(i / 15)]));
  await agendar(uid, c);
}
// Respostas de fim de aula e de revisão. Devolve quantas acertou.
async function responder(uid, qs, dadas, origem) {
  let ok = 0; const er = [];
  for (const q of qs) {
    const r = dadas[q.id], c = r === q.correta; if (r === undefined) continue; if (c) ok++; else er.push(q.id);
    await db.q('INSERT INTO respostas (usuario_id, questao_id, origem, resposta, certa, criado) VALUES (?, ?, ?, ?, ?, NOW())', [uid, q.id, origem, r, c ? 1 : 0]);
    if (origem === 'revisao' && c) { const v = await db.um('SELECT nivel FROM revisoes WHERE usuario_id = ? AND questao_id = ?', [uid, q.id]), n = (v?.nivel || 0) + 1; if (n >= PASSOS.length) await db.q('DELETE FROM revisoes WHERE usuario_id = ? AND questao_id = ?', [uid, q.id]); else await db.q('UPDATE revisoes SET nivel = ?, proxima = CURDATE() + INTERVAL ? DAY WHERE usuario_id = ? AND questao_id = ?', [n, PASSOS[n], uid, q.id]); }
  }
  await errou(uid, er); if (origem === 'revisao') { const f = await db.um("SELECT id FROM tarefas WHERE usuario_id = ? AND link = '/app/revisao' AND feita IS NULL AND dia <= CURDATE() ORDER BY dia LIMIT 1", [uid]); if (f && !await pendentes(uid)) await db.q('UPDATE tarefas SET feita = NOW() WHERE id = ?', [f.id]); await agendar(uid); }
  return { ok, total: ok + er.length };
}
const pendentes = uid => db.valor('SELECT COUNT(*) FROM revisoes WHERE usuario_id = ? AND proxima <= CURDATE()', [uid]);
const lidas = b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k.match(/^r\[(\d{1,9})\]$/)?.[1], v]).filter(([k, v]) => k && /^[0-4]$/.test(v)).map(([k, v]) => [k, Number(v)]));

// Todas as respostas do aluno, de simulado, aula e revisão, em uma lista só
const TUDO = "(SELECT s.usuario_id, i.questao_id, IF(i.resposta <=> q.correta, 1, 0) certa, s.fim quando FROM itens i JOIN simulados s ON s.id = i.simulado_id JOIN questoes q ON q.id = i.questao_id WHERE s.fim IS NOT NULL UNION ALL SELECT usuario_id, questao_id, certa, criado FROM respostas)";
const assuntos = async (uid, dias = 180) => (await db.todos(`SELECT q.assunto, q.area, COUNT(*) total, SUM(x.certa) certas FROM ${TUDO} x JOIN questoes q ON q.id = x.questao_id WHERE x.usuario_id = ? AND x.quando > NOW() - INTERVAL ? DAY AND q.assunto <> '' GROUP BY q.assunto, q.area`, [uid, dias])).map(x => ({ ...x, certas: Number(x.certas), pct: pct(x.certas, x.total) }));
const fracos = async (uid, n = 5) => (await assuntos(uid)).filter(x => x.pct < 70 && x.total > 1).sort((a, b) => (a.certas + 1) / (a.total + 2) - (b.certas + 1) / (b.total + 2) || b.total - a.total).slice(0, n);
// Compara os últimos 30 dias com os 30 anteriores
async function mes(uid) {
  const a = await db.um(`SELECT COALESCE(SUM(quando > NOW() - INTERVAL 30 DAY), 0) n1, COALESCE(SUM(IF(quando > NOW() - INTERVAL 30 DAY, certa, 0)), 0) c1, COUNT(*) n, COALESCE(SUM(certa), 0) c FROM ${TUDO} x WHERE usuario_id = ? AND quando > NOW() - INTERVAL 60 DAY`, [uid]);
  const t = await db.um('SELECT COALESCE(SUM(IF(dia > CURDATE() - INTERVAL 30 DAY, segundos, 0)), 0) a, COALESCE(SUM(IF(dia <= CURDATE() - INTERVAL 30 DAY, segundos, 0)), 0) b FROM tempo_estudo WHERE usuario_id = ? AND dia > CURDATE() - INTERVAL 60 DAY', [uid]);
  const n0 = a.n - a.n1, c0 = a.c - a.c1; return { pct: Number(a.n1) ? pct(a.c1, a.n1) : null, antes: n0 ? pct(c0, n0) : null, respondidas: Number(a.n1), respondidas0: n0, tempo: Number(t.a), tempo0: Number(t.b) };
}
const horas = s => { const m = Math.round(s / 60); return m < 60 ? m + ' min' : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`; };
const tempoDias = async (uid, n) => { const m = Object.fromEntries((await db.todos('SELECT dia, segundos FROM tempo_estudo WHERE usuario_id = ? AND dia > CURDATE() - INTERVAL ? DAY', [uid, n])).map(x => [x.dia, x.segundos])); return Array.from({ length: n }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (n - 1 - i)); const k = sql(d, false); return [k, m[k] || 0]; }); };
// O navegador avisa a cada minuto de estudo. O servidor nunca soma mais que o tempo que passou.
async function bater(uid) {
  await db.q('INSERT INTO tempo_estudo (usuario_id, dia, segundos, batida) VALUES (?, CURDATE(), 60, NOW()) ON DUPLICATE KEY UPDATE segundos = segundos + IF(batida IS NULL OR batida < NOW() - INTERVAL 50 SECOND, 60, 0), batida = IF(batida IS NULL OR batida < NOW() - INTERVAL 50 SECOND, NOW(), batida)', [uid]);
}
module.exports = { agendar, errou, responder, pendentes, lidas, assuntos, fracos, mes, horas, tempoDias, bater, TUDO, plural };

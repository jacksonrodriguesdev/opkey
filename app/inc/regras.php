<?php
if (!defined('OPKEY')) { http_response_code(404); exit; }
// Planos. "correcoes" é por mês. O Plus só aparece quando você define o preço em Gestão > Ajustes.
function planos() {
  return [
    'plus' => ['nome' => 'Opkey Plus', 'valor' => (float)str_replace(',', '.', ajuste('preco_plus', '0')), 'correcoes' => 0, 'aulas' => false, 'itens' => ['Simulados sem limite, por matéria e completos', 'Evolução detalhada por matéria', 'Rascunhos de redação ilimitados']],
    'redacao' => ['nome' => 'Mentoria Redação 4x', 'valor' => 119.90, 'correcoes' => 4, 'aulas' => false, 'itens' => ['4 correções de redação por mês', 'Devolutiva em áudio', 'Simulados sem limite']],
    'humanas' => ['nome' => 'Trilha Humanas + ENEM', 'valor' => 169.00, 'correcoes' => 0, 'aulas' => true, 'itens' => ['4 aulas ao vivo por mês', 'Simulação mensal com revisão', 'Simulados sem limite']],
    'completa' => ['nome' => 'Mentoria Completa ENEM', 'valor' => 239.00, 'correcoes' => 5, 'aulas' => true, 'itens' => ['Redação semanal com áudio', '4 encontros ao vivo por mês', 'Simulados sem limite', 'Dúvidas no WhatsApp']],
  ];
}
function planos_venda() { return array_filter(planos(), fn($p) => $p['valor'] > 0); }
function plano_de($u) { $p = $u['plano'] ?: 'gratis'; return $p !== 'gratis' && $u['plano_ate'] && strtotime($u['plano_ate']) > time() && isset(planos()[$p]) ? $p : 'gratis'; }
function pago($u) { return plano_de($u) !== 'gratis' || $u['admin']; }
function tem_aulas($u) { return $u['admin'] || (planos()[plano_de($u)]['aulas'] ?? false); }
function correcoes_livres($u) { // do plano neste mês + avulsas
  $l = planos()[plano_de($u)]['correcoes'] ?? 0;
  $usadas = (int)valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND origem = 'plano' AND enviada >= DATE_FORMAT(NOW(), '%Y-%m-01')", [$u['id']]);
  return ['plano' => max(0, $l - $usadas), 'avulsas' => (int)$u['creditos']];
}
const TIPOS = ['rapido' => ['Simulado rápido', 10], 'materia' => ['Simulado por matéria', 10], 'completo' => ['Simulado completo de Humanas', 45]];
const AREAS = ['História', 'Geografia', 'Filosofia', 'Sociologia'];
const TEMAS = ['Desafios para combater a desinformação nas redes sociais no Brasil', 'Caminhos para ampliar o acesso à leitura entre jovens brasileiros', 'O turismo sustentável como ferramenta de desenvolvimento regional no Brasil', 'Impactos do uso excessivo de telas na aprendizagem', 'Desafios da mobilidade urbana nas cidades brasileiras', 'A preservação do patrimônio histórico e a identidade nacional'];
const COMPS = ['Norma-padrão', 'Tema e repertório', 'Argumentação', 'Coesão', 'Proposta de intervenção'];

function marcar_dia($uid) { q('INSERT IGNORE INTO atividade (usuario_id, dia) VALUES (?, CURDATE())', [$uid]); }
function sequencia($uid) {
  $d = array_column(todos('SELECT dia FROM atividade WHERE usuario_id = ? ORDER BY dia DESC LIMIT 400', [$uid]), 'dia'); $n = 0;
  $t = strtotime('today'); if (!in_array(date('Y-m-d', $t), $d)) $t = strtotime('yesterday');
  while (in_array(date('Y-m-d', $t), $d)) { $n++; $t = strtotime('-1 day', $t); }
  return $n;
}
function dias_semana($uid) { return array_column(todos('SELECT dia FROM atividade WHERE usuario_id = ? AND dia >= ?', [$uid, date('Y-m-d', strtotime('monday this week'))]), 'dia'); }
function conquistas($uid) {
  $s = um('SELECT COUNT(*) n, MAX(acertos / total) m FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL', [$uid]);
  $qs = (int)valor('SELECT COUNT(*) FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? AND s.fim IS NOT NULL AND i.resposta IS NOT NULL', [$uid]);
  $r = (int)valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND status <> 'rascunho'", [$uid]);
  $dias = (int)valor('SELECT COUNT(*) FROM atividade WHERE usuario_id = ?', [$uid]);
  return [['Primeiro simulado', 'Termine um simulado', $s['n'] >= 1], ['Mira certa', 'Acerte 80% em um simulado', $s['m'] >= .8], ['Cem questões', 'Responda 100 questões', $qs >= 100], ['Primeira redação', 'Envie uma redação', $r >= 1], ['Uma semana', 'Estude 7 dias seguidos', sequencia($uid) >= 7], ['Constância', 'Estude em 30 dias diferentes', $dias >= 30]];
}
function desempenho($uid) { return todos('SELECT q.area, COUNT(*) total, SUM(i.resposta <=> q.correta) certas FROM itens i JOIN questoes q ON q.id = i.questao_id JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? AND s.fim IS NOT NULL GROUP BY q.area ORDER BY FIELD(q.area, "História", "Geografia", "Filosofia", "Sociologia")', [$uid]); }
function finalizar($s) { // corrige no servidor; o fim nunca passa do limite
  q('UPDATE simulados SET fim = LEAST(NOW(), inicio + INTERVAL limite SECOND), acertos = (SELECT COUNT(*) FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = simulados.id AND i.resposta = q.correta) WHERE id = ? AND fim IS NULL', [$s['id']]);
  if (valor('SELECT COUNT(*) FROM itens WHERE simulado_id = ? AND resposta IS NOT NULL', [$s['id']]) > 0) marcar_dia($s['usuario_id']);
}
function restante($s) { return max(0, strtotime($s['inicio']) + $s['limite'] - time()); }
function barras($l) { $h = '<div class="barras">'; foreach ($l as $d) { $p = $d['total'] ? round($d['certas'] / $d['total'] * 100) : 0; $h .= '<div><span>' . e($d['area']) . '</span><span>' . (int)$d['certas'] . ' de ' . $d['total'] . ' (' . $p . '%)</span><progress max="100" value="' . $p . '">' . $p . '%</progress></div>'; } return $h . '</div>'; }

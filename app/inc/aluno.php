<?php
if (!defined('OPKEY')) { http_response_code(404); exit; }
$u = exigir_login(); $uid = $u['id']; $id = (int)($_GET['id'] ?? 0);
$bloqueio = fn($t) => '<div class="bloco trava">' . ic('cadeado') . '<p>' . $t . '</p><a class="btn" href="' . url('assinatura') . '">Ver planos</a></div>';
$meu = function ($t) use ($uid, $id) { $r = um("SELECT * FROM $t WHERE id = ? AND usuario_id = ?", [$id, $uid]); if (!$r) { http_response_code(404); pagina_simples('Não encontrado', 'Este item não existe ou não é seu.'); } return $r; };

switch ($p) {
case 'painel':
  $s = sequencia($uid); $ds = dias_semana($uid); $aberto = um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [$uid]);
  if ($aberto && !restante($aberto)) { finalizar($aberto); $aberto = null; }
  $r = um('SELECT COUNT(*) n, SUM(acertos) a, SUM(total) t FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL', [$uid]);
  $aula = um('SELECT * FROM aulas WHERE inicio + INTERVAL duracao MINUTE > NOW() ORDER BY inicio LIMIT 1');
  cabeca('Olá, ' . explode(' ', $u['nome'])[0]);
  echo '<section class="destaque"><div><h2>' . ($aberto ? 'Você tem um simulado em andamento' : 'Treine 10 questões agora') . '</h2><p>' . ($aberto ? 'O relógio continua correndo.' : 'São 20 minutos, com correção na hora e explicação de cada resposta.') . '</p></div>';
  echo $aberto ? '<a class="btn claro" href="' . url('simulados-fazer', ['id' => $aberto['id']]) . '">Continuar</a></section>' : '<form method="post" action="' . url('simulados-iniciar') . '">' . campo_csrf() . '<input type="hidden" name="tipo" value="rapido"><button class="btn claro">Começar</button></form></section>';
  echo '<div class="grade3"><div class="bloco num">' . ic('fogo') . '<b>' . $s . '</b><span>' . ($s === 1 ? 'dia seguido' : 'dias seguidos') . '</span></div><div class="bloco num">' . ic('simulados') . '<b>' . (int)$r['n'] . '</b><span>' . ($r['n'] == 1 ? 'simulado feito' : 'simulados feitos') . '</span></div><div class="bloco num">' . ic('evolucao') . '<b>' . ($r['t'] ? round($r['a'] / $r['t'] * 100) . '%' : '-') . '</b><span>de acertos</span></div></div>';
  echo '<div class="grade2"><section class="bloco"><h2>Meta da semana</h2><p>' . count($ds) . ' de ' . $u['meta'] . ' dias de estudo' . (count($ds) >= $u['meta'] ? '. Meta cumprida!' : '') . '</p><ul class="semana">';
  foreach (['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as $i => $l) { $d = date('Y-m-d', strtotime("monday this week +$i days")); $f = in_array($d, $ds); echo '<li class="' . ($f ? 'feito' : '') . '"><span aria-hidden="true">' . $l . '</span><span class="so-leitor">' . data_br($d) . ($f ? ': estudou' : ': sem estudo') . '</span></li>'; }
  echo '</ul><p class="mini"><a href="' . url('conta') . '">Mudar minha meta</a></p></section><section class="bloco"><h2>Próxima aula ao vivo</h2>' . ($aula ? '<p><b>' . e($aula['titulo']) . '</b><br>' . data_br($aula['inicio'], true) . '</p><a class="btn vazio" href="' . url('aulas') . '">Ver aulas</a>' : '<p>Nenhuma aula marcada no momento.</p>') . '</section></div>';
  echo '<section class="bloco"><h2>Conquistas</h2><ul class="conquistas">'; foreach (conquistas($uid) as [$n, $d, $ok]) echo '<li class="' . ($ok ? 'ok' : '') . '">' . ic($ok ? 'trofeu' : 'cadeado') . '<b>' . $n . '</b><span>' . $d . '</span></li>'; echo '</ul></section>';
  rodape(); break;

case 'simulados':
  $h = todos('SELECT * FROM simulados WHERE usuario_id = ? ORDER BY id DESC LIMIT 30', [$uid]); $hoje = (int)valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE()', [$uid]);
  cabeca('Simulados');
  echo '<div class="grade3"><form class="bloco" method="post" action="' . url('simulados-iniciar') . '">' . campo_csrf() . '<input type="hidden" name="tipo" value="rapido"><h2>Rápido</h2><p>10 questões misturadas, 20 minutos.</p>' . (!pago($u) ? '<p class="mini">' . ($hoje ? 'Você já fez o simulado grátis de hoje.' : 'Conta grátis: um por dia.') . '</p>' : '') . '<button class="btn"' . (!pago($u) && $hoje ? ' disabled' : '') . '>Começar</button></form>';
  $f = fn($t, $n, $d, $x = '') => pago($u) ? '<form class="bloco" method="post" action="' . url('simulados-iniciar') . '">' . campo_csrf() . '<input type="hidden" name="tipo" value="' . $t . '"><h2>' . $n . '</h2><p>' . $d . '</p>' . $x . '<button class="btn">Começar</button></form>' : '<div class="bloco"><h2>' . $n . '</h2><p>' . $d . '</p><a class="btn vazio" href="' . url('assinatura') . '">' . ic('cadeado') . 'Liberar</a></div>';
  $o = ''; foreach (AREAS as $a) $o .= "<option>$a</option>";
  echo $f('materia', 'Por matéria', '10 questões da matéria que você escolher, 20 minutos.', '<label>Matéria<select name="area">' . $o . '</select></label>') . $f('completo', 'Completo de Humanas', '45 questões em 2h15, no ritmo da prova.') . '</div>';
  echo '<section class="bloco"><h2>Histórico</h2>'; if (!$h) echo '<p>Seu primeiro resultado vai aparecer aqui.</p>'; else { echo '<ul class="lista">'; foreach ($h as $x) echo '<li><div><b>' . TIPOS[$x['tipo']][0] . ($x['area'] ? ': ' . e($x['area']) : '') . '</b><span>' . data_br($x['inicio'], true) . '</span></div><span>' . ($x['fim'] ? $x['acertos'] . ' de ' . $x['total'] : 'Em andamento') . '</span><a href="' . url($x['fim'] ? 'simulados-resultado' : 'simulados-fazer', ['id' => $x['id']]) . '">' . ($x['fim'] ? 'Rever' : 'Continuar') . '</a></li>'; echo '</ul>'; }
  echo '</section>'; rodape(); break;

case 'simulados-iniciar':
  if (!$POST) ir(url('simulados')); $t = post('tipo'); $a = $t === 'materia' ? post('area') : null;
  if (!isset(TIPOS[$t]) || ($t === 'materia' && !in_array($a, AREAS, true))) ir(url('simulados'));
  db()->beginTransaction(); um('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [$uid]);
  if ($x = um('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NULL ORDER BY id DESC', [$uid])) { if (restante($x)) { db()->commit(); aviso('Termine este antes de começar outro.'); ir(url('simulados-fazer', ['id' => $x['id']])); } finalizar($x); }
  if (!pago($u) && ($t !== 'rapido' || valor('SELECT COUNT(*) FROM simulados WHERE usuario_id = ? AND inicio >= CURDATE()', [$uid]))) { db()->commit(); aviso($t === 'rapido' ? 'Você já usou o simulado grátis de hoje. Amanhã tem outro, ou assine para treinar sem limite.' : 'Esse simulado faz parte da assinatura.', 'erro'); ir(url('assinatura')); }
  $n = TIPOS[$t][1];
  // primeiro as que o aluno ainda não viu, ou viu há mais tempo
  $qs = todos('SELECT q.id FROM questoes q LEFT JOIN (SELECT i.questao_id, MAX(s.id) visto FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ? GROUP BY i.questao_id) v ON v.questao_id = q.id WHERE q.ativa = 1' . ($a ? ' AND q.area = ?' : '') . ' ORDER BY COALESCE(v.visto, 0), RAND() LIMIT ' . $n, $a ? [$uid, $a] : [$uid]);
  if (!$qs) { db()->commit(); aviso('Ainda não há questões dessa matéria.', 'erro'); ir(url('simulados')); }
  shuffle($qs); q('INSERT INTO simulados (usuario_id, tipo, area, total, limite, inicio) VALUES (?, ?, ?, ?, ?, NOW())', [$uid, $t, $a, count($qs), $t === 'completo' ? count($qs) * 180 : count($qs) * 120]); $sid = db()->lastInsertId();
  foreach ($qs as $i => $x) q('INSERT INTO itens (simulado_id, ordem, questao_id) VALUES (?, ?, ?)', [$sid, $i + 1, $x['id']]);
  db()->commit(); ir(url('simulados-fazer', ['id' => $sid]));

case 'simulados-responder': // salva cada resposta na hora
  $s = $meu('simulados'); $o = (int)($_POST['o'] ?? 0); $r = (int)($_POST['r'] ?? -1); header('Content-Type: application/json');
  if (!$POST || $s['fim'] || time() > strtotime($s['inicio']) + $s['limite'] + 10 || $r < 0 || $r > 4) { http_response_code(409); echo '{"ok":false}'; exit; }
  q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ?', [$r, $s['id'], $o]); echo '{"ok":true}'; exit;

case 'simulados-fazer':
  $s = $meu('simulados'); if ($s['fim']) ir(url('simulados-resultado', ['id' => $id]));
  if ($POST || !restante($s)) {
    if ($POST && time() <= strtotime($s['inicio']) + $s['limite'] + 10) foreach ((array)($_POST['r'] ?? []) as $o => $r) if (is_string($r) && ctype_digit($r) && $r <= 4) q('UPDATE itens SET resposta = ? WHERE simulado_id = ? AND ordem = ?', [(int)$r, $id, (int)$o]);
    finalizar($s); ir(url('simulados-resultado', ['id' => $id]));
  }
  $it = todos('SELECT i.ordem, i.resposta, q.area, q.enunciado, q.alternativas FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [$id]);
  cabeca(TIPOS[$s['tipo']][0]);
  echo '<div class="relogio"><span>Tempo <b id="tempo" data-resta="' . restante($s) . '">' . ceil(restante($s) / 60) . ' min</b></span><span><b id="feitas">0</b> de ' . $s['total'] . ' respondidas</span></div><form method="post" id="prova" data-salvar="' . e(url('simulados-responder', ['id' => $id])) . '">' . campo_csrf();
  foreach ($it as $x) { echo '<fieldset class="bloco questao"><legend>Questão ' . $x['ordem'] . ' <span>' . e($x['area']) . '</span></legend><p>' . nl2br(e($x['enunciado'])) . '</p>'; foreach (json_decode($x['alternativas'], true) as $k => $a) echo '<label><input type="radio" name="r[' . $x['ordem'] . ']" value="' . $k . '"' . ($x['resposta'] !== null && (int)$x['resposta'] === $k ? ' checked' : '') . '><b>' . 'ABCDE'[$k] . '</b><span>' . e($a) . '</span></label>'; echo '</fieldset>'; }
  echo '<p id="falta" class="mini" role="status"></p><button class="btn">Finalizar e corrigir</button></form>'; rodape(); break;

case 'simulados-resultado':
  $s = $meu('simulados'); if (!$s['fim']) ir(url('simulados-fazer', ['id' => $id]));
  $it = todos('SELECT i.ordem, i.resposta, q.* FROM itens i JOIN questoes q ON q.id = i.questao_id WHERE i.simulado_id = ? ORDER BY i.ordem', [$id]); $por = [];
  foreach ($it as $x) { $por[$x['area']] ??= ['area' => $x['area'], 'total' => 0, 'certas' => 0]; $por[$x['area']]['total']++; $por[$x['area']]['certas'] += $x['resposta'] !== null && $x['resposta'] == $x['correta']; }
  cabeca('Resultado');
  echo '<section class="bloco placar"><b>' . $s['acertos'] . ' de ' . $s['total'] . '</b><span>' . round($s['acertos'] / $s['total'] * 100) . '% de acertos em ' . max(1, round((strtotime($s['fim']) - strtotime($s['inicio'])) / 60)) . ' min</span>' . barras($por) . '<p class="mini">O ENEM calcula a nota pela Teoria de Resposta ao Item, então o percentual não equivale à nota da prova.</p><a class="btn" href="' . url('simulados') . '">Fazer outro</a></section>';
  foreach ($it as $x) { $c = $x['resposta'] !== null && $x['resposta'] == $x['correta']; echo '<article class="bloco questao"><h2>Questão ' . $x['ordem'] . ' <span class="selo ' . ($c ? 'certo' : 'errado') . '">' . ($c ? 'Acertou' : ($x['resposta'] === null ? 'Em branco' : 'Errou')) . '</span></h2><p>' . nl2br(e($x['enunciado'])) . '</p><ol class="gabarito">'; foreach (json_decode($x['alternativas'], true) as $k => $a) echo '<li class="' . ($k == $x['correta'] ? 'certo' : ($x['resposta'] !== null && $k == $x['resposta'] ? 'errado' : '')) . '"><b>' . 'ABCDE'[$k] . '</b><span>' . e($a) . ($k == $x['correta'] ? ' <em>(correta)</em>' : ($x['resposta'] !== null && $k == $x['resposta'] ? ' <em>(sua resposta)</em>' : '')) . '</span></li>'; echo '</ol><p class="porque"><b>Por quê?</b> ' . e($x['explicacao']) . '</p></article>'; }
  rodape(); break;

case 'redacao':
  $l = correcoes_livres($u); $rs = todos('SELECT * FROM redacoes WHERE usuario_id = ? ORDER BY id DESC', [$uid]); $t = $l['plano'] + $l['avulsas']; cabeca('Redação');
  echo '<section class="bloco"><h2>Escrever uma redação</h2><p>' . ($t ? "Você tem $t " . ($t === 1 ? 'correção disponível' : 'correções disponíveis') . '.' : 'Escreva e salve rascunhos à vontade. Para receber correção, assine um plano com redação.') . '</p><form method="post" action="' . url('redacao-nova') . '">' . campo_csrf() . '<label>Tema<select name="tema">'; foreach (TEMAS as $i => $x) echo "<option value=\"$i\">" . e($x) . '</option>'; echo '<option value="livre">Outro tema</option></select></label><label>Se escolheu outro tema, escreva aqui<input name="livre" maxlength="240"></label><button class="btn">Começar</button></form></section><section class="bloco"><h2>Minhas redações</h2>';
  if (!$rs) echo '<p>Nenhuma redação ainda.</p>'; else { echo '<ul class="lista">'; foreach ($rs as $r) echo '<li><div><b>' . e($r['tema']) . '</b><span>' . data_br($r['criado']) . '</span></div><span>' . ['rascunho' => 'Rascunho', 'enviada' => 'Em correção', 'corrigida' => 'Nota ' . ($r['c1'] + $r['c2'] + $r['c3'] + $r['c4'] + $r['c5'])][$r['status']] . '</span><a href="' . url('redacao-ver', ['id' => $r['id']]) . '">Abrir</a></li>'; echo '</ul>'; }
  echo '</section>'; rodape(); break;

case 'redacao-nova':
  if (!$POST) ir(url('redacao')); $k = post('tema'); $t = $k === 'livre' ? post('livre', 240) : (TEMAS[(int)$k] ?? '');
  if (!$t) { aviso('Escreva o tema.', 'erro'); ir(url('redacao')); }
  if (valor("SELECT COUNT(*) FROM redacoes WHERE usuario_id = ? AND status = 'rascunho'", [$uid]) >= 30) { aviso('Você tem 30 rascunhos. Apague algum antes de criar outro.', 'erro'); ir(url('redacao')); }
  q("INSERT INTO redacoes (usuario_id, tema, texto, criado) VALUES (?, ?, '', NOW())", [$uid, $t]); ir(url('redacao-ver', ['id' => db()->lastInsertId()]));

case 'redacao-ver':
  $r = $meu('redacoes');
  if ($POST && $r['status'] === 'rascunho') {
    $ac = post('acao'); $tx = is_string($_POST['texto'] ?? null) ? mb_substr(str_replace("\r\n", "\n", $_POST['texto']), 0, 8000) : '';
    if ($ac === 'apagar') { q('DELETE FROM redacoes WHERE id = ?', [$id]); aviso('Rascunho apagado.'); ir(url('redacao')); }
    q('UPDATE redacoes SET texto = ? WHERE id = ?', [$tx, $id]); if (mb_strlen($tx) > 200) marcar_dia($uid);
    if ($ac === 'enviar') {
      if (preg_match_all('/\S+/u', $tx) < 100) { aviso('Rascunho salvo. Para enviar, escreva pelo menos 100 palavras.', 'erro'); ir(url('redacao-ver', ['id' => $id])); }
      db()->beginTransaction(); $u2 = um('SELECT * FROM usuarios WHERE id = ? FOR UPDATE', [$uid]); $l = correcoes_livres($u2);
      $st = valor('SELECT status FROM redacoes WHERE id = ?', [$id]); $or = $l['plano'] ? 'plano' : ($l['avulsas'] ? 'avulsa' : '');
      if ($st !== 'rascunho' || !$or) { db()->commit(); aviso('Rascunho salvo. Você não tem correção disponível agora.', 'erro'); ir(url('assinatura')); }
      if ($or === 'avulsa') q('UPDATE usuarios SET creditos = creditos - 1 WHERE id = ?', [$uid]);
      q("UPDATE redacoes SET status = 'enviada', origem = ?, enviada = NOW() WHERE id = ?", [$or, $id]); db()->commit(); aviso('Redação enviada para correção.'); ir(url('redacao-ver', ['id' => $id]));
    }
    aviso('Rascunho salvo.'); ir(url('redacao-ver', ['id' => $id]));
  }
  cabeca($r['status'] === 'corrigida' ? 'Devolutiva' : 'Redação'); echo '<p class="tema"><b>Tema:</b> ' . e($r['tema']) . '</p>';
  if ($r['status'] === 'rascunho') echo '<form class="bloco" method="post">' . campo_csrf() . '<label>Seu texto<textarea name="texto" id="texto" rows="20" maxlength="8000">' . e($r['texto']) . '</textarea></label><p class="mini" id="palavras" role="status"></p><div class="acoes"><button class="btn" name="acao" value="salvar">Salvar rascunho</button><button class="btn vazio" name="acao" value="enviar">Enviar para correção</button></div><details><summary>Apagar rascunho</summary><p>Não dá para desfazer.</p><button class="btn perigo" name="acao" value="apagar">Apagar</button></details></form>';
  else {
    if ($r['status'] === 'enviada') echo '<p class="aviso ok">Enviada em ' . data_br($r['enviada'], true) . '. A devolutiva aparece aqui.</p>';
    else { echo '<section class="bloco placar"><b>' . ($r['c1'] + $r['c2'] + $r['c3'] + $r['c4'] + $r['c5']) . '</b><span>de 1000 pontos (estimativa)</span><div class="barras">'; foreach (COMPS as $i => $n) { $v = $r['c' . ($i + 1)]; echo '<div><span>' . ($i + 1) . '. ' . $n . '</span><span>' . $v . ' de 200</span><progress max="200" value="' . $v . '"></progress></div>'; } echo '</div></section><section class="bloco"><h2>Comentário</h2><p>' . nl2br(e($r['comentario'])) . '</p>' . ($r['audio'] ? '<h2>Áudio</h2><audio controls preload="none" src="' . e(url('redacao-audio', ['id' => $id])) . '"></audio>' : '') . '</section>'; }
    echo '<section class="bloco"><h2>Seu texto</h2><p class="texto">' . nl2br(e($r['texto'])) . '</p></section>';
  }
  rodape(); break;

case 'redacao-audio':
  $r = $u['admin'] ? um('SELECT * FROM redacoes WHERE id = ?', [$id]) : $meu('redacoes'); $f = PRIVADO . '/opkey-audios/' . basename((string)($r['audio'] ?? ''));
  if (!$r || !$r['audio'] || !is_file($f)) { http_response_code(404); exit; }
  session_write_close(); $n = filesize($f); $a = 0; $b = $n - 1;
  if (preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $m) && ($m[1] !== '' || $m[2] !== '')) { if ($m[1] === '') $a = max(0, $n - (int)$m[2]); else { $a = (int)$m[1]; if ($m[2] !== '') $b = min($b, (int)$m[2]); } if ($a > $b) { http_response_code(416); header("Content-Range: bytes */$n"); exit; } http_response_code(206); header("Content-Range: bytes $a-$b/$n"); }
  header('Content-Type: ' . (['mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'ogg' => 'audio/ogg', 'webm' => 'audio/webm', 'wav' => 'audio/wav'][pathinfo($f, PATHINFO_EXTENSION)] ?? 'application/octet-stream')); header('Accept-Ranges: bytes'); header('Content-Length: ' . ($b - $a + 1));
  echo file_get_contents($f, false, null, $a, $b - $a + 1); exit;

case 'aulas':
  $as = todos('SELECT * FROM aulas WHERE inicio + INTERVAL duracao MINUTE > NOW() ORDER BY inicio LIMIT 30'); cabeca('Aulas ao vivo');
  if (!tem_aulas($u)) echo $bloqueio('As aulas ao vivo no Google Meet fazem parte dos planos Trilha Humanas e Mentoria Completa.');
  if (!$as) echo '<div class="bloco"><p>Nenhuma aula marcada no momento. As próximas aparecem aqui.</p></div>';
  foreach ($as as $a) { $ab = strtotime($a['inicio']) - 900 <= time(); echo '<article class="bloco aula"><div class="dia"><b>' . date('d', strtotime($a['inicio'])) . '</b><span>' . ['', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][(int)date('n', strtotime($a['inicio']))] . '</span></div><div><h2>' . e($a['titulo']) . '</h2><p>' . date('H:i', strtotime($a['inicio'])) . ', ' . $a['duracao'] . ' minutos</p><p>' . e($a['descricao']) . '</p></div>'; if (tem_aulas($u)) echo $ab ? '<form method="post" action="' . url('aulas-entrar', ['id' => $a['id']]) . '">' . campo_csrf() . '<button class="btn">Entrar no Meet</button></form>' : '<p class="mini">A sala abre 15 minutos antes.</p>'; echo '</article>'; }
  rodape(); break;

case 'aulas-entrar':
  $a = um('SELECT * FROM aulas WHERE id = ? AND inicio - INTERVAL 15 MINUTE <= NOW() AND inicio + INTERVAL duracao MINUTE > NOW()', [$id]);
  if (!$POST || !$a || !tem_aulas($u)) { aviso('Esta sala não está aberta para você agora.', 'erro'); ir(url('aulas')); }
  q('INSERT IGNORE INTO presencas VALUES (?, ?)', [$id, $uid]); marcar_dia($uid); ir($a['link']);

case 'evolucao':
  $s = array_reverse(todos('SELECT * FROM simulados WHERE usuario_id = ? AND fim IS NOT NULL ORDER BY id DESC LIMIT 12', [$uid])); $d = desempenho($uid); $rd = todos("SELECT *, c1+c2+c3+c4+c5 nota FROM redacoes WHERE usuario_id = ? AND status = 'corrigida' ORDER BY corrigida", [$uid]); cabeca('Evolução');
  echo '<section class="bloco"><h2>Acertos nos últimos simulados</h2>';
  if (count($s) < 2) echo '<p>Faça pelo menos dois simulados para ver sua linha de evolução.</p>';
  else { $pt = []; $n = count($s) - 1; foreach ($s as $i => $x) $pt[] = [round(46 + $i * 540 / $n, 1), round(170 - $x['acertos'] / $x['total'] * 150, 1), round($x['acertos'] / $x['total'] * 100)]; echo '<svg class="grafico" viewBox="0 0 640 200" role="img" aria-label="Percentual de acertos: ' . implode(', ', array_map(fn($x) => $x[2] . '%', $pt)) . '">'; foreach ([0, 50, 100] as $v) echo '<line x1="46" x2="600" y1="' . (170 - $v * 1.5) . '" y2="' . (170 - $v * 1.5) . '"/><text x="38" y="' . (174 - $v * 1.5) . '" text-anchor="end">' . $v . '%</text>'; echo '<polyline points="' . implode(' ', array_map(fn($x) => "$x[0],$x[1]", $pt)) . '"/>'; foreach ($pt as $x) echo "<circle cx=\"$x[0]\" cy=\"$x[1]\" r=\"5\"><title>$x[2]%</title></circle>"; $z = end($pt); echo '<text class="fim" x="' . ($z[0] + 10) . '" y="' . ($z[1] + 5) . '">' . $z[2] . '%</text></svg>'; }
  echo '</section>';
  if (!pago($u)) echo $bloqueio('Veja seu desempenho em cada matéria e saiba onde estudar primeiro.');
  elseif ($d) { $f = $d; usort($f, fn($a, $b) => $a['certas'] / $a['total'] <=> $b['certas'] / $b['total']); echo '<section class="bloco"><h2>Por matéria</h2>' . barras($d) . (count($d) > 1 ? '<p>Comece por <b>' . e($f[0]['area']) . '</b>, sua menor taxa de acertos.</p>' : '') . '</section>'; }
  if ($rd) { echo '<section class="bloco"><h2>Redações corrigidas</h2><ul class="lista">'; foreach ($rd as $r) echo '<li><div><b>' . e($r['tema']) . '</b><span>' . data_br($r['corrigida']) . '</span></div><span>' . $r['nota'] . '</span><a href="' . url('redacao-ver', ['id' => $r['id']]) . '">Abrir</a></li>'; echo '</ul></section>'; }
  rodape(); break;

case 'assinatura':
  if (isset($_GET['volta'])) { $a = um("SELECT * FROM assinaturas WHERE usuario_id = ? AND mp_id IS NOT NULL ORDER BY id DESC LIMIT 1", [$uid]); if ($a && $a['status'] === 'pending') sincronizar($a['mp_id']); $st = $a ? valor('SELECT status FROM assinaturas WHERE id = ?', [$a['id']]) : ''; aviso($st === 'authorized' ? 'Assinatura ativa. Bons estudos!' : 'O Mercado Pago ainda está processando. Assim que confirmar, seu plano é liberado aqui.'); ir(url('assinatura')); }
  $at = assinatura_ativa($uid); $pk = plano_de($u); $pl = planos(); cabeca('Assinatura');
  echo '<section class="bloco"><h2>Seu plano: ' . ($pk === 'gratis' ? 'Grátis' : e($pl[$pk]['nome'])) . '</h2><p>';
  if ($at) echo real($at['valor']) . ' por mês, com renovação automática no Mercado Pago.</p><details><summary>Cancelar assinatura</summary><p>A renovação para na hora e você usa o plano até ' . data_br($at['pago_ate']) . '. Contratou há menos de 7 dias? Cancele e peça o reembolso pelo WhatsApp (53) 99942-8130.</p><form method="post" action="' . url('assinatura-cancelar') . '">' . campo_csrf() . '<button class="btn perigo">Confirmar cancelamento</button></form></details>';
  elseif ($pk !== 'gratis') echo 'Acesso até ' . data_br($u['plano_ate']) . ', sem renovação automática.</p>'; else echo 'Um simulado rápido por dia e rascunhos de redação.</p>';
  echo '</section><div class="planos">';
  foreach (planos_venda() as $k => $x) { echo '<article class="bloco plano' . ($k === 'completa' ? ' foco' : '') . '"><h2>' . e($x['nome']) . '</h2><p class="preco"><b>' . real($x['valor']) . '</b> por mês</p><ul>'; foreach ($x['itens'] as $i) echo '<li>' . e($i) . '</li>'; echo '</ul>';
    if ($at && $at['plano'] === $k) echo '<p class="selo certo">Seu plano</p>'; elseif (venda_aberta()) echo '<form method="post" action="' . url('assinatura-assinar') . '">' . campo_csrf() . '<input type="hidden" name="plano" value="' . $k . '"><button class="btn">' . ($at ? 'Trocar para este' : 'Assinar') . '</button></form>'; else echo '<a class="btn vazio" href="https://wa.me/5553999428130?text=' . rawurlencode('Olá! Quero assinar o plano ' . $x['nome'] . ' da Opkey.') . '">Assinar pelo WhatsApp</a>'; echo '</article>'; }
  echo '</div><p class="mini">Sem fidelidade e sem multa. ' . ($at ? 'Na troca, a assinatura nova é cobrada na hora e a anterior é encerrada. ' : '') . 'Você tem 7 dias para desistir e receber o valor de volta. <a href="' . url('termos') . '">Termos de uso</a></p>'; rodape(); break;

case 'assinatura-assinar':
  $k = post('plano'); if (!$POST || !venda_aberta() || !isset(planos_venda()[$k])) ir(url('assinatura'));
  if (($a = assinatura_ativa($uid)) && $a['plano'] === $k) { aviso('Você já assina este plano.'); ir(url('assinatura')); }
  if (bloqueado("ass:$uid", 6, 60)) { aviso('Muitas tentativas. Aguarde um pouco.', 'erro'); ir(url('assinatura')); } registrar_tentativa("ass:$uid");
  $l = criar_assinatura($u, $k); if (!$l) { aviso('Não consegui abrir o Mercado Pago agora. Tente de novo em alguns minutos.', 'erro'); ir(url('assinatura')); } ir($l);

case 'assinatura-cancelar':
  $a = assinatura_ativa($uid); if ($POST && $a) aviso(...(cancelar_assinatura($a) ? ['Assinatura cancelada. Seu acesso continua até o fim do período pago.'] : ['O Mercado Pago não confirmou o cancelamento. Tente de novo ou cancele direto na sua conta do Mercado Pago.', 'erro'])); ir(url('assinatura'));

case 'conta':
  if ($POST) {
    $ac = post('acao'); $sa = is_string($_POST['atual'] ?? null) ? $_POST['atual'] : '';
    if ($ac === 'dados') { $m = min(7, max(1, (int)post('meta'))); if (mb_strlen(post('nome')) < 2) aviso('Escreva seu nome.', 'erro'); else { q('UPDATE usuarios SET nome = ?, meta = ? WHERE id = ?', [post('nome', 80), $m, $uid]); aviso('Dados salvos.'); } }
    elseif (in_array($ac, ['senha', 'excluir'], true)) {
      if (bloqueado("conta:$uid", 8, 15)) aviso('Muitas tentativas. Aguarde 15 minutos.', 'erro');
      elseif (!password_verify($sa, $u['senha'])) { registrar_tentativa("conta:$uid"); aviso('Senha atual incorreta.', 'erro'); }
      elseif ($ac === 'senha') { $n = is_string($_POST['nova'] ?? null) ? $_POST['nova'] : ''; if (mb_strlen($n) < 8 || strlen($n) > 72) aviso('A senha precisa ter de 8 a 72 caracteres.', 'erro'); else { $u['senha'] = password_hash($n, PASSWORD_DEFAULT); q('UPDATE usuarios SET senha = ? WHERE id = ?', [$u['senha'], $uid]); entrar($u); aviso('Senha trocada. Os outros aparelhos foram desconectados.'); } }
      elseif ($u['admin']) aviso('A conta da equipe não pode ser excluída por aqui.', 'erro');
      else {
        foreach (todos("SELECT * FROM assinaturas WHERE usuario_id = ? AND mp_id IS NOT NULL AND status IN ('authorized', 'pending', 'paused')", [$uid]) as $a) if (!cancelar_assinatura($a) && $a['status'] !== 'pending') { aviso('Não consegui cancelar sua assinatura no Mercado Pago, então a conta não foi excluída. Tente de novo em alguns minutos.', 'erro'); ir(url('conta')); }
        foreach (todos('SELECT audio FROM redacoes WHERE usuario_id = ? AND audio IS NOT NULL', [$uid]) as $x) @unlink(PRIVADO . '/opkey-audios/' . basename($x['audio']));
        q('DELETE FROM usuarios WHERE id = ?', [$uid]); $_SESSION = []; session_regenerate_id(true); aviso('Conta excluída.'); ir(url('entrar'));
      }
    } ir(url('conta'));
  }
  cabeca('Minha conta'); $o = ''; for ($i = 1; $i <= 7; $i++) $o .= "<option value=\"$i\"" . ($i == $u['meta'] ? ' selected' : '') . ">$i " . ($i > 1 ? 'dias' : 'dia') . '</option>';
  echo '<div class="grade2"><form class="bloco" method="post">' . campo_csrf() . '<h2>Dados e meta</h2><p>' . e($u['email']) . '</p><label>Nome<input name="nome" value="' . e($u['nome']) . '" maxlength="80" required></label><label>Meta de estudo por semana<select name="meta">' . $o . '</select></label><button class="btn" name="acao" value="dados">Salvar</button></form><form class="bloco" method="post">' . campo_csrf() . '<h2>Trocar senha</h2><label>Senha atual<input type="password" name="atual" required autocomplete="current-password"></label><label>Nova senha<input type="password" name="nova" minlength="8" maxlength="72" required autocomplete="new-password"></label><button class="btn" name="acao" value="senha">Trocar</button></form></div><section class="bloco"><h2>Seus dados</h2><p>Baixe uma cópia de tudo que guardamos sobre você.</p><a class="btn vazio" href="' . url('conta-dados') . '">Baixar meus dados</a><details><summary>Excluir minha conta</summary><p>Apaga simulados, redações e histórico, e cancela a assinatura. Não dá para desfazer.</p><form method="post">' . campo_csrf() . '<label>Senha atual<input type="password" name="atual" required autocomplete="current-password"></label><button class="btn perigo" name="acao" value="excluir">Excluir de vez</button></form></details></section><p class="mini"><a href="' . url('termos') . '">Termos</a> e <a href="' . url('privacidade') . '">privacidade</a></p>'; rodape(); break;

case 'conta-dados':
  $d = ['conta' => array_diff_key($u, ['senha' => 1, 'admin' => 1])]; foreach (['simulados', 'redacoes', 'assinaturas', 'pagamentos', 'atividade', 'presencas'] as $t) $d[$t] = todos("SELECT * FROM $t WHERE usuario_id = ?", [$uid]);
  $d['respostas'] = todos('SELECT i.* FROM itens i JOIN simulados s ON s.id = i.simulado_id WHERE s.usuario_id = ?', [$uid]);
  header('Content-Type: application/json; charset=utf-8'); header('Content-Disposition: attachment; filename="meus-dados-opkey.json"'); echo json_encode($d, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE); exit;

default: http_response_code(404); pagina_simples('Página não encontrada', 'Confira o endereço ou volte ao painel.');
}

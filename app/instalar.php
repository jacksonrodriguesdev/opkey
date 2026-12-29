<?php
// Cria as tabelas e a conta da equipe. Exige a chave que está no arquivo privado e se desativa sozinho depois.
define('OPKEY', 1); require __DIR__ . '/inc/base.php';
if (!$CFG || strlen(cfg('chave_instalacao')) < 16) { http_response_code(404); pagina_simples('Instalação', 'Falta o arquivo opkey-config.php, ou a chave_instalacao dele tem menos de 16 caracteres.'); }
iniciar_sessao();
try { $pronto = (bool)db()->query("SHOW TABLES LIKE 'usuarios'")->fetchColumn() && valor('SELECT COUNT(*) FROM usuarios WHERE admin = 1'); }
catch (PDOException $x) { error_log($x->getMessage()); http_response_code(500); pagina_simples('Banco de dados', 'Não consegui conectar. Confira nome, usuário e senha do banco no opkey-config.php.'); }
if ($pronto) { http_response_code(404); pagina_simples('Já instalado', 'A plataforma está pronta. Use a tela de entrada.'); }
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  exigir_csrf(); $s = is_string($_POST['senha'] ?? null) ? $_POST['senha'] : '';
  if (!hash_equals(cfg('chave_instalacao'), (string)($_POST['chave'] ?? ''))) { sleep(2); aviso('Chave de instalação incorreta.', 'erro'); }
  elseif (!filter_var(post('email'), FILTER_VALIDATE_EMAIL) || mb_strlen($s) < 10 || !post('nome')) aviso('Preencha nome, e-mail válido e senha com 10 caracteres ou mais.', 'erro');
  else {
    foreach (array_filter(array_map('trim', explode(';', require __DIR__ . '/inc/tabelas.php'))) as $t) db()->exec($t);
    if (!valor('SELECT COUNT(*) FROM questoes')) foreach (require __DIR__ . '/inc/questoes.php' as $x) q('INSERT INTO questoes (area, enunciado, alternativas, correta, explicacao) VALUES (?, ?, ?, ?, ?)', [$x[0], $x[1], json_encode($x[2], JSON_UNESCAPED_UNICODE), $x[3], $x[4]]);
    q('INSERT INTO usuarios (nome, email, senha, admin, criado) VALUES (?, ?, ?, 1, NOW())', [post('nome', 80), mb_strtolower(post('email', 190)), password_hash($s, PASSWORD_DEFAULT)]);
    aviso('Instalação concluída. Entre com o seu e-mail.'); ir(url('entrar'));
  }
}
pagina_fora('Instalar a plataforma', '<form method="post">' . campo_csrf() . '<label>Chave de instalação<input name="chave" type="password" required></label><label>Seu nome<input name="nome" required maxlength="80"></label><label>Seu e-mail<input name="email" type="email" required></label><label>Crie uma senha (10 ou mais caracteres)<input name="senha" type="password" minlength="10" required autocomplete="new-password"></label><button class="btn">Instalar</button></form>');

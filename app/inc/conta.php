<?php
if (!defined('OPKEY')) { http_response_code(404); exit; }
if ($p === 'sair') { if ($POST) { $_SESSION = []; session_destroy(); } ir('../'); }
if ($p === 'termos' || $p === 'privacidade') { require __DIR__ . '/legal.php'; exit; }
if (usuario() && $p !== 'redefinir') ir(url('painel'));

if ($p === 'entrar') {
  $em = '';
  if ($POST) {
    $em = mb_strtolower(post('email', 190)); $s = is_string($_POST['senha'] ?? null) ? $_POST['senha'] : '';
    if (bloqueado("login:$em", 8, 15) || bloqueado('login-rede:' . rede(), 100, 15)) aviso('Muitas tentativas. Aguarde 15 minutos ou redefina a senha.', 'erro');
    else {
      $u = um('SELECT * FROM usuarios WHERE email = ?', [$em]);
      $certo = password_verify($s, $u['senha'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG'); // mesmo tempo quando o e-mail não existe
      if ($u && $certo) { entrar($u); q('DELETE FROM tentativas WHERE chave = ?', [hash('sha256', "login:$em")]); ir(url('painel')); }
      registrar_tentativa("login:$em"); registrar_tentativa('login-rede:' . rede()); aviso('E-mail ou senha incorretos.', 'erro');
    }
  }
  pagina_fora('Entrar', '<form method="post">' . campo_csrf() . '<label>E-mail<input type="email" name="email" value="' . e($em) . '" required autocomplete="email"></label><label>Senha<input type="password" name="senha" required autocomplete="current-password"></label><button class="btn">Entrar</button></form><p><a href="' . url('esqueci') . '">Esqueci minha senha</a></p><p>Ainda não tem conta? <a href="' . url('cadastro') . '">Criar conta grátis</a></p>');
}
if ($p === 'cadastro') {
  $n = post('nome', 80); $em = mb_strtolower(post('email', 190));
  if ($POST) {
    $s = is_string($_POST['senha'] ?? null) ? $_POST['senha'] : ''; $er = '';
    if (bloqueado('cad:' . rede(), 60, 60)) $er = 'Muitos cadastros seguidos. Tente mais tarde.';
    elseif (mb_strlen($n) < 2) $er = 'Escreva seu nome.';
    elseif (!filter_var($em, FILTER_VALIDATE_EMAIL)) $er = 'Confira o e-mail.';
    elseif (mb_strlen($s) < 8 || strlen($s) > 72) $er = 'A senha precisa ter de 8 a 72 caracteres.';
    elseif (empty($_POST['maior'])) $er = 'A Opkey é só para maiores de 18 anos.';
    elseif (empty($_POST['aceite'])) $er = 'Leia e aceite os termos para continuar.';
    elseif (um('SELECT id FROM usuarios WHERE email = ?', [$em])) $er = 'Já existe uma conta com esse e-mail. Entre ou redefina a senha.';
    if ($er) aviso($er, 'erro');
    else {
      registrar_tentativa('cad:' . rede());
      q('INSERT INTO usuarios (nome, email, senha, aceite, criado) VALUES (?, ?, ?, NOW(), NOW())', [$n, $em, password_hash($s, PASSWORD_DEFAULT)]);
      entrar(um('SELECT * FROM usuarios WHERE id = ?', [db()->lastInsertId()])); aviso('Conta criada. Comece com um simulado rápido de 10 questões.'); ir(url('painel'));
    }
  }
  pagina_fora('Criar conta grátis', '<form method="post">' . campo_csrf() . '<label>Nome<input name="nome" value="' . e($n) . '" required maxlength="80" autocomplete="name"></label><label>E-mail<input type="email" name="email" value="' . e($em) . '" required autocomplete="email"></label><label>Senha (8 ou mais caracteres)<input type="password" name="senha" minlength="8" maxlength="72" required autocomplete="new-password"></label><label class="marcar"><input type="checkbox" name="maior" value="1" required> Tenho 18 anos ou mais</label><label class="marcar"><input type="checkbox" name="aceite" value="1" required> <span>Li e aceito os <a href="' . url('termos') . '" target="_blank">termos de uso</a> e a <a href="' . url('privacidade') . '" target="_blank">política de privacidade</a></span></label><button class="btn">Criar conta</button></form><p>Já tem conta? <a href="' . url('entrar') . '">Entrar</a></p>');
}
if ($p === 'esqueci') {
  if ($POST) {
    $em = mb_strtolower(post('email', 190));
    if (!bloqueado("esq:$em", 3, 60) && !bloqueado('esq-rede:' . rede(), 60, 60)) {
      registrar_tentativa("esq:$em"); registrar_tentativa('esq-rede:' . rede());
      if ($u = um('SELECT * FROM usuarios WHERE email = ?', [$em])) {
        $t = bin2hex(random_bytes(32)); q('REPLACE INTO redefinir VALUES (?, ?, NOW() + INTERVAL 1 HOUR)', [$u['id'], hash('sha256', $t)]);
        enviar_email($em, 'Redefinir sua senha na Opkey', "Olá, {$u['nome']}.\n\nPara criar uma nova senha, abra este link em até 1 hora:\n" . site() . '/app/index.php?p=redefinir&t=' . $t . "\n\nSe você não pediu, ignore esta mensagem. Sua senha continua a mesma.\n\nOpkey");
      }
    }
    aviso('Se houver uma conta com esse e-mail, o link chega em alguns minutos. Confira também o spam.'); ir(url('entrar'));
  }
  pagina_fora('Redefinir senha', '<p>Informe o e-mail da sua conta para receber o link.</p><form method="post">' . campo_csrf() . '<label>E-mail<input type="email" name="email" required autocomplete="email"></label><button class="btn">Enviar link</button></form><p><a href="' . url('entrar') . '">Voltar</a></p>');
}
if ($p === 'redefinir') {
  $t = is_string($_GET['t'] ?? null) ? $_GET['t'] : '';
  $r = um('SELECT * FROM redefinir WHERE token = ? AND expira > NOW()', [hash('sha256', $t)]);
  if (!$r) pagina_simples('Link vencido', 'Peça um novo link em "Esqueci minha senha".');
  if ($POST) {
    $s = is_string($_POST['senha'] ?? null) ? $_POST['senha'] : '';
    if (mb_strlen($s) < 8 || strlen($s) > 72) aviso('A senha precisa ter de 8 a 72 caracteres.', 'erro');
    else { q('UPDATE usuarios SET senha = ? WHERE id = ?', [password_hash($s, PASSWORD_DEFAULT), $r['usuario_id']]); q('DELETE FROM redefinir WHERE usuario_id = ?', [$r['usuario_id']]); unset($_SESSION['uid']); aviso('Senha trocada. Entre com a nova.'); ir(url('entrar')); }
  }
  pagina_fora('Criar nova senha', '<form method="post">' . campo_csrf() . '<label>Nova senha<input type="password" name="senha" minlength="8" maxlength="72" required autocomplete="new-password"></label><button class="btn">Salvar senha</button></form>');
}

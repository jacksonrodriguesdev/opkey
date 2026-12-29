<?php
define('OPKEY', 1);
require __DIR__ . '/inc/base.php'; require __DIR__ . '/inc/regras.php'; require __DIR__ . '/inc/mp.php';
if (!$CFG) { http_response_code(503); pagina_simples('Em preparação', 'A área do aluno da Opkey está sendo preparada e abre em breve.'); }
iniciar_sessao();
set_exception_handler(function ($x) { error_log('Opkey: ' . $x->getMessage() . ' em ' . basename($x->getFile()) . ':' . $x->getLine()); http_response_code(500); pagina_simples('Algo deu errado', 'Tente de novo em alguns minutos.'); });
$p = is_string($_GET['p'] ?? null) ? $_GET['p'] : (usuario() ? 'painel' : 'entrar');
$POST = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($POST) { if (!$_POST && ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) pagina_simples('Arquivo grande demais', 'O envio passou do limite do servidor. Volte e mande um arquivo menor.'); exigir_csrf(); }
if (in_array($p, ['entrar', 'cadastro', 'esqueci', 'redefinir', 'sair', 'termos', 'privacidade'], true)) require __DIR__ . '/inc/conta.php';
elseif (str_starts_with($p, 'admin')) require __DIR__ . '/inc/admin.php';
else require __DIR__ . '/inc/aluno.php';

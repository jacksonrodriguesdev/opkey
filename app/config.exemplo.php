<?php
// MODELO. Copie para fora da pasta pública, com o nome opkey-config.php, e preencha lá.
// Na Hostinger: domains/opkey.com.br/opkey-config.php (ao lado da pasta public_html, nunca dentro dela).
// Nunca coloque senhas ou chaves neste arquivo do GitHub.
return [
  'site' => 'https://opkey.com.br',
  'db_host' => 'localhost',
  'db_nome' => '',
  'db_usuario' => '',
  'db_senha' => '',
  'chave_instalacao' => '',      // invente uma frase com 16 caracteres ou mais
  'email_remetente' => 'nao-responda@opkey.com.br', // crie esta caixa na Hostinger
  'mp_token' => '',              // Access Token do Mercado Pago
  'mp_segredo' => '',            // assinatura secreta do Webhook
];

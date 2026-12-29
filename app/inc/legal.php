<?php
if (!defined('OPKEY')) { http_response_code(404); exit; }
$emp = empresa_ok() ? '<p>' . e(ajuste('empresa_nome')) . ', ' . e(ajuste('empresa_doc')) . '. ' . e(ajuste('empresa_endereco')) . '. ' . e(ajuste('empresa_email')) . '.</p>' : '<p>Contato pelo WhatsApp (53) 99942-8130. A venda de assinaturas só abre depois que os dados completos da empresa estiverem nesta página.</p>';
if ($p === 'termos') pagina_fora('Termos de uso', '<h2>Quem somos</h2>' . $emp . '
<h2>Quem pode usar</h2><p>A plataforma é para maiores de 18 anos. A conta é pessoal, e você responde por manter a senha em segredo.</p>
<h2>Conta grátis e assinatura</h2><p>A conta grátis dá acesso a um simulado rápido por dia e aos rascunhos de redação. A assinatura libera o que estiver descrito no plano escolhido. O preço aparece antes da contratação.</p>
<h2>Cobrança</h2><p>A assinatura é mensal e se renova todo mês no Mercado Pago até você cancelar. Não vemos nem guardamos os dados do seu cartão.</p>
<h2>Cancelamento</h2><p>Você cancela quando quiser na página Assinatura, sem multa. O acesso continua até o fim do período já pago.</p>
<h2>Arrependimento</h2><p>Você pode desistir em até 7 dias depois de contratar e receber de volta o que pagou, conforme o artigo 49 do Código de Defesa do Consumidor. Cancele na página Assinatura e peça o reembolso pelos nossos canais de contato.</p>
<h2>Correções e aulas</h2><p>As correções do plano valem para o mês e não acumulam. As notas são uma estimativa pelas competências do ENEM e não garantem resultado na prova. A Opkey não tem vínculo com o Inep.</p>
<h2>Seu texto é seu</h2><p>As redações continuam sendo suas. Usamos o texto apenas para corrigir e mostrar seu histórico. Em trabalhos acadêmicos, orientamos: não escrevemos por você.</p>
<h2>Uso correto</h2><p>Não é permitido compartilhar a conta, copiar o banco de questões ou tentar burlar a segurança.</p><p><a href="' . url('privacidade') . '">Política de privacidade</a></p>');
else pagina_fora('Política de privacidade', '<h2>Responsável</h2>' . $emp . '
<h2>O que guardamos</h2><p>Nome, e-mail, senha codificada, respostas dos simulados, redações e devolutivas, presença em aulas, dias de estudo e situação da assinatura. Para barrar invasões, guardamos por cerca de um dia um código derivado do endereço de rede.</p>
<h2>Para quê</h2><p>Para manter sua conta, corrigir seus simulados e redações, mostrar sua evolução, prestar o serviço contratado e proteger a plataforma.</p>
<h2>Com quem dividimos</h2><p>Com o Mercado Pago, para cobrar a assinatura; com a Hostinger, que hospeda a plataforma; e com o Google, que fornece as fontes do site e a sala das aulas no Meet. Não vendemos seus dados.</p>
<h2>Por quanto tempo</h2><p>Enquanto a conta existir. Ao excluir a conta, apagamos seus dados de estudo na hora. Registros de pagamento ficam sem o seu nome, pelo prazo que a lei fiscal exige.</p>
<h2>Seus direitos</h2><p>Em Minha conta você corrige seu nome, baixa uma cópia dos seus dados e exclui a conta. Para outros pedidos previstos na LGPD, fale com a gente.</p>
<h2>Cookies</h2><p>Usamos só o cookie que mantém você conectado.</p><p><a href="' . url('termos') . '">Termos de uso</a></p>');

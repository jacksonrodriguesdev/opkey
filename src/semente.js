// Conteúdo inicial. Cada parte só entra uma vez: o que a equipe mudar ou apagar depois não volta.
const SERVICOS = [
  ['correcao-avulsa', 'Correção Avulsa Express', 'Uma redação corrigida linha a linha, com nota por competência, comentário e áudio.', 'Redação', 29.90, 2, 1, 'Depois do pagamento, envie seu texto em Redação.'],
  ['combo-simulado', 'Combo Simulado ENEM', 'Duas simulações completas de Humanas e Redação, com gabarito comentado.', 'ENEM', 79.00, 7, 1, 'Conte para quando você quer marcar as simulações.'],
  ['guia-nota-900', 'Guia Nota 900+ e Checklist', 'Checklist das cinco competências e modelos de repertório para treinar por conta própria.', 'Redação', 15.99, 1, 0, 'O material chega por aqui, no pedido.'],
  ['resenha-fichamento', 'Resenha e Fichamento', 'Orientação para estruturar sua resenha ou fichamento e acertar as citações.', 'TCC e pesquisa', 47.50, 3, 0, 'Diga qual é o texto, a disciplina e o prazo de entrega.'],
  ['intensivo-tcc', 'Intensivo Faculdade e TCC', 'Revisão do trabalho, formatação ABNT e treino de banca.', 'TCC e pesquisa', 320.00, 10, 0, 'Conte o tema, o curso, a faculdade e a data da entrega. Anexe o trabalho se já tiver.'],
  ['mentoria-tcc', 'Mentoria de TCC', 'Encontros individuais do tema à banca. Você escreve, a Opkey orienta.', 'TCC e pesquisa', null, 0, 0, 'Conte em que fase está e o prazo. Você recebe uma proposta com valor.'],
  ['formatacao-abnt', 'Formatação ABNT', 'Margens, sumário, citações e referências conforme as normas e o manual da sua faculdade.', 'TCC e pesquisa', null, 0, 0, 'Diga quantas páginas tem o trabalho e qual é a faculdade.'],
  ['acompanhamento', 'Acompanhamento Completo', 'Agenda dedicada para ENEM, TCC, mestrado ou faculdade.', 'Acompanhamento', null, 0, 0, 'Conte seu objetivo e seus horários livres.'],
];
const AJUDA = [
  ['Como funciona a conta grátis?', 'Você faz um simulado rápido por dia, escreve rascunhos de redação e estuda os cursos marcados como grátis. As aulas de demonstração dos outros cursos também são abertas.', 'Conta'],
  ['Como cancelo minha assinatura?', 'Abra **Assinatura** e escolha **Cancelar assinatura**. A renovação para na hora, sem multa, e você usa o plano até o fim do período pago.', 'Pagamentos'],
  ['Quero desistir e receber meu dinheiro de volta', 'Você tem 7 dias depois da contratação. Cancele em **Assinatura** e abra um chamado na categoria **Pagamentos** pedindo o reembolso.', 'Pagamentos'],
  ['Quanto tempo leva a correção da redação?', 'Você recebe uma notificação assim que a devolutiva é publicada. O prazo aparece no seu plano ou pedido.', 'Redação'],
  ['Meu simulado fechou no meio. Perdi tudo?', 'Não. Cada resposta é salva na hora. Volte em **Simulados** e toque em **Continuar**, mas lembre que o relógio não para.', 'Simulados'],
  ['Como entro na aula ao vivo?', 'A sala abre 15 minutos antes, em **Agenda**. O botão leva direto ao Google Meet.', 'Aulas'],
  ['Vocês escrevem meu TCC?', 'Não. A Opkey orienta, revisa e ensina as normas, e o texto é sempre seu.', 'TCC'],
  ['Como recebo menos avisos?', 'Em **Meu perfil**, escolha o que chega no painel e o que chega por e-mail. Avisos de segurança e pagamento continuam.', 'Conta'],
];
module.exports = async c => {
  const feito = async k => { const [r] = await c.execute('INSERT IGNORE INTO ajustes (chave, valor) VALUES (?, ?)', ['semente_' + k, '1']); return !r.affectedRows; };
  if (!await feito('servicos')) await c.query('INSERT IGNORE INTO servicos (slug, nome, resumo, area, preco, prazo_dias, creditos, pede, ordem) VALUES ?', [SERVICOS.map((x, i) => [...x, i])]);
  if (!await feito('ajuda')) await c.query('INSERT INTO ajuda (titulo, texto, categoria, ordem) VALUES ?', [AJUDA.map((x, i) => [...x, i])]);
  if (!await feito('cursos')) for (const [i, k] of require('./cursos.json').entries()) {
    const [r] = await c.execute('INSERT IGNORE INTO cursos (slug, titulo, resumo, area, acesso, publicado, ordem, criado) VALUES (?, ?, ?, ?, ?, 1, ?, NOW())', [k.slug, k.titulo, k.resumo, k.area, k.acesso, i]); if (!r.insertId) continue;
    for (const [j, m] of k.modulos.entries()) {
      const [n] = await c.execute('INSERT INTO modulos (curso_id, titulo, ordem) VALUES (?, ?, ?)', [r.insertId, m.titulo, j]);
      await c.query('INSERT INTO licoes (modulo_id, titulo, texto, minutos, livre, ordem) VALUES ?', [m.licoes.map((l, x) => [n.insertId, l.titulo, l.texto, l.minutos, l.livre ? 1 : 0, x])]);
    }
  }
  // Áreas novas, assuntos e questões de fim de aula
  if (!await feito('ajuda_pagar')) {
    await c.query('INSERT INTO ajuda (titulo, texto, ordem, categoria) VALUES ?', [[['Quais são as formas de pagamento?', 'Na renovação automática, cartão de crédito. Pagando por período ou comprando um curso ou serviço, você escolhe entre **Pix**, **cartão** e **boleto**. Tudo passa pelo Mercado Pago.', 20, 'Pagamentos'], ['Meu cartão foi recusado', 'Confira o limite e se o e-mail informado é o mesmo da sua conta no Mercado Pago. Se continuar, escolha **Pagar por período** e use o **Pix**.', 21, 'Pagamentos']]]);
    await c.execute("UPDATE ajuda SET texto = ? WHERE titulo = 'Quero desistir e receber meu dinheiro de volta'", ['Você tem 7 dias depois da contratação. Abra **Assinatura**, ache o pagamento na lista e toque em **Pedir reembolso**. Em serviços, o botão fica na página do pedido.']);
  }
  if (!await feito('ajuda_conversa')) await c.query('INSERT INTO ajuda (titulo, texto, ordem, categoria) VALUES ?', [[['Como falo com um mentor?', 'Abra **Mensagens**, escolha o mentor e escreva. Dá para mandar texto, áudio e arquivos. Se preferir falar, toque em **Pedir chamada**. A conversa direta faz parte dos planos pagos.', 30, 'Estudo'], ['A chamada não conecta', 'Permita câmera e microfone no navegador e confira a internet. Algumas redes de empresa ou de celular bloqueiam a chamada direta. Nesse caso, peça ao mentor um **link do Google Meet**.', 31, 'Estudo'], ['Onde ficam as aulas gravadas?', 'Em **Gravações**. O vídeo continua de onde você parou.', 32, 'Estudo']]]);
  if (!await feito('ajuda_turma')) await c.query('INSERT INTO ajuda (titulo, texto, ordem, categoria) VALUES ?', [[['Como entro em uma turma?', 'A equipe envia um convite ou um link. Abra o link, entre na sua conta e toque em **Entrar na turma**. A turma fica no menu **Turmas**, e o grupo, em **Mensagens**.', 40, 'Turmas'], ['O grupo manda muitos avisos', 'Abra o grupo e toque em **Silenciar**. As mensagens continuam lá.', 41, 'Turmas'], ['Quem vê meu nome no grupo?', 'Os colegas veem seu primeiro nome e a inicial do sobrenome. A equipe vê o nome completo.', 42, 'Turmas']]]);
  if (!await feito('treino')) {
    const T = require('./treino'), COL = 'INSERT INTO questoes (area, assunto, enunciado, alternativas, correta, explicacao, licao_id) VALUES ?', f = (q, l) => [q.area, q.assunto, q.enunciado, q.alternativas, q.correta, q.explicacao, l];
    for (const [i, q] of require('./questoes.json').entries()) await c.execute("UPDATE questoes SET assunto = ? WHERE enunciado = ? AND assunto = ''", [T.ASSUNTOS[i], q[1]]);
    await c.query(COL, [T.novas().map(q => f(q, null))]);
    for (const [t, qs] of T.aulas()) { const [l] = await c.execute('SELECT id FROM licoes WHERE titulo = ? ORDER BY id LIMIT 1', [t]); if (l.length) await c.query(COL, [qs.map(q => f(q, l[0].id))]); }
  }
  await require('./enem').importar(c);
  for (const [k, a] of Object.entries(require('./automacoes').LISTA)) await c.execute('INSERT IGNORE INTO automacoes (chave, titulo, texto) VALUES (?, ?, ?)', [k, a.titulo, a.texto]);
};

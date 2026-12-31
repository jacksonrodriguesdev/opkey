/* Tour das páginas públicas: cria o botão "?" no topo e diz o que explicar em cada página. */
(function () {
  'use strict';
  var D = document, u = location.pathname.replace(/index\.html$/, ''), casa = u === '/' || u === '', pasta = u.split('/')[1];
  var NAV = { '#nav': ['Menu', 'Os caminhos principais do site. Em Ferramentas ficam o simulado, a redação e a referência ABNT, tudo grátis.'] };
  var CASA = {
    inicio: { a: 'A Opkey é uma plataforma online para ENEM, redação e TCC. Vou mostrar onde fica cada coisa.', s: { '#nav': NAV['#nav'], '#aulas-slider': ['Matérias', 'Escolha uma matéria e fale com a equipe.'], '#ver-planos': ['Planos', 'Os planos mensais e o que vem em cada um. Este botão mostra todos.'], '#ao-vivo h2': ['Aulas ao vivo', 'Como são as aulas por vídeo com o mentor.'], '#quiz-question': ['Teste rápido', 'Responda algumas questões aqui mesmo, sem cadastro.'], '#trabalhos h2': ['TCC e trabalhos', 'O que a equipe orienta. Você escreve, a Opkey acompanha.'], '#como-funciona h2': ['Como funciona', 'Do primeiro contato à primeira aula.'], '#duvidas h2': ['Dúvidas', 'As perguntas mais comuns, já respondidas.'], '#form-contato': ['Fale com a Opkey', 'Preencha e envie pelo WhatsApp. A mensagem já vai escrita.'] }, auto: 0 },
    simulado: { t: 'Simulado de Humanas', a: 'Treine com questões, sem cadastro. O resultado sai na hora, com a explicação.', s: { '#sim-app': ['Monte seu simulado', 'Escolha as opções e comece. Leia com calma, marque uma alternativa e avance.'] }, auto: 1 },
    redacao: { t: 'Treino de redação', a: 'Aqui você treina a redação do ENEM: escolhe um tema, escreve no tempo e confere antes de enviar.', s: { '#r-tema': ['1. Tema', 'Escolha um tema na lista.'], '#r-play': ['2. Tempo', 'Ligue o relógio de 60 minutos. Ou escreva sem pressa.'], '#r-texto': ['3. Escreva', 'O texto fica salvo neste aparelho. Pode fechar e voltar depois.'], '#r-check': ['4. Confira', 'Marque cada item. Eles seguem as cinco competências do ENEM.'], '#r-envia': ['5. Peça a correção', 'Copie o texto e mande para a equipe. Esta correção é paga.'] }, auto: 1 },
    tcc: { t: 'TCC e referência ABNT', a: 'Veja as etapas do TCC e monte uma referência ABNT pronta para copiar.', s: { '#tcc-etapas': ['Etapas', 'O caminho do tema até a banca, uma entrega por vez.'], '#a-tipo': ['1. Tipo', 'Livro, artigo ou site.'], '#a-campos': ['2. Dados', 'Preencha autor, título e ano, como está na obra.'], '#a-saida': ['3. Referência', 'Ela se monta enquanto você escreve.'], '#a-copia': ['4. Copiar', 'Copie e cole no seu trabalho. Confira com o manual da faculdade.'] }, auto: 1 },
    privacidade: { a: 'O que fica guardado neste aparelho e como apagar.', s: { '#apagar': ['Apagar', 'Remove redações, simulados e rascunhos deste aparelho.'] }, auto: 0 }
  };
  var AB = { guias: 'Um guia de TCC, grátis. Leia na ordem ou vá direto à parte que precisa.', servicos: 'Um serviço da Opkey: o que está incluído, o prazo e como pedir.', planos: 'Um plano da Opkey: preço, o que vem nele e o que não vem.', rs: 'A Opkey na sua cidade. O atendimento é todo online.', 'tcc-nas-faculdades': 'O que a sua faculdade pede no TCC, com os links oficiais.' };
  var LISTA = { guias: 'Todos os guias de TCC, da escolha do tema à banca.', servicos: 'Todos os serviços para trabalhos da faculdade.', planos: 'Todos os planos, com preço.', rs: 'As cidades do Rio Grande do Sul que a Opkey atende.', 'tcc-nas-faculdades': 'Ache sua faculdade e veja as regras do TCC.' };
  function dado() {
    if (casa) { var id = location.hash.slice(1), k = CASA[id] ? id : 'inicio', c = CASA[k]; return { p: 'site-' + k, a: c.a, t: c.t || (k === 'inicio' ? 'Conheça a Opkey' : ''), h1: '#' + k + ' h1', s: c.s, h: {}, q: 's0', auto: c.auto }; }
    if (!AB[pasta]) return null;
    var s = { '.s-top nav': ['Menu', 'Vá para serviços, planos, guias, faculdades ou cidades.'], '.migalha': ['Onde você está', 'Clique para voltar uma página.'], '.preco-g': ['Preço', 'O valor deste plano.'] }, h = D.querySelectorAll('main h2');
    for (var i = 0; i < h.length && i < 3; i++) if (!h[i].closest('.s-cta')) { h[i].dataset.t = i; s['main h2[data-t="' + i + '"]'] = [h[i].textContent, i ? 'Continue por esta parte.' : 'Comece a leitura por aqui.']; }
    s['.s-lado'] = ['Veja também', 'Outras páginas sobre o mesmo assunto.']; s['.s-cta'] = ['Falar com a equipe', 'Abre o WhatsApp com a mensagem já escrita.'];
    var idx = u.split('/')[2] === ''; return { p: 'site' + u.replace(/\W+/g, '-'), a: (idx ? LISTA : AB)[pasta], s: s, h: {}, q: 's0', auto: 0 };
  }
  var T = dado(), topo = D.querySelector('.s-top .wrap') || (D.getElementById('mobile-menu-btn') || {}).parentNode; if (!T || !topo) return;
  var b = D.createElement('button'); b.type = 'button'; b.className = 'site-q'; b.textContent = '?'; b.title = 'Explicar esta página'; b.setAttribute('aria-label', 'Explicar esta página'); b.setAttribute('data-tour', JSON.stringify(T));
  topo.insertBefore(b, D.getElementById('mobile-menu-btn') || topo.querySelector('.s-entrar'));
  if (casa) addEventListener('hashchange', function () { setTimeout(function () { var n = dado(); if (window.opkeyTourTroca && n.p !== T.p) { T = n; window.opkeyTourTroca(n); } }, 80); });
})();

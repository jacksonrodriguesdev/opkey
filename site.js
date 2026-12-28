/* ===== DADOS DO SITE: edite aqui. Campo vazio não aparece no site. ===== */
const DADOS = {
  whatsapp: '5553999428130',
  email: '', cnpj: '', endereco: '',
  instagram: '', youtube: '', linkedin: '', // links completos (https://...)
};

{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const wa = t => `https://wa.me/${DADOS.whatsapp}?text=${encodeURIComponent(t)}`;
const ler = (k, d) => { try { return JSON.parse(localStorage.getItem('notamax-' + k)) ?? d } catch { return d } };
const gravar = (k, v) => { try { localStorage.setItem('notamax-' + k, JSON.stringify(v)) } catch {} };
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
async function copiar(txt, el, ok) {
  try { await navigator.clipboard.writeText(txt); el.textContent = ok }
  catch { el.textContent = 'O navegador bloqueou a cópia. Selecione o texto e copie manualmente.' }
}

/* ---------- Links do WhatsApp e dados do rodapé ---------- */
document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener' });
document.querySelectorAll('[data-dado]').forEach(el => {
  const v = DADOS[el.dataset.dado];
  if (!v) return el.remove();
  if (el.tagName === 'A') { el.href = v; el.target = '_blank'; el.rel = 'noopener' }
  else el.querySelector('[data-valor]').textContent = v;
});

/* ---------- Páginas e menu ---------- */
const views = [...document.querySelectorAll('.view')], menu = $('mobile-menu'), mbtn = $('mobile-menu-btn');
const fecharMenu = () => { menu.hidden = true; mbtn.setAttribute('aria-expanded', 'false') };
mbtn.onclick = () => { menu.hidden = !menu.hidden; mbtn.setAttribute('aria-expanded', String(!menu.hidden)) };
menu.onclick = e => { if (e.target.closest('a')) fecharMenu() };
function rota() {
  const h = location.hash.slice(1), v = views.find(x => x.id === h);
  views.forEach(x => x.hidden = v ? x !== v : x.id !== 'home');
  document.body.classList.toggle('ferramenta', h === 'simulado' || h === 'redacao');
  const alvo = !v && h && h !== 'inicio' && $(h);
  if (alvo) requestAnimationFrame(() => alvo.scrollIntoView({ behavior: 'instant' }));
  else scrollTo({ top: 0, behavior: 'instant' });
  marcar(v ? h : (h || 'inicio'));
}
const nav = [...document.querySelectorAll('#nav a')];
function marcar(id) {
  nav.forEach(a => { const on = a.hash === '#' + id; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current') });
}
addEventListener('hashchange', rota);
const espiao = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !$('home').hidden) marcar(e.target.id) }), { rootMargin: '-40% 0px -55% 0px' });
nav.forEach(a => { const s = $(a.hash.slice(1)); if (s) espiao.observe(s) });

/* ---------- Carrosséis ---------- */
for (const n of ['google']) {
  const t = $(n + '-track');
  $(n + '-prev').onclick = () => t.scrollBy({ left: -310, behavior: 'smooth' });
  $(n + '-next').onclick = () => t.scrollBy({ left: 310, behavior: 'smooth' });
}

/* ---------- Matérias e planos ---------- */
const ic = (n, c = '') => `<i class="material-symbols-outlined ${c}" aria-hidden="true">${n}</i>`;
$('cats').innerHTML = [
  ['edit_note', 'c-rox', 'Redação', 'Correção em áudio', 'aulas de Redação para o ENEM'], ['history_edu', 'c-ver', 'História', 'Brasil e Geral', 'aulas de História'],
  ['public', 'c-ros', 'Geografia', 'E geopolítica', 'aulas de Geografia'], ['hotel', 'c-lar', 'Hotelaria', 'E turismo', 'aulas de Hotelaria e Turismo'],
  ['quiz', 'c-azu', 'Simulados', 'Com gabarito', '#simulado'], ['school', 'c-amb', 'TCC', 'Do tema à banca', '#tcc']]
  .map(([i, c, t, d, l]) => `<a ${l[0] === '#' ? `href="${l}"` : `target="_blank" rel="noopener" href="${esc(wa('Olá! Quero saber sobre ' + l + '.'))}"`}>${ic(i, c)}<b>${t}</b>${d}</a>`).join('');
const PLANOS = [ // nome, preço, preço anterior, detalhe, itens, botão, ícone, foto, cor da capa, selo
  ['Mentoria Completa ENEM', 'R$ 239,00/mês', 'R$ 398,00', '', ['Redação semanal com áudio', '4 encontros ao vivo por mês', 'Simulação ENEM', 'Dúvidas no WhatsApp'], 'Garantir 40% OFF', 'workspace_premium', 1, '20,16,74', '40% OFF'],
  ['Mentoria Redação 4x', 'R$ 119,90/mês', 'R$ 199,90', '', ['4 correções por mês', 'Devolutiva em áudio', 'Banco de temas'], 'Garantir 40% OFF', 'edit_note', 5, '6,78,59', '40% OFF'],
  ['Trilha Humanas + ENEM', 'R$ 169,00/mês', '', 'História, Geografia e Atualidades', ['4 aulas ao vivo', 'Simulação mensal com revisão'], 'Entrar na trilha', 'public', 3, '109,40,217', 'Com simulação'],
  ['Combo Simulado ENEM', 'R$ 79,00', '', 'Pacote mensal', ['2 simulações de Humanas e Redação', 'Gabarito comentado em vídeo'], 'Começar simulados', 'timer', 2, '180,83,9', 'Com simulação'],
  ['Correção Avulsa Express', 'R$ 29,90', '', 'Por redação enviada', ['Correção linha a linha em até 48h', 'Áudio explicativo'], 'Enviar redação', 'rate_review', 1, '12,53,110', 'Para testar'],
  ['Guia Nota 900+ e Checklist', 'R$ 15,99', '', 'Pagamento único', ['Checklist das 5 competências', 'Modelos de repertório'], 'Quero o guia', 'menu_book', 2, '20,16,74', 'Acesso imediato'],
  ['Resenha e Fichamento', 'R$ 47,50', '', 'Orientação pontual', ['Estrutura de resenha crítica', 'Citações na norma ABNT'], 'Solicitar', 'article', 4, '6,78,59', 'Faculdade e escola'],
  ['Intensivo Faculdade e TCC', 'R$ 320,00', '', 'Pacote completo', ['Revisão de TCC ou artigo e ABNT', 'Treino de banca', 'Apoio em Hotelaria e Humanas'], 'Destravar meu TCC', 'school', 4, '109,40,217', 'Vagas limitadas'],
  ['Acompanhamento Completo', 'Sob consulta', '', 'Atendimento VIP, um a um', ['ENEM, TCC, mestrado ou faculdade', 'Agenda dedicada', 'Simulados ilimitados', 'Suporte prioritário'], 'Consultar valor', 'diamond', 3, '180,83,9', 'VIP']];
const cartaoPlano = p => `<article class="plano"><div class="capa" style="background-image:linear-gradient(100deg,rgba(${p[8]},.94),rgba(${p[8]},.38)),url(images/image_${p[7]}.jpg)"><i class="material-symbols-outlined" style="color:rgb(${p[8]})" aria-hidden="true">${p[6]}</i><span>${p[9]}</span></div>
  <div><h3>${p[0]}</h3><ul class="flex flex-col gap-1.5">${p[4].map(x => `<li><span class="material-symbols-outlined" aria-hidden="true">check</span>${x}</li>`).join('')}</ul>
  <p class="preco">${p[3] ? `<small>${p[3]}</small>` : ''}${p[2] ? `<small>De <del>${p[2].replace('R$ ', 'R$\u00a0')}</del></small>` : ''}<b>${p[1].replace('R$ ', 'R$\u00a0')}</b></p>
  <a class="btn" target="_blank" rel="noopener" href="${esc(wa(`Olá, Opkey! Quero o plano ${p[0]} (${p[1]}).`))}">${p[5]}</a></div></article>`;
$('planos-top').innerHTML = PLANOS.slice(0, 5).map(cartaoPlano).join('');
$('planos-mais').innerHTML = PLANOS.slice(5).map(cartaoPlano).join('');
const verPlanos = abre => { $('planos-mais').hidden = !abre; $('ver-planos').setAttribute('aria-expanded', String(abre)); $('ver-planos').firstElementChild.textContent = abre ? 'Mostrar menos' : 'Ver todos os planos' };
$('ver-planos').onclick = () => verPlanos($('planos-mais').hidden);

$('salas').innerHTML = [ // cartões de chamada, conforme os planos
  ['record_voice_over', 'c-rox', 'Diagnóstico inicial', 'Conversa gratuita para entender seu objetivo.', 'Gratuito', 'Agendar', 'o diagnóstico gratuito'],
  ['groups', 'c-azu', 'Encontros de mentoria', '4 encontros ao vivo por mês na Mentoria Completa.', 'R$ 239,00/mês', 'Participar', 'os encontros da Mentoria Completa ENEM'],
  ['public', 'c-ver', 'Humanas ao vivo', '4 aulas de História, Geografia e Atualidades.', 'R$ 169,00/mês', 'Participar', 'as aulas ao vivo da Trilha Humanas'],
  ['co_present', 'c-lar', 'Treino de banca', 'Ensaio da defesa do TCC, no plano Intensivo.', 'R$ 320,00', 'Treinar', 'o treino de banca do TCC']]
  .map(([i, c, t, d, p, b, m]) => `<article class="chamada"><div class="flex items-center justify-between">${ic(i, c)}<span class="meet">${ic('videocam')}Google Meet</span></div><h3>${t}</h3><p>${d}</p><div class="flex items-center justify-between gap-2 mt-auto"><b>${p.replace('R$ ', 'R$\u00a0')}</b><a class="btn" target="_blank" rel="noopener" href="${esc(wa(`Olá, Opkey! Quero saber sobre ${m}.`))}">${b}</a></div></article>`).join('');
$('recursos').innerHTML = [
  ['videocam', 'c-azu', 'Aulas ao vivo', 'Videochamada pelo Google Meet, com tela compartilhada.', '#ao-vivo'], ['timer', 'c-ros', 'Simulado cronometrado', 'Tempo de prova, resultado por matéria e gabarito comentado.', '#simulado'],
  ['edit_note', 'c-rox', 'Editor de redação', 'Temas, cronômetro, contagem de linhas e rascunho salvo.', '#redacao'], ['graphic_eq', 'c-ver', 'Devolutiva em áudio', 'Você ouve a explicação de cada ponto da correção.', '#planos-enem'],
  ['format_quote', 'c-lar', 'Gerador ABNT', 'Referência de livro, artigo e site montada na hora.', '#tcc'], ['chat', 'c-amb', 'Atendimento no WhatsApp', 'Contratação, envio de textos e dúvidas em uma conversa.', '#contato']]
  .map(([i, c, t, d, l]) => `<a href="${l}">${ic(i, c)}<span><b>${t}</b>${d}</span></a>`).join('');

/* ---------- Busca e menu suspenso ---------- */
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const INDICE = [...PLANOS.map(p => ['Plano: ' + p[0], '#planos-enem', p[4].join(' ')]), ['Aulas de Redação, História e Geografia', '#aulas-slider', 'humanas geopolitica atualidades materias'], ['Hotelaria e Turismo', '#aulas-slider', 'faculdade'],
  ['Simulado de Humanas', '#simulado', 'prova questoes enem filosofia sociologia gratis'], ['Treino de redação', '#redacao', 'tema cronometro competencias'], ['Gerador de referência ABNT', '#tcc', 'citacao nbr 6023 livro artigo'], ['Mentoria de TCC', '#tcc', 'monografia banca'],
  ['Trabalhos acadêmicos', '#trabalhos', 'artigo resenha relatorio estagio slides projeto pesquisa abnt formatacao'], ['Aulas ao vivo no Google Meet', '#ao-vivo', 'videochamada encontro mentoria online sala'], ['Dúvidas frequentes', '#duvidas', 'pagamento prazo preco'], ['Contato e WhatsApp', '#contato', 'telefone horario diagnostico']];
const bl = $('busca-lista'), bi = $('busca');
const fechaBusca = () => { bl.hidden = true; bi.setAttribute('aria-expanded', 'false') };
bi.oninput = () => {
  const t = semAcento(bi.value.trim()).split(/\s+/).filter(Boolean); if (!t.length) return fechaBusca();
  const r = INDICE.filter(x => t.every(w => semAcento(x[0] + ' ' + x[2]).includes(w))).slice(0, 6);
  bl.innerHTML = r.length ? r.map(x => `<a href="${x[1]}">${x[0]}</a>`).join('') : '<p>Nada encontrado. Tente “redação” ou “TCC”.</p>';
  bl.hidden = false; bi.setAttribute('aria-expanded', 'true');
};
bi.onkeydown = e => { if (e.key === 'Enter') bl.querySelector('a')?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); bl.querySelector('a')?.focus() } };
bl.onclick = e => { const a = e.target.closest('a'); if (!a) return; if (a.textContent.startsWith('Plano')) verPlanos(true); if (a.hash === location.hash) rota(); bi.value = ''; fechaBusca() };
const drop = document.querySelector('.drop');
document.addEventListener('click', e => { if (!e.target.closest('.busca')) fechaBusca(); if (!e.target.closest('.drop summary')) drop.open = false });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { fechaBusca(); drop.open = false } });

/* ---------- Teste rápido da capa ---------- */
const rapidas = [
  { q: 'Na redação do ENEM, o que garante a nota máxima (200 pontos) na Competência 5 (Proposta de Intervenção)?', c: 1,
    o: ['Citar dois filósofos famosos no último parágrafo.', 'Apresentar 5 elementos: agente, ação, meio/modo, finalidade e detalhamento.', 'Escrever uma conclusão curta com apenas o problema repetido.'],
    e: 'São os 5 elementos que o corretor procura na proposta.' },
  { q: 'Em Ciências Humanas, qual a melhor estratégia para não ficar preso entre duas alternativas?', c: 0,
    o: ['Ler o comando da questão antes do texto-base e eliminar extrapolações.', 'Marcar sempre a alternativa mais longa.', 'Ignorar o texto-base e responder apenas de memória.'],
    e: 'O comando diz o que procurar; o que o texto não sustenta sai.' },
  { q: 'Qual conectivo introduz uma ideia de oposição?', c: 2,
    o: ['Portanto', 'Além disso', 'Entretanto'],
    e: '“Entretanto” opõe, “portanto” conclui e “além disso” soma.' },
  { q: 'O que faz a redação do ENEM ser anulada?', c: 0,
    o: ['Fugir totalmente do tema.', 'Usar a primeira pessoa do plural.', 'Escrever só quatro parágrafos.'],
    e: 'Fuga total ao tema zera. Quatro parágrafos é, aliás, a estrutura mais comum.' }];
let qi = 0;
function quiz() {
  const it = rapidas[qi], fb = $('quiz-feedback');
  $('quiz-question').textContent = it.q; $('quiz-progress').textContent = `${qi + 1}/${rapidas.length}`; fb.hidden = true;
  $('quiz-options').innerHTML = it.o.map((t, i) => `<button type="button" class="opt" data-i="${i}">${'ABC'[i]}) ${esc(t)}</button>`).join('');
  $('quiz-options').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const ok = +b.dataset.i === it.c;
    [...$('quiz-options').children].forEach((x, i) => { x.classList.toggle('certa', ok && i === it.c); x.classList.toggle('errada', !ok && x === b) });
    fb.hidden = false; fb.className = 'p-3 rounded-xl text-body-sm font-bold ' + (ok ? 'bg-ok-soft text-ok-dark' : 'bg-brand-soft text-brand-dark');
    fb.textContent = ok ? 'Correto! ' + it.e : 'Quase! Tente outra alternativa.';
  };
}
$('quiz-next-btn').onclick = () => { qi = (qi + 1) % rapidas.length; quiz() };
quiz();

/* ---------- Textos da página inicial ---------- */
const cartao = (t, d, n) => `<li class="bg-panel border border-line rounded-2xl p-5 flex flex-col gap-2"><span class="font-mono text-mono-lg text-brand">${n}</span><h3 class="font-headline text-title-md">${t}</h3><p class="text-body-sm text-muted">${d}</p></li>`;
$('passos').innerHTML = [
  ['Diagnóstico gratuito', 'Você conta seu objetivo no WhatsApp e mostra onde está travando.'],
  ['Plano certo', 'Indicamos o plano que resolve o seu caso, sem empurrar o mais caro.'],
  ['Treino com correção', 'Aulas, simulados e redações comentadas em áudio, linha a linha.'],
  ['Ajuste semanal', 'A cada devolutiva você sabe o próximo ponto a melhorar.']].map((x, i) => cartao(x[0], x[1], i + 1)).join('');
$('faq').innerHTML = [
  ['As aulas são online?', 'Sim. As aulas ao vivo acontecem pelo Google Meet. O atendimento é online, para todo o Brasil, de segunda a sábado, das 08h às 20h.'],
  ['Em quanto tempo recebo a redação corrigida?', 'Em até 48 horas, com correção linha a linha e áudio explicativo.'],
  ['Vocês fazem o TCC por mim?', 'Não. Orientamos, estruturamos e revisamos cada etapa, mas quem escreve é você. Assim você chega à banca dominando o trabalho.'],
  ['Como contrato e pago?', 'Escolha o plano e toque no botão. A conversa abre no WhatsApp com o plano já escrito, e combinamos com você o pagamento e o início.'],
  ['O simulado do site é grátis?', 'Sim. As 12 questões de Humanas e o treino de redação são livres. As simulações completas fazem parte dos planos com “Simulação ENEM inclusa”.'],
  ['Posso mandar só uma redação para testar?', 'Pode. A Correção Avulsa Express custa R$ 29,90 por redação.']]
  .map(([q, a]) => `<details class="bg-panel border border-line rounded-2xl"><summary class="px-5 py-4 font-headline text-title-md cursor-pointer">${q}</summary><p class="px-5 pb-5 text-body-md text-muted">${a}</p></details>`).join('');

/* ---------- Contato ---------- */
const cIds = ['c-nome', 'c-nivel', 'c-objetivo', 'c-msg'], cSalvo = ler('contato', {});
cIds.forEach(i => { if (cSalvo[i]) $(i).value = cSalvo[i] });
function contato() {
  const [n, nv, ob, m] = cIds.map(i => $(i).value.trim());
  gravar('contato', Object.fromEntries(cIds.map(i => [i, $(i).value])));
  $('c-enviar').href = wa(`Olá, Opkey! Meu nome é ${n}.\nEstou em: ${nv}\nPreciso de ajuda com: ${ob}${m ? '\nMinha dificuldade: ' + m : ''}\nQuero meu diagnóstico gratuito.`);
  if (n) $('c-erro').hidden = true;
}
$('form-contato').addEventListener('input', contato);
$('form-contato').onsubmit = e => { e.preventDefault(); $('c-enviar').click() };
$('c-enviar').onclick = e => { if (!$('c-nome').value.trim()) { e.preventDefault(); $('c-erro').hidden = false; $('c-nome').focus() } };
contato();

/* ---------- Simulado ---------- */
const Q = [
  { a: 'História', q: 'Na economia açucareira do Brasil colonial, a produção se organizava em grandes propriedades, com um único produto voltado ao mercado externo e trabalho escravizado. Esse modelo é conhecido como', o: ['corporação de ofício.', 'plantation.', 'colonato.', 'economia de subsistência.', 'cooperativismo agrário.'], c: 1, e: 'Latifúndio, monocultura, exportação e trabalho escravizado são os quatro traços da plantation.' },
  { a: 'História', q: 'A Lei Áurea, de 1888, extinguiu legalmente a escravidão no Brasil. Uma crítica recorrente da historiografia ao processo é que a lei', o: ['indenizou os libertos com terras públicas.', 'foi aprovada sem nenhuma participação de abolicionistas.', 'não veio acompanhada de políticas de inclusão para a população liberta.', 'manteve o tráfico atlântico até a República.', 'valeu apenas para a região Norte.'], c: 2, e: 'Não houve reforma agrária, educação ou indenização aos libertos. O tráfico já havia sido proibido em 1850.' },
  { a: 'História', q: 'Durante a Era Vargas, a Consolidação das Leis do Trabalho (1943) reuniu direitos trabalhistas e, ao mesmo tempo, os sindicatos ficaram sob controle do Ministério do Trabalho. Essa combinação revela uma política de', o: ['concessão de direitos associada ao controle do movimento operário.', 'livre negociação sem interferência estatal.', 'extinção completa dos sindicatos.', 'autonomia sindical de inspiração anarquista.', 'privatização da Justiça do Trabalho.'], c: 0, e: 'É a lógica do trabalhismo: o Estado concede direitos e tutela a organização dos trabalhadores.' },
  { a: 'História', q: 'Na primeira fase da Revolução Industrial inglesa, a concentração de trabalhadores em fábricas alterou a relação com o tempo, porque a jornada passou a ser regulada', o: ['pelas estações do ano.', 'pelo calendário religioso.', 'pela vontade de cada artesão.', 'pelo relógio e pelo ritmo das máquinas.', 'pelas corporações medievais.'], c: 3, e: 'O tempo da tarefa e da natureza deu lugar à disciplina do relógio e da máquina.' },
  { a: 'Geografia', q: 'Em grandes cidades, superfícies de concreto e asfalto, pouca vegetação e emissão de calor por veículos elevam a temperatura do centro em relação às áreas vizinhas. O fenômeno descrito é', o: ['a inversão térmica.', 'a chuva ácida.', 'o efeito de continentalidade.', 'a desertificação.', 'a ilha de calor.'], c: 4, e: 'A ilha de calor compara centro e entorno. Inversão térmica é outra coisa: ar frio preso perto do solo.' },
  { a: 'Geografia', q: 'A expansão da soja no Cerrado, desde a década de 1970, foi viabilizada sobretudo', o: ['pela fertilidade natural elevada dos solos.', 'pela correção da acidez do solo, por sementes adaptadas e por mecanização.', 'pela predominância da agricultura familiar de subsistência.', 'pela ausência de incentivo do Estado.', 'pela transferência dos portos para o interior.'], c: 1, e: 'Os solos do Cerrado são ácidos e pobres; calagem, pesquisa agrícola e crédito mudaram o quadro.' },
  { a: 'Geografia', q: 'Quando a valorização de um bairro popular atrai investimentos e moradores de renda mais alta, encarecendo aluguéis e deslocando a população antiga, ocorre', o: ['conurbação.', 'êxodo rural.', 'gentrificação.', 'metropolização.', 'desconcentração industrial.'], c: 2, e: 'A marca da gentrificação é a substituição dos moradores pelo aumento do custo de viver ali.' },
  { a: 'Geografia', q: 'A redução da taxa de fecundidade e o aumento da expectativa de vida no Brasil indicam, para as próximas décadas, a tendência de', o: ['envelhecimento da população e pressão sobre a previdência.', 'aumento da proporção de crianças.', 'retorno às altas taxas de natalidade do século XIX.', 'fim das migrações internas.', 'alargamento da base da pirâmide etária.'], c: 0, e: 'Menos nascimentos e vida mais longa estreitam a base e alargam o topo da pirâmide.' },
  { a: 'Filosofia', q: 'Para Kant, uma ação tem valor moral quando é realizada', o: ['por interesse na recompensa.', 'por medo da punição.', 'conforme o costume local.', 'por dever, segundo uma máxima que possa ser universalizada.', 'para maximizar o prazer individual.'], c: 3, e: 'É o imperativo categórico: agir por dever, com uma regra que possa valer para todos.' },
  { a: 'Filosofia', q: 'Ao comparar pessoas presas em uma caverna, que tomam sombras por realidade, Platão pretende discutir', o: ['a superioridade da força física.', 'a origem geológica das cavernas.', 'a defesa do conhecimento apenas pelos sentidos.', 'a inutilidade da educação.', 'a passagem da opinião ao conhecimento verdadeiro.'], c: 4, e: 'Sair da caverna representa ir da aparência sensível ao conhecimento inteligível.' },
  { a: 'Sociologia', q: 'Para Durkheim, os fatos sociais se caracterizam por serem', o: ['individuais, passageiros e voluntários.', 'exteriores ao indivíduo, coercitivos e gerais.', 'biológicos, hereditários e imutáveis.', 'resultado apenas da luta de classes.', 'impossíveis de estudar cientificamente.'], c: 1, e: 'Exterioridade, coercitividade e generalidade são as três características clássicas.' },
  { a: 'Sociologia', q: 'O trabalho mediado por aplicativos costuma ser apresentado como autonomia, embora preços, avaliações e bloqueios sejam definidos pela plataforma. A crítica sociológica a esse discurso destaca', o: ['a ampliação automática da proteção trabalhista.', 'o fim da relação entre tecnologia e trabalho.', 'a contradição entre a autonomia anunciada e o controle exercido pela plataforma.', 'o retorno do trabalho artesanal.', 'a eliminação dos riscos para o trabalhador.'], c: 2, e: 'O comando contrapõe “autonomia” e regras definidas pela plataforma: a resposta é a contradição.' }];
const LIMITE = 36 * 60; // 3 minutos por questão
let sim = ler('simulado', null), relogio;
const app = $('sim-app');
const salvarSim = () => gravar('simulado', sim);
const resta = () => Math.max(0, LIMITE - Math.floor((Date.now() - sim.ini) / 1000));
function simulado() {
  clearInterval(relogio);
  if (!sim) {
    app.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-center"><div class="flex flex-col gap-4"><p class="text-body-lg text-muted">12 questões inéditas no estilo ENEM, com 5 alternativas, cronômetro e gabarito comentado.</p>
    <ul class="flex flex-col gap-2 text-body-md"><li>36 minutos no total, 3 por questão</li><li>4 de História, 4 de Geografia, 2 de Filosofia e 2 de Sociologia</li><li>Dá para pular e voltar antes de entregar</li></ul>
    <button id="s-ini" type="button" class="btn-o self-start">Começar agora</button></div><img src="images/image_5.jpg" alt="Estudante sorrindo enquanto resolve uma prova" class="w-full aspect-video object-cover rounded-2xl border-2 border-line"></div>`;
    $('s-ini').onclick = () => { sim = { ini: Date.now(), r: Array(Q.length).fill(null), i: 0, fim: 0 }; salvarSim(); simulado() };
  } else if (sim.fim) resultado(); else questao();
}
function questao(foco) {
  clearInterval(relogio);
  const it = Q[sim.i], feitas = sim.r.filter(x => x !== null).length;
  app.innerHTML = `<div class="bg-card-white text-card-ink rounded-2xl p-5 md:p-7 border-2 border-line flex flex-col gap-5">
    <div class="flex items-center justify-between gap-3"><span class="px-3 py-1 rounded-full bg-brand-soft text-brand-dark text-label-sm">${it.a}</span><span id="s-rel" class="font-mono text-mono-lg" role="timer">${mmss(resta())}</span></div>
    <h2 id="s-q" tabindex="-1" class="font-headline text-title-lg outline-none">Questão ${sim.i + 1} de ${Q.length}</h2><p class="text-body-lg">${it.q}</p>
    <div id="s-o" class="flex flex-col gap-2.5">${it.o.map((t, i) => `<button type="button" class="opt ${sim.r[sim.i] === i ? 'sel' : ''}" aria-pressed="${sim.r[sim.i] === i}" data-i="${i}">${'ABCDE'[i]}) ${t}</button>`).join('')}</div>
    <div class="flex flex-wrap justify-between gap-3 pt-4 border-t border-card-border"><button id="s-ant" type="button" class="btn-l" ${sim.i ? '' : 'disabled'}>Anterior</button>
    ${sim.i < Q.length - 1 ? '<button id="s-prox" type="button" class="btn-o">Próxima</button>' : ''}</div></div>
    <div class="mt-5 flex flex-wrap items-center gap-2" aria-label="Ir para a questão">${Q.map((_, i) => `<button type="button" class="num ${sim.r[i] !== null ? 'feita' : ''} ${i === sim.i ? 'atual' : ''}" data-n="${i}" aria-label="Questão ${i + 1}${sim.r[i] !== null ? ', respondida' : ''}">${i + 1}</button>`).join('')}</div>
    <div class="mt-5 flex flex-wrap items-center gap-4"><button id="s-fim" type="button" class="btn-g">Entregar simulado</button><p id="s-av" role="status" class="text-body-sm text-muted">${feitas} de ${Q.length} respondidas</p></div>`;
  const ir = n => { sim.i = n; salvarSim(); questao(true) };
  $('s-o').onclick = e => { const b = e.target.closest('button'); if (b) { sim.r[sim.i] = +b.dataset.i; salvarSim(); questao(); app.querySelector(`#s-o [data-i="${b.dataset.i}"]`).focus() } };
  $('s-ant').onclick = () => ir(sim.i - 1); if ($('s-prox')) $('s-prox').onclick = () => ir(sim.i + 1);
  app.querySelectorAll('[data-n]').forEach(b => b.onclick = () => ir(+b.dataset.n));
  let conf = false;
  $('s-fim').onclick = () => { if (feitas < Q.length && !conf) { conf = true; $('s-av').textContent = `Faltam ${Q.length - feitas} em branco. Toque de novo para entregar assim mesmo.`; return } entregar() };
  if (foco) $('s-q').focus();
  relogio = setInterval(() => { const s = resta(); $('s-rel').textContent = mmss(s); if (!s) entregar() }, 1000);
  if (!resta()) entregar();
}
function entregar() { sim.fim = Math.min(Date.now(), sim.ini + LIMITE * 1000); salvarSim(); simulado(); if (!$('simulado').hidden) scrollTo({ top: 0, behavior: 'instant' }) }
function resultado() {
  const ac = Q.filter((x, i) => sim.r[i] === x.c).length, t = Math.round((sim.fim - sim.ini) / 1000);
  const areas = [...new Set(Q.map(x => x.a))].map(a => { const ix = Q.map((x, i) => i).filter(i => Q[i].a === a); return [a, ix.filter(i => sim.r[i] === Q[i].c).length, ix.length] });
  const txt = `Olá, Opkey! Fiz o simulado do site e acertei ${ac} de ${Q.length} em ${mmss(t)}.\n${areas.map(x => `${x[0]}: ${x[1]}/${x[2]}`).join('\n')}\nQuero saber como melhorar.`;
  app.innerHTML = `<div class="bg-card-white text-card-ink rounded-2xl p-5 md:p-7 border-2 border-line flex flex-col gap-5">
    <div><p class="font-mono text-display-lg text-brand">${ac}/${Q.length}</p><p class="text-body-md text-card-muted">acertos em ${mmss(t)}. O ENEM usa a TRI, então acertos não viram nota direta.</p></div>
    <div class="flex flex-col gap-3">${areas.map(([a, n, m]) => `<div><div class="flex justify-between text-label-md"><span>${a}</span><span>${n} de ${m}</span></div><div class="h-3 rounded-full bg-slate-200 mt-1"><div class="h-3 rounded-full bg-brand" style="width:${n / m * 100}%"></div></div></div>`).join('')}</div>
    <div class="flex flex-wrap gap-3"><a class="btn-g" target="_blank" rel="noopener" href="${esc(wa(txt))}">Enviar resultado para a Opkey</a><button id="s-novo" type="button" class="btn-l">Refazer</button></div></div>
    <h2 class="font-headline text-headline-lg-mobile mt-8 mb-4">Gabarito comentado</h2><div class="flex flex-col gap-3">${Q.map((x, i) => { const r = sim.r[i], ok = r === x.c; return `<details class="bg-panel border border-line rounded-2xl"><summary class="px-5 py-4 cursor-pointer text-label-lg">Questão ${i + 1}, ${x.a}: <span class="${ok ? 'text-brand' : 'text-brand'}">${ok ? 'acertou' : r === null ? 'em branco' : 'errou'}</span></summary><div class="px-5 pb-5 flex flex-col gap-2 text-body-md text-muted"><p>${x.q}</p>${r !== null && !ok ? `<p>Sua resposta: ${'ABCDE'[r]}) ${x.o[r]}</p>` : ''}<p class="text-brand font-bold">Certa: ${'ABCDE'[x.c]}) ${x.o[x.c]}</p><p>${x.e}</p></div></details>` }).join('')}</div>`;
  $('s-novo').onclick = () => { sim = null; salvarSim(); simulado() };
}
simulado();

/* ---------- Redação ---------- */
const temas = ['Desafios para combater a desinformação nas redes sociais no Brasil', 'Caminhos para ampliar o acesso à leitura entre jovens brasileiros', 'O turismo sustentável como ferramenta de desenvolvimento regional no Brasil', 'Impactos do uso excessivo de telas na aprendizagem', 'Desafios da mobilidade urbana nas cidades brasileiras', 'A preservação do patrimônio histórico e a identidade nacional'];
const comps = [['Norma-padrão', 'Reli procurando erros de grafia, vírgula e concordância.'], ['Tema e repertório', 'Respondi ao tema inteiro e usei repertório ligado ao argumento.'], ['Projeto de texto', 'Minha tese aparece na introdução e guia os dois desenvolvimentos.'], ['Coesão', 'Usei conectivos variados dentro e entre os parágrafos.'], ['Proposta de intervenção', 'Tem agente, ação, meio, finalidade e detalhamento.']];
const red = Object.assign({ tema: 0, texto: '', ok: [], s: 3600 }, ler('redacao', {}));
$('r-tema').innerHTML = temas.map((t, i) => `<option value="${i}">${t}</option>`).join('');
$('r-tema').value = red.tema; $('r-texto').value = red.texto;
$('r-check').innerHTML = comps.map((c, i) => `<label class="flex gap-3 items-start cursor-pointer"><input id="r-c${i}" type="checkbox" class="mt-1 w-5 h-5 rounded text-brand" ${red.ok.includes(i) ? 'checked' : ''}><span><b class="block text-label-md">${i + 1}. ${c[0]}</b><span class="text-body-sm text-muted">${c[1]}</span></span></label>`).join('');
function redacao() {
  red.tema = +$('r-tema').value; red.texto = $('r-texto').value; red.ok = comps.map((_, i) => i).filter(i => $('r-c' + i).checked);
  const p = (red.texto.match(/\S+/g) || []).length, l = Math.ceil(red.texto.length / 65);
  $('r-cont').textContent = `${p} palavras, cerca de ${l} ${l === 1 ? 'linha' : 'linhas'} de 30`;
  $('r-check-n').textContent = `${red.ok.length} de 5 conferidas`;
  $('r-envia').href = wa(`Olá, Opkey! Escrevi uma redação e quero a Correção Avulsa (R$ 29,90).\nTema: ${temas[red.tema]}\nVou colar o texto aqui em seguida.`);
  gravar('redacao', red);
}
$('redacao').addEventListener('input', redacao);
$('r-copia').onclick = () => red.texto.trim() ? copiar(`Tema: ${temas[red.tema]}\n\n${red.texto}`, $('r-aviso'), 'Redação copiada. Agora abra o WhatsApp e cole na conversa.') : ($('r-aviso').textContent = 'Escreva sua redação antes de copiar.');
let rt = null, fimR = 0;
const mostraT = () => $('r-tempo').textContent = mmss(red.s);
const pausa = t => { clearInterval(rt); rt = null; $('r-play').textContent = t; gravar('redacao', red) };
$('r-play').onclick = () => {
  if (rt) return pausa('Continuar');
  if (!red.s) red.s = 3600;
  fimR = Date.now() + red.s * 1000; $('r-play').textContent = 'Pausar';
  rt = setInterval(() => { red.s = Math.max(0, Math.round((fimR - Date.now()) / 1000)); mostraT(); if (!red.s) { pausa('Recomeçar'); $('r-aviso').textContent = 'Tempo encerrado. Revise e envie para correção.' } }, 500);
};
$('r-zera').onclick = () => { red.s = 3600; pausa('Iniciar tempo'); mostraT() };
mostraT(); redacao();

/* ---------- TCC e ABNT ---------- */
$('tcc-etapas').innerHTML = [
  ['Tema e problema', 'Recorte viável, pergunta de pesquisa e objetivos.'], ['Projeto de pesquisa', 'Justificativa, metodologia e cronograma realista.'], ['Referencial teórico', 'Seleção de fontes, fichamento e citações corretas.'],
  ['Escrita orientada', 'Devolutiva por capítulo, com comentários no texto.'], ['Revisão e ABNT', 'Coerência, norma-padrão, sumário e referências.'], ['Treino de banca', 'Slides, fala de 10 minutos e perguntas prováveis.']].map((x, i) => cartao(x[0], x[1], i + 1)).join('');
const campos = {
  livro: [['sob', 'Sobrenome do autor', 'Freire'], ['nome', 'Nome', 'Paulo'], ['tit', 'Título', 'Pedagogia da autonomia'], ['sub', 'Subtítulo', 'saberes necessários à prática educativa'], ['ed', 'Edição (número)', ''], ['cid', 'Cidade', 'São Paulo'], ['edt', 'Editora', 'Paz e Terra'], ['ano', 'Ano', '1996']],
  artigo: [['sob', 'Sobrenome do autor', ''], ['nome', 'Nome', ''], ['tit', 'Título do artigo', ''], ['rev', 'Nome da revista', ''], ['cid', 'Cidade', ''], ['vol', 'Volume', ''], ['num', 'Número', ''], ['pag', 'Páginas (ex.: 10-25)', ''], ['ano', 'Ano', '']],
  site: [['sob', 'Sobrenome do autor', ''], ['nome', 'Nome', ''], ['tit', 'Título da página', ''], ['ano', 'Ano', ''], ['url', 'Endereço (link)', '']] };
const val = {}; for (const t in campos) val[t] = Object.fromEntries(campos[t].map(c => [c[0], c[2]]));
Object.entries(ler('abnt', {})).forEach(([t, v]) => val[t] && Object.assign(val[t], v));
function camposAbnt() {
  const t = $('a-tipo').value;
  $('a-campos').innerHTML = campos[t].map(([k, r]) => `<label class="fld">${r}<input id="a-${k}" data-k="${k}" value="${esc(val[t][k])}"></label>`).join('');
  abnt();
}
function abnt() {
  const t = $('a-tipo').value, v = {}; for (const k in val[t]) v[k] = esc(val[t][k].trim());
  const autor = v.sob ? `${v.sob.toLocaleUpperCase('pt-BR')}${v.nome ? ', ' + v.nome : ''}. ` : '';
  const hoje = new Date(), meses = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const junta = (...p) => p.filter(Boolean).join(', ');
  let s = '';
  if (v.tit) {
    if (t === 'livro') s = `${autor}<b>${v.tit}</b>${v.sub ? ': ' + v.sub : ''}. ${v.ed && v.ed !== '1' ? v.ed + '. ed. ' : ''}${v.cid || '[<i>S. l.</i>]'}: ${v.edt || '[<i>s. n.</i>]'}, ${v.ano || '[ano]'}.`;
    if (t === 'artigo') s = `${autor}${v.tit}. <b>${v.rev || '[revista]'}</b>, ${junta(v.cid, v.vol && 'v. ' + v.vol, v.num && 'n. ' + v.num, v.pag && 'p. ' + v.pag, v.ano || '[ano]')}.`;
    if (t === 'site') s = `${autor}<b>${v.tit}</b>. ${v.ano ? v.ano + '. ' : ''}Disponível em: ${v.url || '[link]'}. Acesso em: ${hoje.getDate()} ${meses[hoje.getMonth()]} ${hoje.getFullYear()}.`;
  }
  $('a-saida').innerHTML = s || 'Preencha o título para montar a referência.';
}
$('a-tipo').onchange = camposAbnt;
$('a-campos').oninput = e => { val[$('a-tipo').value][e.target.dataset.k] = e.target.value; gravar('abnt', val); abnt() };
$('abnt').onsubmit = e => e.preventDefault();
$('a-copia').onclick = async () => { await copiar($('a-saida').textContent, $('a-copia'), 'Copiada'); setTimeout(() => $('a-copia').textContent = 'Copiar referência', 2500) };
camposAbnt();

/* ---------- Privacidade ---------- */
$('apagar').onclick = () => {
  try { Object.keys(localStorage).filter(k => k.startsWith('notamax-')).forEach(k => localStorage.removeItem(k)) } catch {}
  sim = null; simulado(); $('r-texto').value = ''; comps.forEach((_, i) => $('r-c' + i).checked = false); $('r-zera').onclick(); redacao();
  $('form-contato').reset(); contato();
  try { Object.keys(localStorage).filter(k => k.startsWith('notamax-')).forEach(k => localStorage.removeItem(k)) } catch {}
  $('apagar-ok').textContent = 'Pronto. Nada seu ficou guardado aqui.';
};
rota();
}
// renova a cópia guardada do estilo em quem visitou uma versão antiga
if (location.protocol === 'https:') fetch('site.css', { cache: 'reload' }).catch(() => {});

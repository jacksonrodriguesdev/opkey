/* Tour das páginas. Usa a biblioteca driver.js (MIT). */
(function () {
  'use strict';
  var D = document, b = D.querySelector('[data-tour]'), W = window;
  if (!b || !W.driver) return;
  var T; try { T = JSON.parse(b.getAttribute('data-tour')); } catch (e) { return; }
  var pega = function (k) { try { return localStorage.getItem(k); } catch (e) { return '1'; } }, poe = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };
  var VISTO = function () { return 'opkey-tour-' + T.q + '-' + T.p; }, NAO = 'opkey-tour-nao';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var ve = function (e) { var r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden'; };
  var titulo = function (e) { var c = e.cloneNode(true); c.querySelectorAll('svg,i,span').forEach(function (x) { x.remove(); }); return c.textContent.trim(); };
  var NOME = { '#menu': 'Menu', '.abas': 'Filtros', '.busca-topo': 'Busca', '.sino': 'Avisos', '.acoes': 'Botões da página', '.cal': 'Calendário', '.chips': 'Categorias', '.cats': 'Escolha a categoria', '.escreve': 'Escrever', '.ambientes': 'Trocar de painel', form: 'Preencha aqui' };

  function passos() {
    var L = [], ja = [];
    var junta = function (e, t, x) { if (!e || !ve(e) || ja.indexOf(e) >= 0 || !x) return; ja.push(e); L.push({ e: e, t: t, x: x }); };
    Object.keys(T.s || {}).forEach(function (k) { var v = T.s[k], q = k; if (k === '#menu' && innerWidth < 1000 && D.querySelector('.barra')) q = '.barra'; junta(D.querySelector(q), typeof v === 'string' ? NOME[k] || '' : v[0], typeof v === 'string' ? v : v[1]); });
    D.querySelectorAll('#c .bloco > .cab h2, .cartao .bloco > .cab h2').forEach(function (h) {
      var t = titulo(h), x = T.h && (T.h[t] || T.h[t.split(':')[0] + ':']); if (!x) return; var bl = h.closest('.bloco');
      junta(bl, t, x);
    });
    // Página sem partes explicadas: mostra o que existe nela.
    if (L.length < 2) [['.placar', 'Nota', 'Sua nota total e a de cada competência.'], ['.planos', 'Planos', 'Cada cartão mostra o preço e o que vem no plano.'], ['.linha-f', 'Filtro', 'Escolha uma opção para mostrar só o que interessa.'], ['.g3', 'Cartões', 'Abra um cartão para ver os detalhes.'], ['.lista', 'Lista', 'Toque em um item para abrir.'], ['table', 'Tabela', 'Uma linha para cada item. No celular, arraste para o lado.'], ['form:not(.linha-f)', 'Formulário', 'Preencha os campos e toque no botão do final.'], ['.acoes', 'Botões da página', 'O que você pode fazer a partir daqui.']].forEach(function (g) { var e = D.querySelector('#c ' + g[0]); if (e && !ja.some(function (o) { return o.contains(e) || e.contains(o); })) junta(e, g[1], g[2]); });
    // Na ordem em que aparecem na tela, sem passar de nove.
    var topo = L.filter(function (p) { return p.e.closest('.lateral,.topo,.barra,header.s-top'); }), resto = L.filter(function (p) { return topo.indexOf(p) < 0; });
    resto.sort(function (a, c) { return a.e.compareDocumentPosition(c.e) & 4 ? -1 : 1; });
    return topo.concat(resto).slice(0, 9);
  }

  // Bloco mais alto que a tela: destaca só o começo dele.
  var marcas = [];
  function alvoDe(e) {
    var r = e.getBoundingClientRect(), max = Math.round(innerHeight * 0.4); if (r.height <= innerHeight * 0.5 || getComputedStyle(e).position === 'fixed' || e.closest('.lateral')) return e;
    var m = D.createElement('div'); m.className = 'tour-alvo'; m.style.left = r.left + scrollX + 'px'; m.style.top = r.top + scrollY + 'px'; m.style.width = r.width + 'px'; m.style.height = max + 'px'; D.body.appendChild(m); marcas.push(m); return m;
  }

  var partes = [], alvo = null, roda = 0;
  function borra() {
    if (!roda) return;
    var r = alvo && alvo.isConnected ? alvo.getBoundingClientRect() : null, w = innerWidth, h = innerHeight, q, m = 8;
    if (!r) q = [[0, 0, w, h], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    else { var x = Math.max(0, r.left - m), y = Math.max(0, r.top - m), x2 = Math.min(w, r.right + m), y2 = Math.min(h, r.bottom + m); q = [[0, 0, w, y], [0, y2, w, h - y2], [0, y, x, y2 - y], [x2, y, w - x2, y2 - y]]; }
    partes.forEach(function (p, i) { p.style.left = q[i][0] + 'px'; p.style.top = q[i][1] + 'px'; p.style.width = Math.max(0, q[i][2]) + 'px'; p.style.height = Math.max(0, q[i][3]) + 'px'; });
    requestAnimationFrame(borra);
  }
  function liga() { if (roda) return; roda = 1; for (var i = 0; i < 4; i++) { var p = D.createElement('div'); p.className = 'tour-borra'; D.body.appendChild(p); partes.push(p); } borra(); }
  function desliga() { roda = 0; partes.forEach(function (p) { p.remove(); }); partes = []; alvo = null; marcas.forEach(function (m) { m.remove(); }); marcas = []; }

  function abre(sozinho) {
    if (W.opkeyTour && W.opkeyTour.isActive()) return;
    var P = passos(), h1 = D.querySelector(T.h1 || 'h1'), nome = T.t || (h1 ? titulo(h1) : D.title), calmo = matchMedia('(prefers-reduced-motion: reduce)').matches, foco = D.activeElement;
    var S = [{ popover: { title: esc(nome), description: esc(T.a) + (P.length ? '<small>São ' + P.length + (P.length === 1 ? ' parte' : ' partes') + ', bem rápidas.</small>' : '') } }]
      .concat(P.map(function (p) { return { element: alvoDe(p.e), popover: { title: esc(p.t), description: esc(p.x) } }; }));
    S.push({ popover: { title: 'Pronto!', description: 'Quer ver de novo? Toque no <b class="tour-q">?</b> no topo da página.' + (T.auto ? '<label class="tour-nao"><input type="checkbox" data-nao' + (pega(NAO) ? ' checked' : '') + '> Não abrir sozinho nas outras páginas</label>' : '') } });
    var d = W.opkeyTour = W.driver.js.driver({
      steps: S, animate: !calmo, smoothScroll: false, allowClose: true, showProgress: true, progressText: '{{current}} de {{total}}', nextBtnText: 'Passar', prevBtnText: 'Voltar', doneBtnText: 'Concluir', overlayColor: '#17122B', overlayOpacity: 0.45, stagePadding: 8, stageRadius: 16, popoverClass: 'tour', disableActiveInteraction: true, showButtons: ['next', 'previous', 'close'],
      onHighlightStarted: function (e, s) { alvo = s.element || null; liga(); },
      onPopoverRender: function (p) {
        p.closeButton.setAttribute('aria-label', 'Sair do tour');
        var s = D.createElement('button'); s.type = 'button'; s.className = 'tour-sair'; s.textContent = 'Sair'; s.addEventListener('click', function () { d.destroy(); }); p.footerButtons.insertBefore(s, p.footerButtons.firstChild);
        if (d.isFirstStep()) p.previousButton.style.display = 'none'; if (d.isLastStep()) s.style.display = 'none';
        if (d.isFirstStep() && P.length) p.nextButton.textContent = 'Começar';
        var n = p.description.querySelector('[data-nao]'); if (n) n.addEventListener('change', function () { poe(NAO, n.checked ? '1' : null); });
      },
      onDestroyed: function () { desliga(); if (!sozinho && foco && foco.focus) foco.focus(); }
    });
    poe(VISTO(), '1'); d.drive();
  }
  W.opkeyTourTroca = function (n) { if (W.opkeyTour && W.opkeyTour.isActive()) W.opkeyTour.destroy(); T = n; talvez(); };
  function talvez() { if (T.auto && !pega(VISTO()) && !pega(NAO) && !D.querySelector('.aviso, dialog[open]')) setTimeout(function () { if (!pega(VISTO())) abre(true); }, 500); }
  b.addEventListener('click', function () { abre(false); });
  talvez();
})();

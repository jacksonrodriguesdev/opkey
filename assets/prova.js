// Tela de prova: uma questão por vez, respostas guardadas no aparelho até o servidor confirmar.
(function () {
  var D = document, q = function (s, r) { return (r || D).querySelector(s); }, qa = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); };
  // folha de respostas: abre a questão escolhida
  function abre() { var h = location.hash, d = /^#r\d+$/.test(h) && q(h); if (d && d.tagName === 'DETAILS') d.open = true; if (d) d.scrollIntoView({ block: 'start' }); }
  addEventListener('hashchange', abre); abre();
  var f = D.getElementById('prova'); if (!f) return;
  var csrf = q('input[name=csrf]', f).value, id = f.dataset.id, qs = qa('fieldset', f), atual = 0, ps = q('.passa', f), CH = 'opkProva' + id, acabou = false, enviando = false;
  var tp = D.getElementById('tempo'), ate = Date.now() + tp.dataset.resta * 1000, total = +tp.dataset.resta, fe = D.getElementById('feitas'), fa = D.getElementById('falta'), sv = q('[data-salvo]'), txt = sv.textContent, mapa = qa('.mapa a');
  function le(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function poe(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* sem memória */ } }
  var fila = {}; try { fila = JSON.parse(le(CH) || '{}') || {}; } catch (e) { fila = {}; }
  // o que ficou sem enviar da última vez volta para a tela
  qs.forEach(function (x) { var p = fila[x.dataset.o]; if (!p) return; if (p.r === '-') qa('input[type=radio]', x).forEach(function (i) { i.checked = false; }); else if (p.r != null) { var i = q('input[value="' + p.r + '"][type=radio]', x); if (i) i.checked = true; } if (p.v != null) q('[data-revisar]', x).checked = !!+p.v; if (p.x != null) qa('.op-l', x).forEach(function (l, k) { risca(l, !!(p.x & 1 << k)); }); });
  function guarda(o, d) { var p = fila[o] = fila[o] || {}; for (var k in d) p[k] = k === 't' ? (p.t || 0) + d.t : d[k]; poe(CH, JSON.stringify(fila)); envia(); }
  function diz(t, erro) { sv.textContent = t; sv.classList.toggle('no', !!erro); }
  function envia() {
    var o = Object.keys(fila)[0]; if (enviando || acabou) return; if (!o) { poe(CH, null); diz(txt); return; } enviando = true;
    var p = fila[o], b = new URLSearchParams({ csrf: csrf, o: o }); for (var k in p) b.append(k, p[k]); delete fila[o];
    fetch(f.dataset.salvar, { method: 'POST', body: b, headers: { 'X-Opkey': '1' } }).then(function (r) {
      enviando = false; if (r.ok) { poe(CH, JSON.stringify(fila)); return envia(); }
      if (r.status === 409) { fila = {}; poe(CH, null); acabou = true; location.href = '/app/simulados-resultado?id=' + id; return; }
      volta(o, p); if (r.status === 401 || r.status === 403) diz('Sua sessão terminou. Entre de novo em outra aba e recarregue esta página. As respostas estão guardadas aqui.', true);
    }).catch(function () { enviando = false; volta(o, p); });
  }
  function volta(o, p) { var n = fila[o] || {}, m = {}; for (var k in p) m[k] = p[k]; for (k in n) m[k] = k === 't' ? (m.t || 0) + n.t : n[k]; fila[o] = m; poe(CH, JSON.stringify(fila)); diz('Sem conexão. Suas respostas estão guardadas neste aparelho e seguem quando a internet voltar.', true); }
  setInterval(envia, 5000); addEventListener('online', envia);
  // tempo por questão, só com a página à vista
  var seg = 0; setInterval(function () { if (!D.hidden) seg++; if (seg >= 30) solta(); }, 1000);
  function solta() { if (seg > 0) { var s = seg; seg = 0; guarda(qs[atual].dataset.o, { t: s }); } }
  D.addEventListener('visibilitychange', function () { if (D.hidden) solta(); });
  function risca(l, v) { l.classList.toggle('riscada', v); q('.risca', l).setAttribute('aria-pressed', v); }
  function riscos(x) { return qa('.op-l', x).reduce(function (a, l, k) { return a + (l.classList.contains('riscada') ? 1 << k : 0); }, 0); }
  function vai(i, foca) {
    solta(); atual = Math.max(0, Math.min(qs.length - 1, i)); qs.forEach(function (x, k) { x.hidden = k !== atual; }); mapa.forEach(function (a, k) { if (k === atual) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    q('[data-passa="-1"]', ps).disabled = !atual; q('[data-passa="1"]', ps).disabled = atual === qs.length - 1; q('[data-onde]').textContent = (atual + 1) + ' de ' + qs.length;
    [atual + 1, atual + 2].forEach(function (k) { if (qs[k]) qa('img', qs[k]).forEach(function (m) { m.loading = 'eager'; new Image().src = m.src; }); });
    if (foca) { var y = f.getBoundingClientRect().top + scrollY - 130; if (scrollY > y) scrollTo(0, Math.max(0, y)); qs[atual].setAttribute('tabindex', '-1'); qs[atual].focus({ preventScroll: true }); }
  }
  ps.hidden = false; qa('[data-passa]', ps).forEach(function (b) { b.addEventListener('click', function () { vai(atual + +b.dataset.passa, true); }); });
  mapa.forEach(function (a, k) { a.addEventListener('click', function (e) { e.preventDefault(); vai(k, true); }); });
  function marca() { var n = 0; qs.forEach(function (x, k) { var r = !!q('input[type=radio]:checked', x), v = q('[data-revisar]', x).checked; if (r) n++; mapa[k].classList.toggle('resp', r); mapa[k].classList.toggle('rev', v); mapa[k].setAttribute('aria-label', 'Questão ' + x.dataset.n + (r ? ', respondida' : ', em branco') + (v ? ', para revisar' : '')); q('[data-limpa]', x).hidden = !r; }); fe.textContent = n; return n; }
  f.addEventListener('change', function (e) { var x = e.target.closest('fieldset'); if (!x) return; if (e.target.type === 'radio') { var l = e.target.closest('.op-l'), d = { r: e.target.value }; if (l.classList.contains('riscada')) { risca(l, false); d.x = riscos(x); } guarda(x.dataset.o, d); } else guarda(x.dataset.o, { v: e.target.checked ? 1 : 0 }); f.dataset.avisou = ''; fa.textContent = ''; marca(); });
  f.addEventListener('click', function (e) {
    var b = e.target.closest('[data-risca],[data-limpa]'), im = e.target.closest('img.fig'); if (im) return amplia(im); if (!b) return; var x = b.closest('fieldset');
    if (b.dataset.risca != null) { var l = b.closest('.op-l'), v = !l.classList.contains('riscada'), i = q('input', l), d = {}; risca(l, v); d.x = riscos(x); if (v && i.checked) { i.checked = false; d.r = '-'; } guarda(x.dataset.o, d); }
    else { qa('input[type=radio]', x).forEach(function (i) { i.checked = false; }); guarda(x.dataset.o, { r: '-' }); q('input', x).focus(); } marca();
  });
  function amplia(im) { var d = D.createElement('dialog'), c = im.cloneNode(); d.className = 'zoom'; c.loading = 'eager'; var b = D.createElement('button'); b.type = 'button'; b.className = 'btn p'; b.textContent = 'Fechar'; d.appendChild(b); d.appendChild(c); d.addEventListener('click', function () { d.close(); }); d.addEventListener('close', function () { d.remove(); }); D.body.appendChild(d); d.showModal(); }
  D.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || q('dialog[open]') || /TEXTAREA|SELECT/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && !/radio|checkbox/.test(e.target.type))) return;
    var k = 'abcde'.indexOf(e.key.toLowerCase()); if (e.key.length === 1 && k >= 0) { var i = qa('input[type=radio]', qs[atual])[k]; i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); vai(atual + 1, true); } if (e.key === 'ArrowLeft') { e.preventDefault(); vai(atual - 1, true); }
  });
  // letra, relógio e tela cheia
  var tam = Math.max(0, Math.min(4, +(le('opkLetra') || 1))), mostra = le('opkRelogio') !== '0'; function letra() { f.dataset.letra = tam; poe('opkLetra', tam); } letra();
  function rel() { D.body.classList.toggle('sem-relogio', !mostra); var b = q('[data-fer=relogio]'); b.textContent = mostra ? 'Esconder relógio' : 'Mostrar relógio'; poe('opkRelogio', mostra ? '1' : '0'); } rel();
  function foco(v) { D.body.classList.toggle('foco', v); q('[data-fer=foco]').setAttribute('aria-pressed', v); }
  qa('[data-fer]').forEach(function (b) { b.addEventListener('click', function () { var n = b.dataset.fer; if (n === 'menor') { tam = Math.max(0, tam - 1); letra(); } if (n === 'maior') { tam = Math.min(4, tam + 1); letra(); } if (n === 'relogio') { mostra = !mostra; rel(); } if (n === 'foco') { var v = !D.body.classList.contains('foco'); foco(v); if (v && D.documentElement.requestFullscreen) D.documentElement.requestFullscreen().catch(function () {}); if (!v && D.fullscreenElement) D.exitFullscreen(); } }); });
  D.addEventListener('fullscreenchange', function () { if (!D.fullscreenElement) foco(false); });
  // relógio e avisos de tempo
  var avisos = [[total / 2, 'Metade do tempo já passou.'], [1800, 'Faltam 30 minutos.'], [600, 'Faltam 10 minutos.'], [60, 'Falta 1 minuto.']].filter(function (a) { return a[0] < total - 30 && (a[1].indexOf('Metade') || total > 3600); });
  function avisa(t) { var c = q('[data-torradas]'), n = D.createElement('div'), b = D.createElement('b'); n.className = 'torrada'; b.textContent = t; n.appendChild(b); c.appendChild(n); setTimeout(function () { n.remove(); }, 9000); }
  function tique() {
    var s = Math.max(0, Math.round((ate - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; tp.textContent = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); tp.classList.toggle('pouco', s < 300); if (s < 300) D.body.classList.remove('sem-relogio');
    avisos = avisos.filter(function (a) { if (s > a[0]) return true; if (s > a[0] - 20) avisa(a[1]); return false; }); if (!s && !acabou) { acabou = true; manda(); }
  }
  // entrega: espera as respostas subirem; sem internet, não perde nada
  function manda() { fa.textContent = 'Entregando…'; acabou = true; var b = new URLSearchParams(new FormData(f)); fetch(location.href, { method: 'POST', body: b, redirect: 'manual' }).then(function (r) { if (r.type !== 'opaqueredirect' && !r.ok) throw 0; poe(CH, null); location.href = '/app/simulados-resultado?id=' + id; }).catch(function () { acabou = false; fa.textContent = 'Sem conexão. Sua prova está guardada neste aparelho. Toque em finalizar quando a internet voltar.'; if (ate <= Date.now()) setTimeout(manda, 5000); }); }
  f.addEventListener('submit', function (e) { e.preventDefault(); if (acabou) return; solta(); var n = marca(), fl = qs.length - n; if (fl && !f.dataset.avisou) { f.dataset.avisou = 1; fa.textContent = (fl === 1 ? 'Falta 1 questão. ' : 'Faltam ' + fl + ' questões. ') + 'Toque em finalizar de novo para corrigir assim mesmo.'; return; } setTimeout(manda, enviando || Object.keys(fila).length ? 700 : 0); });
  marca(); tique(); setInterval(tique, 1000); envia(); var pri = qs.findIndex(function (x) { return !q('input[type=radio]:checked', x); }); vai(pri < 0 ? 0 : pri);
})();

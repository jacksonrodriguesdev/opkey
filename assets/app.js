(function () {
  var D = document, R = D.documentElement, q = function (s, r) { return (r || D).querySelector(s); }, qa = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); };
  var csrf = (q('input[name=csrf]') || {}).value || '';
  function enviar(u, d) { var b = new URLSearchParams(d || {}); b.append('csrf', csrf); return fetch(u, { method: 'POST', body: b, headers: { 'X-Opkey': '1' } }); }
  qa('[data-menu]').forEach(function (b) { b.addEventListener('click', function () { D.body.classList.toggle('aberto'); }); });
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape') { D.body.classList.remove('aberto'); fecha(); } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { var i = q('.busca-topo input'); if (i) { e.preventDefault(); i.focus(); } } });
  var tt = q('[data-tema-troca]'); if (tt) tt.addEventListener('click', function () { var n = R.dataset.tema === 'escuro' ? 'claro' : 'escuro'; R.dataset.tema = n; D.cookie = 'opk_tema=' + n + ';path=/;max-age=31536000;samesite=lax'; });
  qa('[data-confirma]').forEach(function (f) { f.addEventListener('submit', function (e) { if (!f.dataset.ok) { e.preventDefault(); f.dataset.ok = 1; var b = q('button', f); b.textContent = f.dataset.confirma; } }); });
  qa('[data-imprimir]').forEach(function (b) { b.addEventListener('click', function () { print(); }); });
  qa('[data-envia]').forEach(function (s) { s.addEventListener('change', function () { s.form.submit(); }); });

  // sino: gaveta, contador e avisos na tela
  var S = q('[data-sino]'), G = q('[data-gaveta]'), C = q('[data-conta]'), T = q('[data-torradas]');
  function fecha() { if (G) G.hidden = true; }
  function el(t, c, x) { var n = D.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
  function conta(n) { C.textContent = n > 99 ? '99+' : n; C.hidden = !n; q('a', S).setAttribute('aria-label', 'Notificações: ' + n + ' não lidas'); D.title = D.title.replace(/^\(\d+\+?\) /, ''); if (n) D.title = '(' + n + ') ' + D.title; }
  function pega() { return fetch('/app/notificacoes-json?desde=' + S.dataset.id, { headers: { 'X-Opkey': '1' } }).then(function (r) { if (!r.ok || r.redirected) throw 0; return r.json(); }); }
  function desenha(j) {
    G.textContent = ''; var h = el('header'); h.appendChild(el('b', '', 'Notificações')); if (j.naoLidas) { var m = el('button', 'link', 'Marcar todas como lidas'); m.type = 'button'; m.onclick = function () { enviar('/app/notificacoes', { acao: 'todas' }).then(abre); }; h.appendChild(m); } G.appendChild(h);
    if (!j.lista.length) G.appendChild(el('p', 'vazio', 'Nada por aqui ainda. Os avisos dos seus estudos aparecem neste espaço.'));
    var u = el('ul'); j.lista.forEach(function (x) { var l = el('li', 'nt' + (x.lida ? '' : ' nova')), d = el('div'), a = el('a', '', x.titulo); a.href = '/app/notificacoes-abrir?id=' + x.id; var b = el('b'); b.appendChild(a); d.appendChild(b); d.appendChild(el('p', '', x.texto)); d.appendChild(el('time', '', x.quando)); l.appendChild(d); u.appendChild(l); }); G.appendChild(u);
    var f = el('footer'), v = el('a', '', 'Ver todas'); v.href = '/app/notificacoes'; f.appendChild(v); G.appendChild(f);
  }
  function abre() { return pega().then(function (j) { conta(j.naoLidas); desenha(j); G.hidden = false; }).catch(function () { location.href = '/app/notificacoes'; }); }
  function torrada(x) { var t = el('div', 'torrada'), d = el('div'); d.appendChild(el('b', '', x.titulo)); d.appendChild(el('p', '', x.texto)); if (x.link) { var a = el('a', '', x.botao || 'Abrir'); a.href = '/app/notificacoes-abrir?id=' + x.id; d.appendChild(a); } t.appendChild(d); T.appendChild(t); setTimeout(function () { t.remove(); }, 9000); }
  if (S) {
    q('a', S).addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); if (G.hidden) abre(); else fecha(); });
    D.addEventListener('click', function (e) { if (!S.contains(e.target)) fecha(); });
    var ver = function () { if (D.hidden) return; pega().then(function (j) { conta(j.naoLidas); j.novas.slice(0, 3).forEach(torrada); if (j.ultima > +S.dataset.id) S.dataset.id = j.ultima; if (j.novas.length) D.dispatchEvent(new CustomEvent('opkey:novas', { detail: j.novas })); }).catch(function () {}); };
    setInterval(ver, 20000); D.addEventListener('visibilitychange', ver);
    // chamado, pedido ou tutor aberto: atualiza sozinho quando chega resposta
    var cv = q('[data-conversa]'); if (cv) D.addEventListener('opkey:novas', function (e) { var a = location.pathname + location.search; if (e.detail.some(function (x) { return x.link === a; }) && !(q('textarea') || {}).value) location.reload(); });
  }
  var fim = q('[data-fim]'); if (fim) fim.scrollIntoView({ block: 'nearest' });

  // redação e anotações
  var t = D.getElementById('texto'), pv = D.getElementById('palavras'), sujo = false;
  if (t && pv) { var c = function () { var n = (t.value.match(/\S+/g) || []).length; pv.textContent = n + (n === 1 ? ' palavra' : ' palavras'); }; c(); t.addEventListener('input', function () { sujo = true; c(); }); t.form.addEventListener('submit', function () { sujo = false; }); addEventListener('beforeunload', function (e) { if (sujo) e.preventDefault(); }); }
  var an = q('[data-anotar]'); if (an) { var tm, st = q('[data-anotar-estado]'); an.addEventListener('input', function () { clearTimeout(tm); st.textContent = 'Salvando…'; tm = setTimeout(function () { enviar(an.dataset.anotar, { texto: an.value }).then(function (r) { st.textContent = r.ok ? 'Salvo' : 'Não salvou. Tente de novo.'; }).catch(function () { st.textContent = 'Sem conexão. Suas anotações ainda não foram salvas.'; }); }, 700); }); }

  // simulado
  var f = D.getElementById('prova'); if (!f) return;
  var tp = D.getElementById('tempo'), ate = Date.now() + tp.dataset.resta * 1000, fe = D.getElementById('feitas'), fa = D.getElementById('falta'), total = qa('fieldset', f).length, foi = false;
  function marca() { var n = 0; qa('fieldset', f).forEach(function (x) { var r = !!q('input[type=radio]:checked', x), v = q('[data-revisar]', x), m = q('.mapa a[href="#' + x.id + '"]'); if (r) n++; m.classList.toggle('resp', r); m.classList.toggle('rev', v.checked); }); fe.textContent = n; return n; }
  function tique() { var s = Math.max(0, Math.round((ate - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; tp.textContent = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); tp.classList.toggle('pouco', s < 120); if (!s && !foi) { foi = true; f.submit(); } }
  f.addEventListener('change', function (e) { marca(); fa.textContent = ''; var o = e.target.closest('fieldset').dataset.o, d = e.target.type === 'radio' ? { o: o, r: e.target.value } : { o: o, v: e.target.checked ? 1 : 0 }; enviar(f.dataset.salvar, d).catch(function () { fa.textContent = 'Sem conexão. Suas respostas serão enviadas ao finalizar.'; }); });
  f.addEventListener('submit', function (e) { var n = marca(); if (n < total && !f.dataset.avisou) { e.preventDefault(); f.dataset.avisou = 1; fa.textContent = (total - n === 1 ? 'Falta 1 questão. ' : 'Faltam ' + (total - n) + ' questões. ') + 'Toque em finalizar de novo para corrigir assim mesmo.'; } });
  marca(); tique(); setInterval(tique, 1000);
})();

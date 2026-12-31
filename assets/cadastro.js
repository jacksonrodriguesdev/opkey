// Cadastro: bandeira e máscara do telefone, busca do CEP, sugestão de e-mail e força da senha.
(function () {
  var D = document, q = function (s, r) { return (r || D).querySelector(s); }, qa = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); }, el = function (t, c, x) { var n = D.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
  var plano = function (s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  // telefone
  qa('[data-tel]').forEach(function (T) {
    var s = q('select', T), i = q('input', T), cx = q('.tel', T), b = el('button', 'pais-b'), fl = el('i', 'bd'), dd = el('b'), p = el('div', 'pais-l'), f = el('input'), u = el('ul'); b.type = 'button'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false'); b.appendChild(fl); b.appendChild(dd); p.hidden = true; f.type = 'search'; f.placeholder = 'Buscar país'; f.setAttribute('aria-label', 'Buscar país'); u.setAttribute('role', 'listbox'); u.setAttribute('aria-label', 'Países');
    [].forEach.call(s.options, function (o) { var l = el('li'), x = el('button'); x.type = 'button'; x.setAttribute('role', 'option'); x.appendChild(el('i', 'bd bd-' + o.value)); x.appendChild(el('span', '', o.text.replace(/ \(\+\d+\)$/, ''))); x.appendChild(el('small', '', '+' + o.dataset.ddi)); x.onclick = function () { s.value = o.value; mostra(); fecha(); i.value = mascara(i.value); i.focus(); }; l.appendChild(x); l.dataset.n = plano(o.text); u.appendChild(l); });
    p.appendChild(f); p.appendChild(u); cx.insertBefore(b, s); s.hidden = true; T.appendChild(p);
    function mostra() { var o = s.options[s.selectedIndex]; fl.className = 'bd bd-' + o.value; dd.textContent = '+' + o.dataset.ddi; b.setAttribute('aria-label', 'País: ' + o.text); i.placeholder = o.value === 'br' ? '(53) 99999-0000' : 'Número com código de área'; }
    function fecha() { p.hidden = true; b.setAttribute('aria-expanded', 'false'); }
    function filtra() { var t = plano(f.value.trim()); qa('li', u).forEach(function (l) { l.hidden = !!t && l.dataset.n.indexOf(t) < 0; }); }
    function mascara(v) { if (s.value !== 'br') return v.replace(/[^\d ()+-]/g, ''); var n = v.replace(/\D/g, ''); if (n.length > 11 && n.slice(0, 2) === '55') n = n.slice(2); n = n.replace(/^0+/, '').slice(0, 11); if (n.length < 3) return n ? '(' + n : ''; var c = n.length > 10 ? 7 : 6; return '(' + n.slice(0, 2) + ') ' + n.slice(2, c) + (n.length > c ? '-' + n.slice(c) : ''); }
    b.onclick = function () { if (!p.hidden) return fecha(); p.hidden = false; b.setAttribute('aria-expanded', 'true'); f.value = ''; filtra(); f.focus(); };
    f.oninput = filtra; f.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); var x = qa('li', u).filter(function (l) { return !l.hidden; })[0]; if (x) q('button', x).click(); } if (e.key === 'ArrowDown') { e.preventDefault(); var y = qa('li', u).filter(function (l) { return !l.hidden; })[0]; if (y) q('button', y).focus(); } };
    u.onkeydown = function (e) { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); var l = qa('li', u).filter(function (x) { return !x.hidden; }), k = l.indexOf(D.activeElement.parentNode) + (e.key === 'ArrowDown' ? 1 : -1); if (k < 0) f.focus(); else if (l[k]) q('button', l[k]).focus(); };
    D.addEventListener('click', function (e) { if (!T.contains(e.target)) fecha(); }); T.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !p.hidden) { e.stopPropagation(); fecha(); b.focus(); } });
    i.addEventListener('input', function () { var fim = i.selectionStart === i.value.length, m = mascara(i.value); if (fim && m !== i.value) i.value = m; }); i.addEventListener('blur', function () { i.value = mascara(i.value); }); mostra(); i.value = mascara(i.value);
  });
  // endereço
  var E = q('[data-endereco]');
  if (E) {
    var ap = q('[data-apto]', E), cep = q('[data-cep]', E), av = q('[data-cep-t]', E), ult = cep.value.replace(/\D/g, ''), c = function (n) { return q('[name=' + n + ']', E); };
    var tipo = function () { var v = (q('[name=moradia]:checked', E) || {}).value; ap.hidden = v !== 'apto' && v !== 'comercial'; c('unidade').required = v === 'apto'; }; qa('[name=moradia]', E).forEach(function (r) { r.addEventListener('change', tipo); }); tipo();
    var pais = q('[data-pais]', E), br = function () { return pais.value === 'br'; }, onde = function () { var b = br(); q('[data-uf]', E).hidden = !b; c('uf').required = b; c('uf').disabled = !b; q('[data-fora]', E).hidden = b; q('.ajuda-cep', E).hidden = !b; q('[data-cep-r]', E).textContent = b ? 'CEP' : 'Código postal'; cep.required = b; cep.placeholder = b ? '96200-000' : 'Opcional'; cep.inputMode = b ? 'numeric' : 'text'; c('bairro').required = b; }; pais.addEventListener('change', onde); onde();
    cep.addEventListener('input', function () {
      if (!br()) return;
      var n = cep.value.replace(/\D/g, '').slice(0, 8), fim = cep.selectionStart === cep.value.length; if (fim) cep.value = n.length > 5 ? n.slice(0, 5) + '-' + n.slice(5) : n; if (n.length !== 8 || n === ult) return; ult = n; av.textContent = 'Buscando o endereço…';
      fetch('/app/cep?c=' + n, { headers: { 'X-Opkey': '1' } }).then(function (r) { return r.json(); }).then(function (j) { if (ult !== n) return; if (j.erro) { av.textContent = j.erro; return; } ['rua', 'bairro', 'cidade', 'uf'].forEach(function (k) { if (j[k]) c(k).value = j[k]; }); av.textContent = j.rua ? 'Achamos sua rua. Agora o número.' : 'Achamos sua cidade. Complete a rua e o bairro.'; (j.rua ? c('numero') : c('rua')).focus(); }).catch(function () { av.textContent = 'A busca não respondeu. Preencha à mão.'; });
    });
  }
  // um envio só, mesmo com clique duplo
  qa('.cartao form[method=post]').forEach(function (f) { f.addEventListener('submit', function (e) { if (f.dataset.foi) return e.preventDefault(); f.dataset.foi = 1; setTimeout(function () { f.dataset.foi = ''; }, 8000); }); }); addEventListener('pageshow', function () { qa('form').forEach(function (f) { f.dataset.foi = ''; }); });
  // e-mail com erro de digitação
  var M = q('[data-email]');
  if (M) { var dica = q('[data-email-t]'); M.addEventListener('blur', function () { dica.textContent = ''; var v = M.value.trim(); if (!/@.+\../.test(v)) return; fetch('/app/confere-email?e=' + encodeURIComponent(v.split('@')[1])).then(function (r) { return r.json(); }).then(function (j) { if (!j.dominio) return; var b = el('button', 'link', v.split('@')[0] + '@' + j.dominio); b.type = 'button'; b.onclick = function () { M.value = b.textContent; dica.textContent = ''; }; dica.textContent = 'Você quis dizer '; dica.appendChild(b); dica.appendChild(D.createTextNode('?')); }).catch(function () {}); }); }
  // senha: mostrar e força
  qa('[data-senha]').forEach(function (s) {
    var b = el('button', 'link ver-s', 'Mostrar'), f = q('[data-forca]', s.form); b.type = 'button'; b.onclick = function () { var v = s.type === 'password'; s.type = v ? 'text' : 'password'; b.textContent = v ? 'Esconder' : 'Mostrar'; }; s.parentNode.insertBefore(b, s.nextSibling);
    if (f) s.addEventListener('input', function () { var v = s.value, n = (v.length >= 8 ? 1 : 0) + (v.length >= 12 ? 1 : 0) + (/[a-z]/.test(v) && /[A-Z]/.test(v) ? 1 : 0) + (/\d/.test(v) && /[^\w\s]|\s/.test(v) ? 1 : 0); if (/^(.)\1+$|^(12345678|password|senha123|qwerty)/i.test(v)) n = 0; f.dataset.forca = v ? Math.max(v.length < 8 ? 0 : 1, n) : ''; f.textContent = !v ? '' : v.length < 8 ? 'Faltam ' + (8 - v.length) + (8 - v.length === 1 ? ' caractere' : ' caracteres') : ['Senha fácil de adivinhar', 'Senha razoável', 'Senha boa', 'Senha forte', 'Senha forte'][n]; });
  });
})();

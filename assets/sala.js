// Sala simulada do modo apresentação. A câmera é a de quem está vendo, e não sai do navegador.
(function () {
  var D = document, S = D.querySelector('[data-sala]'); if (!S) return; var d = JSON.parse(S.dataset.sala), q = function (s) { return S.querySelector(s); }, el = function (t, c, x) { var n = D.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };
  var tiras = q('[data-tiras]'), falas = q('[data-falas]'), mid = q('[data-midia]'), t0 = 0, dadas = 0, camera = null, tique;
  var ini = function (n) { return n.split(' ').map(function (x) { return x[0]; }).slice(0, 2).join('').toUpperCase(); }, curto = function (n) { var p = n.split(' '); return p[0] + (p[1] ? ' ' + p[1][0] + '.' : ''); };
  var tira = function (n, c) { var x = el('div', 'tira ' + (c || '')); x.appendChild(el('span', 'avatar', ini(n))); x.appendChild(el('small', '', c === 'eu' ? 'Você' : curto(n))); tiras.appendChild(x); return x; };
  var eu = tira(d.eu.nome, 'eu'), men = d.mentor ? tira(d.mentor.nome, 'mentor') : null, gente = (d.um ? [] : d.gente).slice(0, 10).map(function (n) { return tira(n); }); if (!d.um && d.gente.length > 10) tiras.appendChild(el('div', 'tira mais', '+' + (d.gente.length - 10)));
  var diz = function (n, x, c) { var p = el('p', c || ''); p.appendChild(el('b', '', n)); p.appendChild(D.createTextNode(x)); falas.appendChild(p); falas.scrollTop = falas.scrollHeight; };
  var fala = function () { var on = mid && !mid.paused && !mid.ended; if (men) men.classList.toggle('falando', !!on); var g = q('[data-fala]'); if (g) g.classList.toggle('falando', !!on); };
  q('[data-entra]').addEventListener('click', function () {
    this.remove(); S.classList.add('dentro'); t0 = Date.now(); if (mid) { mid.play().catch(function () {}); ['play', 'pause', 'ended'].forEach(function (k) { mid.addEventListener(k, fala); }); setTimeout(fala, 300); }
    tique = setInterval(function () {
      var s = Math.floor((Date.now() - t0) / 1000); q('[data-tempo]').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); q('input[name=s]').value = s;
      while (dadas < d.falas.length && d.falas[dadas][0] <= s) { var f = d.falas[dadas++], n = f[1] === 'm' ? (d.mentor || d.outro).nome : d.um ? d.outro.nome : d.gente[(dadas * 3) % Math.max(1, d.gente.length)] || 'Aluno'; diz(curto(n), f[2], f[1] === 'm' ? 'do-mentor' : ''); }
      if (gente.length && s % 7 === 0) { var g = gente[(s / 7) % gente.length]; gente.forEach(function (x) { x.classList.remove('mao'); }); if (s % 21 === 0) g.classList.add('mao'); }
    }, 1000);
  });
  q('[data-manda]').addEventListener('submit', function (e) { e.preventDefault(); var i = this.querySelector('input'), x = i.value.trim(); if (!x) return; diz('Você', x, 'eu'); i.value = ''; if (t0) setTimeout(function () { diz(curto((d.mentor || d.outro).nome), 'Boa! Já respondo.', 'do-mentor'); }, 2600); });
  S.addEventListener('click', function (e) {
    var b = e.target.closest('[data-s]'); if (!b) return; var k = b.dataset.s, on = b.getAttribute('aria-pressed') !== 'true';
    if (k === 'papo') { S.classList.toggle('ve-papo', on); b.setAttribute('aria-pressed', on); return; }
    if (k === 'mao') eu.classList.toggle('mao', on);
    if (k === 'cam') { if (!on) { if (camera) camera.getTracks().forEach(function (t) { t.stop(); }); camera = null; var v0 = eu.querySelector('video'); if (v0) v0.remove(); } else if (navigator.mediaDevices) { navigator.mediaDevices.getUserMedia({ video: { width: 640 } }).then(function (m) { camera = m; var v = el('video'); v.autoplay = v.muted = v.playsInline = true; v.srcObject = m; eu.appendChild(v); }).catch(function () { b.setAttribute('aria-pressed', false); diz('Sala', 'O navegador não liberou a câmera.', 'aviso-s'); }); } }
    b.setAttribute('aria-pressed', on);
  });
})();

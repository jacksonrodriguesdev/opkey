(function () {
  var at = document.querySelector(".lateral a[aria-current]"); if (at) at.parentNode.scrollLeft = at.offsetLeft - 60;
  var t = document.getElementById('texto'), pv = document.getElementById('palavras'), sujo = false;
  if (t) { var c = function () { var n = (t.value.match(/\S+/g) || []).length; pv.textContent = n + (n === 1 ? ' palavra' : ' palavras'); }; c(); t.addEventListener('input', function () { sujo = true; c(); }); t.form.addEventListener('submit', function () { sujo = false; }); addEventListener('beforeunload', function (e) { if (sujo) e.preventDefault(); }); }
  var f = document.getElementById('prova'); if (!f) return;
  var tp = document.getElementById('tempo'), fim = Date.now() + tp.dataset.resta * 1000, fe = document.getElementById('feitas'), fa = document.getElementById('falta'), total = f.querySelectorAll('fieldset').length, foi = false;
  function conta() { var n = f.querySelectorAll('input[type=radio]:checked').length; fe.textContent = n; return n; }
  function tique() { var s = Math.max(0, Math.round((fim - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; tp.textContent = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); tp.classList.toggle('pouco', s < 120); if (!s && !foi) { foi = true; f.submit(); } }
  f.addEventListener('change', function (e) { conta(); fa.textContent = ''; var o = e.target.name.match(/\d+/); if (!o) return; var d = new URLSearchParams(); d.append('csrf', f.elements.csrf.value); d.append('o', o[0]); d.append('r', e.target.value); fetch(f.dataset.salvar, { method: 'POST', body: d }).catch(function () { fa.textContent = 'Sem conexão. Suas respostas serão enviadas ao finalizar.'; }); });
  f.addEventListener('submit', function (e) { var n = conta(); if (n < total && !f.dataset.avisou) { e.preventDefault(); f.dataset.avisou = 1; fa.textContent = (total - n === 1 ? 'Falta 1 questão. ' : 'Faltam ' + (total - n) + ' questões. ') + 'Toque em finalizar de novo para corrigir assim mesmo.'; } });
  conta(); tique(); setInterval(tique, 1000);
})();

(function () {
  var D = document, R = D.documentElement, q = function (s, r) { return (r || D).querySelector(s); }, qa = function (s, r) { return [].slice.call((r || D).querySelectorAll(s)); };
  var csrf = (q('input[name=csrf]') || {}).value || '';
  function enviar(u, d) { var b = new URLSearchParams(d || {}); b.append('csrf', csrf); return fetch(u, { method: 'POST', body: b, headers: { 'X-Opkey': '1' } }); }
  qa('[data-menu]').forEach(function (b) { b.addEventListener('click', function () { D.body.classList.toggle('aberto'); }); });
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape') { D.body.classList.remove('aberto'); fecha(); } if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { var i = q('.busca-topo input'); if (i) { e.preventDefault(); i.focus(); } } });
  var tt = q('[data-tema-troca]'); if (tt) tt.addEventListener('click', function () { var n = R.dataset.tema === 'escuro' ? 'claro' : 'escuro'; R.dataset.tema = n; D.cookie = 'opk_tema=' + n + ';path=/;max-age=31536000;samesite=lax'; });
  qa('[data-confirma]').forEach(function (f) { f.addEventListener('submit', function (e) { if (!f.dataset.ok) { e.preventDefault(); f.dataset.ok = 1; var b = q('button', f); b.textContent = f.dataset.confirma; } }); });
  qa('[data-imprimir]').forEach(function (b) { b.addEventListener('click', function () { print(); }); });
  D.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('[data-copia]'); if (!b) return; var i = b.dataset.copia ? null : q('input', b.parentNode), t = b.dataset.copia || i.value, h = b.innerHTML, fim = function (x) { b.textContent = x; setTimeout(function () { b.innerHTML = h; }, 1800); }, velho = function () { var a = i || el('input'); if (!i) { a.value = t; D.body.appendChild(a); } a.select(); var ok = false; try { ok = D.execCommand('copy'); } catch (e) { /* sem cópia */ } if (!i) a.remove(); fim(ok ? 'Copiado' : 'Copie à mão'); }; if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { fim('Copiado'); }, velho); else velho(); });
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
  // convite de chamada, em qualquer página
  var cha = null, som = null;
  function cala() { if (cha) cha.remove(); cha = null; clearInterval(som); }
  function toca(x) {
    if (!x) return cala(); if (cha && cha.dataset.id === String(x.id)) return; cala(); cha = el('div', 'convite'); cha.dataset.id = x.id; cha.setAttribute('role', 'alertdialog'); cha.setAttribute('aria-label', 'Chamada recebida');
    var d = el('div'); d.appendChild(el('b', '', x.nome + ' está chamando')); d.appendChild(el('p', '', x.tipo === 'voz' ? 'Chamada de voz' : 'Chamada de vídeo')); cha.appendChild(d);
    var n = el('button', 'btn perigo p', 'Recusar'), a = el('a', 'btn p', 'Atender'); n.type = 'button'; n.onclick = function () { enviar('/app/chamada?id=' + x.id, { acao: 'recusar' }); cala(); }; a.href = '/app/chamada?id=' + x.id; var g = el('div', 'acoes'); g.appendChild(n); g.appendChild(a); cha.appendChild(g); D.body.appendChild(cha); a.focus({ preventScroll: true });
    var bipe = function () { try { var A = window.opkSom = window.opkSom || new (window.AudioContext || window.webkitAudioContext)(); [0, .25].forEach(function (t) { var o = A.createOscillator(), v = A.createGain(); o.frequency.value = 660; v.gain.value = .08; o.connect(v); v.connect(A.destination); o.start(A.currentTime + t); o.stop(A.currentTime + t + .16); }); } catch (e) { /* sem som */ } }; bipe(); som = setInterval(bipe, 2500);
  }
  if (S) {
    q('a', S).addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); if (G.hidden) abre(); else fecha(); });
    D.addEventListener('click', function (e) { if (!S.contains(e.target)) fecha(); });
    var ver = function () { if (D.hidden) return; pega().then(function (j) { conta(j.naoLidas); toca(j.chamada); j.novas.filter(function (x) { return x.link.indexOf('/app/chamada?') < 0; }).slice(0, 3).forEach(torrada); if (j.ultima > +S.dataset.id) S.dataset.id = j.ultima; if (j.novas.length) D.dispatchEvent(new CustomEvent('opkey:novas', { detail: j.novas })); }).catch(function () {}); };
    setInterval(ver, 10000); D.addEventListener('visibilitychange', ver);
    // chamado, pedido ou tutor aberto: atualiza sozinho quando chega resposta
    var cv = q('[data-conversa]'); if (cv) D.addEventListener('opkey:novas', function (e) { var a = location.pathname + location.search; if (e.detail.some(function (x) { return x.link === a; }) && !(q('textarea') || {}).value) location.reload(); });
  }
  // aplicativo no celular e avisos com a Opkey fechada
  var N = navigator, pushOk = 'serviceWorker' in N && 'PushManager' in window && 'Notification' in window, AP = q('[data-aparelho]'), inst = null, sw = 'serviceWorker' in N && S ? N.serviceWorker.register('/app/sw.js').catch(function () { return null; }) : null;
  function bin(s) { s = atob(s.replace(/-/g, '+').replace(/_/g, '/')); var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function guardaAp(x) { var k = x.toJSON().keys; return enviar('/app/aparelho', { endereco: x.endpoint, p256dh: k.p256dh, auth: k.auth }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.erro); try { sessionStorage.opkAp = csrf; } catch (e) { /* sem memória */ } }); }); }
  if (sw && pushOk && Notification.permission === 'granted') sw.then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (x) { var ja; try { ja = sessionStorage.opkAp === csrf; } catch (e) { /* sem memória */ } if (x && !ja) return guardaAp(x); }).catch(function () {});
  if (AP) {
    var at = q('[data-ap-t]', AP), ab2 = function (n) { return q('[data-ap="' + n + '"]', AP); }, est = function () {
      var app = matchMedia('(display-mode: standalone)').matches || N.standalone, ios = /iPhone|iPad/.test(N.userAgent) || (N.platform === 'MacIntel' && N.maxTouchPoints > 1);
      if (!pushOk || !sw) { at.textContent = ios && !app ? 'No iPhone: abra no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Depois abra a Opkey pelo ícone e volte aqui.' : 'Este navegador não recebe avisos. Tente pelo Chrome.'; return; }
      sw.then(function (r) { if (!r) throw 0; return r.pushManager.getSubscription(); }).then(function (x) { var lig = !!x && Notification.permission === 'granted'; ab2('ligar').hidden = lig || Notification.permission === 'denied'; ab2('teste').hidden = ab2('tirar').hidden = !lig; at.textContent = Notification.permission === 'denied' ? 'Os avisos estão bloqueados. Libere as notificações da Opkey nas configurações do navegador.' : lig ? 'Avisos ligados neste aparelho.' : ''; }).catch(function () { at.textContent = 'Não consegui verificar os avisos aqui.'; });
    };
    addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); inst = e; ab2('instalar').hidden = false; }); ab2('instalar').onclick = function () { if (inst) inst.prompt(); inst = null; ab2('instalar').hidden = true; };
    ab2('ligar').onclick = function () { at.textContent = 'Ligando…'; Notification.requestPermission().then(function (p) { if (p !== 'granted') { est(); return; } return Promise.all([sw, fetch('/app/aparelho', { headers: { 'X-Opkey': '1' } }).then(function (r) { return r.json(); })]).then(function (v) { return v[0].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bin(v[1].chave) }); }).then(guardaAp).then(est); }).catch(function (x) { at.textContent = (x && x.message && !/push|registration/i.test(x.message) ? x.message : 'Não consegui ligar os avisos aqui.') ; }); };
    ab2('teste').onclick = function () { enviar('/app/aparelho', { acao: 'teste' }).then(function (r) { return r.json(); }).then(function (d) { at.textContent = d.erro || 'Enviado. Deve chegar em alguns segundos.'; }).catch(function () { at.textContent = 'Sem conexão.'; }); };
    ab2('tirar').onclick = function () { sw.then(function (r) { return r.pushManager.getSubscription(); }).then(function (x) { if (!x) return; return enviar('/app/aparelho', { acao: 'tirar', endereco: x.endpoint }).then(function () { return x.unsubscribe(); }); }).then(est); }; est();
  }
  var fim = q('[data-fim]'); if (fim) fim.scrollIntoView({ block: 'nearest' });

  // redação e anotações
  var t = D.getElementById('texto'), pv = D.getElementById('palavras'), sujo = false;
  if (t && pv) { var c = function () { var n = (t.value.match(/\S+/g) || []).length; pv.textContent = n + (n === 1 ? ' palavra' : ' palavras'); }; c(); t.addEventListener('input', function () { sujo = true; c(); }); t.form.addEventListener('submit', function () { sujo = false; }); addEventListener('beforeunload', function (e) { if (sujo) e.preventDefault(); }); }
  var an = q('[data-anotar]'); if (an) { var tm, st = q('[data-anotar-estado]'); an.addEventListener('input', function () { clearTimeout(tm); st.textContent = 'Salvando…'; tm = setTimeout(function () { enviar(an.dataset.anotar, { texto: an.value }).then(function (r) { st.textContent = r.ok ? 'Salvo' : 'Não salvou. Tente de novo.'; }).catch(function () { st.textContent = 'Sem conexão. Suas anotações ainda não foram salvas.'; }); }, 700); }); }

  // filtro de respostas, resposta pronta e envio com Enter
  qa('[data-filtra]').forEach(function (i) { var l = qa('details', q(i.dataset.filtra)), nd = q('[data-filtra-nada]'), n = function (x) { return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }; i.addEventListener('input', function () { var p = n(i.value).split(/\s+/).filter(function (x) { return x.length > 2; }), v = 0; l.forEach(function (d) { var t = n(d.textContent), ok = !p.length || p.some(function (x) { return t.indexOf(x) >= 0; }); d.hidden = !ok; if (ok) v++; }); if (nd) nd.hidden = v > 0; }); });
  qa('[data-pronta]').forEach(function (s) { s.addEventListener('change', function () { var t = q('textarea', s.form); if (s.value) { t.value = (t.value ? t.value + '\n\n' : '') + s.value; t.focus(); s.value = ''; } }); });
  qa('[data-enter]').forEach(function (t) { t.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && innerWidth > 860) { e.preventDefault(); if (t.value.trim()) t.form.requestSubmit(); } }); });
  var pz = q('[data-pensando]'); if (pz) qa('.chat-e form').forEach(function (f) { f.addEventListener('submit', function () { pz.hidden = false; setTimeout(function () { qa('.chat-e button').forEach(function (b) { b.disabled = true; }); }, 0); }); });

  // partes da aula em abas; sem script, aparecem todas
  var ab = q('[data-abas]');
  if (ab) {
    var partes = qa('[data-aba]'), abre2 = function (h, rola) { var id = h.replace('#', ''), a = partes.filter(function (p) { return p.id === id; })[0]; if (!a) { a = partes[0]; id = a.id; } partes.forEach(function (p) { p.hidden = p !== a; }); qa('a', ab).forEach(function (l) { if (l.hash === '#' + id) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); }); if (rola) ab.scrollIntoView({ block: 'start' }); };
    abre2(location.hash); if (location.hash) ab.scrollIntoView({ block: 'start' }); addEventListener('hashchange', function () { abre2(location.hash, true); });
  }

  // relógio de estudo: um aviso por minuto, só com a página em uso
  var es = q('main[data-estudo]'), visto = Date.now(), tocando = false, soma = 0;
  if (es) { ['pointerdown', 'keydown', 'scroll', 'pointermove'].forEach(function (k) { addEventListener(k, function () { visto = Date.now(); }, { passive: true }); }); setInterval(function () { if (D.hidden || !(tocando || Date.now() - visto < 150000)) return; soma += 5; if (soma >= 60) { soma = 0; enviar('/app/tempo').catch(function () {}); } }, 5000); }

  // vídeo: guarda o ponto em que parou
  var vd = D.getElementById('video');
  if (vd) {
    var yt = vd.dataset.tipo === 'yt', bn = vd.dataset.tipo === 'bn', alvo = new URL(vd.src).origin, salvo = +vd.dataset.pos, ultimo = 0, manda = function (o) { vd.contentWindow.postMessage(JSON.stringify(o), alvo); };
    var guarda = function (s, fim) { s = Math.floor(s); if (Math.abs(s - salvo) < 10 && !fim) return; if (Date.now() - ultimo < 9000 && !fim) return; ultimo = Date.now(); salvo = s; if (vd.dataset.url) enviar(vd.dataset.url, { acao: 'posicao', s: s }).catch(function () {}); };
    var ouve = function () { ['timeupdate', 'pause', 'play', 'ended'].forEach(function (k) { manda(bn ? { context: 'player.js', version: '0.0.11', method: 'addEventListener', value: k, listener: 'opk-' + k } : { method: 'addEventListener', value: k }); }); };
    var ouviu = false, vezes = 0, chama = setInterval(function () { if (ouviu || ++vezes > 40) return clearInterval(chama); if (yt) manda({ event: 'listening', id: 1 }); else ouve(); }, 500);
    addEventListener('message', function (e) { if (e.source !== vd.contentWindow || e.origin !== alvo) return; var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
      if (!d || typeof d !== 'object' || (bn && d.context !== 'player.js')) return; ouviu = !bn || d.event !== 'ready'; if (bn) d.data = d.value;
      if (yt) { var i = d.info || {}; if (typeof i.playerState === 'number') { tocando = i.playerState === 1; if (i.playerState === 0) { salvo = -1; guarda(0, true); return; } } if (typeof i.currentTime === 'number' && tocando) guarda(i.currentTime); }
      else { if (d.event === 'ready') ouve(); if (d.event === 'play') tocando = true; if (d.event === 'pause') tocando = false; if (d.event === 'ended') { tocando = false; guarda(0, true); } if (d.event === 'timeupdate' && d.data) { tocando = true; guarda(d.data.seconds); } } });
  }

  // volta do pagamento: confere de novo até confirmar
  if (q('[data-espera]')) { var vz = 0, rel = setInterval(function () { if (D.hidden || window.opkEnviando) return; if (++vz > 60) return clearInterval(rel); fetch(location.href, { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (t) { if (t.indexOf('data-espera') < 0) location.reload(); }).catch(function () {}); }, 12000); }

  // simulado: uma questão por vez, com mapa ao lado
  var f = D.getElementById('prova'); if (!f) return;
  var qsn = qa('fieldset', f), atual = 0, ps = q('.passa', f);
  function vai(i, foca) { atual = Math.max(0, Math.min(qsn.length - 1, i)); qsn.forEach(function (x, k) { x.hidden = k !== atual; }); qa('.mapa a').forEach(function (a, k) { if (k === atual) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); q('[data-passa="-1"]', ps).disabled = !atual; q('[data-passa="1"]', ps).disabled = atual === qsn.length - 1; if (foca) { scrollTo(0, 0); var r = q('input:checked', qsn[atual]) || q('input', qsn[atual]); r.focus({ preventScroll: true }); } }
  ps.hidden = false; qa('[data-passa]', ps).forEach(function (b) { b.addEventListener('click', function () { vai(atual + +b.dataset.passa, true); }); });
  qa('.mapa a').forEach(function (a, k) { a.addEventListener('click', function (e) { e.preventDefault(); vai(k, true); }); });
  var tp = D.getElementById('tempo'), ate = Date.now() + tp.dataset.resta * 1000, fe = D.getElementById('feitas'), fa = D.getElementById('falta'), total = qa('fieldset', f).length, foi = false;
  function marca() { var n = 0; qa('fieldset', f).forEach(function (x) { var r = !!q('input[type=radio]:checked', x), v = q('[data-revisar]', x), m = q('.mapa a[href="#' + x.id + '"]'); if (r) n++; m.classList.toggle('resp', r); m.classList.toggle('rev', v.checked); }); fe.textContent = n; return n; }
  function tique() { var s = Math.max(0, Math.round((ate - Date.now()) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; tp.textContent = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); tp.classList.toggle('pouco', s < 120); if (!s && !foi) { foi = true; f.submit(); } }
  f.addEventListener('change', function (e) { marca(); fa.textContent = ''; var o = e.target.closest('fieldset').dataset.o, d = e.target.type === 'radio' ? { o: o, r: e.target.value } : { o: o, v: e.target.checked ? 1 : 0 }; enviar(f.dataset.salvar, d).catch(function () { fa.textContent = 'Sem conexão. Suas respostas serão enviadas ao finalizar.'; }); });
  f.addEventListener('submit', function (e) { var n = marca(); if (n < total && !f.dataset.avisou) { e.preventDefault(); f.dataset.avisou = 1; fa.textContent = (total - n === 1 ? 'Falta 1 questão. ' : 'Faltam ' + (total - n) + ' questões. ') + 'Toque em finalizar de novo para corrigir assim mesmo.'; } });
  marca(); tique(); setInterval(tique, 1000); var pri = qsn.findIndex(function (x) { return !q('input[type=radio]:checked', x); }); vai(pri < 0 ? 0 : pri);
})();

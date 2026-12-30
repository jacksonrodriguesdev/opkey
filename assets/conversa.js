// Conversa ao vivo e chamada 1 a 1.
(function () {
  var D = document, q = function (s, r) { return (r || D).querySelector(s); }, csrf = (q('input[name=csrf]') || {}).value || '';
  function manda(u, d) { var b = new URLSearchParams(d || {}); b.append('csrf', csrf); return fetch(u, { method: 'POST', body: b, headers: { 'X-Opkey': '1' }, keepalive: !!(d && d.acao) }); }

  // ---------- mensagens ----------
  var P = q('[data-papo]');
  if (P) {
    var L = q('[data-papo-l]'), cx = q('.chat-m', P), vis = q('[data-papo-v]'), on = q('[data-papo-on]'), base = on.textContent, ult = +P.dataset.ultimo, lido = +P.dataset.leu, F = q('.papo-f'), er = q('[data-papo-e]'), indo = false, ruim = 0, agora = function () { return Math.random().toString(36).slice(2, 12) + Date.now().toString(36); }, cid = agora();
    var desce = function () { cx.scrollTop = cx.scrollHeight; }, marca = function () { var m = L.lastElementChild; vis.hidden = !(m && m.classList.contains('eu') && +m.dataset.m <= lido); };
    var pega = function () {
      if (indo || D.hidden) return Promise.resolve(); indo = true;
      return fetch(P.dataset.papo + '&desde=' + ult, { headers: { 'X-Opkey': '1' } }).then(function (r) { if (r.status === 401) { on.innerHTML = 'Sua sessão terminou. <a href="/app/entrar">Entrar de novo</a>'; clearInterval(volta); throw 401; } if (!r.ok || r.redirected) throw 0; return r.json(); }).then(function (j) {
        ruim = 0; var fim = cx.scrollHeight - cx.scrollTop - cx.clientHeight < 90; if (j.html) { var z = q('[data-m="0"]', L); if (z) z.remove(); L.insertAdjacentHTML('beforeend', j.html); } (j.apagadas || []).forEach(function (n) { var x = q('.fala[data-m="' + n + '"]', L); if (x) { var p = D.createElement('p'); p.className = 'evento'; p.dataset.m = n; p.textContent = 'Mensagem apagada'; x.replaceWith(p); } }); ult = j.ultimo; lido = j.leu; marca(); on.textContent = base + (j.online ? ', na conversa agora' : ''); if (fim) desce();
      }).catch(function (x) { if (x !== 401 && ++ruim > 1) on.textContent = 'Sem conexão. Tentando de novo…'; }).then(function () { indo = false; });
    };
    L.addEventListener('toggle', function (e) { if (e.target.open && e.target.classList.contains('mais-m')) q('form', e.target).scrollIntoView({ block: 'nearest' }); }, true);
    desce(); marca(); var volta = setInterval(function () { if (ruim > 5 && Math.random() > .25) return; pega(); }, 3000); addEventListener('online', function () { ruim = 0; pega(); });
    var AN = q('[data-antigas]'); if (AN) AN.addEventListener('click', function () { var p = q('[data-m]', L); AN.disabled = true; fetch(P.dataset.papo + '&antes=' + p.dataset.m, { headers: { 'X-Opkey': '1' } }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { var h = cx.scrollHeight - cx.scrollTop; AN.insertAdjacentHTML('afterend', j.html); cx.scrollTop = cx.scrollHeight - h; if (j.mais) AN.disabled = false; else AN.remove(); }).catch(function () { AN.disabled = false; AN.textContent = 'Não carregou. Tocar para tentar de novo'; }); }); D.addEventListener('visibilitychange', pega);
    if (F) {
      var envia = function (fd) { er.textContent = 'Enviando…'; return fetch(F.action, { method: 'POST', body: fd, headers: { 'X-Opkey': '1' } }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.erro || 'Não enviou. Recarregue a página e tente de novo.'); }); }).then(function () { er.textContent = ''; return pega().then(desce); }); };
      F.addEventListener('submit', function (e) { e.preventDefault(); if (F.dataset.indo || (!F.texto.value.trim() && !F.arquivo.files.length)) return; F.dataset.indo = 1; var fd = new FormData(F); fd.append('cid', cid); envia(fd).then(function () { cid = agora(); F.dataset.espera = ''; F.reset(); q('details', F).open = false; F.texto.focus(); }).catch(function (x) { var sem = x instanceof TypeError; F.dataset.espera = sem ? 1 : ''; er.textContent = sem ? 'Sem conexão. Sua mensagem continua aqui e vai assim que a internet voltar.' : x.message; }).then(function () { delete F.dataset.indo; }); });
      addEventListener('online', function () { if (F.dataset.espera) { F.dataset.espera = ''; setTimeout(function () { F.requestSubmit(); }, 800); } });
      var G = q('[data-grava]'), gv = null, tic;
      if (window.MediaRecorder && navigator.mediaDevices) {
        G.hidden = false; G.addEventListener('click', function () {
          if (gv) return gv.stop();
          navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
            var ps = [], t0 = Date.now(), tp = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].filter(function (x) { return MediaRecorder.isTypeSupported(x); })[0]; gv = new MediaRecorder(s, tp ? { mimeType: tp, audioBitsPerSecond: 48000 } : {}); G.classList.add('gravando'); G.setAttribute('aria-label', 'Parar e enviar áudio');
            tic = setInterval(function () { var n = Math.floor((Date.now() - t0) / 1000); er.textContent = 'Gravando ' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') + '. Toque no microfone para enviar.'; if (n >= 600) gv.stop(); }, 500);
            gv.ondataavailable = function (e) { ps.push(e.data); }; gv.onstop = function () { clearInterval(tic); s.getTracks().forEach(function (t) { t.stop(); }); G.classList.remove('gravando'); G.setAttribute('aria-label', 'Gravar áudio'); var bl = new Blob(ps, { type: gv.mimeType }); gv = null; if (Date.now() - t0 < 1000) { er.textContent = 'Áudio curto demais.'; return; } var fd = new FormData(); fd.append('csrf', csrf); fd.append('texto', ''); fd.append('cid', agora()); fd.append('arquivo', bl, 'Audio'); envia(fd).catch(function (x) { er.textContent = x.message; }); }; gv.start();
          }).catch(function () { er.textContent = 'Permita o microfone no navegador para gravar.'; });
        });
      }
    }
  }

  // ---------- chamada ----------
  var H = q('[data-chamada]'); if (!H) return;
  var id = H.dataset.chamada, chamou = H.dataset.chamou === '1', st = q('[data-ch-t]'), av = q('[data-ch-a]'), vo = q('.ch-o'), ve = q('.ch-e'), bt = function (n) { return q('[data-ch="' + n + '"]'); };
  var eu = Math.random().toString(36).slice(2, 10), dele = '', pc = null, meu = null, tela = null, remoto = new MediaStream(), ult = '', fila = [], cand = [], tcand, ligou = 0, inicio = 0, acabou = false, desde = 0, trV = null, trA = null, tentou = 0, vez = 0;
  var camT = null, micT = null;
  function sai() { if (acabou) return; acabou = true; [meu, tela].forEach(function (s) { if (s) s.getTracks().forEach(function (t) { t.stop(); }); }); if (pc) pc.close(); location.replace(H.dataset.volta); }
  function sinal(o) { o.s = eu; return manda('/app/chamada-sinal?id=' + id, { dados: JSON.stringify(o) }).catch(function () {}); }
  function diz(t) { st.textContent = t; }
  function avisa(t) { av.textContent = t; av.hidden = !t; }
  function estado() { var m = micT && micT.enabled, c = !!(tela || (camT && camT.enabled)); bt('mic').classList.toggle('des', !m); bt('mic').setAttribute('aria-pressed', !m); bt('cam').classList.toggle('des', !(camT && camT.enabled)); bt('tela').classList.toggle('lig', !!tela); ve.hidden = !c; }
  function cria() {
    if (pc) pc.close(); cand = []; fila = []; remoto = new MediaStream(); vo.srcObject = remoto; pc = new RTCPeerConnection({ iceServers: JSON.parse(H.dataset.ice) }); desde = Date.now(); var meuPc = pc;
    pc.onicecandidate = function (e) { if (pc !== meuPc || !e.candidate) return; cand.push(e.candidate.toJSON()); clearTimeout(tcand); tcand = setTimeout(function () { if (cand.length) sinal({ t: 'ice', p: dele, v: vez, c: cand.splice(0) }); }, 250); };
    pc.ontrack = function (e) { remoto.addTrack(e.track); var ve2 = function () { H.classList.toggle('com-video', remoto.getVideoTracks().some(function (t) { return !t.muted && t.readyState === 'live'; })); }; e.track.onmute = e.track.onunmute = ve2; ve2(); vo.play().catch(function () { avisa('Toque na tela para ouvir.'); }); };
    pc.onconnectionstatechange = function () { if (pc !== meuPc) return; var s = pc.connectionState; if (s === 'connected') { ligou = Date.now(); inicio = inicio || ligou; tentou = 0; avisa(''); } else if (s === 'failed') { ligou = 0; if (chamou && tentou++ < 3) oferta(); else if (tentou >= 3 || !chamou) avisa('A rede bloqueou a chamada direta. Encerre e use um link do Google Meet.'); } else if (s === 'disconnected') { ligou = 0; diz('Reconectando…'); } };
  }
  function oferta() { cria(); vez++; trA = pc.addTransceiver(micT || 'audio', { direction: 'sendrecv' }); trV = pc.addTransceiver(faixa() || 'video', { direction: 'sendrecv' }); pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { sinal({ t: 'oferta', p: dele, v: vez, d: pc.localDescription }); }).catch(function () { diz('Não consegui conectar.'); }); }
  function faixa() { return tela ? tela.getVideoTracks()[0] : camT; }
  function soltaFila() { var f = fila; fila = []; f.forEach(function (c) { pc.addIceCandidate(c).catch(function () {}); }); }
  function recebe(m) {
    if (m.t === 'ola') { if (chamou) { if (m.s !== dele || !pc) { dele = m.s; oferta(); } } else { dele = m.s; if (!m.r) sinal({ t: 'ola', r: 1 }); } return; }
    if (m.p !== eu) return;
    if (m.t === 'oferta' && !chamou) { dele = m.s; vez = m.v; cria(); var a = pc; pc.setRemoteDescription(m.d).then(function () { var t = a.getTransceivers(); trA = t[0]; trV = t[1]; t.forEach(function (x) { x.direction = 'sendrecv'; }); return Promise.all([trA.sender.replaceTrack(micT), trV.sender.replaceTrack(faixa())]); }).then(function () { return a.createAnswer(); }).then(function (r) { return a.setLocalDescription(r); }).then(function () { sinal({ t: 'resposta', p: dele, v: vez, d: a.localDescription }); soltaFila(); }).catch(function () { diz('Não consegui conectar.'); }); }
    else if (m.t === 'resposta' && chamou && m.v === vez && pc.signalingState === 'have-local-offer') pc.setRemoteDescription(m.d).then(soltaFila).catch(function () {});
    else if (m.t === 'ice' && m.v === vez && pc) m.c.forEach(function (c) { if (pc.remoteDescription) pc.addIceCandidate(c).catch(function () {}); else fila.push(c); });
  }
  var falhas = 0;
  function gira() {
    if (acabou) return;
    fetch('/app/chamada-json?id=' + id + '&desde=' + ult, { headers: { 'X-Opkey': '1' } }).then(function (r) { if (!r.ok || r.redirected) throw 0; return r.json(); }).then(function (j) {
      falhas = 0; if (j.fim) { diz(j.fim === 'recusada' ? 'Chamada recusada.' : j.fim === 'perdida' ? 'Ninguém atendeu.' : 'Chamada encerrada.'); acabou = false; setTimeout(sai, 1500); clearInterval(relogio); return; }
      var nova = ult === ''; ult = j.ultimo; if (nova) sinal({ t: 'ola' }); (j.sinais || []).forEach(function (x) { try { recebe(JSON.parse(x)); } catch (e) { /* sinal inválido */ } });
      if (!ligou) { if (!inicio && chamou && !dele) diz('Chamando…'); else if (inicio && !j.outro) diz('A outra pessoa saiu ou está sem conexão.'); else if (dele) diz(inicio ? 'Reconectando…' : 'Conectando…'); if (pc && dele && Date.now() - desde > 20000 && !inicio) avisa('Está demorando. Se não conectar, encerre e use um link do Google Meet.'); }
      setTimeout(gira, ligou && Date.now() - ligou > 5000 ? 3000 : 1000);
    }).catch(function () { if (++falhas > 20) diz('Sem conexão com a Opkey.'); setTimeout(gira, 2000); });
  }
  var relogio = setInterval(function () { if (!ligou || acabou) return; var s = Math.floor((Date.now() - inicio) / 1000), h = Math.floor(s / 3600); diz((h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0')); }, 500);
  function poeCam(s) { camT = s.getVideoTracks()[0] || camT; if (camT && !tela) ve.srcObject = new MediaStream([camT]); }
  bt('mic').onclick = function () { if (micT) micT.enabled = !micT.enabled; else navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { micT = s.getAudioTracks()[0]; meu.addTrack(micT); if (trA) trA.sender.replaceTrack(micT); avisa(''); estado(); }).catch(function () { avisa('Permita o microfone no navegador.'); }); estado(); };
  bt('cam').onclick = function () { if (camT) { camT.enabled = !camT.enabled; if (trV && !tela) trV.sender.replaceTrack(camT.enabled ? camT : null); return estado(); } navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } }).then(function (s) { poeCam(s); meu.addTrack(camT); if (trV && !tela) trV.sender.replaceTrack(camT); estado(); }).catch(function () { avisa('Permita a câmera no navegador.'); }); };
  function fimTela() { if (!tela) return; tela.getTracks().forEach(function (t) { t.stop(); }); tela = null; var c = camT && camT.enabled ? camT : null; if (trV) trV.sender.replaceTrack(c); ve.srcObject = camT ? new MediaStream([camT]) : null; ve.classList.remove('sem-espelho'); estado(); }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) bt('tela').hidden = true;
  bt('tela').onclick = function () { if (tela) return fimTela(); navigator.mediaDevices.getDisplayMedia({ video: true }).then(function (s) { tela = s; var t = s.getVideoTracks()[0]; t.onended = fimTela; if (trV) trV.sender.replaceTrack(t); ve.srcObject = s; ve.classList.add('sem-espelho'); estado(); }).catch(function () {}); };
  bt('fim').onclick = function () { bt('fim').disabled = true; manda('/app/chamada?id=' + id, { acao: 'encerrar' }).catch(function () {}).then(sai); };
  D.addEventListener('click', function () { if (vo.paused && vo.srcObject) vo.play().then(function () { avisa(''); }).catch(function () {}); });
  meu = new MediaStream(); if (!window.RTCPeerConnection || !navigator.mediaDevices) { diz('Este navegador não faz chamadas. Use um link do Google Meet.'); return; }
  var vd = H.dataset.tipo === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false;
  navigator.mediaDevices.getUserMedia({ audio: true, video: vd }).catch(function (x) { if (!vd) throw x; return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { avisa('Sem câmera. A outra pessoa só vai ouvir você.'); return s; }); }).catch(function () { avisa('Permita câmera e microfone no navegador. Por enquanto, a outra pessoa não vê nem ouve você.'); return new MediaStream(); })
    .then(function (s) { meu = s; micT = s.getAudioTracks()[0] || null; poeCam(s); estado(); diz(chamou ? 'Chamando…' : 'Conectando…'); if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {}); gira(); });
})();

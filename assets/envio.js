// Envio de vídeos longos, em partes, direto para a hospedagem. Se cair, continua de onde parou.
(function () {
  var f = document.querySelector('[data-envio]'); if (!f) return;
  var q = function (s) { return document.querySelector(s); }, est = q('[data-envio-estado]'), barra = q('[data-envio-estado] progress'), txt = q('[data-envio-texto]'), nome = q('[data-envio-nome]'), pausa = q('[data-envio-pausa]');
  var PARTE = 16 * 1048576, CH = 'opk_envios', ativo = null;
  function ler() { try { return JSON.parse(localStorage.getItem(CH)) || {}; } catch (x) { return {}; } }
  function gravar(k, v) { try { var o = ler(); if (v) o[k] = v; else delete o[k]; localStorage.setItem(CH, JSON.stringify(o)); } catch (x) { /* sem armazenamento, só não retoma depois de fechar */ } }
  function pede(d) { var b = new URLSearchParams(d); b.append('csrf', f.querySelector('[name=csrf]').value); return fetch(f.dataset.envio, { method: 'POST', body: b, headers: { 'X-Opkey': '1' } }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.erro || 'Sua sessão pode ter terminado. Recarregue a página e escolha o mesmo arquivo para continuar.'); e.fim = true; throw e; } return j; }); }); }
  function espera(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))); }
  function cab(x, a) { x.setRequestHeader('Tus-Resumable', '1.0.0'); x.setRequestHeader('AuthorizationSignature', a.assinatura); x.setRequestHeader('AuthorizationExpire', a.expira); x.setRequestHeader('VideoId', a.guid); x.setRequestHeader('LibraryId', a.biblioteca); }
  function pedido(met, url, a, hs, corpo, anda) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(); x.open(met, url); cab(x, a); Object.keys(hs || {}).forEach(function (k) { x.setRequestHeader(k, hs[k]); });
      if (anda) x.upload.onprogress = anda; x.onload = function () { if (x.status >= 200 && x.status < 300) ok(x); else { var e = new Error('HTTP ' + x.status); e.st = x.status; no(e); } }; x.onerror = x.ontimeout = function () { no(new Error('rede')); }; x.onabort = function () { var e = new Error('pausa'); e.pausa = true; no(e); };
      if (ativo) ativo.x = x; x.send(corpo || null);
    });
  }
  function duracao(arq) { return new Promise(function (ok) { var v = document.createElement('video'), u = URL.createObjectURL(arq), foi = false, fim = function (d) { if (foi) return; foi = true; URL.revokeObjectURL(u); ok(isFinite(d) && d > 0 ? d : 0); }; v.preload = 'metadata'; v.onloadedmetadata = function () { fim(v.duration); }; v.onerror = function () { fim(0); }; setTimeout(function () { fim(0); }, 8000); v.src = u; }); }
  function tam(n) { return n > 1073741824 ? (n / 1073741824).toFixed(1).replace('.', ',') + ' GB' : Math.round(n / 1048576) + ' MB'; }
  function resta(s) { return s > 5400 ? Math.round(s / 3600) + ' horas' : s > 90 ? Math.round(s / 60) + ' minutos' : 'menos de 2 minutos'; }
  async function envia(arq, a, k, onde) {
    var pos = 0, url = onde, falhas = 0, ini = Date.now(), base = null;
    function mostra(n) { if (base === null) base = n; var p = Math.min(100, n / arq.size * 100), v = (n - base) / ((Date.now() - ini) / 1000); barra.value = p; txt.textContent = Math.floor(p) + '% de ' + tam(arq.size) + (v > 0 && Date.now() - ini > 6000 ? '. Faltam cerca de ' + resta((arq.size - n) / v) : ''); }
    for (;;) {
      if (ativo.parou) { barra.value = pos / arq.size * 100; txt.textContent = 'Pausado em ' + Math.floor(pos / arq.size * 100) + '%.'; await new Promise(function (ok) { ativo.volta = ok; }); ini = Date.now(); base = null; url = url || onde; pos = -1; }
      try {
        if (!url) { var c = await pedido('POST', a.destino, a, { 'Upload-Length': arq.size, 'Upload-Metadata': 'filetype ' + b64(arq.type || 'video/mp4') + ',title ' + b64(a.titulo) }); url = new URL(c.getResponseHeader('Location'), a.destino).href; pos = 0; gravar(k, { id: a.id, url: url }); }
        else if (pos <= 0 || falhas) { var h = await pedido('HEAD', url, a); pos = +h.getResponseHeader('Upload-Offset') || 0; }
        mostra(pos); if (pos >= arq.size) return;
        var de = pos, r = await pedido('PATCH', url, a, { 'Upload-Offset': pos, 'Content-Type': 'application/offset+octet-stream' }, arq.slice(pos, pos + PARTE), function (e) { mostra(de + e.loaded); });
        pos = +r.getResponseHeader('Upload-Offset') || Math.min(arq.size, de + PARTE); falhas = 0; mostra(pos); if (pos >= arq.size) return;
      } catch (x) {
        if (x.pausa) continue;
        if (x.st === 404 || x.st === 410) { gravar(k); var g = new Error('O envio anterior venceu. Toque em Enviar de novo para recomeçar.'); g.fim = true; throw g; }
        if (x.st === 400 || x.st === 401) { if (falhas > 2) { gravar(k); var t = new Error('A hospedagem de vídeos recusou o envio. Avise a gestão.'); t.fim = true; throw t; } a = Object.assign(a, await pede({ acao: 'assinar', id: a.id })); }
        falhas++; txt.textContent = 'A conexão caiu. Tentando de novo…'; await espera(Math.min(30000, 1500 * Math.pow(2, Math.min(falhas, 5)))); ini = Date.now(); base = null;
      }
    }
  }
  pausa.addEventListener('click', function () { if (!ativo) return; if (ativo.parou) { ativo.parou = false; pausa.textContent = 'Pausar'; if (ativo.volta) ativo.volta(); } else { ativo.parou = true; pausa.textContent = 'Continuar'; if (ativo.x) ativo.x.abort(); } });
  addEventListener('beforeunload', function (e) { if (ativo) e.preventDefault(); });
  f.addEventListener('submit', async function (ev) {
    ev.preventDefault(); if (ativo) return; var arq = f.arquivo.files[0]; if (!arq) return; var trava = null, link = '', bt = f.querySelector('.btn');
    ativo = {}; window.opkEnviando = true; est.hidden = false; bt.disabled = true; barra.value = 0; nome.textContent = f.titulo.value; txt.textContent = 'Lendo o arquivo…'; pausa.hidden = false; pausa.textContent = 'Pausar';
    try {
      if (navigator.wakeLock) trava = await navigator.wakeLock.request('screen').catch(function () { return null; });
      var k = [arq.name, arq.size, arq.lastModified].join('|'), ant = ler()[k], a = null;
      if (ant) a = await pede({ acao: 'assinar', id: ant.id }).catch(function () { gravar(k); return null; }); if (a) nome.textContent = a.titulo + ' (continuando)';
      if (!a) a = await pede({ acao: 'novo', titulo: f.titulo.value, area: f.area.value, tamanho: arq.size, duracao: Math.round(await duracao(arq)) });
      await envia(arq, a, k, ant && ant.id === a.id ? ant.url : ''); txt.textContent = 'Finalizando…'; pausa.hidden = true;
      for (var n = 0; ; n++) { try { link = (await pede({ acao: 'enviado', id: a.id })).link; break; } catch (x) { if (x.fim || n > 5) throw x; await espera(3000); } }
      gravar(k); ativo = null; window.opkEnviando = false; location.href = link;
    } catch (x) { ativo = null; window.opkEnviando = false; bt.disabled = false; pausa.hidden = true; txt.textContent = x.fim ? x.message : 'O envio parou. Confira a internet e toque em Enviar de novo, com o mesmo arquivo.'; }
    if (trava) trava.release().catch(function () {});
  });
})();

// Avisos com a Opkey fechada e uma página simples quando não há internet. Não guarda dados do aluno.
var SEM = '<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sem internet | Opkey</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#F2F0F8;color:#17122B;font-family:system-ui,sans-serif;text-align:center"><main style="padding:24px"><h1 style="font-size:26px">Sem internet</h1><p>Confira a conexão e tente de novo.</p><p><a href="" style="display:inline-block;background:#5636E8;color:#fff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:700">Tentar de novo</a></p></main>';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) { if (e.request.mode === 'navigate' && e.request.method === 'GET') e.respondWith(fetch(e.request).catch(function () { return new Response(SEM, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }); })); });
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data.json(); } catch (x) { /* sem conteúdo */ }
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) {
    var u = new URL(d.l || '/app/', self.location.origin).href, vendo = l.some(function (c) { return c.focused && c.visibilityState === 'visible' && c.url.split('#')[0] === u; });
    if (vendo && !d.c) return; return self.registration.showNotification(d.t || 'Opkey', { body: d.x || '', icon: '/images/icone-512.png', tag: d.l || 'opkey', renotify: true, requireInteraction: !!d.c, vibrate: d.c ? [400, 200, 400, 200, 400] : [120], lang: 'pt-BR', data: u });
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close(); var u = e.notification.data || '/app/'; e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) { if (new URL(u).origin !== self.location.origin) return self.clients.openWindow(u); var c = l.filter(function (x) { return x.url.split('#')[0] === u; })[0]; return c ? c.focus() : self.clients.openWindow(u); }));
});

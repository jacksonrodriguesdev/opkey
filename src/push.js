// Avisos no celular e no computador, mesmo com a Opkey fechada (padrão Web Push, sem conta em serviço externo).
const crypto = require('crypto');
const db = require('./banco');
const { url, site, bloqueado, tentativa } = require('./util');
const env = process.env, T = {};
// Só os servidores dos próprios navegadores. Impede que alguém use a Opkey para chamar outros endereços.
const HOSTS = [/^fcm\.googleapis\.com$/, /^[a-z0-9.-]+\.push\.services\.mozilla\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9.-]+\.push\.apple\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/];
const destinoOk = s => { try { const u = new URL(s); if (env.PUSH_TESTE && s.startsWith(env.PUSH_TESTE)) return true; return u.protocol === 'https:' && !u.port && !u.username && s.length < 1000 && HOSTS.some(r => r.test(u.hostname)); } catch { return false; } };
const b64 = b => Buffer.from(b).toString('base64url');
let par = null;
async function chaves() { // criadas uma vez e guardadas no banco
  if (par) return par; const e = crypto.createECDH('prime256v1'); e.generateKeys();
  await db.q("INSERT IGNORE INTO ajustes (chave, valor) VALUES ('push_chaves', ?)", [JSON.stringify({ pub: b64(e.getPublicKey()), pri: b64(e.getPrivateKey().toString('hex').length < 64 ? Buffer.concat([Buffer.alloc(32 - e.getPrivateKey().length), e.getPrivateKey()]) : e.getPrivateKey()) })]);
  return par = JSON.parse(await db.valor("SELECT valor FROM ajustes WHERE chave = 'push_chaves'"));
}
function autoriza(k, destino) {
  const p = Buffer.from(k.pub, 'base64url'), key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: k.pri, x: b64(p.subarray(1, 33)), y: b64(p.subarray(33)) } });
  const t = b64('{"typ":"JWT","alg":"ES256"}') + '.' + b64(JSON.stringify({ aud: new URL(destino).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: site() }));
  return `vapid t=${t}.${b64(crypto.sign('sha256', Buffer.from(t), { key, dsaEncoding: 'ieee-p1363' }))}, k=${k.pub}`;
}
function cifrar(texto, p256dh, auth) { // RFC 8291
  const ua = Buffer.from(p256dh, 'base64url'), e = crypto.createECDH('prime256v1'), as = e.generateKeys(), sal = crypto.randomBytes(16);
  const hk = (ikm, s, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n)), ikm = hk(e.computeSecret(ua), Buffer.from(auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const g = crypto.createCipheriv('aes-128-gcm', hk(ikm, sal, 'Content-Encoding: aes128gcm\0', 16), hk(ikm, sal, 'Content-Encoding: nonce\0', 12)), rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([sal, rs, Buffer.from([as.length]), as, g.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), g.final(), g.getAuthTag()]);
}
// Nunca atrasa nem derruba quem chamou.
function mandar(uid, n) {
  (async () => {
    const l = await db.todos('SELECT a.* FROM aparelhos a JOIN sessoes s ON s.id = a.sessao AND s.expira > NOW() WHERE a.usuario_id = ? LIMIT 10', [uid]); if (!l.length) return; const k = await chaves(), corpo = JSON.stringify({ t: String(n.titulo).slice(0, 120), x: String(n.texto || '').slice(0, 300), l: n.link || '/app/', c: !!n.chamada });
    for (const a of l) try {
      const r = await fetch(a.endereco, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Authorization: autoriza(k, a.endereco), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: n.chamada ? '45' : '86400', Urgency: n.chamada ? 'high' : 'normal' }, body: cifrar(corpo, a.p256dh, a.auth) });
      if ([404, 410].includes(r.status)) await db.q('DELETE FROM aparelhos WHERE id = ?', [a.id]); else if (!r.ok) console.error(`Opkey: aviso no aparelho: HTTP ${r.status}`);
    } catch (x) { console.error('Opkey: aviso no aparelho: ' + x.name); }
  })().catch(x => console.error('Opkey: avisos: ' + x.message));
}
T.aparelho = async c => {
  const j = (o, s = 200) => c.res.status(s).json(o); if (!c.POST) return j({ chave: (await chaves()).pub });
  const en = c.senha('endereco'), a = c.post('acao'); if (a === 'tirar') { await db.q('DELETE FROM aparelhos WHERE usuario_id = ? AND (sessao = ? OR marca = ?)', [c.u.id, c.sid, db.sha(en || '-')]); return j({ ok: true }); }
  if (a === 'teste') { if (await bloqueado('push-t:' + c.u.id, 5, 10)) return j({ erro: 'Espere um pouco para testar de novo.' }, 429); await tentativa('push-t:' + c.u.id); mandar(c.u.id, { titulo: 'Avisos ligados', texto: 'É assim que a Opkey chama você.', link: url('conta') }); return j({ ok: true }); }
  const p = c.post('p256dh', 120), s = c.post('auth', 40); if (!destinoOk(en) || Buffer.from(p, 'base64url').length !== 65 || Buffer.from(s, 'base64url').length !== 16) return j({ erro: 'Este navegador não é compatível com os avisos.' }, 400);
  await db.q('REPLACE INTO aparelhos (usuario_id, sessao, marca, endereco, p256dh, auth, criado) VALUES (?, ?, ?, ?, ?, ?, NOW())', [c.u.id, c.sid, db.sha(en), en, p, s]); j({ ok: true });
};
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { mandar, destinoOk, cifrar }, enumerable: false });

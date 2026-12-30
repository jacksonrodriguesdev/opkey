// Verificação em duas etapas (códigos de 6 números que mudam a cada 30 segundos) e confirmação de e-mail.
const crypto = require('crypto');
const db = require('./banco');
const { e, url, site, igual, emailOk, bloqueado, tentativa } = require('./util');
const { confere } = require('./senha');
const V = require('./ui');
const mail = require('./email');
const { notificar, auditar } = require('./notificar');
const { ic } = V, T = {};

// ---------- código do aplicativo ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const cifra = b => { let s = '', v = 0, n = 0; for (const x of b) { v = (v << 8) | x; n += 8; while (n >= 5) { s += B32[(v >>> (n - 5)) & 31]; n -= 5; } v &= 255; } return n ? s + B32[(v << (5 - n)) & 31] : s; };
const decifra = s => { const o = []; let v = 0, n = 0; for (const x of s) { v = (v << 5) | B32.indexOf(x); n += 5; if (n >= 8) { o.push((v >>> (n - 8)) & 255); n -= 8; } v &= 255; } return Buffer.from(o); };
function codigo(seg, passo) { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(passo)); const h = crypto.createHmac('sha1', decifra(seg)).update(b).digest(), i = h[19] & 15; return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, '0'); }
const passoAgora = () => Math.floor(Date.now() / 30000);
// Aceita o código atual e os vizinhos, por causa de relógio atrasado. Cada código vale uma vez só.
function qual(seg, cod, ultimo) { const p = passoAgora(); for (const x of [p, p - 1, p + 1]) if (x > ultimo && igual(codigo(seg, x), cod)) return x; return 0; }
const reservasNovas = () => Array.from({ length: 8 }, () => { const s = crypto.randomBytes(5).toString('hex'); return s.slice(0, 5) + '-' + s.slice(5); });
const pega = uid => db.um('SELECT * FROM duas_etapas WHERE usuario_id = ?', [uid]);
const ativa = async uid => !!(await pega(uid))?.ativo;
async function valeCodigo(uid, txt) {
  const d = await pega(uid); if (!d) return false; const s = String(txt || '').toLowerCase().replace(/\s/g, '');
  if (/^\d{6}$/.test(s)) { const p = qual(d.segredo, s, Number(d.ultimo)); return !!p && !!(await db.q('UPDATE duas_etapas SET ultimo = ? WHERE usuario_id = ? AND ultimo < ?', [p, uid, p])).affectedRows; }
  const r = s.replace('-', ''); if (!/^[a-f0-9]{10}$/.test(r) || !d.ativo) return false;
  const l = JSON.parse(d.reservas || '[]'), h = db.sha('reserva:' + uid + ':' + r); if (!l.includes(h)) return false;
  return !!(await db.q('UPDATE duas_etapas SET reservas = ? WHERE usuario_id = ? AND reservas = ?', [JSON.stringify(l.filter(x => x !== h)), uid, d.reservas])).affectedRows;
}
// ---------- segunda etapa da entrada ----------
const lacre = async (u, exp) => crypto.createHmac('sha256', await mail.segredo()).update(`etapa:${u.id}:${exp}:${db.sha(u.senha)}`).digest('hex');
const COOKIE = c => ({ httpOnly: true, sameSite: 'lax', secure: site().startsWith('https://'), path: '/app' });
async function pedir(c, u) { const exp = Date.now() + 6e5; c.res.cookie('opk_etapa', `${u.id}.${exp}.${await lacre(u, exp)}`, { ...COOKIE(c), maxAge: 6e5 }); c.ir(url('entrar-codigo')); }
async function entrarCodigo(c) {
  if (c.u) return c.ir(c.depois() || '/app/');
  const m = /(?:^|;\s*)opk_etapa=(\d+)\.(\d+)\.([a-f0-9]{64})/.exec(c.req.headers.cookie || ''), u = m && Number(m[2]) > Date.now() && await db.um('SELECT * FROM usuarios WHERE id = ?', [m[1]]);
  if (!u || !igual(await lacre(u, m[2]), m[3])) { c.res.clearCookie('opk_etapa', COOKIE(c)); c.aviso('O tempo acabou. Entre de novo.', 'erro'); return c.ir(url('entrar')); }
  if (c.POST) {
    if (await bloqueado('etapa:' + u.id, 6, 15)) c.aviso('Muitas tentativas. Aguarde 15 minutos.', 'erro');
    else if (await valeCodigo(u.id, c.post('codigo', 20))) { c.res.clearCookie('opk_etapa', COOKIE(c)); await c.entrar(u); return c.ir(c.depois() || '/app/'); }
    else { await tentativa('etapa:' + u.id); c.aviso('Código incorreto ou já usado. Espere o próximo.', 'erro'); }
  }
  c.fora('Digite o código', `<p>Abra o aplicativo autenticador no seu celular e digite os 6 números da Opkey.</p><form method="post">${c.campo}<label>Código<input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required autofocus></label><button class="btn">Entrar</button></form><p class="mini">Sem o celular? Use um dos códigos de reserva que você guardou.</p><p><a href="${url('entrar')}">Voltar</a></p>`);
}
// ---------- ligar e desligar, em Meu perfil ----------
T['conta-etapas'] = async c => {
  const u = c.u, d = await pega(u.id), aqui = url(c.p), volta = [url('conta'), 'Meu perfil'];
  if (c.POST) {
    const a = c.post('acao'); if (await bloqueado('etapas-c:' + u.id, 10, 15)) { c.aviso('Muitas tentativas. Aguarde 15 minutos.', 'erro'); return c.ir(aqui); } await tentativa('etapas-c:' + u.id);
    if (['comecar', 'desligar', 'reservas'].includes(a) && !await confere(c.senha('atual').slice(0, 300), u.senha)) { c.aviso('Senha atual incorreta.', 'erro'); return c.ir(aqui); }
    if (a === 'comecar' && !d?.ativo) { await db.q("REPLACE INTO duas_etapas (usuario_id, segredo, ativo, ultimo, reservas, criado) VALUES (?, ?, 0, 0, '[]', NOW())", [u.id, cifra(crypto.randomBytes(20))]); return c.ir(aqui); }
    if (a === 'desligar' && d) { await db.q('DELETE FROM duas_etapas WHERE usuario_id = ?', [u.id]); if (d.ativo) { await notificar(u.id, { categoria: 'seguranca', titulo: 'Verificação em duas etapas desligada', texto: 'Se não foi você, troque sua senha agora.', link: url('conta'), botao: 'Ver minha conta', icone: 'escudo' }); await auditar(c, 'Desligou duas etapas', u.nome); } c.aviso('Verificação em duas etapas desligada.'); return c.ir(url('conta')); }
    if ((a === 'confirmar' && d && !d.ativo) || (a === 'reservas' && d?.ativo)) {
      if (a === 'confirmar' && !await valeCodigo(u.id, c.post('codigo', 12))) { c.aviso('Código incorreto. Confira se o relógio do celular está no automático e tente o próximo.', 'erro'); return c.ir(aqui); }
      const l = reservasNovas(); await db.q('UPDATE duas_etapas SET ativo = 1, reservas = ? WHERE usuario_id = ?', [JSON.stringify(l.map(x => db.sha('reserva:' + u.id + ':' + x.replace('-', '')))), u.id]);
      if (a === 'confirmar') { await db.q('DELETE FROM sessoes WHERE usuario_id = ? AND id <> ?', [u.id, c.sid]); await notificar(u.id, { categoria: 'seguranca', titulo: 'Verificação em duas etapas ligada', texto: 'A partir de agora, a entrada pede também o código do seu celular.', link: url('conta'), botao: 'Ver minha conta', icone: 'escudo' }); await auditar(c, 'Ligou duas etapas', u.nome); }
      return c.pagina('Guarde seus códigos de reserva', `${V.bloco('', `<p>Cada código funciona uma vez, se você ficar sem o celular. <b>Eles só aparecem agora.</b> Imprima ou anote em um lugar seguro.</p><ul class="reservas">${l.map(x => `<li><code>${x}</code></li>`).join('')}</ul><div class="acoes"><button class="btn vazio-b" type="button" data-copia="${l.join(' ')}">${ic('link')}Copiar</button><button class="btn vazio-b" type="button" data-imprimir>${ic('imprimir')}Imprimir</button>${V.btn('Já guardei', url('conta'))}</div>`)}`, { volta });
    }
    return c.ir(aqui);
  }
  const senha = V.campo('Senha atual', '<input type="password" name="atual" required autocomplete="current-password">');
  if (d?.ativo) return c.pagina('Duas etapas', `<div class="g2">${V.bloco('Ligada', `<p>A entrada pede sua senha e o código do celular.</p><p class="mini">Códigos de reserva que ainda funcionam: ${JSON.parse(d.reservas || '[]').length} de 8.</p>${V.form(c, aqui, `${senha}<button class="btn vazio-b" name="acao" value="reservas">Gerar códigos novos</button>`)}`, { i: 'certo' })}${V.bloco('Desligar', `<p>Sua conta volta a ser protegida só pela senha.</p>${V.form(c, aqui, `${senha}<button class="btn perigo" name="acao" value="desligar">Desligar</button>`)}`, { i: 'alerta' })}</div>`, { volta });
  if (!d) return c.pagina('Duas etapas', V.bloco('', `<p>Mesmo que alguém descubra sua senha, não entra sem o seu celular.</p><ol class="passo-n"><li>Instale um aplicativo autenticador, como Google Authenticator ou Microsoft Authenticator.</li><li>Confirme sua senha aqui embaixo.</li><li>Leia o código que vai aparecer.</li></ol><p></p>${V.form(c, aqui, `${senha}<button class="btn" name="acao" value="comecar">Começar</button>`)}`), { volta });
  const ot = `otpauth://totp/Opkey:${encodeURIComponent(u.email)}?secret=${d.segredo}&issuer=Opkey&digits=6&period=30`, q = require('./qr')(0, 'M'); q.addData(ot); q.make(); const n = q.getModuleCount(); let p = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p += `M${x + 4} ${y + 4}h1v1h-1z`;
  c.pagina('Duas etapas', `<div class="g2">${V.bloco('1. Leia com o celular', `<svg class="qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Código para o aplicativo autenticador"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#17122B"/></svg><p class="mini">No aplicativo, toque em adicionar conta e aponte a câmera.</p><p>${V.btn('Abrir no aplicativo deste celular', e(ot), { c: 'vazio-b p so-cel' })}</p><p class="mini">Ou digite a chave: <code class="chave-2">${d.segredo.replace(/(.{4})/g, '$1 ').trim()}</code></p>`)}${V.bloco('2. Confirme', `<p>Digite os 6 números que apareceram.</p>${V.form(c, aqui, `${V.campo('Código', '<input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>')}<button class="btn" name="acao" value="confirmar">Ligar</button>`)}`)}</div>`, { volta });
};
// ---------- confirmação e troca de e-mail ----------
const selo = async (uid, em, exp) => crypto.createHmac('sha256', await mail.segredo()).update(`email:${uid}:${em}:${exp}`).digest('base64url').slice(0, 40);
async function mandarEmail(u, em) {
  const exp = Date.now() + 2 * 864e5, q = new URLSearchParams({ u: u.id, m: Buffer.from(em).toString('base64url'), x: exp, t: await selo(u.id, em, exp) }), novo = em !== u.email;
  await mail.enfileirar({ usuario_id: u.id, para: em, categoria: 'seguranca', origem: 'confirma', assunto: novo ? 'Confirme seu novo e-mail na Opkey' : 'Confirme seu e-mail na Opkey', titulo: 'Confirme seu e-mail', texto: `Olá, ${u.nome.split(' ')[0]}. ${novo ? 'Use o botão para trocar o e-mail da sua conta por este.' : 'Use o botão para confirmar que este e-mail é seu. Assim você nunca perde o acesso à conta.'} O link vale 2 dias.\n\nSe não foi você, ignore esta mensagem.`, link: '/app/confirmar?' + q, botao: 'Confirmar e-mail' }); mail.processar();
}
async function confirmar(c) {
  const uid = Number(c.q.u) || 0, em = Buffer.from(String(c.q.m || ''), 'base64url').toString().slice(0, 190), x = String(c.q.x || ''), u = await db.um('SELECT * FROM usuarios WHERE id = ?', [uid]);
  if (!u || !(Number(x) > Date.now()) || !emailOk(em) || !igual(await selo(uid, em, x), String(c.q.t || ''))) return c.simples('Link vencido', 'Entre na sua conta e peça outro em Meu perfil.', 400);
  if (em === u.email && u.email_ok) return c.fora('E-mail confirmado', `<p>Tudo certo com <b>${e(em)}</b>.</p><p><a class="btn" href="/app/">Ir para a Opkey</a></p>`);
  if (c.POST) {
    if (em === u.email) await db.q('UPDATE usuarios SET email_ok = NOW(), email_ruim = 0 WHERE id = ?', [uid]);
    else {
      try { await db.q('UPDATE usuarios SET email = ?, email_ok = NOW(), email_ruim = 0 WHERE id = ? AND email = ?', [em, uid, u.email]); } catch (y) { if (y.code !== 'ER_DUP_ENTRY') throw y; return c.simples('E-mail em uso', 'Já existe outra conta com esse e-mail.', 409); }
      await mail.enfileirar({ usuario_id: uid, para: u.email, categoria: 'seguranca', origem: 'confirma', assunto: 'O e-mail da sua conta mudou', titulo: 'O e-mail da sua conta mudou', texto: `Sua conta na Opkey agora usa ${em}. Se não foi você, fale com o suporte agora.` }); await auditar(c, 'Trocou e-mail', u.nome);
    }
    return c.fora('E-mail confirmado', `<p>Tudo certo com <b>${e(em)}</b>.</p><p><a class="btn" href="/app/">Ir para a Opkey</a></p>`);
  }
  c.fora('Confirmar e-mail', `<p>Confirmar <b>${e(em)}</b> na conta de ${e(u.nome.split(' ')[0])}?</p><form method="post">${c.campo}<button class="btn">Confirmar</button></form>`);
}
T['conta-email'] = async c => {
  const u = c.u, no = t => { c.aviso(t, 'erro'); return c.ir(url('conta')); }; if (!c.POST) return c.ir(url('conta'));
  if (!mail.ligado()) return no('O envio de e-mails ainda não está ligado. Fale com o suporte.'); if (await bloqueado('conf:' + u.id, 4, 60)) return no('Já mandamos alguns e-mails. Confira o spam ou tente em uma hora.');
  if (c.post('acao') === 'reenviar') { if (!u.email_ok) { await tentativa('conf:' + u.id); await mandarEmail(u, u.email); } c.aviso(`Enviamos um link para ${u.email}. Confira também o spam.`); return c.ir(url('conta')); }
  const em = c.post('novo', 190).toLowerCase(); await tentativa('conf:' + u.id); if (!await confere(c.senha('atual').slice(0, 300), u.senha)) return no('Senha atual incorreta.'); if (!emailOk(em) || em === u.email) return no('Confira o e-mail novo.');
  await mandarEmail(u, em); c.aviso(`Enviamos um link para ${em}. A troca só vale depois que você abrir o link.`); c.ir(url('conta')); // não diz se o e-mail já tem conta
};
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { ativa, pedir, entrarCodigo, confirmar, mandarEmail, codigo, decifra }, enumerable: false });

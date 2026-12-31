// Entrar com o Google (OpenID Connect, com state, nonce e PKCE).
//   GOOGLE_CLIENT_ID      termina em .apps.googleusercontent.com
//   GOOGLE_CLIENT_SECRET  a chave secreta do mesmo cliente
// Endereço de retorno para cadastrar no Google: SITE_URL + /app/google-volta
const crypto = require('crypto');
const db = require('./banco');
const { e, url, site, token, igual, emailOk, bloqueado, tentativa } = require('./util');
const { confere } = require('./senha');
const V = require('./ui');
const env = process.env, T = {};
const ligado = () => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const retorno = () => site() + '/app/google-volta';
const AUT = () => (env.GOOGLE_URL_TESTE || 'https://accounts.google.com') + '/o/oauth2/v2/auth', TOK = () => env.GOOGLE_URL_TESTE ? env.GOOGLE_URL_TESTE + '/token' : 'https://oauth2.googleapis.com/token';
const COR = { httpOnly: true, sameSite: 'lax', secure: site().startsWith('https://'), path: '/app' };
const G = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.2-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-7.9-6.2a24 24 0 0 0 0 21.6l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';
const botao = t => ligado() ? `<a class="btn google" href="${url('google')}">${G}${t}</a><p class="ou"><span>ou</span></p>` : '';
const lerCookie = (c, n) => ((c.req.headers.cookie || '').match(new RegExp('(?:^|; )' + n + '=([A-Za-z0-9_.-]{20,200})')) || [])[1] || '';
const s256 = s => crypto.createHash('sha256').update(s).digest('base64url');
const falhou = (c, t = 'Não deu para entrar com o Google. Tente de novo ou use seu e-mail e senha.') => { c.aviso(t, 'erro'); return c.ir(url(c.u ? 'conta' : 'entrar')); };

T.google = async c => {
  if (!ligado()) return falhou(c, 'A entrada com o Google ainda não está ligada.');
  const st = token(16), nc = token(16), vf = token(32); c.res.cookie('opk_google', `${st}.${nc}.${vf}`, { ...COR, maxAge: 6e5 });
  c.res.redirect(302, AUT() + '?' + new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: retorno(), response_type: 'code', scope: 'openid email profile', state: st, nonce: nc, code_challenge: s256(vf), code_challenge_method: 'S256', prompt: 'select_account', hl: 'pt-BR', ...(c.u ? { login_hint: c.u.email } : {}) }));
};
async function troca(cod, vf, nc) {
  const r = await fetch(TOK(), { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: cod, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: retorno(), grant_type: 'authorization_code', code_verifier: vf }) }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id_token) { console.error('Opkey: Google: ' + (j.error || 'HTTP ' + r.status)); return null; }
  // o token vem direto do Google por conexão segura; ainda assim conferimos emissor, destino, validade e nonce
  let p; try { p = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString()); } catch { return null; }
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(p.iss) || p.aud !== env.GOOGLE_CLIENT_ID || !(Number(p.exp) * 1000 > Date.now()) || !igual(String(p.nonce || ''), nc) || !/^\d{5,40}$/.test(String(p.sub || ''))) { console.error('Opkey: Google: resposta recusada'); return null; }
  return { id: String(p.sub), email: String(p.email || '').toLowerCase(), ok: p.email_verified === true || p.email_verified === 'true', nome: String(p.name || '').replace(/[<>\r\n]/g, '').trim().slice(0, 80) };
}
const entra = async (c, u) => { const ET = require('./etapas').pecas; if (await ET.ativa(u.id)) return ET.pedir(c, u); await c.entrar(u); return c.ir(c.depois() || '/app/'); };
const guarda = async (c, g) => { const t = token(32); await db.q('DELETE FROM google_espera WHERE expira < NOW()'); await db.q('INSERT INTO google_espera (id, google_id, email, nome, expira) VALUES (?, ?, ?, ?, NOW() + INTERVAL 20 MINUTE)', [db.sha(t), g.id, g.email, g.nome]); c.res.cookie('opk_gnovo', t, { ...COR, maxAge: 12e5 }); };
const espera = async c => { const t = lerCookie(c, 'opk_gnovo'); return t ? db.um('SELECT * FROM google_espera WHERE id = ? AND expira > NOW()', [db.sha(t)]) : null; };
const liga = (uid, gid) => db.q('UPDATE usuarios SET google_id = ?, email_ok = COALESCE(email_ok, NOW()), email_ruim = 0 WHERE id = ?', [gid, uid]);
T['google-volta'] = async c => {
  const [st, nc, vf] = lerCookie(c, 'opk_google').split('.'); c.res.clearCookie('opk_google', COR); if (!ligado()) return falhou(c); if (c.q.error) return falhou(c, 'Você cancelou a entrada com o Google.');
  if (!st || !vf || !igual(st, String(c.q.state || '')) || typeof c.q.code !== 'string' || c.q.code.length > 600) return falhou(c); if (await bloqueado('google:' + c.req.ip, 60, 15)) return falhou(c, 'Muitas tentativas. Aguarde alguns minutos.'); await tentativa('google:' + c.req.ip);
  let g = null; try { g = await troca(c.q.code, vf, nc); } catch (x) { console.error('Opkey: Google: ' + x.name); } if (!g) return falhou(c); if (!g.ok || !emailOk(g.email)) return falhou(c, 'Sua conta do Google não tem um e-mail confirmado.');
  const dono = await db.um('SELECT * FROM usuarios WHERE google_id = ?', [g.id]);
  if (c.u) { // já está dentro: liga o Google a esta conta
    if (dono && dono.id !== c.u.id) return falhou(c, 'Essa conta do Google já está ligada a outra conta da Opkey.'); await db.q('UPDATE usuarios SET google_id = ?, email_ok = IF(email = ?, COALESCE(email_ok, NOW()), email_ok) WHERE id = ?', [g.id, g.email, c.u.id]);
    await require('./notificar').notificar(c.u.id, { categoria: 'seguranca', titulo: 'Google ligado à sua conta', texto: `A conta ${g.email} agora entra na sua Opkey. Se não foi você, troque a senha e fale com o suporte.`, link: url('conta'), icone: 'escudo' }); c.aviso('Google ligado. Agora você pode entrar com ele.'); return c.ir(url('conta'));
  }
  if (dono) return entra(c, dono);
  const u = await db.um('SELECT * FROM usuarios WHERE email = ?', [g.email]);
  if (u && u.email_ok && !u.google_id) { await liga(u.id, g.id); return entra(c, u); }
  if (u?.google_id) return falhou(c, 'Esta conta da Opkey já está ligada a outra conta do Google. Entre com e-mail e senha.');
  await guarda(c, g); return c.ir(url('google-novo'));
};
// Conta nova, ou conta antiga com e-mail ainda não confirmado: nesse caso pedimos a senha uma vez,
// para ninguém herdar uma conta que outra pessoa abriu com o e-mail dele.
T['google-novo'] = async c => {
  if (c.u) return c.ir('/app/'); const g = await espera(c); if (!g) return falhou(c, 'O tempo acabou. Toque em entrar com o Google de novo.'); const u = await db.um('SELECT * FROM usuarios WHERE email = ?', [g.email]), limpa = async () => { await db.q('DELETE FROM google_espera WHERE id = ?', [g.id]); c.res.clearCookie('opk_gnovo', COR); };
  if (u) {
    if (c.POST) {
      if (await bloqueado('login:' + g.email, 8, 15)) c.aviso('Muitas tentativas. Aguarde 15 minutos ou redefina a senha.', 'erro');
      else if (await confere(c.senha('senha').slice(0, 300), u.senha)) { await liga(u.id, g.google_id); await limpa(); return entra(c, u); }
      else { await tentativa('login:' + g.email); c.aviso('Senha incorreta.', 'erro'); }
    }
    return c.fora('Você já tem conta', `<p>Já existe uma conta com <b>${e(g.email)}</b>. Digite a senha dela uma vez para ligar o Google. Depois, é só tocar no botão.</p><form method="post">${c.campo}<label>Senha<input type="password" name="senha" required autocomplete="current-password"></label><button class="btn">Ligar e entrar</button></form><p><a href="${url('esqueci')}">Esqueci minha senha</a></p>`);
  }
  const nome = c.POST ? c.post('nome', 80) : g.nome;
  if (c.POST) {
    const ln = require('./cadastro').pecas.lerNome(nome); if (ln.erro) c.aviso(ln.erro, 'erro'); else if (!c.b.maior) c.aviso('A Opkey é só para maiores de 18 anos.', 'erro'); else if (!c.b.aceite) c.aviso('Leia e aceite os termos para continuar.', 'erro');
    else { try { const r = await db.q("INSERT INTO usuarios (nome, email, senha, google_id, email_ok, aceite, criado) VALUES (?, ?, '', ?, NOW(), NOW(), NOW())", [ln.v, g.email, g.google_id]); await limpa(); return require('./conta').chegou(c, { id: r.insertId, nome: ln.v, email: g.email }, true); } catch (x) { if (x.code !== 'ER_DUP_ENTRY') throw x; return c.ir(url('google-novo')); } }
  }
  c.fora('Falta só confirmar', `<p>Entrando como <b>${e(g.email)}</b>.</p><form method="post">${c.campo}<label>Nome e sobrenome<input name="nome" value="${e(nome)}" required maxlength="80" autocomplete="name"></label><label class="marcar"><input type="checkbox" name="maior" value="1" required> Tenho 18 anos ou mais</label><label class="marcar"><input type="checkbox" name="aceite" value="1" required> <span>Li e aceito os <a href="${url('termos')}" target="_blank">termos de uso</a> e a <a href="${url('privacidade')}" target="_blank">política de privacidade</a></span></label><button class="btn">Criar conta</button></form>`);
};
// Em Meu perfil
const cartao = c => { const u = c.u; if (!ligado() && !u.google_id) return ''; return V.bloco('Entrar com o Google', `<p>${u.google_id ? V.selo('verde', 'Ligado') : V.selo('cinza', 'Desligado')}</p><p>${u.google_id ? 'Você pode entrar tocando no botão do Google.' : 'Ligue para entrar sem digitar senha.'}</p>${u.google_id ? u.senha ? V.form(c, url('conta-google'), '<button class="btn vazio-b p">Desligar</button>') : '<p class="mini">Para desligar, crie antes uma senha.</p>' : `<a class="btn vazio-b" href="${url('google')}">${G}Ligar minha conta do Google</a>`}`, { i: 'link' }); };
const desliga = async c => { if (c.POST && c.u.google_id) { if (!c.u.senha) c.aviso('Crie uma senha antes de desligar o Google.', 'erro'); else { await db.q('UPDATE usuarios SET google_id = NULL WHERE id = ?', [c.u.id]); c.aviso('Google desligado desta conta.'); } } return c.ir(url('conta')); };
async function testar() { // o Google recusa o código falso; se recusar o cliente, a chave está errada
  const r = await fetch(TOK(), { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: 'teste', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: retorno(), grant_type: 'authorization_code' }) }).catch(() => null), j = r ? await r.json().catch(() => ({})) : null;
  return !j ? 'sem' : j.error === 'invalid_client' || j.error === 'unauthorized_client' ? 'chave' : j.error === 'redirect_uri_mismatch' ? 'volta' : 'ok';
}
module.exports = { rotas: T, ligado, retorno, botao, cartao, desliga, testar };

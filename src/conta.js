const db = require('./banco');
const { e, url, site, token, emailOk, senhaOk, ajustes, bloqueado, tentativa, enviarEmail } = require('./util');
const { hashSenha, confere } = require('./senha');
const { empresaOk } = require('./regras');
const legal = require('./legal');
const T = {};
const dentro = c => { if (c.u) c.ir(url('painel')); return !!c.u; };
const SENHA = 'A senha precisa ter 8 caracteres ou mais.';

T.sair = async c => { if (c.POST) await c.sair(); c.ir('/'); };
T.termos = async c => c.fora('Termos de uso', legal.termos(await ajustes(), await empresaOk()));
T.privacidade = async c => c.fora('Política de privacidade', legal.privacidade(await ajustes(), await empresaOk()));

T.entrar = async c => {
  if (dentro(c)) return;
  const em = c.post('email', 190).toLowerCase(), rede = c.req.ip;
  if (c.POST) {
    if (await bloqueado('login:' + em, 8, 15) || await bloqueado('login-rede:' + rede, 300, 15)) c.aviso('Muitas tentativas. Aguarde 15 minutos ou redefina a senha.', 'erro');
    else {
      const u = await db.um('SELECT * FROM usuarios WHERE email = ?', [em]);
      if (await confere(c.senha('senha').slice(0, 300), u?.senha)) { await c.entrar(u); await db.q('DELETE FROM tentativas WHERE chave = ?', [db.sha('login:' + em)]); return c.ir(url('painel')); }
      await tentativa('login:' + em); await tentativa('login-rede:' + rede); c.aviso('E-mail ou senha incorretos.', 'erro');
    }
  }
  c.fora('Entrar', `<form method="post">${c.campo}<label>E-mail<input type="email" name="email" value="${e(em)}" required autocomplete="email"></label><label>Senha<input type="password" name="senha" required autocomplete="current-password"></label><button class="btn">Entrar</button></form><p><a href="${url('esqueci')}">Esqueci minha senha</a></p><p>Ainda não tem conta? <a href="${url('cadastro')}">Criar conta grátis</a></p>`);
};
T.cadastro = async c => {
  if (dentro(c)) return;
  const n = c.post('nome', 80), em = c.post('email', 200).toLowerCase();
  if (c.POST) {
    const s = c.senha('senha'); let er = '';
    if (await bloqueado('cad:' + c.req.ip, 60, 60)) er = 'Muitos cadastros seguidos. Tente mais tarde.';
    else if (n.length < 2) er = 'Escreva seu nome.';
    else if (!emailOk(em)) er = 'Confira o e-mail.';
    else if (!senhaOk(s)) er = SENHA;
    else if (!c.b.maior) er = 'A Opkey é só para maiores de 18 anos.';
    else if (!c.b.aceite) er = 'Leia e aceite os termos para continuar.';
    else {
      await tentativa('cad:' + c.req.ip);
      try { const r = await db.q('INSERT INTO usuarios (nome, email, senha, aceite, criado) VALUES (?, ?, ?, NOW(), NOW())', [n, em, await hashSenha(s)]); await c.entrar({ id: r.insertId }); c.aviso('Conta criada. Comece com um simulado rápido de 10 questões.'); return c.ir(url('painel')); }
      catch (x) { if (x.code !== 'ER_DUP_ENTRY') throw x; er = 'Já existe uma conta com esse e-mail. Entre ou redefina a senha.'; }
    }
    c.aviso(er, 'erro');
  }
  c.fora('Criar conta grátis', `<form method="post">${c.campo}<label>Nome<input name="nome" value="${e(n)}" required maxlength="80" autocomplete="name"></label><label>E-mail<input type="email" name="email" value="${e(em)}" required autocomplete="email"></label><label>Senha (8 ou mais caracteres)<input type="password" name="senha" minlength="8" maxlength="72" required autocomplete="new-password"></label><label class="marcar"><input type="checkbox" name="maior" value="1" required> Tenho 18 anos ou mais</label><label class="marcar"><input type="checkbox" name="aceite" value="1" required> <span>Li e aceito os <a href="${url('termos')}" target="_blank">termos de uso</a> e a <a href="${url('privacidade')}" target="_blank">política de privacidade</a></span></label><button class="btn">Criar conta</button></form><p>Já tem conta? <a href="${url('entrar')}">Entrar</a></p>`);
};
T.esqueci = async c => {
  if (dentro(c)) return;
  if (c.POST) {
    const em = c.post('email', 190).toLowerCase();
    if (!await bloqueado('esq:' + em, 3, 60) && !await bloqueado('esq-rede:' + c.req.ip, 100, 60)) {
      await tentativa('esq:' + em); await tentativa('esq-rede:' + c.req.ip);
      const u = await db.um('SELECT * FROM usuarios WHERE email = ?', [em]);
      if (u) {
        const t = token(32); await db.q('REPLACE INTO redefinir VALUES (?, ?, NOW() + INTERVAL 1 HOUR)', [u.id, db.sha(t)]);
        // sem esperar o envio, para a resposta não revelar se o e-mail existe
        enviarEmail(em, 'Redefinir sua senha na Opkey', `Olá, ${u.nome}.\n\nPara criar uma nova senha, abra este link em até 1 hora:\n${site()}/app/redefinir?t=${t}\n\nSe você não pediu, ignore esta mensagem. Sua senha continua a mesma.\n\nOpkey`);
      }
    }
    c.aviso('Se houver uma conta com esse e-mail, o link chega em alguns minutos. Confira também o spam.'); return c.ir(url('entrar'));
  }
  c.fora('Redefinir senha', `<p>Informe o e-mail da sua conta para receber o link.</p><form method="post">${c.campo}<label>E-mail<input type="email" name="email" required autocomplete="email"></label><button class="btn">Enviar link</button></form><p><a href="${url('entrar')}">Voltar</a></p>`);
};
T.redefinir = async c => {
  const r = await db.um('SELECT * FROM redefinir WHERE token = ? AND expira > NOW()', [db.sha(String(c.q.t || ''))]);
  if (!r) return c.simples('Link vencido', 'Peça um novo link em "Esqueci minha senha".');
  if (c.POST) {
    const s = c.senha('senha');
    if (!senhaOk(s)) c.aviso(SENHA, 'erro');
    else { await db.q('UPDATE usuarios SET senha = ? WHERE id = ?', [await hashSenha(s), r.usuario_id]); await db.q('DELETE FROM redefinir WHERE usuario_id = ?', [r.usuario_id]); await db.q('DELETE FROM sessoes WHERE usuario_id = ?', [r.usuario_id]); c.aviso('Senha trocada. Entre com a nova.'); return c.ir(url('entrar')); }
  }
  c.fora('Criar nova senha', `<form method="post">${c.campo}<label>Nova senha<input type="password" name="senha" minlength="8" maxlength="72" required autocomplete="new-password"></label><button class="btn">Salvar senha</button></form>`);
};
module.exports = T;

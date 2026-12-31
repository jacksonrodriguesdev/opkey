const db = require('./banco');
const { e, url, site, dataBr, token, emailOk, senhaOk, ajustes, bloqueado, tentativa } = require('./util');
const { hashSenha, confere } = require('./senha');
const { empresaOk } = require('./regras');
const legal = require('./legal');
const mail = require('./email');
const V = require('./ui');
const { equipe, CATEGORIAS } = require('./notificar');
const { mandar } = require('./automacoes');
const ET = require('./etapas').pecas;
const CD = require('./cadastro').pecas;
const GO = require('./google');
const T = {};
const dentro = c => { if (c.u) c.ir(c.depois() || '/app/'); return !!c.u; };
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
      if (await confere(c.senha('senha').slice(0, 300), u?.senha)) { await db.q('DELETE FROM tentativas WHERE chave = ?', [db.sha('login:' + em)]); if (await ET.ativa(u.id)) return ET.pedir(c, u); await c.entrar(u); return c.ir(c.depois() || '/app/'); }
      await tentativa('login:' + em); await tentativa('login-rede:' + rede); c.aviso('E-mail ou senha incorretos.', 'erro');
    }
  }
  c.fora('Entrar', `${GO.botao('Entrar com o Google')}<form method="post">${c.campo}<label>E-mail<input type="email" name="email" value="${e(em)}" required autocomplete="email"></label><label>Senha<input type="password" name="senha" required autocomplete="current-password"></label><button class="btn">Entrar</button></form><p><a href="${url('esqueci')}">Esqueci minha senha</a></p><p>Ainda não tem conta? <a href="${url('cadastro')}">Criar conta grátis</a></p>`);
};
// Primeiros passos de toda conta nova, criada com senha ou com o Google
async function chegou(c, u, google) {
  await c.entrar(u); if (mail.ligado() && !google) await ET.mandarEmail(u, u.email); await mandar('boas_vindas', u.id, 'unica', {}, { link: '/app/painel', botao: 'Começar agora', icone: 'presente' });
  await equipe([], { categoria: 'novidades', titulo: 'Novo aluno: ' + u.nome, texto: `Acabou de criar a conta grátis${google ? ' com o Google' : ''}.`, link: url('admin-aluno', { id: u.id }), icone: 'usuarios' });
  if (await CD.falta(u)) return c.ir(url('completar')); if (c.depois()) return c.ir(c.depois()); c.aviso('Conta criada. Comece com um simulado rápido de 10 questões.'); return c.ir(url('painel'));
}
// Só o domínio chega aqui, para sugerir a correção de um erro de digitação
T['confere-email'] = async c => { const s = CD.sugere('a@' + String(c.q.e || '').toLowerCase().slice(0, 100)); c.res.json({ dominio: s ? s.split('@')[1] : '' }); };
T.cadastro = async c => {
  if (dentro(c)) return; const cv = c.convite && await db.um('SELECT nome, email FROM convites WHERE token = ? AND usado IS NULL', [c.convite]);
  const n = c.post('nome', 80) || cv?.nome || '', em = c.post('email', 200).toLowerCase() || cv?.email || '';
  if (c.POST) {
    const s = c.senha('senha'); let er = '';
    if (await bloqueado('cad:' + c.req.ip, 60, 60)) er = 'Muitos cadastros seguidos. Tente mais tarde.';
    else if (CD.lerNome(n).erro) er = CD.lerNome(n).erro;
    else if (!emailOk(em)) er = 'Confira o e-mail.';
    else if (!senhaOk(s)) er = SENHA;
    else if (er = await CD.recebe(em)) { /* domínio que não recebe e-mail */ }
    else if (!c.b.maior) er = 'A Opkey é só para maiores de 18 anos.';
    else if (!c.b.aceite) er = 'Leia e aceite os termos para continuar.';
    else {
      await tentativa('cad:' + c.req.ip);
      try { const r = await db.q('INSERT INTO usuarios (nome, email, senha, aceite, criado) VALUES (?, ?, ?, NOW(), NOW())', [CD.lerNome(n).v, em, await hashSenha(s)]); return await chegou(c, { id: r.insertId, nome: CD.lerNome(n).v, email: em, papel: 'aluno' }); }
      catch (x) { if (x.code !== 'ER_DUP_ENTRY') throw x; er = 'Já existe uma conta com esse e-mail. Entre ou redefina a senha.'; }
    }
    c.aviso(er, 'erro');
  }
  c.fora('Criar conta grátis', `${GO.botao('Criar conta com o Google')}<form method="post">${c.campo}<label>Nome e sobrenome<input name="nome" value="${e(n)}" required maxlength="80" autocomplete="name"></label><label>E-mail<input type="email" name="email" value="${e(em)}" required autocomplete="email" data-email><span data-email-t role="status"></span></label><label>Senha (8 ou mais caracteres)<input type="password" name="senha" minlength="8" maxlength="72" required autocomplete="new-password" data-senha></label><span data-forca role="status"></span><label class="marcar"><input type="checkbox" name="maior" value="1" required> Tenho 18 anos ou mais</label><label class="marcar"><input type="checkbox" name="aceite" value="1" required> <span>Li e aceito os <a href="${url('termos')}" target="_blank">termos de uso</a> e a <a href="${url('privacidade')}" target="_blank">política de privacidade</a></span></label><button class="btn">Criar conta</button></form><p>Já tem conta? <a href="${url('entrar')}">Entrar</a></p><script src="/app/cadastro.js?v=${V.VERSAO}"></script>`);
};
T.esqueci = async c => {
  if (dentro(c)) return;
  if (c.POST) {
    if (!mail.ligado()) { c.aviso('O envio de e-mails está em manutenção. Peça ajuda pelo WhatsApp (53) 99942-8130.', 'erro'); return c.ir(url('entrar')); }
    const em = c.post('email', 190).toLowerCase();
    if (!await bloqueado('esq:' + em, 3, 60) && !await bloqueado('esq-rede:' + c.req.ip, 100, 60)) {
      await tentativa('esq:' + em); await tentativa('esq-rede:' + c.req.ip);
      const u = await db.um('SELECT * FROM usuarios WHERE email = ?', [em]);
      if (u) {
        const t = token(32); await db.q('REPLACE INTO redefinir VALUES (?, ?, NOW() + INTERVAL 1 HOUR)', [u.id, db.sha(t)]);
        await mail.enfileirar({ usuario_id: u.id, para: u.email, categoria: 'seguranca', origem: 'senha', assunto: 'Redefinir sua senha na Opkey', titulo: 'Criar uma nova senha', texto: `Olá, ${u.nome.split(' ')[0]}. Use o botão em até 1 hora para criar uma nova senha.\n\nSe você não pediu, ignore esta mensagem. Sua senha continua a mesma.`, link: `/app/redefinir?t=${t}`, botao: 'Criar nova senha' });
        mail.processar(); // sem esperar, para a resposta não revelar se o e-mail existe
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
    else { await db.q('UPDATE usuarios SET senha = ? WHERE id = ?', [await hashSenha(s), r.usuario_id]); await db.q('DELETE FROM redefinir WHERE usuario_id = ?', [r.usuario_id]); await db.q('DELETE FROM sessoes WHERE usuario_id = ?', [r.usuario_id]); await require('./notificar').notificar(r.usuario_id, { categoria: 'seguranca', titulo: 'Sua senha foi trocada', texto: 'Se não foi você, redefina a senha agora e fale com o suporte.', link: '/app/suporte', botao: 'Falar com o suporte', icone: 'escudo' }); c.aviso('Senha trocada. Entre com a nova.'); return c.ir(url('entrar')); }
  }
  c.fora('Criar nova senha', `<form method="post">${c.campo}<label>Nova senha<input type="password" name="senha" minlength="8" maxlength="72" required autocomplete="new-password"></label><button class="btn">Salvar senha</button></form>`);
};
const baixa = async (uid, cat) => { if (Object.hasOwn(CATEGORIAS, cat) && !mail.FIXAS.includes(cat)) await db.q('INSERT INTO preferencias (usuario_id, categoria, painel, email) SELECT id, ?, 1, 0 FROM usuarios WHERE id = ? ON DUPLICATE KEY UPDATE email = 0', [cat, uid]); };
T.descadastro = async c => {
  const { u, c: cat, t } = c.q; if (!await mail.baixaOk(String(u || ''), String(t || '')) || !Object.hasOwn(CATEGORIAS, String(cat))) return c.simples('Link inválido', 'Abra o link direto do e-mail, ou mude suas preferências em Meu perfil.', 400);
  if (c.POST) { await baixa(Number(u), cat); return c.fora('Pronto', `<p>Você não recebe mais e-mails de <b>${e(CATEGORIAS[cat][0])}</b>. Os avisos continuam no painel.</p><p>${V.btn('Ir para a Opkey', '/app/')}</p>`); }
  c.fora('Parar de receber', `<p>Quer parar de receber e-mails de <b>${e(CATEGORIAS[cat][0])}</b>?</p><form method="post">${c.campo}<button class="btn">Parar de receber</button></form>`);
};
// Certificado: página pública, para quem quiser conferir a autenticidade
T.certificado = async c => {
  const x = await db.um('SELECT * FROM certificados WHERE codigo = ? AND revogado IS NULL', [String(c.q.c || '').toUpperCase().slice(0, 20)]);
  if (!x) return c.simples('Certificado não encontrado', 'Confira o código e tente de novo.', 404);
  c.fora('Certificado de conclusão', `<p>A Opkey certifica que</p><p class="nome-c">${e(x.nome)}</p><p>concluiu o curso livre online</p><h2>${e(x.titulo)}</h2><p>com carga horária estimada de ${Math.max(1, Math.round(x.minutos / 60))} ${Math.round(x.minutos / 60) > 1 ? 'horas' : 'hora'}, em ${dataBr(x.emitido)}.</p>${V.chave(100, 'Curso concluído', 30)}<p class="mini">Código ${e(x.codigo)}. Confira em ${e(site().replace(/^https?:\/\//, ''))}/app/certificado?c=${e(x.codigo)}<br>Curso livre, sem equivalência a curso técnico ou de graduação.</p><p class="nao-imprime"><button class="btn" type="button" data-imprimir>${V.ic('imprimir')}Imprimir ou salvar em PDF</button></p><script src="/app/app.js?v=${V.VERSAO}"></script>`, 200, { c: 'cert', tema: 'claro' });
};
module.exports = { rotas: T, baixa, chegou };

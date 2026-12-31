// Gestão: painel de conexões, com testes de verdade em cada serviço, e cópia de segurança.
const db = require('./banco');
const { e, url, site, dataBr, quando, ts, ajustes, bloqueado, tentativa } = require('./util');
const { confere } = require('./senha');
const R = require('./regras');
const M = require('./mp');
const V = require('./ui');
const mail = require('./email');
const copia = require('./copia');
const { auditar } = require('./notificar');
const { ic } = V, env = process.env, T = {};
const tam = n => n > 1073741824 ? (n / 1073741824).toFixed(1).replace('.', ',') + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const chama = async (u, h) => { try { const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(8000) }); return { st: r.status, j: await r.json().catch(() => ({})) }; } catch { return { st: 0, j: {} }; } };
// Cada teste devolve [situação, texto, link]. Situação: ok, falta, erro ou info.
const TESTES = {
  banco: async () => { const ms = await db.ping(), x = await db.um('SELECT VERSION() v, COALESCE(SUM(DATA_LENGTH + INDEX_LENGTH), 0) b FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'); return ms === null ? ['erro', 'Não respondeu'] : [ms > 800 ? 'erro' : 'ok', `Respondeu em ${ms} ms${ms > 800 ? ', acima do normal' : ''}. ${tam(Number(x.b))} usados`]; },
  rotina: async a => { const ult = Number(a.ciclo || 0), er = a.rotina_erro && JSON.parse(a.rotina_erro), rec = er && ts(er.quando) > Date.now() - 864e5; if (!ult || Date.now() / 1000 - ult > 300) return ['erro', ult ? `Parada desde ${dataBr(require('./util').sql(ult * 1000), true)}` : 'Ainda não rodou']; return rec ? ['erro', `Falha em ${e(er.parte)}, ${quando(er.quando)}: ${e(er.texto)}`] : ['ok', 'Lembretes, conferências e envios rodam a cada minuto']; },
  site: async () => { const s = site(); return s.startsWith('https://') ? ['ok', `${e(s)}, com conexão segura`] : ['erro', `SITE_URL está como ${e(s)}. Deve começar com https://`]; },
  mp: async a => {
    const p = url('admin-mp'); if (!env.MP_ACCESS_TOKEN || !env.MP_WEBHOOK_SECRET) return ['falta', 'Faltam as chaves. Os botões de compra levam ao WhatsApp', p]; const k = await M.conta(); if (!k) return ['erro', 'O Mercado Pago não aceitou a chave ou está fora do ar', p];
    if (!await R.empresaOk()) return ['falta', 'Chave aceita. Faltam os dados da empresa em Ajustes', url('admin-ajustes')]; if (a.mp_recusado && a.mp_recusado > (a.mp_aviso || '')) return ['erro', 'Um aviso foi recusado. A assinatura secreta não confere', p];
    return [k.teste ? 'falta' : 'ok', `Conta ${e(k.nome)}${k.teste ? ', de teste: nada é cobrado de verdade' : ''}. ${a.mp_aviso ? 'Último aviso ' + quando(a.mp_aviso) : 'Nenhum aviso recebido ainda'}`, p];
  },
  email: async () => {
    const p = url('admin-emails'); if (!mail.ligado()) return ['falta', 'Faltam RESEND_API_KEY e EMAIL_REMETENTE', p]; const r = await chama((env.RESEND_API_URL || 'https://api.resend.com').replace(/\/+$/, '') + '/domains', { Authorization: 'Bearer ' + env.RESEND_API_KEY }), n = await db.um("SELECT COALESCE(SUM(status = 'fila'), 0) f, COALESCE(SUM(status IN ('falha', 'devolvido', 'spam') AND criado > NOW() - INTERVAL 7 DAY), 0) r FROM emails");
    const q = `${n.f} na fila, ${n.r} com problema em 7 dias`, dom = (/@([^>\s]+)/.exec(env.EMAIL_REMETENTE) || [])[1], l = r.j.data; if (r.st === 401 && r.j.name === 'restricted_api_key') return ['ok', `Chave só de envio, aceita. ${q}`, p]; if (r.st !== 200) return ['erro', r.st ? 'O Resend não aceitou a chave' : 'O Resend não respondeu', p];
    const d = Array.isArray(l) && l.find(x => x.name === dom); return !d ? ['erro', `O domínio ${e(dom)} não está cadastrado no Resend`, p] : d.status !== 'verified' ? ['erro', `O domínio ${e(dom)} ainda não foi verificado no Resend`, p] : [Number(n.r) > 20 ? 'erro' : 'ok', `Domínio ${e(dom)} verificado. ${q}`, p];
  },
  videos: async () => { const p = url('admin-videos'), B = require('./video').pecas; if (!B.ligado()) return ['falta', 'Faltam as chaves do Bunny. Links do YouTube e do Vimeo funcionam', p]; return await B.testar() ? ['ok', 'O Bunny aceitou as chaves', p] : ['erro', 'O Bunny não aceitou as chaves ou está fora do ar', p]; },
  tutor: async () => { if (!env.ANTHROPIC_API_KEY) return ['falta', 'Falta ANTHROPIC_API_KEY']; const r = await chama((env.ANTHROPIC_API_URL || 'https://api.anthropic.com').replace(/\/+$/, '') + '/v1/models?limit=1', { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }); return r.st === 200 ? ['ok', 'Chave aceita'] : ['erro', r.st ? 'A Anthropic não aceitou a chave' : 'A Anthropic não respondeu']; },
  google: async () => { const G = require('./google'); if (!G.ligado()) return ['falta', `Faltam GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET. Endereço de retorno para cadastrar no Google: ${e(G.retorno())}`]; const r = await G.testar(); return r === 'ok' ? ['ok', 'O Google aceitou as chaves'] : ['erro', r === 'chave' ? 'O Google não reconhece o cliente. Confira as duas chaves' : r === 'volta' ? `Cadastre no Google o endereço de retorno ${e(G.retorno())}` : 'O Google não respondeu']; },
  cep: async () => { const r = await require('./cadastro').pecas.buscaCep('96200370'); return r?.cidade ? ['ok', `Respondeu: ${e(r.cidade)}, ${e(r.uf)}`] : ['erro', 'O ViaCEP e a BrasilAPI não responderam. O aluno preenche à mão']; },
  avisos: async () => { const n = await db.valor('SELECT COUNT(*) FROM aparelhos a JOIN sessoes s ON s.id = a.sessao AND s.expira > NOW()'); return ['ok', `Prontos. ${n} ${n === 1 ? 'aparelho recebe' : 'aparelhos recebem'} avisos`, url('conta') + '#aparelho']; },
  chamadas: async () => env.TURN_URL ? ['ok', 'Servidor de apoio cadastrado'] : ['info', 'Funcionam na maioria das redes. Algumas bloqueiam; nesse caso, use o Meet'],
  copia: async a => { const p = url('admin-copia'), h = a.copia_feita; return h && ts(h) > Date.now() - 2 * 864e5 ? ['ok', `Última ${quando(h)}`, p] : ['erro', h ? `Última em ${dataBr(h)}` : 'Nenhuma cópia feita ainda', p]; },
  contas: async () => { const n = await db.um('SELECT COUNT(*) t, COALESCE(SUM(d.ativo = 1), 0) s FROM usuarios u LEFT JOIN duas_etapas d ON d.usuario_id = u.id WHERE u.admin = 1'); return Number(n.s) >= n.t ? ['ok', 'Todas as contas da gestão usam duas etapas'] : ['falta', `${n.t - n.s} de ${n.t} contas da gestão sem verificação em duas etapas`, url('conta-etapas')]; },
};
const NOMES = { banco: 'Banco de dados', rotina: 'Rotina automática', site: 'Endereço do site', copia: 'Cópia de segurança', contas: 'Proteção da gestão', mp: 'Mercado Pago', email: 'E-mails (Resend)', videos: 'Vídeos (Bunny)', tutor: 'Tutor com IA (Anthropic)', google: 'Entrar com o Google', cep: 'Busca de CEP', avisos: 'Avisos no celular', chamadas: 'Chamadas de voz e vídeo' };
const ST = { ok: ['certo', 'verde', 'Funcionando'], falta: ['alerta', 'sol', 'Falta ligar'], erro: ['alerta', 'erro', 'Com problema'], info: ['info', 'cinza', 'Opcional'] };
T['admin-conexoes'] = async c => {
  require('./util').limparAjustes(); const a = await ajustes(), r = Object.fromEntries(await Promise.all(Object.keys(NOMES).map(async k => { try { return [k, await TESTES[k](a)]; } catch (x) { console.error(`Opkey: teste ${k}: ${x.message}`); return [k, ['erro', 'O teste falhou. Tente de novo']]; } }))), n = s => Object.values(r).filter(x => x[0] === s).length;
  const li = ks => V.lista(ks.map(k => { const [s, t, h] = r[k], [i, cor, nm] = ST[s]; return V.linha({ i, t: NOMES[k], href: h, s: t, d: V.selo(cor, nm) }); })), pd = await M.pendencias();
  c.pagina('Conexões', `<div class="g3 fixo">${V.num(n('ok'), 'funcionando', { i: 'certo' })}${V.num(n('falta'), 'para ligar', { i: 'relogio' })}${V.num(n('erro'), 'com problema', { i: 'alerta', c: n('erro') ? 'alerta' : '' })}</div><div class="g2">${V.bloco('Plataforma', li(['banco', 'rotina', 'site', 'copia', 'contas']), { i: 'escudo' })}${V.bloco('Serviços', li(['mp', 'email', 'google', 'cep', 'videos', 'tutor', 'avisos', 'chamadas']), { i: 'link' })}</div>${V.bloco('Pagamentos e acessos', pd.length ? `<p>Estes casos precisam de alguém da gestão.</p>${V.lista(pd.map(x => V.linha({ i: 'alerta', t: x.nome, href: url('admin-aluno', { id: x.id }), s: `${e(x.motivo)}: ${e(x.oque)}`, d: V.selo('erro', 'Ver aluno') })))}` : `<p>${V.selo('verde', 'Tudo certo')} Quem pagou está com o acesso liberado.</p>`, { i: 'dinheiro' })}`, { sub: `Testado agora, às ${require('./util').sql(Date.now()).slice(11, 16)}.`, acoes: V.btn('Testar de novo', url(c.p), { c: 'vazio-b' }) });
};
T['admin-copia'] = async c => {
  const aqui = url(c.p);
  if (c.POST) {
    if (await bloqueado('copia:' + c.u.id, 6, 60)) { c.aviso('Muitas tentativas. Aguarde um pouco.', 'erro'); return c.ir(aqui); } await tentativa('copia:' + c.u.id);
    if (!await confere(c.senha('atual').slice(0, 300), c.u.senha)) { c.aviso('Senha incorreta.', 'erro'); return c.ir(aqui); }
    await auditar(c, 'Baixou cópia do banco'); await db.q('REPLACE INTO ajustes VALUES (?, ?)', ['copia_baixada', require('./util').sql(Date.now())]);
    c.res.set({ 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="opkey-${require('./util').sql(Date.now(), false)}.sql.gz"` });
    try { await copia.escrever(c.res); } catch (x) { console.error('Opkey: cópia: ' + x.message); c.res.destroy(); } return;
  }
  require('./util').limparAjustes(); const a = await ajustes(), l = copia.guardadas();
  c.pagina('Cópia de segurança', `<div class="gp"><div>${V.bloco('Baixar agora', `<p>Um arquivo com tudo que está na plataforma: contas, turmas, conversas, notas, pagamentos e arquivos enviados.</p><p class="mini">${a.copia_baixada ? 'Última vez que alguém baixou: ' + dataBr(a.copia_baixada, true) : 'Ninguém baixou uma cópia ainda.'}</p>${V.form(c, aqui, `${V.campo('Sua senha', '<input type="password" name="atual" required autocomplete="current-password">')}<button class="btn">${ic('baixar')}Baixar cópia</button>`)}<p class="aviso erro depois">${ic('alerta')}<span>O arquivo tem dados pessoais dos alunos. Guarde em lugar seguro e não envie por mensagem.</span></p>`)}</div><div>${V.bloco('Cópias automáticas', `${V.lista(l.map(x => V.linha({ i: 'certo', t: dataBr(x.nome.slice(6, 16)), s: tam(x.tam) })), '<p class="mini">A primeira sai na próxima madrugada.</p>')}<p class="mini depois">Uma por dia, das últimas 7. Elas ficam no servidor da Hostinger. Se a hospedagem acabar, vão junto, então baixe uma por mês.</p>`, { i: 'relogio' })}${V.bloco('Para restaurar', '<p class="mini">Na Hostinger, abra o phpMyAdmin do banco da Opkey, clique em Importar e escolha o arquivo. Isso troca tudo pelo que está na cópia.</p>')}</div></div>`, { sub: 'Para não perder nada se algo der errado.' });
};
module.exports = T;

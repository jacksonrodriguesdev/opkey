// Cadastro completo do aluno: contato, estudos e endereço. O mesmo formulário serve no começo e em Meu perfil.
const dns = require('dns').promises;
const db = require('./banco');
const { auditar } = require('./notificar');
const { e, url, dataBr, ajustes, bloqueado, tentativa } = require('./util');
const V = require('./ui');
const PAISES = require('./paises.json');
const { ic } = V, env = process.env, T = {};
const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
const UFS = [['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'], ['BA', 'Bahia'], ['CE', 'Ceará'], ['DF', 'Distrito Federal'], ['ES', 'Espírito Santo'], ['GO', 'Goiás'], ['MA', 'Maranhão'], ['MT', 'Mato Grosso'], ['MS', 'Mato Grosso do Sul'], ['MG', 'Minas Gerais'], ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'], ['PE', 'Pernambuco'], ['PI', 'Piauí'], ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'], ['RS', 'Rio Grande do Sul'], ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'], ['SP', 'São Paulo'], ['SE', 'Sergipe'], ['TO', 'Tocantins']];
const NIVEIS = [['fundamental', 'Ensino fundamental'], ['medio', 'Ensino médio'], ['tecnico', 'Curso técnico'], ['graduacao', 'Graduação'], ['pos', 'Pós-graduação ou especialização'], ['mestrado', 'Mestrado'], ['doutorado', 'Doutorado']];
const SITUACOES = [['cursando', 'Estou cursando'], ['concluido', 'Já concluí'], ['parado', 'Parei no meio']];
const REDES = [['publica', 'Pública'], ['particular', 'Particular'], ['bolsa', 'Particular com bolsa'], ['ead', 'A distância (EAD)']];
const OBJETIVOS = [['enem', 'ENEM e redação'], ['tcc', 'TCC e faculdade'], ['ambos', 'Os dois']];
const MORADIAS = [['casa', 'Casa'], ['apto', 'Apartamento'], ['comercial', 'Sala ou comércio'], ['rural', 'Área rural']];
const ORIGENS = [['indicacao', 'Indicação de alguém'], ['google', 'Busca no Google'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['escola', 'Escola ou faculdade'], ['outro', 'Outro']];
const nome = (l, k) => l.find(x => x[0] === k)?.[1] || '';
// Nome e sobrenome, só com letras. Vai para o certificado
function lerNome(s) { const n = String(s || '').replace(/\s+/g, ' ').trim().slice(0, 80); return /^[\p{L}\p{M}][\p{L}\p{M}'’. -]*$/u.test(n) && n.split(' ').length > 1 && (n.match(/\p{L}/gu) || []).length >= 4 ? { v: n } : { erro: 'Escreva nome e sobrenome, só com letras.' }; }
const so = s => String(s || '').replace(/\D/g, '');

// ---------- telefone ----------
function lerTelefone(pais, txt) {
  const p = PAISES.find(x => x[0] === pais); if (!p) return { erro: 'Escolha o país do telefone.' }; let n = so(txt);
  if (n.length > 8 && String(txt).trim().startsWith('+') && n.startsWith(p[2])) n = n.slice(p[2].length);
  if (pais === 'br') {
    if (n.length > 11 && n.startsWith('55')) n = n.slice(2); n = n.replace(/^0+/, '');
    if (n.length < 10 || n.length > 11) return { erro: 'Escreva o telefone com DDD. Exemplo: (53) 99999-0000.' }; if (!DDDS.has(n.slice(0, 2))) return { erro: `O DDD ${n.slice(0, 2)} não existe.` };
    if (n.length === 11 ? n[2] !== '9' : !/[2-5]/.test(n[2])) return { erro: 'Confira o número. Celular tem 9 dígitos e começa com 9.' }; if (/^(\d)\1+$/.test(n.slice(3))) return { erro: 'Confira o número do telefone.' };
  } else if (n.length < 6 || n.length > 14) return { erro: 'Confira o número do telefone.' };
  return { pais, numero: n };
}
const ddi = k => PAISES.find(x => x[0] === k)?.[2] || '';
const mostraTel = p => { if (!p?.telefone) return ''; const n = p.telefone; return `+${ddi(p.tel_pais)} ` + (p.tel_pais === 'br' ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : n.replace(/(\d{3})(?=\d{3})/g, '$1 ')); };
const linkZap = p => p?.telefone && p.whatsapp ? `https://wa.me/${ddi(p.tel_pais)}${p.telefone}` : '';
const campoTel = (pais = 'br', valor = '') => `<div class="campo-tel" data-tel><span class="rot" id="tel-r">Telefone com DDD</span><div class="tel"><select name="tel_pais" aria-label="País do telefone" data-tel-pais>${PAISES.map(([k, n, d]) => `<option value="${k}" data-ddi="${d}"${k === pais ? ' selected' : ''}>${e(n)} (+${d})</option>`).join('')}</select><input name="telefone" type="tel" inputmode="tel" autocomplete="tel-national" value="${e(valor)}" required maxlength="24" placeholder="(53) 99999-0000" aria-labelledby="tel-r"></div></div>`;

// ---------- e-mail ----------
const COMUNS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com.br', 'yahoo.com', 'icloud.com', 'live.com', 'bol.com.br', 'uol.com.br', 'terra.com.br', 'msn.com', 'furg.br', 'hotmail.com.br', 'outlook.com.br', 'proton.me', 'protonmail.com', 'globo.com', 'ig.com.br', 'me.com', 'ymail.com', 'gmx.com'];
const TROCAS = { 'gmail.com.br': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'hotmail.con': 'hotmail.com', 'outlook.con': 'outlook.com', 'icloud.com.br': 'icloud.com', 'yahoo.con': 'yahoo.com' };
const TEMPORARIOS = new Set(['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'getnada.com', 'sharklasers.com', 'throwawaymail.com', 'maildrop.cc', 'dispostable.com', 'emailondeck.com', 'mohmal.com', 'fakeinbox.com']);
function dist(a, b) { // quantas letras de diferença, contando troca de vizinhas como uma
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
  return d[a.length][b.length];
}
function sugere(em) { const [u, d] = em.split('@'); if (!d || COMUNS.includes(d)) return ''; const t = TROCAS[d] || (d.length > 6 ? COMUNS.find(x => x.length > 6 && dist(d, x) === 1) : ''); return t ? `${u}@${t}` : ''; }
const cacheMx = new Map();
const comLimite = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('demorou'), { code: 'DEMOROU' })), ms).unref())]);
// O domínio existe e recebe e-mail? Na dúvida (internet lenta, DNS fora), aceita.
async function recebe(em) {
  const d = em.split('@')[1]; if (TEMPORARIOS.has(d)) return 'Use um e-mail seu, que não seja temporário. É por ele que você recupera a conta.'; if (COMUNS.includes(d)) return ''; if (cacheMx.has(d)) return cacheMx.get(d);
  const acha = async x => { try { const l = await comLimite(dns.resolveMx(x), 2500); return l.some(y => y.exchange && y.exchange !== '.') ? 1 : 0; } catch (y) { if (!['ENOTFOUND', 'ENODATA'].includes(y.code)) return 2; try { await comLimite(dns.resolve4(x), 2500); return 1; } catch (z) { return ['ENOTFOUND', 'ENODATA'].includes(z.code) ? 0 : 2; } } };
  if (await acha(d) !== 0 || await acha('gmail.com') !== 1) return ''; const r = `O endereço “${d}” não recebe e-mails. Confira se digitou certo.`; if (cacheMx.size > 500) cacheMx.clear(); cacheMx.set(d, r); return r;
}

// ---------- CEP ----------
const cacheCep = new Map();
async function buscaCep(cep) {
  if (cacheCep.has(cep)) return cacheCep.get(cep); const pega = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } }); if (r.status === 404) return { nada: 1 }; if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  let o = null; const A = env.CEP_URL_TESTE || 'https://viacep.com.br', B = env.CEP_URL_TESTE || 'https://brasilapi.com.br';
  try { const j = await pega(`${A}/ws/${cep}/json/`); if (j.nada || j.erro) o = {}; else o = { rua: j.logradouro || '', bairro: j.bairro || '', cidade: j.localidade || '', uf: j.uf || '' }; } catch { /* tenta o segundo serviço */ }
  if (!o || !o.cidade) try { const j = await pega(`${B}/api/cep/v1/${cep}`); o = j.nada ? o || {} : { rua: j.street || '', bairro: j.neighborhood || '', cidade: j.city || '', uf: j.state || '' }; } catch { /* fica com o que tem */ }
  if (!o) return null; if (cacheCep.size > 2000) cacheCep.clear(); cacheCep.set(cep, o); return o;
}
T.cep = async c => { const k = so(c.q.c); if (k.length !== 8) return c.res.status(400).json({ erro: 'O CEP tem 8 números.' }); if (await bloqueado('cep:' + c.u.id, 40, 60)) return c.res.status(429).json({ erro: 'Muitas buscas. Preencha à mão.' }); await tentativa('cep:' + c.u.id); const o = await buscaCep(k); if (!o) return c.res.status(502).json({ erro: 'A busca de CEP não respondeu. Preencha à mão.' }); if (!o.cidade) return c.res.status(404).json({ erro: 'CEP não encontrado. Confira ou preencha à mão.' }); c.res.json(o); };

// ---------- campos ----------
const perfil = async uid => await db.um('SELECT * FROM perfis WHERE usuario_id = ?', [uid]) || {};
const sel = (n, l, at, pri = 'Escolha') => `<select name="${n}"${pri ? ' required' : ''}>${V.opcoes([['', pri || 'Prefiro não dizer'], ...l], at)}</select>`;
const camposContato = p => `${campoTel(p.tel_pais || 'br', p.telefone ? mostraTel(p).replace(/^\+\d+ /, '') : p.txt_tel || '')}<label class="marcar"><input type="checkbox" name="whatsapp" value="1"${p.whatsapp === 0 ? '' : ' checked'}> Este número tem WhatsApp</label>${V.campo('Data de nascimento', `<input type="date" name="nascimento" value="${e(p.nascimento)}" required min="1920-01-01" autocomplete="bday">`, 'A Opkey é só para maiores de 18 anos')}`;
const camposEstudo = (p, u) => `<div class="campos">${V.campo('Escolaridade', sel('nivel', NIVEIS, p.nivel))}${V.campo('Situação', sel('situacao', SITUACOES, p.situacao))}</div>${V.campo('Escola ou faculdade', V.inp('escola', p.escola, 'maxlength="120" list="escolas" autocomplete="organization"'), 'A atual ou a última')}<datalist id="escolas">${['FURG - Universidade Federal do Rio Grande', 'UFPel - Universidade Federal de Pelotas', 'IFRS - Instituto Federal do Rio Grande do Sul', 'IFSul - Instituto Federal Sul-rio-grandense', 'UCPel - Universidade Católica de Pelotas', 'Anhanguera', 'UFRGS - Universidade Federal do Rio Grande do Sul', 'PUCRS', 'UNISINOS', 'UFSM - Universidade Federal de Santa Maria', 'UNIPAMPA', 'UERGS'].map(x => `<option value="${x}">`).join('')}</datalist><div class="campos">${V.campo('Rede', sel('rede', REDES, p.rede, ''))}${V.campo('Ano de conclusão', `<input type="number" name="conclusao" min="1950" max="2045" value="${e(p.conclusao)}">`, 'Pode ser a previsão')}</div><div class="campos">${V.campo('Curso', V.inp('curso', p.curso, 'maxlength="120"'), 'Se for técnico, graduação ou pós')}${V.campo('Curso que você quer fazer', V.inp('curso_alvo', p.curso_alvo, 'maxlength="120"'), 'Opcional')}</div><div class="campos">${V.campo('Seu objetivo na Opkey', sel('objetivo', OBJETIVOS, u.objetivo))}${V.campo('Como conheceu a Opkey?', sel('origem', ORIGENS, p.origem, ''))}</div>`;
const camposEndereco = p => `<div data-endereco>${V.campo('País', `<select name="pais" data-pais autocomplete="country">${V.opcoes(PAISES.map(x => [x[0], x[1]]), p.pais || 'br')}</select>`)}<div class="campos"><label><span data-cep-r>CEP</span><input name="cep" inputmode="numeric" autocomplete="postal-code" maxlength="16" value="${e(p.postal || (p.cep ? p.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2') : ''))}" placeholder="96200-000" data-cep></label><div class="ajuda-cep"><p class="mini" role="status" data-cep-t>Com o CEP, a rua, o bairro e a cidade se preenchem sozinhos.</p><p class="mini"><a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener">Não sei meu CEP</a></p></div></div><div class="campos rua">${V.campo('Rua ou avenida', V.inp('rua', p.rua, 'maxlength="160" autocomplete="address-line1" required'))}${V.campo('Número', V.inp('numero', p.numero, 'maxlength="12"'), 'Vazio se não tiver')}</div><fieldset class="moradia"><legend>Tipo de endereço</legend>${MORADIAS.map(([k, t]) => `<label class="chip-r"><input type="radio" name="moradia" value="${k}"${(p.moradia || 'casa') === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset><div class="campos tres" data-apto>${V.campo('Condomínio ou edifício', V.inp('predio', p.predio, 'maxlength="80"'))}${V.campo('Bloco ou torre', V.inp('bloco', p.bloco, 'maxlength="20"'))}${V.campo('Número do apartamento ou sala', V.inp('unidade', p.unidade, 'maxlength="20"'))}</div><div class="campos">${V.campo('Bairro', V.inp('bairro', p.bairro, 'maxlength="100" autocomplete="address-level3" required'))}${V.campo('Complemento', V.inp('complemento', p.complemento, 'maxlength="100"'), 'Opcional')}</div><div class="campos">${V.campo('Município', V.inp('cidade', p.cidade, 'maxlength="100" autocomplete="address-level2" required'))}<label data-uf>Estado<select name="uf">${V.opcoes([['', 'Escolha'], ...UFS], p.uf)}</select></label></div><div data-fora>${V.campo('Estado ou província, se morar fora do Brasil', V.inp('provincia', p.provincia, 'maxlength="60"'))}</div>${V.campo('Ponto de referência', V.inp('referencia', p.referencia, 'maxlength="160" placeholder="Perto da escola, em frente à praça"'), 'Opcional')}</div>`;

// ---------- leitura ----------
const idade = d => { const h = new Date(), [a, m, x] = d.split('-').map(Number); return h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < x) ? 1 : 0); };
const dia = s => /^(19|20)\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T12:00Z').toISOString().slice(0, 10) === s;
function lerContato(c) {
  const t = lerTelefone(c.post('tel_pais', 2), c.post('telefone', 30)), n = c.post('nascimento', 10); if (t.erro) return t; if (!dia(n) || Number(n.slice(0, 4)) < 1920 || n > new Date().toISOString().slice(0, 10)) return { erro: 'Confira a data de nascimento.' }; if (idade(n) > 100) return { erro: 'Confira o ano de nascimento.' }; if (idade(n) < 18) return { erro: 'A Opkey é só para maiores de 18 anos.', menor: 1 };
  return { v: { tel_pais: t.pais, telefone: t.numero, whatsapp: c.b.whatsapp ? 1 : 0, nascimento: n } };
}
function lerEstudo(c) {
  const k = (n, l, ob) => { const x = c.post(n, 20); return l.some(y => y[0] === x) ? x : ob ? null : ''; }, nv = k('nivel', NIVEIS, 1), st = k('situacao', SITUACOES, 1), ob = k('objetivo', OBJETIVOS, 1), f = c.post('conclusao', 4);
  if (!nv || !st) return { erro: 'Escolha sua escolaridade e a situação.' }; if (!ob) return { erro: 'Escolha seu objetivo na Opkey.' }; if (f && !(Number(f) >= 1950 && Number(f) <= 2045)) return { erro: 'Confira o ano de conclusão.' };
  return { objetivo: ob, v: { nivel: nv, situacao: st, escola: c.post('escola', 120), rede: k('rede', REDES), conclusao: f ? Number(f) : null, curso: c.post('curso', 120), curso_alvo: c.post('curso_alvo', 120), origem: k('origem', ORIGENS) } };
}
function lerEndereco(c) {
  const cep = so(c.post('cep', 12)), v = { cep, rua: c.post('rua', 160), numero: c.post('numero', 12), moradia: nome(MORADIAS, c.post('moradia', 10)) ? c.post('moradia', 10) : 'casa', predio: c.post('predio', 80), bloco: c.post('bloco', 20), unidade: c.post('unidade', 20), bairro: c.post('bairro', 100), complemento: c.post('complemento', 100), cidade: c.post('cidade', 100), uf: nome(UFS, c.post('uf', 2)) ? c.post('uf', 2) : '', referencia: c.post('referencia', 160) };
  v.pais = PAISES.some(x => x[0] === c.post('pais', 2)) ? c.post('pais', 2) : 'br'; v.provincia = v.postal = '';
  if (v.pais === 'br') { if (cep.length !== 8) return { erro: 'O CEP tem 8 números.' }; if (v.rua.length < 2 || v.bairro.length < 2 || v.cidade.length < 2 || !v.uf) return { erro: 'Preencha rua, bairro, município e estado.' }; }
  else { v.cep = v.uf = ''; v.postal = c.post('cep', 16); v.provincia = c.post('provincia', 60); if (v.rua.length < 2 || v.cidade.length < 2) return { erro: 'Preencha rua e cidade.' }; } if (v.moradia === 'apto' && !v.unidade) return { erro: 'Escreva o número do apartamento.' };
  if (!['apto', 'comercial'].includes(v.moradia)) v.predio = v.bloco = v.unidade = ''; return { v };
}
async function grava(uid, v, marca) { const k = Object.keys(v), cs = [...k, marca]; await db.q(`INSERT INTO perfis (usuario_id, ${cs.join(', ')}) VALUES (?, ${k.map(() => '?').join(', ')}, NOW()) ON DUPLICATE KEY UPDATE ${cs.map(x => `${x} = VALUES(${x})`).join(', ')}`, [uid, ...Object.values(v)]); }
const digitado = (c, p) => { const o = { ...p }; for (const [k, v] of Object.entries(c.b)) if (typeof v === 'string' && k !== 'csrf') o[k] = v.slice(0, 200); if (c.b.telefone) { o.telefone = ''; o.txt_tel = o.txt_tel || String(c.b.telefone).slice(0, 24); } if (c.b.cep) { o.cep = so(c.b.cep); o.postal = o.pais && o.pais !== 'br' ? String(c.b.cep).slice(0, 16) : ''; } if (c.POST) o.whatsapp = c.b.whatsapp ? 1 : 0; return o; };

// ---------- começo: passo 2 e passo 3 ----------
const exige = async () => (await ajustes()).cadastro_exige || 'contato';
// O aluno que ainda não completou o que a gestão exige volta para cá antes de estudar
async function falta(u) { if (V.ehEquipe(u)) return 0; const x = await exige(); if (x === 'nada') return 0; const p = await perfil(u.id); return !p.contato_em || !p.estudo_em ? 2 : x === 'tudo' && !p.endereco_em ? 3 : 0; }
const passos = n => `<ol class="passos-c" aria-label="Etapas">${['Conta', 'Contato e estudos', 'Endereço'].map((t, i) => `<li${i + 1 === n ? ' aria-current="step"' : ''} class="${i + 1 < n ? 'feito' : ''}"><i>${i + 1 < n ? ic('certo') : i + 1}</i><span>${t}</span></li>`).join('')}</ol>`;
T.completar = async c => {
  const u = c.u; let p = await perfil(u.id), n = c.q.passo === '3' && p.contato_em && p.estudo_em ? 3 : !p.contato_em || !p.estudo_em ? 2 : !p.endereco_em ? 3 : 0, st = 200; const fim = () => c.ir(c.depois() || url('painel')), ob = await exige() === 'tudo';
  if (!n) return fim();
  if (c.POST) {
    if (n === 3 && c.post('acao') === 'depois' && !ob) return fim();
    const r = n === 2 ? lerContato(c) : lerEndereco(c), s = n === 2 && !r.erro ? lerEstudo(c) : r;
    if (r.erro || s.erro) { c.aviso(r.erro || s.erro, 'erro'); p = digitado(c, p); u.objetivo = c.post('objetivo', 10) || u.objetivo; st = 422; }
    else if (n === 2) { await grava(u.id, r.v, 'contato_em'); await grava(u.id, s.v, 'estudo_em'); await db.q('UPDATE usuarios SET objetivo = ? WHERE id = ?', [s.objetivo, u.id]); return c.ir(url('completar', { passo: 3 })); }
    else { await grava(u.id, r.v, 'endereco_em'); c.aviso('Cadastro completo. Bons estudos!'); return fim(); }
  }
  c.fora(n === 2 ? 'Fale de você' : 'Onde você mora', `${passos(n)}<p>${n === 2 ? `Oi, ${e(u.nome.split(' ')[0])}. Com isso a equipe consegue falar com você e a trilha combina com o seu momento.` : 'Usamos para notas, contratos e envio de material. Só a gestão vê seu endereço.'}</p>${V.form(c, url('completar', { passo: n }), n === 2 ? `${camposContato(p)}<h2>Seus estudos</h2>${camposEstudo(p, u)}<button class="btn">Continuar</button>` : `${camposEndereco(p)}<button class="btn">Salvar e começar</button>`)}${n === 3 && !ob ? V.form(c, url('completar', { passo: 3 }), '<button class="link" name="acao" value="depois">Preencher depois</button>', { c: 'centro' }) : ''}<p class="mini">Você muda ou apaga estes dados quando quiser, em Meu perfil. <a href="${url('privacidade')}" target="_blank">Como cuidamos deles</a></p><script src="/app/cadastro.js?v=${V.VERSAO}"></script>`, st, { c: 'largo-c' });
};

// Sem completar, só ficam livres a conta, o suporte, os pagamentos e a prova que já começou
const LIVRE = /^(completar|cep|conta.*|meus-dados|beneficios|suporte|chamado|ajuda|notificacoes.*|assinatura.*|pagamento|recibo|reembolso|pedido|arquivo|figura|simulados-(fazer|responder|resultado)|aparelho|tempo|chamada.*|conversa-json|grupo-json)$/;
const barra = async c => !V.ehEquipe(c.u) && !LIVRE.test(c.p) && !c.req.get('x-opkey') && (!c.POST || c.p === 'simulados-iniciar') && await falta(c.u);

// ---------- Meu perfil ----------
const resumoEnd = p => p.endereco_em ? [`${p.rua}, ${p.numero || 'sem número'}`, [p.predio, p.bloco && `bloco ${p.bloco}`, p.unidade && `${p.moradia === 'apto' ? 'apto' : 'sala'} ${p.unidade}`, p.complemento].filter(Boolean).join(', '), p.pais && p.pais !== 'br' ? [p.bairro, p.cidade, p.provincia, nome(PAISES, p.pais)].filter(Boolean).join(', ') : `${p.bairro}, ${p.cidade} - ${p.uf}`, p.pais && p.pais !== 'br' ? p.postal && 'Código postal ' + p.postal : `CEP ${p.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2')}`, p.referencia ? 'Referência: ' + p.referencia : ''].filter(Boolean) : [];
const resumoEst = p => p.estudo_em ? [[nome(NIVEIS, p.nivel), nome(SITUACOES, p.situacao).replace('Estou cursando', 'cursando').replace('Já concluí', 'concluído').replace('Parei no meio', 'interrompido')].join(', '), [p.curso, p.escola, nome(REDES, p.rede)].filter(Boolean).join(', '), p.conclusao ? `${p.situacao === 'concluido' ? 'Concluiu em' : 'Conclusão prevista para'} ${p.conclusao}` : '', p.curso_alvo ? `Quer fazer: ${p.curso_alvo}` : ''].filter(Boolean) : [];
const cartaoPerfil = async uid => { const p = await perfil(uid), t = l => l.map(e).join('<br>'); return V.bloco('Contato, estudos e endereço', V.lista([V.linha({ i: 'telefone', t: mostraTel(p) || 'Telefone não informado', s: p.telefone ? p.whatsapp ? 'Com WhatsApp' : 'Sem WhatsApp' : '' }), V.linha({ i: 'formatura', t: 'Estudos', s: t(resumoEst(p)) || 'Não informado' }), V.linha({ i: 'casa', t: 'Endereço', s: t(resumoEnd(p)) || 'Não informado' })]) + V.btn(p.contato_em && p.endereco_em ? 'Editar' : 'Completar cadastro', url('meus-dados'), { c: 'vazio-b' }), { i: 'editar', id: 'dados' }); };
T['meus-dados'] = c => editar(c, c.u, url('meus-dados'));
// A gestão corrige o cadastro quando o aluno pede. Fica registrado na auditoria
T['admin-cadastro'] = async c => { const a = await db.um('SELECT * FROM usuarios WHERE id = ? AND admin = 0', [c.id]); return a ? editar(c, a, url('admin-cadastro', { id: a.id }), 1) : c.simples('Não encontrado', 'Este aluno não existe.', 404); };
async function editar(c, u, aqui, gestao) {
  const A = { contato: [lerContato, 'contato_em'], estudo: [lerEstudo, 'estudo_em'], endereco: [lerEndereco, 'endereco_em'] }, a = c.post('acao', 20); let p = await perfil(u.id);
  if (c.POST && a === 'tirar-endereco') { if (await exige() === 'tudo') c.aviso('O endereço é obrigatório para manter a conta.', 'erro'); else { await db.q("UPDATE perfis SET cep = '', rua = '', numero = '', moradia = '', predio = '', bloco = '', unidade = '', bairro = '', complemento = '', cidade = '', uf = '', referencia = '', pais = 'br', provincia = '', postal = '', endereco_em = NULL WHERE usuario_id = ?", [u.id]); if (gestao) await auditar(c, 'Apagou endereço do aluno', u.nome); c.aviso('Endereço apagado.'); } return c.ir(aqui); }
  if (c.POST && Object.hasOwn(A, a)) { const r = A[a][0](c); if (r.erro) { c.aviso(r.erro, 'erro'); p = digitado(c, p); } else { await grava(u.id, r.v, A[a][1]); if (r.objetivo) await db.q('UPDATE usuarios SET objetivo = ? WHERE id = ?', [r.objetivo, u.id]); if (gestao) await auditar(c, 'Corrigiu cadastro', `${u.nome}: ${a}`); c.aviso('Dados salvos.'); return c.ir(aqui); } }
  const f = (k, h) => V.form(c, aqui, `${h}<button class="btn" name="acao" value="${k}">Salvar</button>`);
  c.pagina(gestao ? 'Cadastro de ' + u.nome : 'Meus dados', `<div class="g2"><div>${V.bloco('Contato', f('contato', camposContato(p)), { i: 'telefone' })}${V.bloco('Estudos', f('estudo', camposEstudo(p, u)), { i: 'formatura' })}</div><div>${V.bloco('Endereço', f('endereco', camposEndereco(p)) + (p.endereco_em ? V.form(c, aqui, '<button class="link no" name="acao" value="tirar-endereco">Apagar endereço</button>') : ''), { i: 'casa' })}<p class="mini">Mentores e tutores veem seu telefone e seus estudos. O endereço e a data de nascimento, só a gestão.</p></div></div>`, { volta: gestao ? [url('admin-aluno', { id: u.id }), 'Aluno'] : [url('conta'), 'Meu perfil'], js: ['cadastro.js'] });
}
// Para a ficha do aluno. "tudo" mostra também o que só a gestão pode ver.
async function fichaPerfil(uid, tudo) {
  const p = await perfil(uid); const ed = tudo ? `<a href="${url('admin-cadastro', { id: uid })}">Editar</a>` : ''; if (!p.contato_em && !p.estudo_em && !p.endereco_em) return tudo ? V.bloco('Cadastro', '<p class="mini">O aluno ainda não completou o cadastro.</p>', { i: 'conta', a: ed }) : '';
  const ig = tudo && p.telefone ? await db.todos('SELECT u.id, u.nome FROM perfis p JOIN usuarios u ON u.id = p.usuario_id WHERE p.telefone = ? AND p.tel_pais = ? AND u.id <> ? LIMIT 3', [p.telefone, p.tel_pais, uid]) : []; const t = l => l.map(e).join('<br>'), z = linkZap(p);
  return V.bloco('Cadastro', V.lista([p.telefone ? V.linha({ i: 'telefone', t: mostraTel(p), s: p.whatsapp ? 'Com WhatsApp' : '', d: z ? V.btn('WhatsApp', z, { c: 'vazio-b p', fora: 1 }) : '' }) : '', p.estudo_em ? V.linha({ i: 'formatura', t: 'Estudos', s: t(resumoEst(p)) }) : '', tudo && p.nascimento ? V.linha({ i: 'agenda', t: `${dataBr(p.nascimento)}, ${idade(p.nascimento)} anos`, s: 'Nascimento' }) : '', tudo && p.endereco_em ? V.linha({ i: 'casa', t: 'Endereço', s: t(resumoEnd(p)) }) : '', tudo && p.origem ? V.linha({ i: 'info', t: nome(ORIGENS, p.origem), s: 'Como conheceu a Opkey' }) : '', ...ig.map(x => V.linha({ i: 'alerta', t: x.nome, href: url('admin-aluno', { id: x.id }), s: 'Outra conta com o mesmo telefone' }))].filter(Boolean)), { i: 'conta', a: ed });
}
module.exports = T;
Object.defineProperty(T, 'pecas', { value: { perfil, sugere, recebe, falta, barra, lerNome, buscaCep, cartaoPerfil, fichaPerfil, mostraTel, lerTelefone, PAISES, COMUNS, TROCAS }, enumerable: false });

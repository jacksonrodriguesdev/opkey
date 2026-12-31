const mysql = require('mysql2/promise');
const crypto = require('crypto');
const { hashSenha } = require('./senha');
const env = process.env, D = require('./demo');
let pool = null, pronto = false, tentando = null, ultima = 0, erro = '';
// Aceita DATABASE_URL (a Hostinger cadastra sozinha ao ligar o banco) ou as variáveis DB_*.
function acessos() {
  const m = /^(?:mysql2?|mariadb):\/\/([^:]+):(.*)@([^@\/]+?)(?::(\d+))?\/([^?]+)/.exec((env.DATABASE_URL || '').trim());
  const dec = x => { try { return decodeURIComponent(x); } catch { return x; } };
  if (m) return [...new Set([dec(m[2]), m[2]])].map(senha => ({ user: dec(m[1]), password: senha, host: m[3], port: Number(m[4] || 3306), database: dec(m[5]) }));
  if (faltam().length) return [];
  return [{ user: env.DB_USER, password: env.DB_PASSWORD, host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306), database: env.DB_NAME }];
}
const faltam = () => env.DATABASE_URL ? [] : ['DB_NAME', 'DB_USER', 'DB_PASSWORD'].filter(k => env[k] === undefined || (env[k] === '' && k !== 'DB_PASSWORD'));

async function abrir(a, criou) {
  const p = mysql.createPool({ ...a, charset: 'utf8mb4', dateStrings: true, connectionLimit: 8, maxIdle: 3, idleTimeout: 45000, enableKeepAlive: true, connectTimeout: 8000 });
  p.on('connection', c => c.query("SET time_zone = '-03:00'", () => {}));
  try { await p.query('SELECT 1'); return p; } catch (x) {
    await p.end().catch(() => {});
    if (x.code !== 'ER_BAD_DB_ERROR' || criou) throw x;
    // no Laragon o usuário pode criar o banco; na Hostinger ele é criado no painel
    const c = await mysql.createConnection({ ...a, database: undefined });
    try { await c.query('CREATE DATABASE IF NOT EXISTS ' + c.escapeId(a.database) + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'); } finally { await c.end(); }
    return abrir(a, true);
  }
}
// Tabelas, colunas novas e conteúdo inicial. Serve às tabelas reais e às de exemplo.
async function montar(c) {
  for (const t of require('./tabelas')) await c.query(t);
  const tem = new Set((await c.query('SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()'))[0].map(x => x.t + '.' + x.c));
  for (const [t, col, def] of require('./tabelas').colunas) if (!tem.has((D.ativo() ? D.PRE : '') + t + '.' + col)) await c.query(`ALTER TABLE ${t} ADD COLUMN ${col} ${def}`);
  if (!(await c.query('SELECT COUNT(*) n FROM questoes'))[0][0].n) {
    const qs = require('./questoes.json');
    await c.query('INSERT INTO questoes (area, enunciado, alternativas, correta, explicacao) VALUES ?', [qs.map(x => [x[0], x[1], JSON.stringify(x[2]), x[3], x[4]])]);
  }
  await require('./semente')(c);
}
async function iniciar() {
  const f = faltam(); if (f.length) throw new Error('faltam as variáveis ' + f.join(', '));
  if (!pool) {
    const l = acessos(); if (!l.length) throw new Error('DATABASE_URL em formato inesperado');
    const local = ['localhost', '127.0.0.1'];
    const lista = l.flatMap(x => local.includes(x.host) ? [x, { ...x, host: local.find(h => h !== x.host) }] : [x]);
    let e1; for (const x of lista) { try { pool = await abrir(x); break; } catch (e) { e1 = e1 || e; } }
    if (!pool) throw e1;
  }
  const c = await pool.getConnection();
  try {
    await c.query("SELECT GET_LOCK('opkey_inicio', 20)");
    await montar(c);
    if (!(await c.query('SELECT COUNT(*) n FROM usuarios WHERE admin = 1'))[0][0].n) {
      const em = (env.ADMIN_EMAIL || '').trim().toLowerCase(), s = env.ADMIN_SENHA || '';
      if (!em || s.length < 10) console.warn('Opkey: sem acesso de dono. Defina ADMIN_EMAIL e ADMIN_SENHA (10 caracteres ou mais) e reinicie.');
      else { await c.execute('INSERT INTO usuarios (nome, email, senha, admin, criado) VALUES (?, ?, ?, 1, NOW()) ON DUPLICATE KEY UPDATE admin = 1, senha = VALUES(senha)', ['Dono', em, await hashSenha(s)]); console.log('Opkey: acesso de dono criado.'); }
    }
    const zera = (env.DUAS_ETAPAS_ZERAR || '').trim().toLowerCase(); if (zera) { await c.execute('DELETE d FROM duas_etapas d JOIN usuarios u ON u.id = d.usuario_id WHERE u.email = ?', [zera]); console.warn('Opkey: verificação em duas etapas desligada para a conta em DUAS_ETAPAS_ZERAR. Apague essa variável.'); }
  } finally { await c.query("SELECT RELEASE_LOCK('opkey_inicio')").catch(() => {}); c.release(); }
}
// Conexão que entende o modo apresentação
const comSql = c => new Proxy(c, { get: (o, k) => k === 'query' || k === 'execute' ? (s, ...v) => o[k](typeof s === 'string' ? D.sql(s) : s, ...v) : typeof o[k] === 'function' ? o[k].bind(o) : o[k] });
const conexaoSql = async () => comSql(await pool.getConnection());
async function apagarDemo() { const c = await pool.getConnection(); try { await c.query('SET FOREIGN_KEY_CHECKS = 0'); for (const t of D.nomes()) await c.query('DROP TABLE IF EXISTS ' + D.PRE + t); } finally { await c.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {}); c.release(); } }
async function montarDemo() { await apagarDemo(); const c = await conexaoSql(); try { await montar(c); } finally { c.release(); } }
// Se o banco falhar, o site público continua e a plataforma tenta de novo a cada 15 segundos.
function preparar() {
  if (pronto) return Promise.resolve(true);
  if (tentando) return tentando;
  if (Date.now() - ultima < 15000 && ultima) return Promise.resolve(false);
  tentando = iniciar().then(() => { pronto = true; erro = ''; console.log('Opkey: banco pronto.'); setTimeout(() => require('./automacoes').ciclo(), 3000).unref(); return true; }, x => { erro = x.code || 'configuracao'; console.error('Opkey: banco indisponível: ' + (x.code || x.message)); return false; }).finally(() => { ultima = Date.now(); tentando = null; });
  return tentando;
}
const fazer = c => ({
  q: async (s, v = []) => (await c.execute(D.sql(s), v))[0],
  um: async (s, v = []) => (await c.execute(D.sql(s), v))[0][0] || null,
  todos: async (s, v = []) => (await c.execute(D.sql(s), v))[0],
  valor: async (s, v = []) => { const r = (await c.execute(D.sql(s), v))[0][0]; return r ? Object.values(r)[0] : null; },
});
// A hospedagem fecha conexões paradas. Uma leitura que cair nisso é repetida uma vez; escrita nunca se repete sozinha.
const CAIU = new Set(['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ECONNREFUSED', 'ETIMEDOUT', 'ER_SERVER_SHUTDOWN', 'ER_CON_COUNT_ERROR', 'ER_TOO_MANY_USER_CONNECTIONS', 'ER_USER_LIMIT_REACHED', 'ER_CLIENT_INTERACTION_TIMEOUT']);
const semBanco = x => CAIU.has(x?.code) || /closed state/.test(x?.message || '');
const via = m => async (...a) => { try { return await fazer(pool)[m](...a); } catch (x) { if (!semBanco(x) || !/^\s*SELECT/i.test(a[0])) throw x; await new Promise(k => setTimeout(k, 120)); return fazer(pool)[m](...a); } };
// Pergunta de verdade ao banco. Devolve o tempo em milissegundos, ou null.
async function ping() { if (!pool) return null; const t = Date.now(); try { await Promise.race([pool.query('SELECT 1'), new Promise((_, no) => setTimeout(() => no(new Error('demorou')), 5000).unref())]); return Date.now() - t; } catch { return null; } }
// Se duas transações se cruzarem, o banco cancela uma delas inteira, e ela é refeita do começo.
async function tx(f, n = 0) { try { return await umaTx(f); } catch (x) { if (n > 4 || !['ER_LOCK_DEADLOCK', 'ER_CHECKREAD'].includes(x.code)) throw x; await new Promise(k => setTimeout(k, 30 + Math.random() * 120)); return tx(f, n + 1); } }
async function umaTx(f) { const c = await pool.getConnection(); try { await c.beginTransaction(); const r = await f(fazer(c)); await c.commit(); return r; } catch (x) { await c.rollback().catch(() => {}); throw x; } finally { c.release(); } }
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
module.exports = { montarDemo, apagarDemo, conexaoSql, ping, semBanco, conexao: () => pool.getConnection(), preparar, faltam, situacao: () => ({ pronto, erro }), q: via('q'), um: via('um'), todos: via('todos'), valor: via('valor'), tx, sha };

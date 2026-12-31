// Modo apresentação: a mesma plataforma, com dados de exemplo em tabelas separadas (demo_*).
// O contexto acompanha cada pedido, então nenhuma tela precisa saber em que modo está.
const { AsyncLocalStorage } = require('async_hooks');
const crypto = require('crypto');
const ctx = new AsyncLocalStorage();
const ativo = () => !!ctx.getStore()?.demo;
const dentro = f => ctx.run({ demo: true }, f);
const PRE = 'demo_';
let NOMES = null, R1, R2; const pronto = new Map();
function nomes() { return NOMES ||= require('./tabelas').map(t => /EXISTS (\w+)/.exec(t)[1]); }
// Troca o nome das tabelas fora dos textos entre aspas
function sql(s) {
  if (!ativo()) return s; const j = pronto.get(s); if (j) return j;
  if (!R1) { const n = nomes().sort((a, b) => b.length - a.length).join('|'); R1 = new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|TABLE|EXISTS|REFERENCES)(\\s+)(${n})\\b`, 'g'); R2 = new RegExp(`(^|[^.\\w])(${n})\\.(?=[a-z_*])`, 'g'); }
  const r = s.split(/('(?:[^'\\]|\\.|'')*'|"(?:[^"\\]|\\.)*")/).map((p, i) => i % 2 ? p : p.replace(R1, `$1$2${PRE}$3`).replace(R2, `$1${PRE}$2.`)).join('');
  if (pronto.size > 4000) pronto.clear(); pronto.set(s, r); return r;
}
// ---------- acesso por link ----------
const db = () => require('./banco');
async function segredo() { const f = () => db().valor("SELECT valor FROM ajustes WHERE chave = 'demo_segredo'"); return await f() || (await db().q("INSERT IGNORE INTO ajustes (chave, valor) VALUES ('demo_segredo', ?)", [crypto.randomBytes(24).toString('hex')]), await f()); }
const assina = (s, t) => crypto.createHmac('sha256', s).update('demo.' + t).digest('hex').slice(0, 40);
async function passe(dias) { const t = String(Math.floor(Date.now() / 1000) + dias * 86400); return t + '.' + assina(await segredo(), t); }
async function valido(p) { const [t, a] = String(p || '').split('.'); return /^\d{10}$/.test(t || '') && Number(t) * 1000 > Date.now() && require('./util').igual(a || '', assina(await segredo(), t)); }
const novoSegredo = () => db().q("DELETE FROM ajustes WHERE chave = 'demo_segredo'");
// O que mexe com o mundo de fora, ou com o servidor de verdade, não abre no modo apresentação
const FECHADAS = /^(admin-copia.*|admin-conexoes.*|admin-apresentacao|admin-emails|aparelho|google.*|meet-.*|conta-etapas.*|equipe-video-enviar|equipe-videos-.*)$/;
module.exports = { ativo, dentro, sql, nomes, PRE, passe, valido, novoSegredo, FECHADAS };

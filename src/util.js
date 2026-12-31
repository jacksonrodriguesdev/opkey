const crypto = require('crypto');
const db = require('./banco');
const env = process.env;
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl = s => e(s).replace(/\r?\n/g, '<br>');
const url = (p, q) => '/app/' + p + (q ? '?' + new URLSearchParams(q) : '');
const site = () => (env.SITE_URL || 'https://opkey.com.br').replace(/\/+$/, '');
const real = v => 'R$\u00a0' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ts = d => new Date(String(d).replace(' ', 'T')).getTime();
const { sql } = require('./util-data');
const dataBr = (d, h) => { if (!d) return ''; const [a, b = ''] = String(d).split(' '); const [y, m, x] = a.split('-'); return `${x}/${m}/${y}` + (h ? ' às ' + b.slice(0, 5) : ''); };
const token = n => crypto.randomBytes(n).toString('hex');
const igual = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const emailOk = s => /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[a-z]{2,}$/i.test(s) && s.length <= 190;
const senhaOk = s => typeof s === 'string' && [...s].length >= 8 && Buffer.byteLength(s) <= 200;

const guardado = {}, modo = () => require('./demo').ativo() ? 'demo' : 'real';
async function ajustes() { const m = modo(); if (!guardado[m] || Date.now() - guardado[m].t > 10000) guardado[m] = { t: Date.now(), v: Object.fromEntries((await db.todos('SELECT chave, valor FROM ajustes')).map(x => [x.chave, x.valor])) }; return guardado[m].v; }
const limparAjustes = () => { delete guardado[modo()]; };

const bloqueado = async (k, max, min) => await db.valor(`SELECT COUNT(*) FROM tentativas WHERE chave = ? AND quando > NOW() - INTERVAL ${Number(min)} MINUTE`, [db.sha(k)]) >= max;
const tentativa = async k => { await db.q('INSERT INTO tentativas (chave, quando) VALUES (?, NOW())', [db.sha(k)]); if (Math.random() < .02) { await db.q('DELETE FROM tentativas WHERE quando < NOW() - INTERVAL 1 DAY'); await db.q('DELETE FROM sessoes WHERE expira < NOW()'); } };


const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
const quando = d => { const s = (Date.now() - ts(d)) / 1000; return s < 60 ? 'agora' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : s < 172800 ? 'ontem' : dataBr(d); };
module.exports = { e, nl, url, site, real, ts, sql, dataBr, token, igual, emailOk, senhaOk, ajustes, limparAjustes, bloqueado, tentativa, slug, quando };

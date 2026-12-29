const { scrypt, randomBytes, timingSafeEqual } = require('crypto');
const der = (s, sal) => new Promise((ok, no) => scrypt(s.normalize('NFKC'), sal, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)));
async function hashSenha(s) { const sal = randomBytes(16); return 's1$' + sal.toString('hex') + '$' + (await der(s, sal)).toString('hex'); }
const FALSA = 's1$' + '00'.repeat(16) + '$' + '00'.repeat(64); // mesmo tempo quando o e-mail não existe
async function confere(s, h) { const [, sal, k] = (h || FALSA).split('$'); return timingSafeEqual(await der(String(s), Buffer.from(sal, 'hex')), Buffer.from(k, 'hex')) && !!h; }
module.exports = { hashSenha, confere };

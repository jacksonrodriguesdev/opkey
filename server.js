// Opkey: site público + plataforma do aluno em /app
process.env.TZ = 'America/Sao_Paulo';
try { process.loadEnvFile(new URL('.env', 'file://' + __dirname.replace(/\\/g, '/') + '/')); } catch { /* na Hostinger as variáveis vêm do painel */ }
const express = require('express');
const path = require('path');
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use('/app', require('./src/plataforma'));

// Só estas pastas e arquivos são públicos. O código do servidor nunca é entregue.
// Toda página pública sai com o tour (botão "?" no topo).
const fs = require('fs');
const TOUR = '<link rel="stylesheet" href="/app/driver.css?v=2"><link rel="stylesheet" href="/app/tour.css?v=2"><script src="/app/driver.js?v=2"></script><script src="/app/tour-site.js?v=2"></script><script src="/app/tour.js?v=2"></script></body>', PG = new Map();
const pagina = (arq, r, prox) => {
  if (PG.has(arq)) return r.type('html').set('Cache-Control', 'no-cache').send(PG.get(arq));
  fs.readFile(arq, 'utf8', (x, t) => { if (x) return prox(); const i = t.lastIndexOf('</body>'); PG.set(arq, i < 0 ? t : t.slice(0, i) + TOUR + t.slice(i + 7)); pagina(arq, r, prox); });
};
const op = { index: 'index.html', redirect: true, setHeaders: (r, f) => r.setHeader('Cache-Control', /\.(jpg|png|svg)$/.test(f) ? 'public, max-age=604800' : 'no-cache') };
const PASTAS = ['guias', 'servicos', 'planos', 'rs', 'tcc-nas-faculdades'];
app.get(['/', '/index.html'], (q, r, n) => pagina(path.join(__dirname, 'index.html'), r, n));
app.get(/^\/([a-z-]+)\/([a-z0-9-]+\.html)?$/, (q, r, n) => PASTAS.includes(q.params[0]) ? pagina(path.join(__dirname, q.params[0], q.params[1] || 'index.html'), r, n) : n());
for (const p of ['images', 'guias', 'servicos', 'planos', 'rs', 'tcc-nas-faculdades']) app.use('/' + p, express.static(path.join(__dirname, p), op));
for (const f of ['index.html', 'site.css', 'site.js', 'robots.txt', 'sitemap.xml']) app.get(f === 'index.html' ? ['/', '/index.html'] : '/' + f, (q, r) => r.sendFile(path.join(__dirname, f), { cacheControl: false, headers: { 'Cache-Control': 'no-cache' } }));
app.use((q, r) => r.status(404).sendFile(path.join(__dirname, '404.html')));

app.listen(process.env.PORT || 3000, () => { console.log('Opkey no ar na porta ' + (process.env.PORT || 3000)); require('./src/banco').preparar(); require('./src/automacoes').ligar(); });

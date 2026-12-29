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
const op = { index: 'index.html', redirect: true, setHeaders: (r, f) => r.setHeader('Cache-Control', /\.(jpg|png|svg)$/.test(f) ? 'public, max-age=604800' : 'no-cache') };
for (const p of ['images', 'guias', 'servicos', 'planos', 'rs', 'tcc-nas-faculdades']) app.use('/' + p, express.static(path.join(__dirname, p), op));
for (const f of ['index.html', 'site.css', 'site.js', 'robots.txt', 'sitemap.xml']) app.get(f === 'index.html' ? ['/', '/index.html'] : '/' + f, (q, r) => r.sendFile(path.join(__dirname, f), { cacheControl: false, headers: { 'Cache-Control': 'no-cache' } }));
app.use((q, r) => r.status(404).sendFile(path.join(__dirname, '404.html')));

app.listen(process.env.PORT || 3000, () => { console.log('Opkey no ar na porta ' + (process.env.PORT || 3000)); require('./src/banco').preparar(); require('./src/automacoes').ligar(); });

// Provas oficiais do ENEM (Inep), caderno azul, guardadas em /enem. Cada arquivo traz os textos e, no fim, as figuras.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { e } = require('./util');
const ANOS = [2025, 2024, 2023, 2022, 2021], VERSAO = 1;
const PROVAS = { LC: 'Linguagens', CH: 'Humanas', CN: 'Natureza', MT: 'Matemática' };
const NOMES = { LC: 'Linguagens', CH: 'Ciências Humanas', CN: 'Ciências da Natureza', MT: 'Matemática' };
const PARTES = {
  dia1: ['1º dia', 'Linguagens e Ciências Humanas', ['LC', 'CH'], 270], dia2: ['2º dia', 'Ciências da Natureza e Matemática', ['CN', 'MT'], 300],
  LC: ['Linguagens', '45 questões', ['LC'], 135], CH: ['Ciências Humanas', '45 questões', ['CH'], 135], CN: ['Ciências da Natureza', '45 questões', ['CN'], 150], MT: ['Matemática', '45 questões', ['MT'], 150],
};
const TEMAS_ANO = { 2025: 'Perspectivas acerca do envelhecimento na sociedade brasileira', 2024: 'Desafios para a valorização da herança africana no Brasil', 2023: 'Desafios para o enfrentamento da invisibilidade do trabalho de cuidado realizado pela mulher no Brasil', 2022: 'Desafios para a valorização de comunidades e povos tradicionais no Brasil', 2021: 'Invisibilidade e registro civil: garantia de acesso à cidadania no Brasil' };
const arq = a => path.join(__dirname, '..', 'enem', `enem-${a}.dat`);
const guarda = {};
function abrir(a) { // só o índice das figuras fica na memória
  if (guarda[a]) return guarda[a]; if (!ANOS.includes(Number(a))) return null;
  let f; try { f = fs.openSync(arq(a), 'r'); } catch { return null; }
  try { const h = Buffer.alloc(8); fs.readSync(f, h, 0, 8, 0); if (h.toString('latin1', 0, 4) !== 'OPKE') return null; const n = h.readUInt32BE(4), z = Buffer.alloc(n); fs.readSync(f, z, 0, n, 8); const j = JSON.parse(zlib.gunzipSync(z)); guarda[a] = { base: 8 + n, img: j.img }; return { ...guarda[a], q: j.q }; } finally { fs.closeSync(f); }
}
async function figura(a, k) {
  const g = abrir(a), x = g?.img[k]; if (!x) return null;
  const f = await fs.promises.open(arq(a)); try { const b = Buffer.alloc(x[1]); await f.read(b, 0, x[1], g.base + x[0]); return b; } finally { await f.close(); }
}
// Coloca as questões no banco. Rodar de novo só corrige o texto: a explicação escrita pela equipe não muda.
async function importar(c) {
  for (const ano of [...ANOS].reverse()) {
    const ch = 'enem_' + ano, [v] = await c.query('SELECT valor FROM ajustes WHERE chave = ?', [ch]); if (Number(v[0]?.valor) >= VERSAO) continue;
    guarda[ano] = null; const d = abrir(ano); if (!d?.q) { console.warn(`Opkey: prova do ENEM ${ano} não encontrada.`); continue; }
    const [ja] = await c.query('SELECT id, numero, lingua FROM questoes WHERE ano = ?', [ano]), id = new Map(ja.map(x => [x.numero + x.lingua, x.id])), novas = [];
    for (const q of d.q) {
      const l = [q.area, q.assunto, q.texto, q.comando, JSON.stringify(q.alt), q.g, q.a, q.b, q.c, q.hab], k = id.get(q.n + q.l);
      if (k) await c.query('UPDATE questoes SET area = ?, assunto = ?, enunciado = ?, comando = ?, alternativas = ?, correta = ?, tri_a = ?, tri_b = ?, tri_c = ?, habilidade = ? WHERE id = ?', [...l, k]);
      else novas.push([...l, '', q.x ? 0 : 1, q.x, ano, q.n, q.l, q.ar]);
    }
    for (let i = 0; i < novas.length; i += 60) await c.query('INSERT INTO questoes (area, assunto, enunciado, comando, alternativas, correta, tri_a, tri_b, tri_c, habilidade, explicacao, ativa, anulada, ano, numero, lingua, prova) VALUES ?', [novas.slice(i, i + 60)]);
    await c.query('REPLACE INTO ajustes (chave, valor) VALUES (?, ?)', [ch, String(VERSAO)]);
  }
}

// ---------- texto das questões ----------
const inline = (s, q) => e(s).replace(/\\([\\[\]*_.+\-#>])/g, (m, x) => `&#${x.charCodeAt(0)};`)
  .replace(/\[\[(img|sim):(\d+)\]\]/g, (m, t, k) => { const d = abrir(q.ano)?.img[k]; return d ? `<img class="${t === 'sim' ? 'simb' : 'fig'}" src="/app/figura?a=${q.ano}&amp;k=${k}" width="${d[2]}" height="${d[3]}" loading="lazy" alt="${t === 'sim' ? 'símbolo' : `Figura da questão ${q.numero}`}">` : ''; })
  .replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>').replace(/([\p{L}])_(?:\(([^)<]{1,12})\)|([a-z0-9])(?![\p{L}\d_]))/gu, (m, a, b, d) => `${a}<sub>${b || d}</sub>`).replace(/(^|[^\p{L}\d])_([^_]{1,400}?)_(?![\p{L}\d])/gu, '$1<em>$2</em>').replace(/(^|[\s(“"])\*([^*\s][^*\n]*?)\*/g, '$1<em>$2</em>').replace(/\n/g, '<br>');
const FONTE = /^(\*\*|_)?(Dispon[ií]vel em|Dispon[ií]veis em|Available at|Acesso em|Acessos? em|[A-ZÀ-Ý][A-ZÀ-Ý'’ .-]{2,}, [A-ZÀ-Ý]\.)/;
function rico(t, q) {
  return String(t || '').split(/\n{2,}/).map(p => {
    p = p.trim(); if (!p) return '';
    if (/^(\[\[img:\d+\]\]\s*)+$/.test(p)) return `<p class="fig-l">${inline(p.replace(/\s+/g, ''), q)}</p>`;
    if (/^#+ /.test(p)) return `<p class="tit-t">${inline(p.replace(/^#+ /, ''), q)}</p>`;
    if (p.split('\n').every(l => /^[*-] /.test(l))) return `<ul class="pontos">${p.split('\n').map(l => `<li>${inline(l.slice(2), q)}</li>`).join('')}</ul>`;
    if (/^> ?/.test(p)) return `<p class="recuo">${inline(p.replace(/^> ?/gm, ''), q)}</p>`;
    if (/^TEXTO [IVX]+$/i.test(p) || /^\*\*[^*]{2,90}\*\*$/.test(p)) return `<p class="tit-t">${inline(p, q)}</p>`;
    return `<p${FONTE.test(p) && p.length < 420 ? ' class="fonte"' : ''}>${inline(p, q)}</p>`;
  }).join('');
}
const plano = t => String(t || '').replace(/\[\[img:\d+\]\]/g, '[figura]').replace(/\[\[sim:\d+\]\]/g, '[símbolo]').replace(/\*\*|(?<![\p{L}\d])_|_(?![\p{L}\d])/gu, '').replace(/\\([[\]*_.+\-#>])/g, '$1').replace(/^#+ /gm, '').replace(/\s+/g, ' ').trim();
const textoTodo = q => q.ano ? `${q.enunciado}\n\n${q.comando || ''}` : q.enunciado;
// Figuras de uma questão, no formato que a inteligência artificial lê
async function blocos(q, max = 5) {
  if (!q?.ano) return []; const o = [], t = textoTodo(q) + q.alternativas;
  for (const m of [...t.matchAll(/\[\[img:(\d+)\]\]/g)].slice(0, max)) { const b = await figura(q.ano, Number(m[1])); if (b) o.push({ type: 'image', source: { type: 'base64', media_type: 'image/webp', data: b.toString('base64') } }); }
  return o;
}
module.exports = { ANOS, PROVAS, NOMES, PARTES, TEMAS_ANO, abrir, figura, importar, rico, inline, plano, textoTodo, blocos };

// Envio e entrega de arquivos. O conteúdo fica no banco, fora da pasta pública.
const busboy = require('busboy');
const db = require('./banco');
const MAX = 12 * 1048576;
const ler = req => new Promise((ok, no) => {
  const b = {}, ps = []; let grande = false, nome = '', bb;
  try { bb = busboy({ headers: req.headers, defParamCharset: 'utf8', limits: { fileSize: MAX, files: 1, fields: 40, fieldSize: 200000 } }); } catch (x) { return no(x); }
  bb.on('field', (k, v) => { b[k] = v; }); bb.on('file', (k, f, i) => { nome = i.filename || ''; f.on('data', d => ps.push(d)); f.on('limit', () => { grande = true; }); });
  bb.on('close', () => ok({ b, arq: Buffer.concat(ps), arqNome: nome, grande })); bb.on('error', no); req.pipe(bb);
});
// Olha o conteúdo, não o nome do arquivo
function tipo(d) {
  if (d.length < 12) return null; const t = (a, b) => d.toString('latin1', a, b);
  if (t(0, 3) === 'ID3' || (d[0] === 0xff && (d[1] & 0xe6) === 0xe2)) return 'audio/mpeg';
  if (t(4, 8) === 'ftyp') return 'audio/mp4'; if (t(0, 4) === 'OggS') return 'audio/ogg';
  if (t(0, 4) === 'RIFF' && t(8, 12) === 'WAVE') return 'audio/wav'; if (d.readUInt32BE(0) === 0x1a45dfa3) return 'audio/webm';
  if (t(0, 5) === '%PDF-') return 'application/pdf'; if (d.readUInt32BE(0) === 0x89504e47) return 'image/png'; if (d[0] === 0xff && d[1] === 0xd8) return 'image/jpeg';
  if (t(0, 4) === 'PK\x03\x04') return t(0, 4000).includes('word/') || d.includes('word/document.xml') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : d.includes('ppt/presentation.xml') ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : d.includes('xl/workbook.xml') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : null;
  return null;
}
const EXT = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'webm', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx' };
const ACEITOS = 'PDF, Word, PowerPoint, Excel, imagem ou áudio de até 12 MB';
// Devolve { id } quando guardou, {} quando não veio arquivo e { erro } quando não dá para aceitar.
async function guardar(c) {
  if (c.grande) return { erro: 'O arquivo passou de 12 MB.' }; if (!c.arq?.length) return {};
  const t = tipo(c.arq); if (!t) return { erro: `Arquivo não aceito. Use ${ACEITOS}.` };
  const nome = (c.arqNome || 'arquivo').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().slice(0, 120) || 'arquivo';
  return db.tx(async d => {
    const id = (await d.q('INSERT INTO arquivos (usuario_id, nome, tipo, tamanho, criado) VALUES (?, ?, ?, ?, NOW())', [c.u.id, `${nome}.${EXT[t]}`, t, c.arq.length])).insertId;
    for (let i = 0, k = 0; i < c.arq.length; i += 524288, k++) await d.q('INSERT INTO arquivo_partes VALUES (?, ?, ?)', [id, k, c.arq.subarray(i, i + 524288)]);
    return { id };
  });
}
function entregar(c, d, t, nome) {
  if (!d?.length) return c.res.status(404).end();
  let a = 0, b = d.length - 1, st = 200; const m = /^bytes=(\d*)-(\d*)$/.exec(c.req.get('range') || '');
  if (m && (m[1] || m[2])) { if (!m[1]) a = Math.max(0, d.length - Number(m[2])); else { a = Number(m[1]); if (m[2]) b = Math.min(b, Number(m[2])); } if (a > b) return c.res.status(416).set('Content-Range', `bytes */${d.length}`).end(); st = 206; c.res.set('Content-Range', `bytes ${a}-${b}/${d.length}`); }
  if (nome) c.res.set('Content-Disposition', `${/^(image|audio)\//.test(t) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(nome)}`);
  c.res.status(st).set({ 'Content-Type': t, 'Accept-Ranges': 'bytes' }).end(d.subarray(a, b + 1));
}
const juntar = async id => Buffer.concat((await db.todos('SELECT dados FROM arquivo_partes WHERE arquivo_id = ? ORDER BY parte', [id])).map(x => x.dados));
const tam = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
module.exports = { ler, tipo, guardar, entregar, juntar, tam, ACEITOS };

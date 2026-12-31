// Cópia de segurança do banco, em SQL comum (abre no phpMyAdmin da Hostinger).
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { once } = require('events');
const mysql = require('mysql2');
const db = require('./banco');
const { sql } = require('./util-data');
const PASTA = process.env.BACKUP_DIR || path.join(os.homedir(), 'opkey-copias');
// A estrutura destas vai junto, mas o conteúdo não: são sessões e links temporários.
const SEM = new Set(['sessoes', 'aparelhos', 'redefinir', 'tentativas', 'sinais']);
const valor = v => Buffer.isBuffer(v) ? (v.length ? '0x' + v.toString('hex') : "''") : mysql.escape(v, true);
async function escrever(saida) { // uma linha por vez, para não encher a memória
  const con = await db.conexao(), z = zlib.createGzip(), bruto = con.connection || con; z.pipe(saida); let quebrou = null; saida.on('error', x => { quebrou = x; }); saida.on('close', () => { if (!saida.writableFinished) quebrou = quebrou || new Error('interrompido'); });
  const poe = async s => { if (quebrou) throw quebrou; if (!z.write(s)) await Promise.race([once(z, 'drain'), new Promise(k => saida.once('close', k))]); }; let linhas = 0;
  try {
    await con.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    const ts = (await con.query("SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME NOT LIKE 'demo\\_%' ORDER BY TABLE_NAME"))[0].map(x => x.t);
    await poe(`-- Opkey, cópia de ${sql(Date.now())}\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n`);
    for (const t of ts) {
      const id = mysql.escapeId(t); await poe(`\nDROP TABLE IF EXISTS ${id};\n${(await con.query('SHOW CREATE TABLE ' + id))[0][0]['Create Table']};\n`); if (SEM.has(t)) continue;
      let lote = [], tam = 0; const solta = async () => { if (lote.length) { await poe(`INSERT INTO ${id} VALUES\n${lote.join(',\n')};\n`); lote = []; tam = 0; } };
      for await (const l of bruto.query({ sql: 'SELECT * FROM ' + id, rowsAsArray: true }).stream({ highWaterMark: 5 })) { const s = '(' + l.map(valor).join(',') + ')'; lote.push(s); tam += s.length; linhas++; if (tam > 262144) await solta(); }
      await solta();
    }
    await poe('\nSET FOREIGN_KEY_CHECKS = 1;\n-- fim da cópia\n'); z.end(); await new Promise((ok, no) => { saida.writableFinished ? ok() : saida.once('finish', ok).once('error', no); }); await con.query('ROLLBACK'); con.release(); return linhas;
    } catch (x) { z.destroy(); con.destroy(); throw x; }
}
const NOME = /^opkey-\d{4}-\d\d-\d\d\.sql\.gz$/;
const guardadas = () => { try { return fs.readdirSync(PASTA).filter(f => NOME.test(f)).sort().reverse().map(f => ({ nome: f, tam: fs.statSync(path.join(PASTA, f)).size })); } catch { return []; } };
async function agora() {
  fs.mkdirSync(PASTA, { recursive: true, mode: 0o700 }); const f = path.join(PASTA, `opkey-${sql(Date.now(), false)}.sql.gz`), tmp = f + '.parcial', s = fs.createWriteStream(tmp, { mode: 0o600 });
  try { await escrever(s); } catch (x) { fs.rmSync(tmp, { force: true }); throw x; } fs.renameSync(tmp, f); for (const x of guardadas().slice(7)) fs.rmSync(path.join(PASTA, x.nome), { force: true });
  await db.q('REPLACE INTO ajustes VALUES (?, ?)', ['copia_feita', sql(Date.now())]);
}
// Uma vez por dia, de madrugada. Se o site estava parado nessa hora, faz assim que voltar.
async function diaria(d = new Date()) {
  if (d.getHours() < 3) return; const h = sql(d, false); await db.q("INSERT IGNORE INTO ajustes (chave, valor) VALUES ('copia_dia', '')");
  if (!(await db.q("UPDATE ajustes SET valor = ? WHERE chave = 'copia_dia' AND valor < ?", [h, h])).affectedRows) return; await agora();
}
module.exports = { escrever, agora, diaria, guardadas, PASTA };

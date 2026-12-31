// Nota estimada pela Teoria de Resposta ao Item, com os parâmetros publicados pelo Inep nos microdados.
// É o mesmo modelo de três parâmetros do ENEM. A escala foi ajustada pelas notas mínima e máxima oficiais de 2023,
// então o resultado é uma ESTIMATIVA e sempre aparece com esse nome.
const ESCALA = { LC: [304.5, 796.2, 287.0, 820.8], CH: [314.9, 785.6, 289.9, 823.0], CN: [342.8, 823.5, 314.4, 868.4], MT: [367.5, 851.4, 319.8, 958.6] };
const PASSOS = Array.from({ length: 161 }, (_, i) => -4 + i * .05);
// itens: [{ a, b, c, certo }]. Questão em branco conta como errada, igual ao ENEM.
function nota(area, itens) {
  const l = itens.filter(x => x.a > 0); if (!l.length || !ESCALA[area]) return null;
  let s0 = 0, s1 = 0;
  for (const t of PASSOS) {
    let v = Math.exp(-t * t / 2);
    for (const x of l) { const p = x.c + (1 - x.c) / (1 + Math.exp(-x.a * (t - x.b))); v *= x.certo ? p : 1 - p; }
    s0 += v; s1 += v * t;
  }
  if (!s0) return null;
  const [r0, r1, o0, o1] = ESCALA[area], bruta = 500 + 100 * s1 / s0;
  return Math.round(((bruta - r0) * (o1 - o0) / (r1 - r0) + o0) * 10) / 10;
}
const NIVEIS = [['facil', 'Fácil'], ['media', 'Média'], ['dificil', 'Difícil']];
const nivel = b => b === null || b === undefined ? '' : b < .8 ? 'facil' : b < 1.6 ? 'media' : 'dificil';
const NIVEL_SQL = { facil: 'q.tri_b < 0.8', media: 'q.tri_b >= 0.8 AND q.tri_b < 1.6', dificil: 'q.tri_b >= 1.6' };
module.exports = { nota, nivel, NIVEIS, NIVEL_SQL, ESCALA };

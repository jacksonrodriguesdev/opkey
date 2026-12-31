// Conteúdo de verdade, para a plataforma real: cursos novos, materiais da biblioteca e modelos de atividade.
const CURSOS = [
  ['matematica-do-zero', 'Matemática do zero ao ENEM', 'Porcentagem, proporção, funções e estatística, com contas do dia a dia.', 'Matemática', [
    ['Porcentagem sem medo', 'porcentagem', 5, `Porcentagem é uma parte de cem. **15%** quer dizer 15 em cada 100, ou 0,15.

## Um método só
Em vez de calcular o desconto e depois subtrair, multiplique direto pelo que sobra.

| Situação | Conta |
|---|---|
| Desconto de 15% | × 0,85 |
| Desconto de 30% | × 0,70 |
| Aumento de 10% | × 1,10 |
| Aumento de 4% | × 1,04 |

## Exemplo
Um tênis de R$ 80 tem 15% de desconto. Sobram 85%, então 80 × 0,85 = **R$ 68**.

## Variações seguidas
Aumentos e descontos seguidos se **multiplicam**. Não se somam.

- Subir 10% e cair 10%: 1,10 × 0,90 = 0,99. O valor final é 1% menor.
- Dois aumentos de 10%: 1,10 × 1,10 = 1,21. O aumento total é de 21%.

## Quanto por cento mudou?
Divida a diferença pelo valor **inicial**. De 40 para 50, a diferença é 10, e 10 ÷ 40 = 0,25, ou 25%.

## Treine
1. Quanto fica R$ 150 com 20% de desconto?
2. Uma conta subiu de R$ 60 para R$ 75. Qual foi o aumento?

> Respostas: R$ 120 e 25%.`],
    ['Regra de três e proporção', '', 6, `Duas grandezas são proporcionais quando uma depende da outra de forma regular. Antes da conta, descubra **como** elas variam.

## Direta ou inversa
- **Diretamente proporcionais**: uma dobra, a outra dobra. Quilos e preço, por exemplo.
- **Inversamente proporcionais**: uma dobra, a outra cai pela metade. Pintores e dias de obra, por exemplo.

## Direta: multiplique em cruz
Se 3 kg custam R$ 24, quanto custam 5 kg?

3 ÷ 5 = 24 ÷ x, então 3x = 120 e x = **R$ 40**.

## Inversa: multiplique em linha
Se 3 pintores levam 8 dias, quantos dias levam 6 pintores?

3 × 8 = 6 × x, então x = **4 dias**.

## Escala em mapas
Na escala 1:50.000, cada 1 cm do mapa vale 50.000 cm, ou 500 m. Uma distância de 6 cm representa 3 km.

## Erro comum
Aplicar a regra direta em tudo. Pergunte sempre: se eu aumentar um lado, o outro aumenta ou diminui?

## Treine
1. Um carro faz 36 km com 3 litros. Quantos km faz com 7 litros?
2. Uma torneira enche um tanque em 6 horas. Em quanto tempo duas torneiras iguais enchem?

> Respostas: 84 km e 3 horas.`],
    ['Função do primeiro grau', '', 7, `Uma função mostra como um valor depende de outro. Na do primeiro grau, essa relação é uma **reta**.

## A forma
**f(x) = ax + b**

- **a** mostra quanto o resultado muda quando x aumenta 1. É a inclinação da reta.
- **b** é o valor inicial, quando x é zero.

## Exemplo: corrida de aplicativo
A corrida custa R$ 5 fixos, mais R$ 2 por quilômetro.

f(x) = 2x + 5

- Em 10 km: 2 × 10 + 5 = **R$ 25**.
- Com R$ 45: 45 = 2x + 5, então x = **20 km**.

## Lendo o gráfico
- Se **a** é positivo, a reta sobe.
- Se **a** é negativo, a reta desce.
- A reta corta o eixo vertical em **b**.

## Descobrindo a função por dois pontos
Uma planta tinha 10 cm na semana 0 e 22 cm na semana 4. Cresceu 12 cm em 4 semanas, ou 3 cm por semana. Então f(x) = 3x + 10.

## Comparar dois planos
O plano A custa 30 + 0,50x. O plano B custa 50 + 0,10x. Eles empatam quando 30 + 0,50x = 50 + 0,10x, ou seja, em x = 50. Acima de 50 minutos, o B compensa.

## Treine
Uma caixa-d'água tem 800 litros e perde 40 litros por hora. Em quanto tempo ela esvazia?

> Resposta: 800 − 40x = 0, então x = 20 horas.`],
    ['Média, mediana e moda', '', 5, `Essas três medidas resumem uma lista de números. Cada uma conta uma história diferente.

## As três medidas
- **Média**: some tudo e divida pela quantidade.
- **Mediana**: coloque em ordem e pegue o valor do meio.
- **Moda**: o valor que mais se repete.

## Exemplo
Salários de uma loja, em reais: 1.500, 1.500, 1.800, 2.000 e 8.200.

- Média: 15.000 ÷ 5 = **3.000**
- Mediana: **1.800**
- Moda: **1.500**

A média ficou alta por causa de um único salário. Nesse caso, a mediana representa melhor o grupo.

## Quando a quantidade é par
A mediana é a média dos dois valores do meio. Em 2, 4, 6 e 10, ela é (4 + 6) ÷ 2 = 5.

## Média ponderada
Quando os pesos são diferentes, multiplique cada nota pelo peso. Nota 6 com peso 2 e nota 9 com peso 3: (12 + 27) ÷ 5 = **7,8**.

## Erro comum
Procurar a mediana sem colocar os números em ordem.

## Treine
Encontre as três medidas de: 7, 3, 9, 3 e 8.

> Respostas: média 6, mediana 7 e moda 3.`]]],
  ['biologia-essencial', 'Biologia essencial', 'Energia, ecologia e genética, com o que mais aparece na prova.', 'Biologia', [
    ['Fotossíntese em poucos passos', 'fotossintese', 5, `A fotossíntese transforma a energia da luz em energia química, guardada na glicose. É a base de quase todas as cadeias alimentares.

## Em palavras
Gás carbônico + água, com luz → glicose + oxigênio

## Onde acontece
No **cloroplasto**. A clorofila absorve principalmente luz azul e vermelha e reflete a verde. Por isso as folhas parecem verdes.

## As duas etapas
1. **Fase clara**: precisa de luz. A água é quebrada, o oxigênio é liberado e a energia fica guardada em ATP e NADPH.
2. **Ciclo de Calvin**: usa essa energia para montar açúcar a partir do gás carbônico. Não usa luz diretamente, mas depende do que a fase clara produz.

## O que limita
Pouca luz, pouco gás carbônico ou temperatura fora do ideal reduzem a velocidade.

## Fotossíntese e respiração
A planta respira o tempo todo, de dia e de noite. Com luz suficiente, ela produz mais oxigênio do que consome.

## Erros comuns
- Achar que o oxigênio vem do gás carbônico. Ele vem da **água**.
- Achar que a planta só respira à noite.

## Treine
Por que uma planta no escuro para de crescer, mesmo com água?`],
    ['Cadeias alimentares e fluxo de energia', '', 6, `Uma cadeia alimentar mostra o caminho da energia e da matéria entre os seres vivos.

## Quem participa
- **Produtores**: fazem o próprio alimento. Plantas e algas.
- **Consumidores primários**: comem os produtores.
- **Consumidores secundários e terciários**: comem outros animais.
- **Decompositores**: fungos e bactérias. Devolvem nutrientes ao ambiente.

## Exemplo no estuário da Lagoa dos Patos
Algas → camarão → corvina → boto

## Energia não volta
A cada nível, boa parte da energia é gasta na respiração e se perde como calor. Por isso há menos energia disponível no topo, e as cadeias costumam ser curtas.

A **matéria** circula, mas a **energia** segue em um só sentido.

## Bioacumulação
Substâncias que o corpo não elimina, como o mercúrio, ficam mais concentradas a cada nível. O animal do topo recebe a maior dose.

## Mexeu em um, mexeu em todos
Se o camarão diminui, a corvina tem menos alimento e as algas podem aumentar. É esse raciocínio que a prova pede.

## Treine
Em um lago contaminado por mercúrio, quem tem a maior concentração: a alga, o peixe pequeno ou a garça que come o peixe?

> Resposta: a garça.`],
    ['Genética: a primeira lei de Mendel', '', 7, `Mendel cruzou ervilhas e percebeu que as características passam de forma organizada entre as gerações.

## Vocabulário rápido
- **Gene**: trecho do DNA ligado a uma característica.
- **Alelos**: versões do mesmo gene, como A e a.
- **Genótipo**: a combinação de alelos. AA, Aa ou aa.
- **Fenótipo**: o que aparece.
- **Dominante** (A) aparece mesmo sozinho. **Recessivo** (a) só aparece em dose dupla.

## A lei
Cada característica depende de um par de fatores, que se **separam** na formação dos gametas. Cada gameta leva só um.

## Cruzamento Aa × Aa

| | A | a |
|---|---|---|
| **A** | AA | Aa |
| **a** | Aa | aa |

- Genótipos: 1 AA, 2 Aa e 1 aa
- Fenótipos: 3 dominantes para 1 recessivo
- Chance de nascer aa: 1 em 4, ou **25%**

## Em famílias
Se os dois pais não têm a característica e um filho tem, ela é recessiva, e os dois pais são Aa.

## Cada nascimento é independente
A chance de 25% vale para **cada** filho. Ter um filho aa não muda a chance do próximo.

## Treine
Um casal é Aa e aa. Qual é a chance de um filho ser aa?

> Resposta: 50%.`]]],
];
const MATERIAIS = [['Checklist das cinco competências', 'Para conferir antes de enviar a redação', 'Redação', '/guias/competencias-redacao-enem.html', 'gratis'], ['Modelo de cronograma de TCC', 'Semana a semana, até a banca', 'TCC e pesquisa', '/guias/cronograma-de-tcc.html', 'gratis'], ['Citações na ABNT', 'Direta, indireta e apud', 'TCC e pesquisa', '/guias/citacoes-abnt.html', 'gratis'], ['Referências na ABNT', 'Livro, artigo, site e lei', 'TCC e pesquisa', '/guias/referencias-abnt.html', 'gratis'], ['Metodologia sem complicação', 'Tipos de pesquisa e exemplos', 'TCC e pesquisa', '/guias/metodologia-de-tcc.html', 'gratis'], ['Apresentação para a banca', 'Slides, fala e perguntas', 'TCC e pesquisa', '/guias/apresentacao-de-tcc.html', 'gratis']];
const ATIV = (faz, crit) => `## O que fazer\n${faz}\n\n## Como será avaliado\n${crit.map(x => '- ' + x).join('\n')}`;
// Entram como rascunho: quem decide a hora de publicar é a equipe
const ATIVIDADES = [
  ['Diagnóstico: conte seu objetivo', 'Redação', 'gratis', ATIV('Em até 15 linhas, conte: qual prova ou entrega você tem pela frente, em que data, quantos dias por semana consegue estudar e qual é sua maior dificuldade.', ['Clareza do objetivo', 'Rotina realista'])],
  ['Mapa mental da Era Vargas', 'História', 'assinante', ATIV('Faça um mapa mental com as três fases do período. Em cada uma, coloque uma medida que ampliou direitos e uma que aumentou o controle. Envie uma foto ou o arquivo.', ['Datas e fases corretas', 'Relação entre direitos e controle', 'Organização visual'])],
  ['Tabela dos contratualistas', 'Filosofia', 'assinante', ATIV('Monte uma tabela com Hobbes, Locke e Rousseau. Para cada um: como é o estado de natureza, por que surge o Estado e qual é o papel do governo. Termine com um exemplo atual.', ['Ideias centrais corretas', 'Exemplo ligado ao autor'])],
  ['Proposta de intervenção completa', 'Redação', 'assinante', ATIV('Escolha um tema dos anos anteriores e escreva só a proposta de intervenção, em um parágrafo. Marque os cinco elementos: agente, ação, meio, finalidade e detalhamento.', ['Os cinco elementos presentes', 'Ligação com o problema do tema', 'Respeito aos direitos humanos'])],
  ['Três versões do seu tema', 'TCC e pesquisa', 'assinante', ATIV('Escreva três recortes para o mesmo assunto. Cada um precisa responder quem, onde e quando. Depois, transforme o melhor em uma pergunta de pesquisa.', ['Recorte claro', 'Viabilidade no prazo', 'Pergunta que não se responde com sim ou não'])],
  ['Resenha de um artigo da sua área', 'TCC e pesquisa', 'assinante', ATIV('Leia um artigo da sua área e escreva uma resenha de uma página: o que o autor defende, como prova e qual é a sua avaliação. Inclua a referência na ABNT.', ['Fidelidade ao artigo', 'Avaliação com argumento', 'Referência correta'])],
  ['Problemas de porcentagem do dia a dia', 'Matemática', 'assinante', ATIV('Encontre três situações reais com porcentagem, como um anúncio, uma conta ou uma notícia. Resolva cada uma mostrando o passo a passo.', ['Conta correta', 'Explicação de cada passo'])],
  ['Retrato urbano da sua cidade', 'Geografia', 'assinante', ATIV('Escreva 20 linhas sobre um problema urbano da sua cidade. Explique a causa, quem é mais afetado e uma solução possível. Use pelo menos um dado, com a fonte.', ['Causa e consequência', 'Dado com fonte', 'Uso de termos da aula'])],
];
async function semear(c, videos) {
  const vid = async k => { const x = videos.find(v => v[0] === k); if (!x) return null; const [j] = await c.execute("SELECT id FROM videos WHERE origem = 'site' AND link = ? LIMIT 1", [k]); return j[0]?.id || (await c.execute("INSERT INTO videos (titulo, area, origem, link, status, duracao, criado, atualizado) VALUES (?, ?, 'site', ?, 'pronto', ?, NOW(), NOW())", [x[1], x[2], k, require('../videos/lista.json')[k] || 0]))[0].insertId; };
  for (const [n, k] of CURSOS.entries()) {
    const [r] = await c.execute("INSERT IGNORE INTO cursos (slug, titulo, resumo, area, acesso, publicado, ordem, criado) VALUES (?, ?, ?, ?, 'assinante', 1, ?, NOW())", [k[0], k[1], k[2], k[3], 10 + n]); if (!r.insertId || !r.affectedRows) continue; const [m] = await c.execute("INSERT INTO modulos (curso_id, titulo, ordem) VALUES (?, 'Aulas', 0)", [r.insertId]);
    for (const [j, l] of k[4].entries()) await c.execute('INSERT INTO licoes (modulo_id, titulo, texto, minutos, livre, ordem, video_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [m.insertId, l[0], l[3], l[2], j ? 0 : 1, j, l[1] ? await vid(l[1]) : null]);
  }
  await c.query('INSERT INTO materiais (titulo, descricao, area, link, acesso, criado) VALUES ?', [MATERIAIS.map(x => [...x, new Date()])]);
  await c.query('INSERT INTO atividades (titulo, area, acesso, texto, publicada, criado) VALUES ?', [ATIVIDADES.map(x => [...x, 0, new Date()])]);
}
module.exports = { semear };

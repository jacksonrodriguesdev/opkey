# Opkey

Site e plataforma de estudos da Opkey: ENEM, redação e TCC. Aplicativo Node.js (Express) com MySQL.

Cada envio para a branch `main` faz a Hostinger publicar de novo.

## Estrutura

- `server.js`: liga o site e a plataforma
- `src/`: login, área do aluno, gestão, Mercado Pago e banco de dados
- `assets/`: estilo e script da plataforma (`/app`)
- `index.html`, `site.css`, `site.js`, `guias/`, `servicos/`, `planos/`, `rs/`, `tcc-nas-faculdades/`: site público

## Configuração

As senhas ficam só nas variáveis de ambiente. Os nomes estão em `.env.example`. Nunca envie o arquivo `.env`.

Na primeira vez que liga, o aplicativo cria as tabelas, as questões e o acesso de dono (`ADMIN_EMAIL` e `ADMIN_SENHA`).

`/app/saude` mostra se o banco conectou e quais variáveis estão vazias, sem mostrar valores.

## Rodar no computador

1. Ligue o MySQL do Laragon.
2. Copie `.env.example` para `.env` e preencha.
3. `npm install` e depois `npm start`.

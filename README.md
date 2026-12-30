# Opkey

Site e plataforma de estudos da Opkey: ENEM, redação e TCC. Aplicativo Node.js (Express) com MySQL.

Cada envio para a branch `main` faz a Hostinger publicar de novo.

## Estrutura

- `server.js`: liga o site e a plataforma
- `src/`: a plataforma. `aluno`, `estudar`, `cursos`, `apoio` e `tutor` são o painel do aluno; `estudo` cuida da revisão, do tempo e dos pontos fracos; `equipe` é o painel de mentores e atendimento; `admin` é a gestão; `notificar`, `email` e `automacoes` cuidam dos avisos
- `assets/`: estilo e script da plataforma (`/app`)
- `index.html`, `site.css`, `site.js`, `guias/`, `servicos/`, `planos/`, `rs/`, `tcc-nas-faculdades/`: site público

## Configuração

As senhas ficam só nas variáveis de ambiente. Os nomes estão em `.env.example`. Nunca envie o arquivo `.env`.

Na primeira vez que liga, o aplicativo cria as tabelas, as questões e o acesso de dono (`ADMIN_EMAIL` e `ADMIN_SENHA`).

`/app/saude` mostra se o banco conectou e quais variáveis estão vazias, sem mostrar valores.

## Ligações

- E-mails: Resend. Webhook em `/app/webhook/resend`
- Vídeos: Bunny Stream, com envio do navegador direto para a hospedagem (`src/video.js`, `assets/envio.js`), ou links do YouTube e do Vimeo. O passo a passo fica em Gestão > Vídeos
- Turmas, tutores, convites e grupos no chat: `src/turmas.js`. O tutor só enxerga os alunos das turmas dele (`meus` em `src/regras.js`)
- Pagamentos e liberação de planos: `src/mp.js`. Pagamento e acesso são gravados na mesma transação
- Verificação em duas etapas e confirmação de e-mail: `src/etapas.js`. Se o dono perder o celular e os códigos de reserva, cadastre `DUAS_ETAPAS_ZERAR` com o e-mail dele, publique e depois apague
- Avisos no celular: `src/push.js` e `assets/sw.js`. As chaves são criadas sozinhas e ficam no banco
- Cópia de segurança: `src/copia.js`. Uma por dia em `BACKUP_DIR` (padrão: pasta `opkey-copias` do usuário)
- Painel de conexões: `src/sistema.js`, em Gestão > Conexões
- Conversas e chamadas 1 a 1: `src/conversa.js` e `assets/conversa.js`. A chamada é direta entre os navegadores (WebRTC)
- Pagamentos: Mercado Pago. mensalidade no cartão, planos por período (Pix, cartão, boleto), cursos avulsos e serviços. Webhook em `/app/webhook`, com os eventos de pagamentos e de planos e assinaturas. O passo a passo fica em Gestão > Mercado Pago
- Tutor: Anthropic. Sem a chave, a página avisa que abre em breve

## Rodar no computador

1. Ligue o MySQL do Laragon.
2. Copie `.env.example` para `.env` e preencha.
3. `npm install` e depois `npm start`.

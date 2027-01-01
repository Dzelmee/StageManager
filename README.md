# StageManager

Workspace para bandas organizarem repertório, setlists, shows, equipamentos e
arquivos técnicos. O acesso é por conta própria: cada cadastro cria um workspace
isolado e todas as rotas de dados usam a banda vinculada à sessão.

![Dashboard com o próximo show e a preparação da banda](docs/dashboard.jpg)

![Modo Palco mostrando a música atual e a próxima](docs/modo-palco.jpg)

## O que o app faz

- **Dashboard:** números do repertório, próximo show e o que falta para ele.
- **Shows:** agenda com horários de chegada, passagem de som e apresentação.
- **Setlists:** ordem das músicas por show, com a duração comparada ao limite.
- **Repertório:** BPM, tom, afinação, duração e status de ensaio.
- **Integrantes e equipamentos:** contatos, responsáveis e estado de cada item.
- **Checklist técnico:** conferência dos equipamentos, separada por show.
- **Arquivos técnicos:** envio e download de riders, stage plots e input lists.
- **Modo Palco:** a setlist em letras grandes, com atalhos de teclado. Se o
  servidor não responder, usa a última cópia salva no navegador.

## Stack

- **Web:** React 19 + TypeScript + Vite
- **API:** Node.js + Express 5 + Prisma 7
- **Banco:** PostgreSQL
- **Autenticação:** sessão opaca em cookie `HttpOnly`, senha com `scrypt`,
  OAuth 2.0 (Google e Apple) opcional

## Requisitos

- Node.js 22.13 ou superior (o CI usa a versão 24)
- PostgreSQL 15 ou superior

## Como rodar

### 1. Backend

```bash
cd server
npm install
cp .env.example .env
```

Edite `server/.env` com a string de conexão do seu PostgreSQL. Depois aplique as
migrações e suba a API:

```bash
npx prisma migrate deploy
npm run dev
```

A API responde em `http://localhost:3333`. O health check fica em
`GET /api/health`.

> O cliente do Prisma é gerado em `server/src/generated/prisma`. Se você mudar o
> schema, rode `npx prisma generate` antes de compilar.

### 2. Frontend

Na raiz do projeto:

```bash
npm install
cp .env.example .env
npm run dev
```

O SPA abre em `http://localhost:5173` e conversa com a API definida em
`VITE_API_URL`.

### 3. Dados de exemplo (opcional)

```bash
npm run db:seed
```

Cria uma banda fictícia com a conta `demo@stagemanager.test` e a senha
`demo-stagemanager`. O seed se recusa a rodar em produção.

## Variáveis de ambiente

### Frontend (`.env`)

| Variável       | Padrão                  | Descrição                          |
| -------------- | ----------------------- | ---------------------------------- |
| `VITE_API_URL` | `http://localhost:3333` em desenvolvimento; mesma origem no build | URL base da API, sem barra no final |

### Backend (`server/.env`)

| Variável            | Obrigatória | Descrição                                                       |
| ------------------- | ----------- | --------------------------------------------------------------- |
| `DATABASE_URL`      | sim         | Conexão PostgreSQL usada pelo Prisma                            |
| `FRONTEND_URL`      | não         | Origem do SPA; usada em redirecionamentos de OAuth e e-mails    |
| `API_PUBLIC_URL`    | não         | URL pública da API; usada nos links de verificação de e-mail    |
| `SESSION_SECRET`    | em produção | Segredo para assinar/derivar tokens. Use 32+ bytes aleatórios   |
| `COOKIE_SECURE`     | não         | `true` força cookie `Secure`; padrão é `true` em produção       |
| `PORT`              | não         | Porta da API; padrão `3333`                                     |
| `SMTP_URL`          | não         | Servidor de e-mail, ex.: `smtps://usuario:senha@host:465`       |
| `MAIL_FROM`         | não         | Remetente dos e-mails                                           |
| `GOOGLE_CLIENT_ID`  | não         | Habilita o botão de login com Google                            |
| `GOOGLE_CLIENT_SECRET` | não      | Segredo do cliente Google                                       |
| `APPLE_CLIENT_ID`   | não         | Service ID da Apple                                             |
| `APPLE_TEAM_ID`     | não         | Team ID da Apple Developer                                      |
| `APPLE_KEY_ID`      | não         | Key ID da chave `.p8`                                           |
| `APPLE_PRIVATE_KEY` | não         | Conteúdo da chave `.p8` (com `\n` escapados)                    |

Gere o segredo de sessão com:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Sem `SMTP_URL`, os links de confirmação de e-mail e redefinição de senha são
impressos no console da API em desenvolvimento. Em produção eles não são
enviados, e a API avisa disso ao iniciar.

## Rotas da API

Todas ficam em `http://localhost:3333`. As rotas de `/api/auth` ficam antes do
guarda de sessão (as de `/me` e `/logout-all` exigem login); o resto de `/api`
exige sessão válida.

### Públicas

| Método | Rota          | O que faz             |
| ------ | ------------- | --------------------- |
| GET    | `/`           | Status da API         |
| GET    | `/api/health` | Health check          |

### Autenticação (`/api/auth`)

| Método | Rota                | O que faz                                   |
| ------ | ------------------- | ------------------------------------------- |
| GET    | `/providers`        | Lista os logins sociais configurados        |
| POST   | `/register`         | Cria a conta e o workspace da banda         |
| POST   | `/login`            | Abre a sessão                               |
| POST   | `/logout`           | Encerra a sessão atual                      |
| POST   | `/logout-all`       | Encerra todas as sessões                    |
| GET    | `/me`               | Dados da conta logada                       |
| PUT    | `/me`               | Atualiza o perfil                           |
| DELETE | `/me`               | Exclui a conta (LGPD)                       |
| POST   | `/me/password`      | Troca a senha e derruba as outras sessões   |
| GET    | `/me/sessions`      | Lista as sessões ativas                     |
| DELETE | `/me/sessions/:id`  | Encerra uma sessão específica               |
| GET    | `/me/export`        | Exporta os dados da conta (LGPD)            |
| POST   | `/me/verification-email` | Reenvia o e-mail de confirmação        |
| GET    | `/verify-email`     | Confirma o e-mail pelo link enviado         |
| POST   | `/forgot-password`  | Envia o link de redefinição de senha        |
| POST   | `/reset-password`   | Define a nova senha                         |

### Banda, repertório, setlists e shows

| Método | Rota                               | O que faz                          |
| ------ | ---------------------------------- | ---------------------------------- |
| GET    | `/api/bands`                       | Lista as bandas da conta           |
| GET    | `/api/songs`                       | Lista o repertório                 |
| POST   | `/api/songs`                       | Cadastra uma música                |
| PUT    | `/api/songs/:id`                   | Edita uma música                   |
| DELETE | `/api/songs/:id`                   | Remove uma música                  |
| GET    | `/api/setlists`                    | Lista as setlists                  |
| POST   | `/api/setlists`                    | Cria uma setlist                   |
| POST   | `/api/setlists/:id/songs`          | Adiciona uma música à setlist      |
| DELETE | `/api/setlists/:id/songs/:itemId`  | Tira uma música da setlist         |
| PUT    | `/api/setlists/:id/reorder`        | Reordena as músicas                |
| GET    | `/api/setlists/:id/duration`       | Duração total da setlist           |
| GET    | `/api/shows`                       | Lista os shows                     |
| POST   | `/api/shows`                       | Cria um show                       |
| PUT    | `/api/shows/:id`                   | Edita um show                      |
| DELETE | `/api/shows/:id`                   | Exclui o show e a setlist dele     |

### Integrantes, equipamentos, checklist e arquivos

| Método | Rota                                | O que faz                               |
| ------ | ----------------------------------- | --------------------------------------- |
| GET    | `/api/members`                      | Lista os integrantes                    |
| POST   | `/api/members`                      | Cadastra um integrante                  |
| PUT    | `/api/members/:id`                  | Edita um integrante                     |
| DELETE | `/api/members/:id`                  | Remove um integrante sem conta          |
| GET    | `/api/equipment`                    | Lista os equipamentos                   |
| POST   | `/api/equipment`                    | Cadastra um equipamento                 |
| PUT    | `/api/equipment/:id`                | Edita um equipamento                    |
| DELETE | `/api/equipment/:id`                | Remove um equipamento                   |
| GET    | `/api/shows/:id/checklist`          | Itens já conferidos do show             |
| PUT    | `/api/shows/:id/checklist`          | Substitui a lista de itens conferidos   |
| GET    | `/api/technical-files`              | Lista os arquivos técnicos              |
| POST   | `/api/technical-files`              | Cadastra um arquivo                     |
| PUT    | `/api/technical-files/:id`          | Edita os dados do arquivo               |
| DELETE | `/api/technical-files/:id`          | Apaga o arquivo                         |
| PUT    | `/api/technical-files/:id/content`  | Envia o documento (até 10 MB)           |
| GET    | `/api/technical-files/:id/content`  | Baixa o documento                       |

Os documentos ficam no PostgreSQL, com limite de 200 MB por banda.

Textos grandes demais são recusados com erro 400: música aceita título e
artista de até 120 caracteres, tom de até 20 e afinação de até 40; integrante, nome de até 80;
equipamento, nome de até 120 e categoria de até 60; show, nome e local de até
120, cidade de até 80, e horário, chegada, passagem de som e status de até 40; observações, até 2000; e a foto do perfil, URL de até
500.

## Autenticação e segurança

- Cadastro exige aceite dos Termos de Uso e da Política de Privacidade
  (versão `2026-11-04`), registrado na conta com data e versão.
- A senha nunca é armazenada: usamos `scrypt` com salt individual e comparação
  em tempo constante.
- A sessão é um token opaco enviado em cookie `HttpOnly` + `SameSite=Lax`
  (`sm_session`), válido por 30 dias. No banco fica apenas o hash SHA-256.
- Trocar ou redefinir a senha encerra as outras sessões ativas.
- Login, cadastro e recuperação de senha têm limite de tentativas por IP.
- O IP e o navegador são gravados apenas como hash nos eventos de auditoria.
- Nenhum token de sessão é guardado no `localStorage`.

### Login social

Os botões de Google e Apple só aparecem quando o provedor correspondente está
configurado. O fluxo usa Authorization Code com validação do `id_token` via
`jose`. Para a Apple, o client secret é assinado em tempo de execução com a
chave `.p8`.

## LGPD

A página **Perfil** concentra os controles de privacidade:

- exportação dos dados da conta e do workspace em JSON;
- alteração de senha e encerramento de sessões;
- revogação do consentimento de marketing;
- exclusão definitiva da conta.

Ao excluir a conta, o workspace é apagado se você for o único integrante; caso
contrário, apenas o seu vínculo é removido. Os documentos legais ficam em
`public/termos.html` e `public/privacidade.html`.

## Scripts

### Raiz

```bash
npm run dev      # SPA em modo desenvolvimento
npm run build    # type-check + build de produção
npm run preview  # serve o build
npm run lint     # ESLint
npm run dev:server  # atalho para subir a API a partir da raiz
npm run db:migrate  # aplica as migrações (roda em server/)
npm run db:seed     # cria a banda de demonstração (roda em server/)
```

### `server/`

```bash
npm run dev    # API com reload automático
npm run build  # compila TypeScript para dist/
npm start      # executa o build (via Node + Prisma/ESM)
npm run start:prod  # aplica as migrações e executa o build
npm test       # testes de integração (usa stagemanager_test)
```

## Testes

Os testes de integração criam e migram automaticamente o banco
`stagemanager_test`, criam contas reais via `/api/auth/register` e reaproveitam o
cookie de sessão. Eles limpam os dados ao final.

```bash
cd server
npm test
```

Defina `TEST_DATABASE_URL` se quiser usar outro banco de teste.

No frontend, os testes dos formatadores, da busca e da cópia local do Modo Palco
(`src/services/*.test.ts`) não precisam de banco. Na raiz do projeto:

```bash
npm test
```

Os testes dos helpers de validação (`server/src/lib/validation.test.ts`) e do
leitor de `SMTP_URL` (`server/src/auth/smtpUrl.test.ts`) não usam banco e rodam
junto com os de integração no `npm test`.

## Dados guardados no navegador

O banco é a fonte de todos os dados. O `localStorage` guarda só o que o Modo
Palco precisa, em chaves `stagemanager-stage-*`: a última cópia dos shows e a
música em que a banda parou. Essas chaves são apagadas ao sair da conta.

## Publicação

Em produção (`NODE_ENV=production`) a API também entrega o site compilado em
`dist/`, então basta um serviço Node e um PostgreSQL. O `render.yaml` descreve
esse serviço para o Render:

1. Crie um banco PostgreSQL no Neon, na região AWS US East 1, e copie a string
   de conexão. O banco grátis do Render é apagado depois de 30 dias.
2. No Render, escolha **New > Blueprint** e aponte para este repositório.
3. Preencha `DATABASE_URL`. `SMTP_URL` e `MAIL_FROM` podem ficar vazias, mas sem
   elas ninguém consegue redefinir a senha. No plano grátis do Render as portas
   25, 465 e 587 são bloqueadas, então use um SMTP em outra porta, como a 2525.
   No Brevo fica `smtp://login:chave@smtp-relay.brevo.com:2525`.

No plano grátis o site dorme depois de 15 minutos sem uso, e o primeiro acesso
demora cerca de um minuto.

As migrações são aplicadas a cada início. Em outra hospedagem, defina também
`SESSION_SECRET`, `FRONTEND_URL` e `API_PUBLIC_URL` (as duas com a URL pública).

Para simular a produção na sua máquina, com `server/.env` configurado:

```bash
npm run build
cd server
npm run build
NODE_ENV=production SESSION_SECRET=um-segredo-longo npm run start:prod
```

O site e a API respondem em `http://localhost:3333`.

## Problemas comuns no ambiente local

Alguns pontos que vale conferir quando o projeto não inicia corretamente:

- **A interface abre, mas não carrega dados:** confirme que a API está rodando
  na porta 3333 e que `VITE_API_URL` aponta para o endereço correto.
  Abra `http://localhost:3333/api/health` para conferir a resposta da API.
- **Erro de conexão com o banco:** verifique se o PostgreSQL está ativo e se
  `DATABASE_URL` no `server/.env` corresponde ao banco local. Depois execute
  `npx prisma migrate deploy` dentro de `server/`.
- **Erro de tipos ou cliente Prisma após mudar o schema:** execute
  `npx prisma generate` dentro de `server/` antes de tentar compilar novamente.
- **Falha ao executar testes:** os testes usam um banco separado
  (`stagemanager_test`). Confira as permissões do PostgreSQL e, se necessário,
  configure `TEST_DATABASE_URL` para apontar para um banco exclusivo de testes.

Antes de abrir um PR, costumo conferir pelo menos `npm run lint` e
`npm run build` na raiz. Mudanças na API também precisam passar por
`npm run build` dentro de `server/`.

## Checklist antes de publicar mudanças

Para evitar que uma alteração no frontend esconda algum problema na API, faço as
verificações por partes:

```bash
# Na raiz: qualidade do código e build da interface
npm run lint
npm run build

# No diretório server/: compilação da API
cd server
npm run build
```

Quando a mudança envolve rotas, autenticação ou banco, também executo `npm test`
no diretório `server/`, com o PostgreSQL de testes configurado. Nunca aponte
`TEST_DATABASE_URL` para um banco com dados que precisam ser preservados: os
testes criam registros e fazem limpeza durante a execução.

Depois de iniciar os dois serviços, vale conferir o endpoint `/api/health` e
abrir a interface no navegador. Build aprovado não substitui a conferência dos
fluxos que foram alterados.

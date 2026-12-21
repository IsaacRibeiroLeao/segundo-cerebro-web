# Segundo Cérebro (web)

Anotações de estudo bíblico conectadas por IA. Você escreve o que o Espírito Santo fala durante a leitura; o sistema liga cada nota às anteriores, mostra um mapa de conexões e permite conversar com as próprias anotações.

Stack: Next.js (App Router) + Tailwind + Supabase (Auth, Postgres/pgvector, Edge Functions) + Gemini (via Edge Function).

## Rodar localmente

```bash
cp .env.example .env.local   # preencha com a URL e a chave publicável do Supabase
npm install
npm run dev
```

## Variáveis de ambiente (Vercel e local)

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave publicável (`sb_publishable_...`) |

A chave do Gemini **não** fica no site: ela é um secret da Edge Function (`GEMINI_API_KEY`).

## Backend (Supabase)

- Tabela `sc_notas` com RLS por usuário e coluna `embedding vector(768)` (índice HNSW).
- Função SQL `sc_buscar_notas` (busca por similaridade).
- Edge Function `cerebro` (`supabase/functions/cerebro/index.ts`), com as ações `processar`, `conversar` e `reprocessar`.
- Secrets da função: `GEMINI_API_KEY` (obrigatório); `GEMINI_MODEL` (padrão `gemini-2.5-flash`) e `GEMINI_EMBED_MODEL` (padrão `gemini-embedding-001`) são opcionais.

O SQL das tabelas está em `supabase/migrations/`.

## Deploy

Importe o repositório na Vercel, defina as duas variáveis acima e publique. O cadastro por e-mail está habilitado com a confirmação de e-mail temporariamente desativada no Supabase Auth. O cadastro inicia uma sessão diretamente. O endereço informado não comprova identidade. Não o use para autorizar acesso a dados de terceiros.

Para reativar a confirmação, configure o SMTP e as URLs de produção no Supabase Auth, valide a entrega e ative Confirm Email. A opção vale para todo o projeto. A recuperação de senha continua dependendo de e-mail.

## Painel administrativo

O painel está em `/admin` e começa **sem nenhum administrador autorizado**.
Apenas o proprietário do banco pode habilitar um UUID de usuário previamente
verificado na tabela privada `sc_admin_private.administrators`. Não autorize
por e-mail, metadados de perfil ou configurações do navegador e não grave UUIDs
de administradores no repositório. A remoção dessa linha revoga a autorização.

O login normal não basta: o painel e as funções do banco exigem uma sessão Auth
atual, AAL2 e um fator TOTP verificado. O painel permite configurar o autenticador
se necessário. Não usa a chave service role no painel. O resumo só retorna
agregados; o acompanhamento de assinaturas mostra apenas e-mails de contas
com tentativa de assinatura do Second Brain, etapa da última tentativa, datas
e status de cobrança. A leitura de contatos exige os mesmos controles de acesso
e 2FA; não retorna IDs, links de checkout, dados de cartão, documentos ou notas.
Os e-mails podem não estar verificados e o status é o último registrado, não uma
consulta ao provedor em tempo real. Não há envio de mensagens nem alteração de assinatura.

Os cadastros são contabilizados pelo primeiro acesso autenticado ao aplicativo,
não pelo total de usuários do projeto Auth compartilhado. Contas antigas são
identificadas por registros pertencentes ao Second Brain e usam a data de criação
da conta Auth como aproximação. O plano Pro ativo exige um pagamento aprovado
com vigência atual, e a data de primeira cobrança aprovada usa a atualização
registrada pelo provedor; ela pode mudar após reconciliações.

### Acessos à tela de login

O painel exibe visualizações da tela pública de login: total desde o início da
medição, hoje e período selecionado. Não é uma contagem de visitantes únicos;
recarregar a tela conta novamente, enquanto mudar o idioma ou o formulário
não gera outra visualização. A tela de login do administrador e as páginas
autenticadas não contam. A coleta é best effort, sem cookies, e-mails,
identificadores, referenciadores ou IPs registrados pela métrica; bloqueadores
e tráfego automatizado podem afetar a contagem.

A variável exclusivamente de servidor `SC_LOGIN_METRIC_KEY` (64 caracteres
hexadecimais aleatórios) autoriza somente incrementos no contador. Configure
seu hash SHA-256 em `sc_login_ingest_private.login_metric_config` via proprietário
do banco, e mantenha o valor original em segredo na Vercel. A leitura passa
pela autorização administrativa e 2FA existentes.

### Apresentação e jornada do visitante

Visitantes sem sessão na página inicial veem a apresentação antes do login.
A demonstração utiliza exemplos bíblicos fixos, não envia textos à IA nem
requer cadastro. O formulário de entrada/cadastro mantém as regras de senha e
autenticação existentes; a tela de administração não passa pela apresentação.

A jornada registra apenas contadores por dia: abertura da apresentação,
abertura da demonstração, resultado demonstrado, abertura do cadastro e
tentativas de envio do cadastro. Os marcos de primeiro acesso e primeira nota
existente são consultados dos registros do aplicativo. Não há cookies,
identificadores de sessão, conteúdo ou e-mail nos eventos. Os números não
representam visitantes únicos nem acompanham uma coorte individual, e podem
ser afetados por recargas, bloqueadores ou automação. A medição começa na data
da migração e utiliza a chave de escrita `SC_LOGIN_METRIC_KEY` já configurada.
Toda leitura exige a autorização administrativa e 2FA existentes.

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

### Entrar com Google

O botão de entrada/cadastro com Google usa Supabase OAuth com PKCE em
`/auth/google`; a entrada e recuperação de senha por e-mail mantêm o fluxo
existente. O painel administrativo continua usando apenas e-mail/senha,
UUID autorizado e MFA.

Configuração:
1. No Google Auth Platform, configure o consentimento para usuários externos
   e um OAuth Client do tipo Web application. Use apenas os escopos
   `openid`, `email` e `profile`.
2. Adicione a origem `https://segundo-cerebro-web-psi.vercel.app` e a URI de
   retorno `https://diqubcrgnwamuoylfwhq.supabase.co/auth/v1/callback`.
3. Em Supabase Authentication > Sign In / Providers > Google, cadastre o
   Client ID e Client Secret exclusivamente no painel. Não grave o segredo
   no repositório ou em variáveis públicas. Em URL Configuration, **acrescente**
   `https://segundo-cerebro-web-psi.vercel.app/auth/google` aos Redirect URLs;
   preserve Site URL e os destinos existentes do projeto compartilhado.
4. Antes de habilitar, revise a configuração de confirmação de e-mail,
   SMTP e as identidades existentes. O cadastro atual confirma e-mails
   automaticamente, o que pode causar vinculação de identidades não
   verificadas ao usar OAuth. Não ative Google antes dessa revisão.
   A confirmação de e-mail é uma configuração global do projeto compartilhado.
5. Depois de confirmar a segurança e habilitar o provedor Google, configure
   `SC_GOOGLE_LOGIN_ENABLED=true` no ambiente de produção e redeploy.
   O botão aparece somente se a API de configurações do Auth indicar Google
   ativo, confirmação de e-mail exigida e novos cadastros permitidos.
   Teste entrada nova, conta existente, cancelamento, recuperação por e-mail
   e admin antes de divulgar. A integração não vincula usuários pelo próprio
   código: preserva a identidade gerenciada pelo Supabase.

### Planos Pro e idempotência

O Pro mensal custa R$ 14,90 (1 mês) e o anual custa R$ 149,00 (12 meses),
com renovação automática e os mesmos limites mensais de IA. O backend escolhe
o valor e a frequência a partir do catálogo, nunca de um preço enviado pelo
cliente. A migração mantém todas as assinaturas anteriores no mensal e não
altera a vigência dos pagamentos existentes.

Cada criação usa um Idempotency-Key UUID por intenção, vinculado à conta e a
uma única referência de checkout. A transação serializa as reservas por conta
e preserva o índice de uma única assinatura aberta; um retry não cria um novo
checkout e uma troca de ciclo exige cancelar o checkout pendente. A referência
também é enviada ao Mercado Pago como X-Idempotency-Key. A documentação de
criação de assinatura não garante esse cabeçalho nesse endpoint: o sistema
não depende dele. Se o POST tiver resultado incerto, não envia outro POST:
consulta a assinatura no provedor e só reconcilia uma referência exata;
se não localizar a assinatura, mantém a reserva para revisão.

O cancelamento usa a referência da assinatura da própria conta e não pode
cancelar uma assinatura nova por replay de um pedido antigo. Webhooks
verificam a assinatura HMAC, reconsultam o provedor, conferem valor, moeda,
frequência e referência, e gravam uma única cobrança por invoice/payment ID.
A vigência de uma fatura é calculada uma vez e não é estendida por replay.
Status antigos não reabrem uma assinatura cancelada nem substituem uma
atualização de pagamento mais recente. O acesso Pro só vem de cobrança
aprovada, válida e ainda dentro da vigência; cancelar impede renovações
futuras sem encurtar o período pago. A receita mensal recorrente no admin
normaliza renovações anuais dividindo por doze, não representa dinheiro recebido.

Antes de liberar uma mudança de plano/preço, aplique a migração compatível com
o código anterior, verifique os limites/permissões e publique a alteração
da aplicação. Teste o checkout em modo de teste do Mercado Pago sem
cobrar um cliente real.

### Beta, atendimento e documentos legais

- Páginas públicas: `/termos`, `/privacidade` e `/assinaturas`. A versão atual é registrada no banco. Ao alterar documentos, publicar uma nova versão (manter o conteúdo histórico para consulta) e atualizar o registro `sc_legal_private.release`.
- Perfil → Privacidade: aceite contratual e ciência dos documentos, confirmação de maioridade, autorizações específicas e revogáveis de dados de estudo e uso da IA. Revogar consentimento não cancela a cobrança; leitura/exportação/exclusão de notas existentes e suporte permanecem disponíveis. As políticas restritivas de gravação e a função Cerebro verificam autorizações no banco.
- Perfil → Feedback e suporte: relatos autenticados, incluindo reclamações de cobrança/reembolso e privacidade; status e histórico. Admin → Feedback e suporte: acesso mediante allowlist e AAL2, filtros e alteração de status. E-mail de contato exibido quando autorizado pelo autor. A equipe precisa verificar e atender os pedidos — não há envio automático de e-mail ou reembolso automático.
- A identificação publicada usa o endereço comercial informado pelo operador (bairro, cidade e CEP); completar logradouro/número e rever os documentos e operações com assessoria jurídica. Confirmar contratos de tratamento e transferência internacional, configuração de retenção e processo para atendimento e exclusão de dados. O Gemini utilizado deve permanecer vinculado ao faturamento ativo.
- Implantação em duas etapas: aplicar migrações de feedback/aceite (enforcement inicialmente desativado), implantar a Edge Function `cerebro` e o frontend; após validar ambos em produção, ativar o enforcement da versão. Não ativar antes de o fluxo de aceite estar disponível.

### Arquitetura e manutenção

Consulte [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) para os limites entre camadas, regras de segurança e procedimento de atualização.

### Oferta de lançamento mensal

A migração `20261222163119_sc_monthly_launch.sql` reserva até 10 vagas no banco.
Uma reserva começa no checkout, é definitiva na autorização e não é renovada ao cancelar e assinar novamente.
Falhas de criação confirmadas e checkouts cancelados antes da autorização liberam a vaga.
O preço de R$ 9,90 vale para as três primeiras mensalidades aprovadas. O webhook pede
ao Mercado Pago a alteração para R$ 14,90 após o terceiro período distinto.
O plano anual e os contratos anteriores mantêm os valores originais.

A revisão diária da Vercel às 09h15 UTC exige `CRON_SECRET` em produção.
Ela revisita cobranças promocionais para recuperar notificações perdidas e cancela
checkouts promocionais ainda pendentes após 24 horas. Em caso de erro 503,
verifique os logs de `/api/billing/review` e `/api/billing/webhook`. Uma criação
sem resposta do provedor permanece reservada até conciliação por referência.


### Diagnóstico de conversão

A demonstração de exemplo é interativa e não envia conteúdo pessoal à IA.
O cadastro por e-mail pede apenas e-mail e uma senha forte. As métricas
públicas são agregadas por dia, com lista fechada de eventos: abertura,
tentativa, validação de e-mail/senha, envio ao Auth, falha, resposta sem sessão,
retorno explícito e início/falha do fluxo Google. Nenhum identificador de visitante,
credencial, dado do formulário ou erro bruto é enviado nesse evento. O painel
administrativo usa a mesma autorização AAL2 para exibir os totais e o aceite
dos termos dos novos usuários. Os totais de eventos não representam uma coorte.

O login Google permanece desativado até a configuração OAuth e a revisão de
segurança de autenticação compartilhada descritas acima.


### Lembretes opcionais por e-mail

- O aceite é separado dos termos, consentimento de estudo e IA. O cadastro
  apresenta a escolha depois da confirmação do e-mail; contas existentes
  recebem um convite na tela inicial, que pode ser dispensado. A preferência
  é persistida via RPC `sc_email_preference` e pode ser desativada em
  Perfil → Privacidade. Nenhum cadastro antigo é promovido a opt-in.
- O worker privado existente no Supabase (`sc_mail_private`) seleciona
  endereços confirmados com autorização ativa e controla os estágios de
  inatividade de 48 horas e 7 dias. A RPC de descadastro é usada por
  `/api/reminders/unsubscribe`; GET só exibe uma confirmação, POST desativa.
- Configure `RESEND_API_KEY` (chave de envio), `SC_REMINDER_FROM` (remetente
  verificado), `SC_REMINDER_DATABASE_KEY` (chave do worker, vinculada ao hash
  de configuração no banco) e `CRON_SECRET` exclusivamente no servidor.
  A rota `/api/reminders/send` exige CRON_SECRET e
  processa até 3 candidatos por chamada. Sem configuração completa ele
  retorna 503 sem reivindicar trabalhos. A Vercel agenda um GET diário às 12h UTC (9h de Brasília).
  O primeiro aviso sai na primeira execução elegível após 48h, o segundo
  após 7 dias, antes de 9 dias. POST permite execução manual autenticada. Antes de enviar, verifique a identidade e
  endereço válido do remetente e as regras do provedor. Não utilize o worker
  para enviar a contas que não optaram por receber lembretes.

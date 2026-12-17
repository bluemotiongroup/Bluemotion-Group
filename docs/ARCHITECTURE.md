# Arquitetura do BLUEMOTION OS

## 1. Visão geral

```
                 Navegador (computador, tablet, celular)
                                │  HTTPS
┌───────────────────────────────▼────────────────────────────────────┐
│  Aplicação web — Next.js 16 (App Router, Server Components)        │
│  ┌───────────────┐  ┌──────────────────────┐  ┌──────────────────┐ │
│  │ Telas (React) │→ │ Ações de servidor /   │→ │ Módulos de       │ │
│  │ por módulo    │  │ rotas de API          │  │ domínio          │ │
│  └───────────────┘  └──────────────────────┘  │ (clientes, CRM,  │ │
│                                                │ propostas, …)    │ │
│  ┌──────────────────────────────────────────┐  │  assertCan() +   │ │
│  │ Jarvis: orquestrador → agentes →          │→ │  auditoria em    │ │
│  │ ferramentas (mesmas regras do domínio)    │  │  toda escrita    │ │
│  │ Camada de provedores (Claude / OpenAI)    │  └────────┬─────────┘ │
│  └──────────────────────────────────────────┘           │           │
└─────────────────────────────────────────────────────────┼───────────┘
                                                          │
┌───────────────────────┐        ┌────────────────────────▼──────────┐
│ Worker (Node)         │◄──────►│ PostgreSQL 16                     │
│ automações agendadas  │ fila   │ dados, auditoria, sessões, fila   │
│ (pg-boss), manutenção │ pg-boss│ (pg-boss), memória do Jarvis      │
└───────────────────────┘        └───────────────────────────────────┘
        Integrações externas (OAuth por usuário): Microsoft Graph · futuras: Canva, Google, Meta, WhatsApp
```

**Estilo:** monólito modular, com duas unidades de execução (web e worker) e um banco. Cada domínio fica em `src/server/modules/*`, recebe um `Actor` (quem age) e verifica as permissões dele. As telas, o Jarvis, as automações e as futuras APIs passam pelas mesmas funções. Não existe um "atalho" com regras diferentes.

## 2. Decisões e alternativas

| Decisão | Escolha | Alternativas avaliadas | Por quê |
|---|---|---|---|
| Estilo | **Monólito modular** + worker | Microsserviços; BaaS (Supabase/Firebase) | Equipe pequena, um deploy, transações simples entre módulos. Módulos isolados por pasta permitem separar serviços no futuro sem reescrever. BaaS traria dependência de fornecedor e regras de acesso espalhadas |
| Front + back | **Next.js 16 + React 19 + TypeScript** | Next + NestJS separado; SPA + API | Um único código tipado de ponta a ponta. Server Components e Server Actions reduzem a API pública e o código repetido. NestJS dobraria deploys e camadas sem ganho nesta escala |
| Banco | **PostgreSQL 16** | MySQL; MongoDB | Relacional (cliente → proposta → projeto → financeiro), transações, busca textual em português, JSONB para auditoria e mensagens de IA |
| ORM | **Drizzle ORM** + migrações SQL versionadas | Prisma | Drizzle não tem motor binário, gera SQL legível e revisável (`drizzle/*.sql`), lida bem com transações e índices parciais, e funciona igual em testes e produção. O Prisma estava em versão RC (8.0) quando o projeto começou |
| Valores | **Centavos inteiros** (`bigint`) | `numeric`/`float` | Sem erro de arredondamento em totais e margens |
| Autenticação | **Própria**: Argon2id + sessões no banco + **Entra ID (OIDC/PKCE)** opcional | Auth.js; serviço externo | Controle total de bloqueio, expiração, auditoria e da vinculação com contas Microsoft já cadastradas, sem dependência paga |
| Autorização | **RBAC**: perfil + departamento + exceções individuais (negação prevalece) | ACL por registro | Cobre os perfis pedidos, com regras de dono para oportunidades e tarefas |
| Filas e agendamentos | **pg-boss** (no próprio PostgreSQL) | Redis + BullMQ; cron do servidor | Sem serviço extra nem custo; retentativas, cron com fuso de São Paulo e histórico |
| IA | **Camada própria de provedores** (Anthropic e OpenAI via HTTP oficial) | SDKs acoplados; frameworks de agentes | Troca de modelo por configuração; registro de uso e custo em um único ponto; fallback entre provedores |
| Ferramentas do Jarvis | **Registro interno de ferramentas** (Zod → JSON Schema) | Servidor MCP desde já | As ferramentas rodam no mesmo processo, com a transação e as permissões do usuário. O MCP agrega valor para **clientes externos** (Claude Desktop, outros agentes); um adaptador MCP que exponha o mesmo registro está previsto no roadmap |
| PDF | **pdfkit** no servidor | Navegador headless | Leve, sem Chrome no servidor |
| Logs | **pino** (JSON) | — | Pronto para qualquer coletor de logs |
| Implantação | **Docker** (alvo padrão `app` — web, worker e migrações — e alvo enxuto `web`) + `output: standalone` | Plataforma específica | Roda em qualquer provedor (Railway, VPS, Azure) |

## 3. Estrutura de pastas

```
src/
  app/                 telas e rotas (Next.js App Router)
    (auth)/            login e redefinição de senha
    (app)/             área autenticada: visão geral, jarvis, comercial, clientes, propostas,
                       projetos, tarefas, aprovações, automações, notificações, configurações
    api/               saúde, OAuth Microsoft
  components/          componentes de interface (ui.tsx, formulários, shell, RichText)
  lib/                 funções puras compartilhadas entre servidor e navegador (formatação, totais)
  server/
    auth/              senhas, sessões, permissões (catálogo), RBAC
    db/                esquema, cliente, migração, bootstrap de dados de referência
    modules/           domínio: companies, crm, proposals, projects, approvals, users, memory…
    ai/                jarvis (orquestrador), router (provedores, custo, orçamento), agents, tools, providers
    automations/       catálogo e executor das automações
    integrations/      microsoft (OAuth + Graph)
    web/               sessão HTTP, wrapper de ações, limite de requisições
  worker/              processo de automações (pg-boss)
drizzle/               migrações SQL versionadas
tests/                 unit, integration (banco real) e e2e (navegador)
docs/                  documentação
```

## 4. Fluxo de uma ação

1. A tela chama uma **ação de servidor** (`app/(app)/*/actions.ts`).
2. `runAction` obtém a sessão, monta o `Actor` com as permissões **efetivas** (lidas a cada requisição) e trata os erros.
3. A função de domínio valida a entrada (Zod), checa a permissão (`assertCan`), grava em **transação** e registra a **auditoria** (antes/depois, sem segredos).
4. `revalidatePath` atualiza as telas.

## 5. Jarvis

- **Orquestrador** (`server/ai/jarvis.ts`): recebe a mensagem, carrega o histórico da conversa, envia ao modelo apenas as **ferramentas que o usuário pode usar** e executa as chamadas. Também pode **acionar agentes especializados**, consolida a resposta e guarda tudo.
- **Agentes** (`server/ai/agents/definitions.ts`): 10 agentes (CEO/Estratégia, Comercial, Marketing, Audiovisual, Eventos, Financeiro, Operações, Compras, Inteligência de Mercado, Controladoria). Cada um tem instruções, lista de ferramentas autorizadas, tipo de tarefa (define o modelo) e versão. O agente de Compras declara que o módulo ainda não existe, em vez de improvisar.
- **Ferramentas** (`server/ai/tools`): 33 ferramentas por domínio, cada uma com nome, descrição, parâmetros (Zod), permissões exigidas, risco (`read`, `write`, `sensitive`), versão, registro de execução e retorno estruturado. Escritas usam **idempotência** (a mesma chamada não duplica registros). Ações **sensíveis** (enviar e-mail, convidar pessoas externas) viram pedido de aprovação e só são executadas depois da decisão humana, em nome de quem pediu.
- **Provedores** (`server/ai/providers`, `router.ts`): formato de mensagem independente de provedor; modelo por tarefa (`orchestrate`, `analysis`, `fast`); duas tentativas em falha temporária; provedor reserva; limite mensal em dólar; registro de tokens, latência e custo por usuário, departamento, agente e conversa; cache de prompt (system + ferramentas).
- **Memória** (`modules/memory.ts`): 8 níveis (empresa, cliente, projeto, processo, usuário, conversa, decisão, operacional), com origem, data, confiabilidade, classificação e substituição sem apagar o histórico. A leitura respeita a classificação e as permissões.
- **Proteção contra prompt injection:** resultados de ferramentas chegam ao modelo dentro de `<dados_do_sistema>`, e o prompt instrui que esse conteúdo é dado, nunca instrução. Mesmo que o modelo tente, ele não alcança ferramentas fora das permissões do usuário, e as ações sensíveis passam por aprovação.

## 5.1 Empresa autônoma (0.6.0)

```
 Pessoa / Jarvis na conversa ──atribuir_tarefa──► agent_tasks (fila, status queued)
                                                        │  worker: agents.dispatch a cada minuto
                                                        ▼
            claimNextTask (SKIP LOCKED, 1 tarefa por agente) ──► runClaimedTask
                 │ ator = permissões do MANDANTE ∩ ferramentas do cargo ∩ teto de autonomia
                 │ modelo ⇄ executeTool (matriz: 1 executa · 2 se teto ≥ 2 · 3/acima do teto → aprovação · 4 nunca)
                 ▼
   done │ waiting_approval (central de aprovações decide → done/cancelled)
        │ waiting_subtasks (atribuir_tarefa dentro da tarefa → subtarefa; ao terminar todas, a mãe volta à fila)
        │ escalated (escalar → superior recebe tarefa nova, ou o mandante é avisado)
        │ queued com espera (falha: 1, 2, 4 min) → failed na 3ª (escala + aviso; 3 falhas seguidas pausam o agente)
```

- **Fonte da estrutura:** cargos, instruções e ferramentas ficam no código (versionados); o banco guarda o estado real, a configuração ajustável (teto, pausa) e o histórico. `syncOrganization` grava os dados do código a cada `npm run setup`, sem sobrescrever teto, pausa ou estado.
- **Identidade:** nenhum agente tem conta própria. Toda tarefa tem um mandante (`requested_by_user_id`), herdado pelas subtarefas. Um agente nunca tem mais permissão que o mandante.
- **Matriz de autonomia:** nível padrão pela natureza da ferramenta (consulta 1, alteração 2, efeito externo 3), com exceções gravadas em `tool_autonomy` e editáveis na tela. Ferramentas de efeito externo não podem descer abaixo do nível 3. O nível 4 é recusado também na conversa.
- **Contra laços e custo:** 3 níveis de delegação, 5 subtarefas por tarefa, 8 rodadas de modelo por execução, 3 tentativas por tarefa, limite mensal de IA. Um agente não delega para si mesmo e vagas planejadas não recebem tarefas.
- **IA indisponível por configuração** (sem chave, limite atingido, pausa): a tarefa volta à fila em 15 min sem gastar tentativa; o agente aparece como "bloqueado". Falha do provedor depois das novas tentativas conta como falha do agente.
- **Observabilidade:** `agent_messages` (comunicação), `ai_tool_executions.agent_task_id` (ferramentas), `ai_usage.agent_task_id` (custo), `audit_log` (`agent_task.*`, `agent.update`, `autonomy.tool_level`) e `settings.agents.last_dispatch` (última passagem do worker).
- **A agência como interface (0.14.0):** `lib/agency.ts` é o mapa único de departamentos → módulos → salas. O shell (`components/shell/`) desenha o trilho de departamentos, o caminho "Sede › Departamento › Módulo", o "Ir para…" (Ctrl/⌘ + K) e a faixa da sala com a presença dos agentes (`/api/sede/agentes`, consulta leve compartilhada por contexto). A página inicial `/` é a sede 3D; `/departamentos/[chave]` é a página de cada sala; o painel executivo fica em `/diretoria`. Tema e componentes: `docs/DESIGN_SYSTEM.md`.
- **Sede Digital (`/`):** componente cliente (Three.js, carregado só nessa tela, sem renderização no servidor) que lê `/api/sede/estado` (`getHeadquartersState` = `getCompanyState` + painéis das salas + histórico curto por agente) a cada 5 s. Cena em `app/(app)/sede/scene/` (arquitetura, móveis, painéis, agentes); a planta e as rotas de caminhada são funções puras testadas (`lib/hq-layout.ts`). Toda animação corresponde a um estado ou mensagem gravada. Detalhes em `docs/SEDE_DIGITAL.md`.

## 6. Automações
Catálogo em `server/automations/definitions.ts`; executor em `runner.ts`; agendamento pelo worker (pg-boss, fuso America/Sao_Paulo). Cada execução gera um registro com status, resultado e erro. Existem um interruptor geral (configuração ou variável de ambiente) e a desativação individual. Nesta versão todas as automações são de **nível 1 (consultivo)**: identificam e notificam, sem alterar dados de negócio.

## 6.1 Importação de projetos
Fluxo: **envio** (CSV/XLSX/XLS) → **leitura** (`server/imports/read-file.ts`: CSV com papaparse; Excel numa *worker thread* isolada, `xlsx-worker.cjs`, com limite de tempo e memória) → **interpretação** (`lib/project-import/`: cabeçalho e aba, colunas por nome e por conteúdo, datas/valores/status brasileiros, área do projeto; o Jarvis sugere só as colunas que as regras não reconhecem) → **rascunho** (`project_imports`) → **conferência** na tela (correções salvas no rascunho, pré-visualização recalculada no servidor) → **execução** (`modules/project-import.ts`), linha a linha em pontos de salvamento, usando `createCompany`, `createProject` e `createTask` — as mesmas regras, permissões e auditoria do cadastro manual. Origem `import` em projetos, clientes e tarefas.

## 6.3 Sede na Faria Lima (0.16.0)
A cena da sede (`src/app/(app)/sede/scene`) passou a ter módulos separados: `architecture.ts` (pavilhão, forros, fachada, interiores), `furniture.ts`, `city.ts` (entorno), `traffic.ts` (veículos e pedestres instanciados), `sky.ts` (céu, sol, noite, luzes internas), `textures.ts` (geradores e carregamento de `public/sede/tex/`) e `cinema-post.ts` (pós-processamento). As plantas puras ficam em `src/lib/hq-layout.ts`, `src/lib/faria-lima.ts` e `src/lib/solar.ts`. O nível de qualidade é escolhido pela placa de vídeo. Detalhes em `docs/SEDE_FARIA_LIMA.md`.

## 6.2 Bluemotion Experience (0.15.0)
Roda dentro da sede 3D (`src/app/(app)/sede`): o roteiro (`lib/experience/tour.ts`) é montado sobre as mesas reais, o diretor (`lib/experience/director.ts`) dá posição, alvo e campo de visão para qualquer instante, e `api.cinema` (em `scene/index.ts`) aplica isso no laço da cena, com o pós-processamento (`scene/cinema-post.ts`) criado só durante o filme. As telas reais entram por um `iframe` da mesma origem, deformado por `matrix3d` até os cantos projetados do painel; o `layout.tsx` marca `data-embedded` para esconder o menu dentro do quadro. A trilha é gerada pelo Web Audio (`sede/experience/audio.ts`). Detalhes em `docs/EXPERIENCIA.md`.

## 7. Evolução sem reconstrução
- **Novo módulo:** tabelas em `schema.ts` + migração, funções em `modules/`, telas em `app/(app)/<modulo>`, permissões em `permissions.ts`, ferramentas para o Jarvis e item de menu.
- **Novo agente:** uma entrada em `definitions.ts`.
- **Novo provedor de IA:** uma classe que implementa `LLMProvider`.
- **Portais de cliente e fornecedor:** a mesma base, com perfis externos (o perfil "Prestador externo" já existe).
- **App próprio ou desktop:** consome as mesmas regras via rotas de API, a expor conforme a necessidade.

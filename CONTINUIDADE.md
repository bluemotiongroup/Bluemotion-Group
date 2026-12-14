# Continuidade do desenvolvimento — Bluemotion Autonomous Company

**Última sessão:** 14/12/2026 · **Versão:** 0.6.0 · **Base recebida:** BluemotionOS-main.zip (0.5.0)

Este arquivo existe para que a próxima sessão (de qualquer pessoa ou IA) continue exatamente daqui, sem recomeçar.

## 1. Estado atual
- O sistema 0.5.0 recebido foi auditado e **preservado**: todo o código existente continua igual, salvo os ajustes listados em "Arquivos modificados".
- A 0.6.0 acrescenta o **núcleo da empresa autônoma**: departamentos, agentes persistentes, fila executada pelo worker, matriz de autonomia, delegação, escalonamento, indicadores reais, telas Empresa e escritório 3D (versão 1).
- Diagnóstico completo e plano de 14 fases: documento "Bluemotion Autonomous Company — diagnóstico e plano" (entregue junto com esta versão).

## 1.1 Produção (14/12/2026)
- **Endereço:** https://web-production-2d12a427.up.railway.app — projeto Railway "lively-passion", ambiente production, região us-east4.
- **Serviços:** `web` (Dockerfile, pré-deploy `npm run setup`, verificação `/api/health`), `worker` (`npm run worker`, variáveis por referência ao `web`) e `Postgres` (volume de 500 MB).
- **Código:** GitHub `bluemotiongroup/Bluemotion-Group`, branch `main` (deploy automático; mudanças só em documentação não disparam deploy).
- **Banco novo, sem dados:** administrador inicial `agnaldo.aluiz@gmail.com`; a senha inicial está no log do pré-deploy do primeiro deploy do `web`.
- **Faltam:** `ANTHROPIC_API_KEY` (nova) no `web` e redeploy do `worker`; `ENCRYPTION_KEY` antes de conectar o Microsoft 365; repositório privado.
- O sistema anterior (bluemotionos-production.up.railway.app) continua em outra conta da Railway, com os dados antigos.

## 2. Arquivos novos
| Arquivo | Para quê |
|---|---|
| `drizzle/0004_empresa_autonoma.sql` | Migração só aditiva |
| `src/server/agents/org.ts` | 22 departamentos (missão, área) |
| `src/server/agents/tasks.ts` | Domínio: sincronizar estrutura, atribuir/delegar, escalar, ação humana (nível 4), aprovação → tarefa, cancelar, devolver, configurar agente e matriz, consultas |
| `src/server/agents/runtime.ts` | Fila e execução no worker (claim, execução, sucesso/falha, recuperação, despacho) |
| `src/server/agents/metrics.ts` | Indicadores reais (autonomia, sucesso, intervenções, custo) |
| `src/server/agents/state.ts` | Estado da empresa para telas e 3D |
| `src/server/ai/tools/org.ts` | Ferramentas `atribuir_tarefa`, `acompanhar_tarefas`, `indicadores_empresa`, `escalar`, `preparar_acao_humana` |
| `src/app/(app)/empresa/**` | Telas Empresa, agente, tarefa, matriz, escritório 3D |
| `src/app/api/empresa/estado/route.ts` | Estado para o 3D |
| `src/lib/office-layout.ts` | Planta do escritório (função pura) |
| `tests/integration/empresa-autonoma.test.ts`, `tests/unit/escritorio-3d.test.ts`, `tests/e2e/empresa.spec.ts` | Testes |
| `.env.example`, `CONTINUIDADE.md` | Instalação e continuidade |

## 3. Arquivos modificados (e por quê)
| Arquivo | Mudança |
|---|---|
| `src/server/db/schema.ts` | Tabelas novas; colunas opcionais em `departments`, `ai_usage`, `ai_tool_executions` |
| `src/server/ai/agents/definitions.ts` | Agentes ganharam cargo, departamento, superior, capacidade, dependências, teto; +7 agentes com ferramentas e 6 vagas planejadas; instruções originais mantidas |
| `src/server/ai/tools/registry.ts` | Níveis de autonomia, ferramentas só de tarefa, escopo de idempotência, registro da tarefa |
| `src/server/ai/tools/index.ts` | Registra as ferramentas de organização; aprovação de ação de agente atualiza a tarefa |
| `src/server/ai/router.ts` | Motivo da indisponibilidade da IA; custo por tarefa; mês do limite no fuso de São Paulo |
| `src/server/ai/jarvis.ts` | Prompt do CEO (atribuir/acompanhar), delegação síncrona sem o próprio Jarvis nem vagas |
| `src/server/auth/rbac.ts` | `autonomy` no ator; `usersWithEffectivePermission` |
| `src/server/auth/permissions.ts` | `company.*`; concessões únicas (`PERMISSION_GRANTS`); departamentos vêm de `org.ts` |
| `src/server/db/bootstrap.ts` | Aplica concessões e sincroniza a estrutura |
| `src/server/automations/runner.ts` | Destinatários pela permissão efetiva |
| `src/worker/index.ts` | Fila `agents.dispatch` a cada minuto |
| `src/server/modules/settings.ts`, `configuracoes/*` | Interruptor "pausar agentes autônomos" |
| `src/components/shell/*` | Menu Empresa e Escritório 3D |
| `playwright.config.ts` | Projeto `empresa` com WebGL por software |
| `package.json` | 0.6.0; `three` e `@types/three` |

## 4. Testes realizados nesta sessão
- Base recebida: typecheck ok, 72/72 testes, 5/5 E2E, build ok.
- Ao final: typecheck ok, **89/89** testes, **6/6** E2E, build ok, worker executado contra o banco de teste (passagem pela fila registrada).
- Os agentes foram testados com **provedor roteirizado**; o modelo real não foi chamado (sem chave neste ambiente).

## 5. Problemas conhecidos
- Comportamento real dos agentes com o modelo ainda não medido.
- SheetJS 0.18.5 com alerta conhecido (contido; ver `docs/SECURITY.md`).
- Limite de requisições em memória (vale para uma instância).
- Escritório 3D versão 1: personagens estilizados; com muitos agentes, a planta precisa de navegação por andar.
- O valor padrão do limite de IA no código é US$ 150; o `.env.example` usa US$ 100, como recomenda `docs/CUSTOS.md`.

## 6. Dependências do proprietário (bloqueiam a validação real)
1. Trocar a chave da Anthropic exposta e definir `ANTHROPIC_API_KEY` em homologação/produção.
2. Tornar o repositório privado.
3. Criar o serviço worker na Railway (`npm run worker`).
4. Decidir: integrar ou absorver a plataforma de fornecedores e pagamentos; CNPJ que fatura.
5. Registrar o app no Entra ID (Microsoft 365).
6. Aprovar o limite mensal de IA incluindo os agentes autônomos.

## 7. Próximas tarefas (em ordem)
1. **Homologação com IA real:** rodar "Jarvis, precisamos aumentar o faturamento em 30%" e 10 tarefas por departamento; medir custo por tarefa, taxa de sucesso, autonomia real e qualidade; ajustar instruções e tetos.
2. **Fase 5:** metas e KPIs por departamento (tabela de metas + cálculo pelo banco), relatórios diário/semanal/mensal escritos pelo Jarvis (automação que cria tarefa para o agente de BI e entrega ao proprietário).
3. **Eventos de domínio:** "proposta aceita" cria tarefa de onboarding para Atendimento e de planejamento para a frente do projeto, sem comando.
4. **Fase 6:** importação de leads (reaproveitar o motor de importação), qualificação por pontuação, cadência de follow-up, proposta com identidade visual e opções.
5. **Fase 9 antes da 7:** patrimônio e reservas (dão ferramentas a Eventos e Audiovisual e preenchem a vaga de Patrimônio).
6. **Fase 8:** depois da decisão sobre a plataforma de fornecedores.

## 8. Como retomar
```bash
cp .env.example .env    # preencha DATABASE_URL, ENCRYPTION_KEY, BOOTSTRAP_ADMIN_*
npm ci
npm run setup           # migrações 0000–0004, estrutura da empresa, permissões novas
npm run dev             # telas; Empresa em /empresa, 3D em /empresa/escritorio
npm run worker          # fila dos agentes e automações
npm test                # 89 testes (PostgreSQL local, banco bluemotion_test)
npm run build && PW_CHROME_PATH=/usr/bin/google-chrome npm run test:e2e
```
Regras para continuar: nada de dados inventados; agente novo só com ferramentas reais (senão, vaga planejada); toda ação nova com nível na matriz; teste de integração para cada regra nova; atualizar CHANGELOG, STATUS e este arquivo ao fim da sessão.

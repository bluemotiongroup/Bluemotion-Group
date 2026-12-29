# Continuidade do desenvolvimento — Bluemotion Autonomous Company

**Última sessão:** 29/12/2026 · **Versão:** 0.18.0 · **Base recebida:** BluemotionOS-main.zip (0.5.0)

Este arquivo existe para que a próxima sessão (de qualquer pessoa ou IA) continue exatamente daqui, sem recomeçar.

## 1. Estado atual
- O sistema 0.5.0 recebido foi auditado e **preservado**: todo o código existente continua igual, salvo os ajustes listados em "Arquivos modificados".
- A 0.6.0 acrescenta o **núcleo da empresa autônoma**: departamentos, agentes persistentes, fila executada pelo worker, matriz de autonomia, delegação, escalonamento, indicadores reais, telas Empresa e escritório 3D (versão 1).
- A 0.7.0 acrescenta a **operação comercial**: importação de prospecção para o CRM, painel de resultados que separa atividade de dinheiro, recebimentos, metas, quatro rotinas dos agentes e pesquisa web (desligada por padrão). Detalhes no CHANGELOG.
- A 0.18.0 cria as **Vendas do dia** (`docs/VENDAS_DIARIAS.md`): o Agente Comercial escolhe as empresas e escreve; cada mensagem espera aprovação; envio, retorno e resposta ficam registrados. Testes: **188/188**, build ok e fluxo conferido por HTTP no servidor de produção local. O cenário `operacao-vendas.spec.ts` foi escrito, mas **não executado** (sem navegador no ambiente); rode-o antes de homologar.
- A 0.17.0 aplica a **identidade Luz Lunar** e a **logo oficial** em todas as telas, no PDF e na sede 3D. Também acrescenta carregamento, erros e 404 com a marca e corrige a rolagem lateral no celular. Para aplicar a marca, siga as regras de `docs/IDENTIDADE_VISUAL.md`, e use `scripts/auditoria-visual.mjs` para revisar as telas.
- A 0.16.0 **reconstrói a sede na Faria Lima**: entorno urbano em 3D com trânsito, prédio com forro, fachada com brises e marquise, interiores redesenhados, materiais PBR, sol na hora real de São Paulo e qualidade automática. Detalhes em `docs/SEDE_FARIA_LIMA.md`.
- A 0.15.0 cria a **Bluemotion Experience**: apresentação cinematográfica dentro da sede 3D, com câmera contínua, telas reais atravessadas, dados reais, trilha original, modo filme e exploração livre. Detalhes em `docs/EXPERIENCIA.md`.
- A 0.14.0 transforma o **sistema inteiro na agência**: a sede é a página inicial, a navegação é por departamentos (`src/lib/agency.ts`), cada sala tem página própria e todas as telas usam o design system Bluemotion Studio (`docs/DESIGN_SYSTEM.md`).
- A 0.13.0 cria a **Sede Digital** (`/sede`): a empresa numa sede 3D com 13 ambientes, agentes guiados pelo estado real e painéis com dados do sistema. Plano, dependências e próximas fases em `docs/SEDE_DIGITAL.md`.
- A 0.12.0 coloca a **missão contínua** do proprietário (16/12/2026) no prompt do Jarvis e de todos os agentes e cria a rotina semanal "Radar de oportunidades" (Agente de Inteligência de Mercado, segundas às 10h). O radar v1 feito à mão está na planilha "Radar de oportunidades Bluemotion" (artefato Sheets do proprietário).
- A 0.11.0 liga o WhatsApp pela **Zernio**, a parceira que a Bluemotion usou para conectar o número +55 19 99621-3831 em coexistência: falta só `WHATSAPP_ZERNIO_API_KEY` no Railway e o botão de conectar o webhook.
- A 0.10.0 permite usar o **número do aplicativo WhatsApp Business** (coexistência) pela 360dialog, parceiro oficial da Meta: respostas da equipe pelo celular entram na conversa e pausam o agente. Contratar a 360dialog é decisão do proprietário (há mensalidade).
- A 0.9.0 coloca os **agentes no WhatsApp** (API oficial da Meta): atendimento automático, lead no CRM, passagem para a equipe, permissão e descadastro, retomada opcional com teto. Ativação depende do proprietário: app e número na Meta, variáveis `WHATSAPP_*` no Railway e o webhook.
- A 0.8.0 acrescenta a **Mídia LED com venda automática**: página pública `/anuncie`, verificação da arte por regras e IA, cobrança e nota pelo Asaas, webhook, player por link em cada tela e comprovante de exibição. Ativação depende do proprietário: chave e webhook do Asaas, cadastro das telas com preço e o link do player no software de cada tela.
- Diagnóstico completo e plano de 14 fases: documento "Bluemotion Autonomous Company — diagnóstico e plano" (entregue junto com esta versão).

## 1.0 Estado em 16/12/2026
- Produção no ar e saudável (web, worker, Postgres; `/api/health` ok). O proprietário entrou no sistema.
- Vendas da Mídia LED **fechadas** até: cadastrar as telas (resolução, inserção, ciclo, horário e preço por semana) e configurar `ASAAS_API_KEY` + `ASAAS_WEBHOOK_TOKEN` (web **e** worker) com o webhook no Asaas.
- WhatsApp: falta `WHATSAPP_ZERNIO_API_KEY` (web **e** worker) e o botão "Conectar o webhook na Zernio".
- A reserva online só aceita imagem; as telas exibem vídeo de até 20 s (vídeo exige armazenamento de arquivos).
- Lista de prospecção da Mídia LED (15 empresas de Sumaré) entregue em CSV para Comercial › Importar leads; não fica no repositório.

## 1.1 Produção (14/12/2026)
- **Endereço:** https://web-production-2d12a427.up.railway.app — projeto Railway "lively-passion", ambiente production, região us-east4.
- **Serviços:** `web` (Dockerfile, pré-deploy `npm run setup`, verificação `/api/health`), `worker` (`npm run worker`, variáveis por referência ao `web`) e `Postgres` (volume de 500 MB).
- **Código:** GitHub `bluemotiongroup/Bluemotion-Group`, branch `main` (deploy automático; mudanças só em documentação não disparam deploy).
- **Banco novo, sem dados:** administrador inicial `agnaldo.aluiz@gmail.com`; a senha inicial está no log do pré-deploy do primeiro deploy do `web`.
- `ANTHROPIC_API_KEY` definida pelo proprietário no `web` (o `worker` herda por referência); o Jarvis respondeu e a primeira tarefa de agente (BI) terminou como concluída em 14/12.
- **Faltam:** `ENCRYPTION_KEY` antes de conectar o Microsoft 365; repositório privado; trocar a senha inicial.

## 1.2 Ciclo 1 da operação comercial (14/12/2026)
- Documento do ciclo: "Bluemotion — ciclo 1 da operação comercial" (lista de 14 empresas da RMC com fonte pública, ofertas, monetização, calendário, roteiros, propostas, plano de prospecção, rotinas e metas).
- A lista de prospecção é entregue como planilha para a tela Importar prospecção; ela **não** fica no repositório (que ainda é público).
- O que continua com a direção: aprovar e enviar todo contato externo, definir preços e metas, ligar a pesquisa web (Configurações › Sistema) depois de habilitá-la no Console da Anthropic, registrar recebimentos.
- O sistema anterior (bluemotionos-production.up.railway.app) continua em outra conta da Railway, com os dados antigos.

## 2. Arquivos novos
| Arquivo | Para quê |
|---|---|
| `drizzle/0004_empresa_autonoma.sql` | Migração só aditiva |
| `src/server/agents/org.ts` | 22 departamentos (missão, área) |
| `src/server/agents/tasks.ts` | Domínio: sincronizar estrutura, atribuir/delegar, escalar, ação humana (nível 4), aprovação → tarefa, cancelar, devolver, configurar agente e matriz, consultas |
| `src/server/agents/runtime.ts` | Fila e execução no worker (claim, execução, sucesso/falha, recuperação, despacho) |
| `src/lib/hq-layout.ts` | 0.13.0 — planta da Sede Digital: salas, mesas, paredes, rotas de caminhada e colisão |
| `src/server/hq/state.ts` · `src/app/api/sede/estado/route.ts` | 0.13.0 — estado da sede: empresa + painéis das salas com dados reais e permissões + histórico curto por agente |
| `src/app/(app)/sede/` | 0.13.0 — página, interface (`Sede3D.tsx`) e cena Three.js (`scene/`: arquitetura, móveis, painéis, agentes) |
| `docs/SEDE_DIGITAL.md` | 0.13.0 — plano, o que está pronto, dependências e próximas fases da sede |
| `src/lib/agency.ts` | 0.14.0 — mapa único departamentos → módulos → salas (menu, caminho, faixa da sala, portas da sede) |
| `src/components/shell/` (`DeptRail`, `Wayfinding`, `AgencyLive`, `JumpPalette`, `icons`) | 0.14.0 — shell da agência |
| `src/app/(app)/departamentos/[key]/` | 0.14.0 — páginas das salas |
| `src/app/(app)/diretoria/page.tsx` | 0.14.0 — painel executivo (antiga página inicial) |
| `public/sede/` | 0.14.0 — imagens das salas e da sede, renderizadas da cena 3D |
| `docs/DESIGN_SYSTEM.md` | 0.14.0 — design system Bluemotion Studio |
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

- 0.7.0: typecheck ok, **101/101** testes (12 novos em `operacao-comercial.test.ts`), **7/7** E2E (novo: `operacao-comercial.spec.ts`), build ok.

- 0.14.0: typecheck ok, **152/152** testes, build ok, **9/9** cenários no navegador; revisão visual das telas por capturas (desktop e celular).
- 0.13.0: typecheck ok, **147/147** testes, build ok, cenário E2E da Empresa (que percorre a Sede Digital no Chrome com WebGL por software) ok; revisão visual por capturas das salas, da abertura e do modo caminhar.
- 0.12.1: typecheck ok, **142/142** testes, build ok.
- 0.12.0: typecheck ok, **140/140** testes, build ok.
- 0.11.0: typecheck ok, **138/138** testes, **9/9** E2E, build ok.
- 0.10.0: typecheck ok, **134/134** testes, **9/9** E2E, build ok.
- 0.9.0: typecheck ok, **131/131** testes (14 novos em `whatsapp.test.ts`), **9/9** E2E (novo: `operacao-whatsapp.spec.ts`), build ok.
- 0.8.0: typecheck ok, **117/117** testes (16 novos em `midia-led.test.ts`), **8/8** E2E (novo: `operacao-midia.spec.ts`), build ok.

## 5. Problemas conhecidos
- WhatsApp: áudio, imagem e documento não são lidos pelo agente (ele pede para escrever). Avisos da reserva de mídia pelo WhatsApp ainda não existem (exigiriam modelos aprovados).
- Mídia LED: o formulário público de reserva não foi exercitado no navegador (o ambiente de teste não tem Asaas nem IA, então as vendas ficam fechadas); o fluxo do servidor está coberto pelos testes de integração. Só imagens estáticas (vídeo exige armazenamento de arquivos, fora do banco).
- Restrição "produtos vendidos no shopping": aplicada em todas as telas por padrão (inclusive o painel do centro), até o proprietário dizer o contrário; a lista de Mogi Mirim é a de um shopping típico, sem a lista de lojas oficial.
- Pesquisa web dos agentes testada com respostas simuladas da API; a busca real depende de habilitar no Console da Anthropic.
- "Em negociação" usa as etapas `em_negociacao` e `negociacao_final`; etapas criadas pelo usuário com outro nome não entram nessa contagem.
- Comportamento real dos agentes com o modelo ainda não medido.
- SheetJS 0.18.5 com alerta conhecido (contido; ver `docs/SECURITY.md`).
- Limite de requisições em memória (vale para uma instância).
- Escritório 3D versão 1: personagens estilizados; com muitos agentes, a planta precisa de navegação por andar.
- O valor padrão do limite de IA no código é US$ 150; o `.env.example` usa US$ 100, como recomenda `docs/CUSTOS.md`.

## 6. Dependências do proprietário (bloqueiam a validação real)
1. Revogar a chave da Anthropic colada no chat em 14/12 (a de produção foi definida direto na Railway).
2. Tornar o repositório privado.
3. Habilitar a pesquisa web no Console da Anthropic, se quiser prospecção automática pela internet.
4. Decidir: integrar ou absorver a plataforma de fornecedores e pagamentos; CNPJ que fatura.
5. Registrar o app no Entra ID (Microsoft 365).
6. Aprovar o limite mensal de IA incluindo os agentes autônomos.

## 7. Próximas tarefas (em ordem)
0. **Sede Digital, fase 2** (`docs/SEDE_DIGITAL.md`): reunião real na sala de reuniões quando há subtarefas, decidir aprovações e atribuir tarefas pela ficha do agente na sede.
1. **Homologação com IA real:** rodar "Jarvis, precisamos aumentar o faturamento em 30%" e 10 tarefas por departamento; medir custo por tarefa, taxa de sucesso, autonomia real e qualidade; ajustar instruções e tetos.
2. **Fase 5 (parte feita na 0.7.0):** metas comerciais do mês e relatório mensal do Agente de BI já existem; faltam metas dos demais departamentos e o relatório semanal.
3. **Eventos de domínio:** "proposta aceita" cria tarefa de onboarding para Atendimento e de planejamento para a frente do projeto, sem comando.
4. **Fase 6 (parte feita na 0.7.0):** importação de leads e rotina de follow-up existem; faltam pontuação de leads, envio por WhatsApp/e-mail oficial com aprovação e proposta com identidade visual.
5. **Fase 9 antes da 7:** patrimônio e reservas (dão ferramentas a Eventos e Audiovisual e preenchem a vaga de Patrimônio).
6. **Fase 8:** depois da decisão sobre a plataforma de fornecedores.

## 8. Como retomar
```bash
cp .env.example .env    # preencha DATABASE_URL, ENCRYPTION_KEY, BOOTSTRAP_ADMIN_*
npm ci
npm run setup           # migrações 0000–0005, estrutura da empresa, permissões e automações novas
npm run dev             # telas; Empresa em /empresa, 3D em /empresa/escritorio
npm run worker          # fila dos agentes e automações
npm test                # 101 testes (PostgreSQL local, banco bluemotion_test)
npm run build && PW_CHROME_PATH=/usr/bin/google-chrome npm run test:e2e
```
Regras para continuar: nada de dados inventados; agente novo só com ferramentas reais (senão, vaga planejada); toda ação nova com nível na matriz; teste de integração para cada regra nova; atualizar CHANGELOG, STATUS e este arquivo ao fim da sessão.

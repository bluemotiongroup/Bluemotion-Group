# Sede Digital — a Bluemotion em um universo 3D integrado

Pedido do proprietário em 16/12/2026: transformar o sistema numa sede 3D navegável, ligada aos dados reais, em que cada agente tem presença física e a imagem mostra o estado verdadeiro de cada execução. Regra principal: **nada se mexe sem um fato gravado no sistema**.

Endereço: **/** (a página inicial do sistema desde a 0.14.0). `/sede` e `/empresa/escritorio` levam para cá. Desde a 0.14.0 a sede é a interface de navegação do sistema inteiro: ver "Navegação da agência" abaixo e `docs/DESIGN_SYSTEM.md`.

> **0.16.0:** a sede foi reconstruída na Faria Lima (entorno urbano, prédio com forro, materiais físicos, sol na hora real). Veja `docs/SEDE_FARIA_LIMA.md`.

## 0. Navegação da agência (0.14.0)
| Departamento (sala) | Módulos |
|---|---|
| Recepção | Sede (3D), Notificações |
| Diretoria | Painel executivo, Jarvis, Aprovações |
| Comercial | Funil, Clientes, Propostas, Resultados e metas, Importar leads, Serviços e preços, Etapas do funil |
| Atendimento | WhatsApp, Configurar WhatsApp |
| Marketing | página da sala com projetos, oportunidades e serviços de marketing; a construir: calendário editorial, campanhas, métricas |
| Criação e design | página da sala; a construir: demandas criativas, banco de arquivos |
| Estúdio audiovisual | página da sala com projetos, oportunidades e serviços audiovisuais; a construir: agenda de gravações, edições, banco de conteúdos, equipamentos |
| Eventos e Mídia LED | Mídia LED, Regras da mídia; projetos e oportunidades de eventos e mídia; a construir: gestão de eventos, equipamentos |
| Financeiro | Visão financeira, Rentabilidade por projeto, Despesas, Sócios, Conferência, Importar planilha; a construir: fluxo de caixa |
| Operações | Projetos, Tarefas, Importar projetos |
| Tecnologia e IA | Agentes de IA, Autonomia, Automações, Integrações, Custos de IA, Memória do Jarvis, Sistema, Pessoas e acessos, Perfis, Auditoria, Configurações |

A sala de reuniões leva a Propostas e a convivência ao mural da equipe (Agentes de IA).

## 1. O que está pronto (fase 1, versão 0.13.0)

### Ambientes (13 salas)
| Fila | Sala | Departamentos | O que tem |
|---|---|---|---|
| Fundo | Estúdio audiovisual | audiovisual | fundo infinito, câmeras em tripé, softboxes, bancada de podcast |
| Fundo | Eventos e Mídia LED | eventos, mídia | cases de equipamento, mesas, painel da mídia LED |
| Fundo | Tecnologia e IA | tecnologia, BI, conhecimento, P&D | racks de servidor (as luzes só piscam com o worker rodando) |
| Fundo | Diretoria | direção | centro de comando, mesa executiva do Jarvis, mesa redonda, sala de estar |
| Meio | Comercial | comercial, mercado, expansão | funil por etapa |
| Meio | Atendimento | atendimento | WhatsApp: conversas com agente e com a equipe |
| Meio | Marketing | marketing | — |
| Meio | Criação e design | — | mesa de criação |
| Meio | Financeiro | financeiro, controladoria, jurídico, riscos | — |
| Frente | Convivência | — | café, sofás, mural com as últimas tarefas concluídas |
| Frente | Recepção | — | logotipo, balcão curvo, painel digital, área de espera |
| Frente | Sala de reuniões | — | mesa de reunião, tela |
| Frente | Operações | operações, qualidade, compras, patrimônio, RH | projetos e tarefas |

A planta é uma função pura e testada (`src/lib/hq-layout.ts`, `tests/unit/sede-layout.test.ts`): salas sem sobreposição, todo departamento com sala, 23 mesas dentro das salas, rotas transitáveis, portas e colisão.

### Agentes
- Cada um dos 23 agentes tem mesa, computador e figura própria (cor do departamento). Vagas planejadas aparecem só como mesa reservada, com a etiqueta "Vaga planejada".
- **Postura = estado gravado no banco:** trabalhando (sentado digitando; o monitor mostra o número e o título da tarefa atual), disponível (de pé, parado), aguardando aprovação ou bloqueado (de pé, mão levantada, aro âmbar), falha (curvado na cadeira, aro vermelho piscando, monitor "Falha na tarefa"), pausado (cinza, monitor desligado).
- **Movimento = mensagem real:** quando surge uma delegação, um relatório ou um escalonamento entre agentes, quem enviou caminha até a mesa de quem recebeu (ou até a Diretoria, quando é para o proprietário), espera alguns segundos e volta. Sem mensagem, ninguém anda.
- Linhas no ar (visão de cima) mostram as mensagens dos últimos 15 minutos: azul delegação, âmbar escalonamento, verde relatório.
- Ficha ao clicar no agente ou no computador dele: departamento, sala, cargo, capacidade, estado e motivo, tarefa atual (com link), última atividade, responsabilidades, indicadores de 30 dias, as 3 últimas tarefas encerradas (com link), ferramentas, teto de autonomia e limitações.

### Painéis das salas (dados reais)
Cada sala tem uma tela desenhada com os números do sistema (`src/server/hq/state.ts`), atualizada a cada 5 s. Clicar no painel ou no piso abre o detalhe da sala com os mesmos números e links para as telas de verdade (Funil, Clientes, Propostas, Mídia LED, WhatsApp, Automações, Custos de IA etc.).
- Quem não tem permissão de ver valores financeiros vê "sem permissão" no lugar dos valores (testado).
- Diretoria (centro de comando): recebido no mês, contratado em 30 dias, funil aberto, pendências suas, autonomia real dos agentes, custo de IA no mês.

### Navegação
- **Visão geral** (girar, aproximar, arrastar), **Caminhar** (W A S D ou setas, arrastar para olhar, Shift corre, sem atravessar paredes; Esc volta), **Diretoria** (atalho), **Tela cheia**.
- Menu rápido de salas com os agentes de cada uma (bolinha com a cor do estado); clicar na sala voa até ela; "Entrar caminhando" entra pela porta.
- Abertura na primeira visita da sessão (a câmera sai da praça e sobe sobre a sede), com "Pular abertura" e "Não mostrar de novo". Quem usa "reduzir movimento" no sistema não vê a abertura.
- Se o navegador não conseguir abrir o 3D, a tela mostra as salas e os agentes em lista.

### Desempenho
- Three.js carregado só nessa tela (pacote separado, sem renderização no servidor).
- Móveis e paredes fundidos em poucas malhas por material; sombras de uma luz; resolução limitada a 1,75×; nada é desenhado com a aba escondida; consulta ao servidor pausa com a aba escondida.

## 2. Dependências de integrações que ainda não existem
O que a sede **não** mostra porque o dado ainda não existe no sistema (aparece como aviso no painel, nunca com número inventado):
| Sala | Falta | Depende de |
|---|---|---|
| Marketing | campanhas, calendário editorial, resultados de anúncios | módulo de Marketing (roadmap) e integrações com Meta Ads / Google Ads |
| Criação e design | arquivos e peças em produção | armazenamento de arquivos e módulo de criação |
| Estúdio | agenda de gravações e reserva de equipamentos | módulos Audiovisual e Equipamentos (roadmap) |
| Financeiro | fluxo de caixa, contas a pagar e receber | integração financeira (Asaas para a mídia; ERP/banco a decidir) |
| Sala de reuniões | agenda de reuniões | Microsoft 365 (aguardando o registro do app) |
| Atendimento | conversas reais do WhatsApp | `WHATSAPP_ZERNIO_API_KEY` |
| Tecnologia e IA | agentes executando tarefas | `ANTHROPIC_API_KEY` já está em produção; no ambiente de teste fica sem chave |

## 3. Próximas fases
**Fase 2 — sede mais viva, ainda só com fatos**
- Reuniões de verdade: quando uma tarefa envolve vários agentes (subtarefas), eles se juntam na sala de reuniões enquanto a tarefa principal aguarda as partes.
- Aprovações na mesa do proprietário: clicar no aro âmbar abre a aprovação pendente e permite decidir ali (com a mesma permissão da tela Aprovações).
- Atribuir tarefa a um agente direto da ficha, na sede.
- Sons ambientes opcionais (desligados por padrão) e tela da recepção com a programação real das telas de LED.

**Fase 3 — escala e apresentação**
- Versão leve para celular (visão de cima simplificada).
- Modo "apresentação" para clientes: tour automático pela sede, sem dados internos.
- Novas salas conforme os módulos do roadmap entrarem (Marketing, Audiovisual, Equipamentos, Compras).

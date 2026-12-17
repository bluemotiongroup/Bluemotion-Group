# Estratégia de testes e evidências

## Como rodar
```bash
npm test            # 38 testes unitários e de integração com PostgreSQL real (banco bluemotion_test recriado)
npm run test:e2e    # navegador (Playwright) contra o build de produção e o banco bluemotion_e2e
npm run typecheck   # TypeScript
```
Para o E2E, rode `npm run build` antes. Se o Playwright não tiver navegador próprio, use o Chrome do sistema: `PW_CHROME_PATH=/usr/bin/google-chrome npm run test:e2e`.

## Resultado em 09/12/2026
- `npm test`: **9 arquivos, 38 testes, 38 aprovados.**
- `npm run test:e2e`: **2 cenários, 2 aprovados.**
- `npm run build`: concluído, 40 rotas.
- `npm audit --omit=dev`: 0 vulnerabilidades.

## Cobertura por processo do prompt

| Processo | Testes | Resultado |
|---|---|---|
| **1 — Lead até projeto** | Integração (`processo1-lead-ate-projeto.test.ts`) **e** E2E no navegador (`processo1-lead-ate-projeto.spec.ts`): lead → bloqueio de duplicidade → contato → atividade → oportunidade → etapa → proposta com catálogo, custo e margem (45%) → aprovação → PDF (bloqueado antes, liberado depois) → envio → aceite (fecha a oportunidade, converte o cliente) → projeto com valor contratado → tarefas (atrasada e em andamento) → painel → automação → notificação → auditoria → celular | ✅ |
| **5 — Jarvis** | `processo5-jarvis.test.ts`: comando → consulta real → ferramenta autorizada → registro → resposta; bloqueio de ferramenta sem permissão; idempotência; validação de parâmetros; ação sensível só depois da aprovação e em nome de quem pediu; delegação para agente; prompt injection; interruptor; aviso claro sem provedor | ✅ com provedor roteirizado · ❌ com modelo real (sem chave) |
| Autenticação | `auth.test.ts`: sessão, mensagem genérica, bloqueio após 5 tentativas, expiração, usuário desativado, link de uso único | ✅ |
| Permissões | `rbac.test.ts` + E2E `permissoes.spec.ts`: colaborador sem CRM, custos ou administração; marketing vê a proposta sem custos; prestador externo sem clientes; exceções individuais; Jarvis limitado às ferramentas do usuário; no navegador, menu e rotas bloqueados | ✅ |
| Automações | `automations.test.ts`: tarefas atrasadas (deduplicado por dia), proposta sem retorno, oportunidade parada, resumo diário, desativação e interruptor | ✅ |
| Integrações | `microsoft-oauth.test.ts` (PKCE, troca de código, criptografia, renovação, só usuários cadastrados); `providers-integrations.test.ts` (contratos Anthropic e OpenAI, 429, AES-GCM, `Retry-After` do Graph) | ✅ lógica · ❌ serviço real (credenciais) |
| Propostas com seções | `propostas-secoes.test.ts` (agrupamento, subtotais, persistência, nova versão, PDF) + E2E (seção e unidade no editor e na ficha) | ✅ |
| Cálculos | `format.test.ts`: CNPJ, reais → centavos, normalização de nomes, totais e margem, custo de IA | ✅ |
| 2 — Evento · 3 — Audiovisual · 4 — Financeiro | Dependem dos módulos da Fase 4 | ⬜ |

## Evidências (`evidence/e2e/`)
Capturas de tela de cada etapa (01 a 10), o PDF da proposta gerado no teste e o relatório HTML do Playwright (`evidence/e2e/relatorio`, gerado a cada execução). Todos os dados das evidências são de teste e ficam no banco `_e2e`.

## Próximos testes
Testes de carga (painel e funil com milhares de registros), avaliação automática do Jarvis com modelo real (precisão, custo, latência) e testes dos processos 2, 3 e 4 junto com a Fase 4.

## Conversa por voz (0.3.0)
`npm run test:e2e:voz` — navegador real com microfone e alto-falante simulados e um servidor local no lugar da API da IA (sem custo, sem chave). Cobre: fala → mensagem → resposta → leitura em voz sem marcação → volta a ouvir → encerra no silêncio; a fala não é cortada pela atualização da página; troca de conversa; navegador sem reconhecimento de voz; microfone bloqueado. Executado 5 vezes seguidas sem falha (15/15). Na 0.3.1: botão Interromper e tecla Esc (fala cancelada antes do fim e volta a ouvir) e seletor de voz (mais natural por padrão, só pt-BR, amostra e escolha lembrada) — 5 cenários × 3 execuções, 15/15. Pendente: teste com microfone real e chave real em produção.

## Importação de projetos (0.4.0)
- `tests/unit/importacao.test.ts` — datas, valores, status e áreas no padrão brasileiro; listas de etapas; cabeçalho abaixo de título; reconhecimento das colunas pelo nome e pelo conteúdo; escolha da aba; pré-visualização (cliente existente/novo/parecido, responsável, duplicados no sistema e na própria planilha, erros, correções, permissões).
- `tests/unit/importacao-arquivos.test.ts` — leitura real de .xlsx e .xls (na thread isolada), CSV com `;`, Windows-1252, UTF-8 com BOM, tab e aspas; recusa de formatos errados, arquivo vazio, corrompido e grande demais.
- `tests/integration/importacao-projetos.test.ts` — no banco real: planilha → rascunho (nada gravado) → conferência → correção → importação; cliente novo criado uma vez; tarefas (feitas já concluídas); projeto existente intacto; resultado por linha; dados originais; histórico; auditoria; painel geral (+3 projetos ativos); não importa duas vezes; mesma planilha sinalizada; descarte; troca de aba e de coluna; permissões (sem permissão, sem acesso financeiro, sem cadastrar clientes, rascunho de outra pessoa); sugestão do Jarvis (e falha dele sem atrapalhar).
- `tests/e2e/importacao-projetos.spec.ts` — no navegador: menu, envio de Excel real, colunas reconhecidas, correções na tela, confirmação, resultado, ficha do projeto com dados originais, lista de projetos, histórico; arrastar e soltar CSV e descartar; conferência no celular (sem rolagem lateral da página). Roda depois do Processo 1 (que confere a visão geral vazia).
- Verificado também o servidor *standalone* (o mesmo da imagem Docker): o arquivo da thread e a biblioteca são copiados no build e a leitura funciona a partir de uma cópia isolada.

## Empresa autônoma (0.6.0) — resultado em 14/12/2026
- `npm test`: **17 arquivos, 89 testes, 89 aprovados** (eram 72).
- `npm run test:e2e`: **6 cenários, 6 aprovados** (eram 5).
- `npm run build`: concluído. `npm audit --omit=dev`: o mesmo alerta conhecido do SheetJS; o Three.js não trouxe alertas.
- `tests/integration/empresa-autonoma.test.ts` — estrutura (22 departamentos, 23 agentes, nenhuma ferramenta inexistente, vagas sem ferramentas); Jarvis atribuindo trabalho na conversa; execução no worker com registro de custo, ferramentas e aviso ao mandante; agente limitado às permissões do mandante; ação acima do teto indo para aprovação e concluindo após a decisão; nível 4 recusado e preparado como pendência humana; delegação, espera, retomada e consolidação; limites de delegação; falhas com nova tentativa, esgotamento, escalonamento, avisos e pausa automática; fila parada sem IA e com o interruptor; escalonamento ao superior e ao mandante; recuperação de tarefa abandonada e um trabalho por agente; estado da empresa vindo do banco e bloqueado sem permissão.
- `tests/unit/agencia.test.ts` — mapa da agência: toda estação abre uma tela que existe com permissão válida, nenhuma rota em dois departamentos, toda tela do sistema tem departamento, portas da sede com destino real.
- `tests/unit/sede-layout.test.ts` — planta da Sede Digital: salas sem sobreposição, todo departamento com sala, 23 mesas dentro das salas sem colisão, rotas de caminhada transitáveis, portas e colisão com paredes.
- `tests/integration/sede-digital.test.ts` — estado da sede: painel com dados reais e links válidos nas 13 salas, histórico e estado dos agentes vindos do banco, sem valores em reais para quem não tem permissão, servidores ativos só com o worker rodando.
- `tests/e2e/empresa.spec.ts` — organograma, atribuição pela tela, "processar agora" sem IA, detalhe da tarefa, fichas, matriz, escritório 3D renderizado no Chrome (SwiftShader), estados gravados no banco refletidos nos personagens e clique real no personagem pela posição dele na tela.
- Worker executado contra o banco de teste: a fila `agents.dispatch` rodou no minuto e registrou a passagem sem consumir tarefas (sem chave de IA).
- **Não testado aqui:** agentes com o modelo real (sem chave neste ambiente).

## Bluemotion Experience (0.15.0) — resultado em 16/12/2026
- `tests/unit/experiencia.test.ts` — roteiro: cenas na ordem, duração entre 3 e 6 min; abaixo da altura das paredes a câmera nunca cruza uma parede e fica a 30 cm delas, no mínimo; variação de velocidade abaixo de 0,9 m/s por quadro a 30 fps; mergulho em cada departamento, com rotas que existem e o monitor do Agente Comercial; o mesmo quadro em buscas repetidas.
- `tests/e2e/experiencia.spec.ts` (projeto "empresa", Chrome com SwiftShader) — começa pelo botão da sede; câmera andando; trilha com nível de áudio acima de zero; pausar parado e continuar andando; próximo e anterior capítulo; os 8 mergulhos com os rótulos certos; o quadro mostra `/diretoria` e `/comercial` reais carregados; som desligado e ligado; exploração livre com escolha da sala do Estúdio e "Entrar em…"; volta ao filme; cartão final; "Voltar ao sistema" devolve a sede e o menu; Recepção › Conheça a Bluemotion → Começar → Sair volta para `/`. Evidências `evidence/e2e/experiencia-*.png`.
- **Não testado aqui:** a qualidade alta com placa de vídeo real (o teste roda em renderização por software, na qualidade leve) e o som ouvido em caixas.

## Sede na Faria Lima (0.16.0) — resultado em 17/12/2026
- `tests/unit/solar.test.ts`: sol a pino no solstício de verão, a ~43° ao norte no inverno, nascente a leste, abaixo do horizonte à meia-noite, direção na cena (+z norte, -x leste), curva de luz do dia e hora de São Paulo.
- `tests/unit/experiencia.test.ts`: novo caso, dentro do prédio a câmera do filme fica 30 cm abaixo do forro; os demais (paredes, velocidade, mergulhos) continuam passando com o roteiro novo.
- Revisão visual por capturas no nível alto (forçado): fachada, praça, avenida, recepção, salas, corredores, pôr do sol e noite.
- **Não testado aqui:** desempenho real com placa de vídeo (os testes de navegador rodam por software, no nível leve).


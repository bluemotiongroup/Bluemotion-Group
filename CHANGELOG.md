# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) · versões [SemVer](https://semver.org/lang/pt-BR/).

## [0.18.1] — 2026-12-30 — Só entra na fila quem tem contato
### Alterado

- A rotina das 8h deixa de gastar vaga com empresa sem e-mail, página ou telefone cadastrado. Essas empresas aparecem em **Falta o contato**, com atalho para o cadastro.
- Quem já foi cliente vem antes no primeiro contato, e o agente escreve lembrando o trabalho feito, sem se apresentar do zero.
- O agente não afirma mais a fase de vendas da empresa quando ela não está na ficha.
- O resumo das 18h conta quantas empresas esperam um contato.

## [0.18.0] — 2026-12-29 — Vendas do dia
### Adicionado
- **Vendas do dia** (`/comercial/vendas`, `docs/VENDAS_DIARIAS.md`): fila das mensagens escritas pelo Agente Comercial, com aprovação uma a uma, edição, envio registrado, retornos, respostas e meta semanal ajustável. Feita para o celular.
- Tabela `sales_messages` e descadastro da empresa (`companies.contact_opt_out_at`). Migração `0010`, só aditiva.
- Ferramentas `fichas_de_venda`, `preparar_mensagem_venda`, `vendas_do_dia` e `cadastrar_empresa_prospectada`. Nenhuma envia.
- Automações: prospecção diária com fonte pública, leitura de respostas no Outlook e resumo das vendas às 18h.
- Envio pelo Outlook de quem aprova, quando o Microsoft 365 estiver conectado.
### Alterado
- A rotina das 8h passa a escolher as empresas por regras (respostas, retornos vencidos, primeiros contatos) e a gravar mensagens para aprovação. Antes, virava uma tarefa de texto, sem registro de envio, e as mesmas oportunidades voltavam todo dia.
- Nome e descrição das automações acompanham o código a cada versão; horário e liga/desliga ajustados na tela são preservados.

## [0.17.0] — 2026-12-17 — Identidade Luz Lunar
### Adicionado
- **Logo oficial da Bluemotion em toda a plataforma** (`docs/IDENTIDADE_VISUAL.md`): o arquivo enviado pelo dono (`public/marca/bluemotion-logo.png`) entra sem alteração no menu lateral, no topo do celular, no login, na redefinição de senha, no carregamento e na abertura da sede, no filme Bluemotion Experience, na página pública de anúncios, no player das telas de LED, no 404 e na tela de erro geral, no cabeçalho do PDF da proposta (logo embutida no servidor: `src/server/brand/logo.ts`) e na sede 3D (painéis das salas, tela da recepção, letreiro da marquise, totem da praça e abrigo de ônibus). O símbolo (a lua), recortado do mesmo arquivo, vira o ícone do navegador e a marca do menu recolhido. Como o wordmark é branco, sobre superfícies claras a logo vai numa faixa ou placa escura, sem recolorir.
- **Direção de arte Luz Lunar**: paleta derivada da logo (azul Bluemotion `#1E1EAF`, azul de ação, prata lunar). Atrás de toda tela há um céu com uma lua fotorrealista gerada por código (arte da marca), feixe de luz, estrelas, grão de filme e vinheta. É uma camada fixa e estática.
- **Materiais**: os painéis são de vidro escuro, com a borda iluminada no alto e um reflexo que segue o ponteiro. Os botões têm luz no topo e um brilho que atravessa ao apontar. Os campos de vidro afundado acendem ao receber o foco. Os títulos são prateados, os rótulos ganham um traço na cor do departamento e os indicadores têm brilho no canto.
- **Movimento**: a tela nova entra com um leve movimento a cada troca (`app/(app)/template.tsx`). Os blocos entram em cascata, os modais abrem com escala e fundo desfocado, e os medidores crescem ao aparecer. Com movimento reduzido, tudo isso é desligado.
- **Estados**: carregamento com esqueleto e a órbita da marca (`loading.tsx`), erro de tela "Esta tela saiu de órbita" com tentar de novo (`error.tsx`), 404 com a lua (`not-found.tsx`), erro geral (`global-error.tsx`) e estados vazios com a lua em miniatura.
- **Auditoria visual** (`scripts/auditoria-visual.mjs`): abre todas as telas em computador, tablet e celular e registra erros de console, falhas de rede, tempo de carregamento e rolagem lateral, com uma captura de cada tela.
### Alterado
- Login e redefinição de senha refeitos: a lua da marca nasce atrás do acesso, ao lado da logo oficial.
- Menu lateral e topo em vidro escuro, com o departamento ativo aceso na cor da sala.
- Links e destaques sobre o escuro usam o azul claro (`motion-dark`), com contraste acima de 6:1.
- Barras de progresso e de comparação viraram o componente `<Meter>`.
- PDF da proposta: faixa escura com a logo oficial e filete azul Bluemotion.
- Imagens fixas das salas e da vista aérea regravadas com os painéis novos.
### Corrigido
- No celular, nenhuma tela tem mais rolagem lateral. Itens de grade não alargam a coluna, e a linha de tarefa quebra os controles. Antes, a ficha do cliente, os serviços da proposta, as tarefas, as salas do estúdio e de eventos e o painel da diretoria passavam da largura da tela.

## [0.16.0] — 2026-12-17 — A sede na Faria Lima
### Adicionado
- **Sede reconstruída na Av. Brigadeiro Faria Lima** (`docs/SEDE_FARIA_LIMA.md`): a agência ocupa o pavilhão de um empreendimento corporativo, com a avenida de seis pistas, canteiro central arborizado com ciclovia, calçadas, rua transversal com semáforo, ponto de ônibus, postes, torre do empreendimento atrás e dezenas de torres de vidro e concreto em volta (janelas acesas à noite).
- **Trânsito e pedestres**: carros, SUVs e ônibus que seguem o veículo da frente e param no vermelho, faróis à noite; pedestres nas calçadas.
- **Prédio novo**: pele de vidro do piso ao forro com brises de alumínio, platibanda, marquise com forro de madeira e letreiro iluminado, pé-direito de 4,2 m com forro em todas as salas (ripado, acústico com rasgos de luz ou preto aberto), pilares de concreto, parede ripada na recepção.
- **Interiores redesenhados**: recepção executiva com sala de espera, sala de reuniões com vista para a avenida, ilha de edição no estúdio, plateia no palco, sala de servidores envidraçada, café com balcão completo, cabines telefônicas, estantes, quadros, tapetes e luminárias; mobiliário de alto padrão em todas as salas.
- **Materiais físicos (PBR)** com relevo e rugosidade, em escala real (UV em metros), gerados pelo próprio código e servidos como arquivos (`scripts/sede-texturas.mjs`, `public/sede/tex/`).
- **Sol na hora real de São Paulo** (`src/lib/solar.ts`), céu físico, noite com o brilho da cidade e estrelas, mapa de ambiente do céu, reflexo do entorno na fachada, sombras suaves, oclusão de ambiente (GTAO), bloom e SMAA; adaptação da exposição dentro e fora do prédio.
- **Seletor de hora do dia** na barra da sede (Agora, Manhã, Meio-dia, Tarde, Fim de tarde, Pôr do sol, Noite).
- **Qualidade automática** (alta, média, leve) conforme a placa de vídeo, descendo sozinha se ficar lento.
- **Vídeo de apresentação** (`scripts/video/`): grava o voo da sede quadro a quadro, num relógio virtual, com letreiros, trilha original e cortes no compasso da música, e monta um MP4 1080p30. Ganchos de gravação na cena: `seek(t, keepMotion)`, `__bmOffice.brandPanels()` (tela da marca nos painéis) e `__bmOffice.setQuality()`.
### Alterado
- Agentes com proporções e movimentos mais naturais (cotovelos para digitar, respiração, troca de apoio, olhar em volta); aros de estado mais discretos na altura dos olhos.
- Modo caminhar começa na praça e permite sair pela porta e andar pela calçada da avenida.
- Bluemotion Experience refeita para o prédio novo: abre com voo sobre a avenida, cruza a sede só por corredores e portas, termina saindo pela porta principal e subindo sobre a Faria Lima; sempre na luz de fim de tarde.
- Placas das portas dos corredores no alto da parede (salas frente a frente não se sobrepõem); telão da recepção cabe sob o forro.
### Testes
- `tests/unit/solar.test.ts` (posição do sol, luz do dia, hora de São Paulo); roteiro do filme: dentro do prédio a câmera fica abaixo do forro. 164 testes de unidade.

## [0.15.0] — 2026-12-16 — Bluemotion Experience
### Adicionado
- **Bluemotion Experience** (`docs/EXPERIENCIA.md`): apresentação cinematográfica da Bluemotion gravada em tempo real na própria sede 3D, sem vídeo externo. Abre por **Conheça a Bluemotion** (cartão da sede ou Recepção › Conheça a Bluemotion), em tela cheia, com cerca de 5 min 40 s em 11 capítulos: abertura pela praça, recepção (portas automáticas), Diretoria, Comercial, Marketing, Criação, Estúdio, Eventos e Mídia LED, Financeiro, Tecnologia e IA e final aéreo com a marca.
- **Câmera contínua** (`src/lib/experience/`): curvas suaves com velocidade sem saltos, inclinação nas curvas, corridas de corredor e subidas por cima das paredes; testada para nunca atravessar paredes.
- **Atravessar a tela**: a câmera entra no painel da sala ou no monitor do Agente Comercial e revela a tela real do sistema (painel executivo, CRM, Mídia LED, histórico financeiro, Agentes de IA, páginas das salas), com os dados de quem está assistindo. "Abrir esta tela" leva a ela.
- **Legendas com dados reais**: números do painel de cada sala e o agente principal com o estado gravado no banco (inclusive parado, aguardando ou com falha). Cartão final com agentes reais.
- **Dois modos**: filme (pausar, capítulos, reiniciar, som, teclado) e exploração livre (a câmera volta para a pessoa com todas as funções da sede; "Voltar ao filme" retoma de onde parou).
- **Trilha original** gerada no navegador (Web Audio), que cresce com cada cena, e efeitos sutis de porta, corredor, subida, revelação e mergulho.
- **Fotografia**: profundidade de campo, bloom, vinheta e grão, com qualidade que se ajusta sozinha ao computador.
### Alterado
- O sistema pode ser exibido em quadro **só pela própria origem** (`X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`), para mostrar as telas reais dentro da experiência. Dentro do quadro, o menu e o cabeçalho ficam escondidos.
- Portas de vidro da entrada da sede agora abrem quando a câmera se aproxima; a marquise ganhou filetes de luz no lugar da faixa azul.
### Testes
- `tests/unit/experiencia.test.ts` (roteiro e câmera) — 157 testes no total.
- `tests/e2e/experiencia.spec.ts`: começa pela sede, confere trilha tocando, pausa, capítulos, mergulho no painel real da Diretoria e no CRM pelo monitor, som, exploração livre com escolha de sala, volta ao filme, cartão final, volta ao sistema e acesso pelo menu.

## [0.14.0] — 2026-12-16 — A agência é o sistema
### Adicionado
- **Arquitetura de navegação da agência** (`src/lib/agency.ts`): 11 departamentos, cada um numa sala da sede, com os módulos existentes distribuídos entre eles (nenhum de fora). O menu, o caminho "Sede › Departamento › Módulo", a faixa da sala, as páginas dos departamentos e as portas da sede saem desse mapa único.
- **Sede como página inicial**: entrar no sistema é entrar pela recepção. Portas com placa, painéis, computadores e pisos são clicáveis; "Entrar em <sala>" leva à área real; caminhando, chegar a uma porta e apertar E entra nela. `?sala=` abre a sede focada numa sala e `&caminhar=1` entra caminhando.
- **Páginas das salas** (`/departamentos/[chave]`): imagem da própria sala renderizada da sede, números reais do painel dela, estações de trabalho, equipe de IA com estado ao vivo, atividade recente e o que ainda está "a construir". Marketing, Criação, Estúdio e Eventos mostram projetos, oportunidades e serviços reais da linha de negócio.
- **Shell novo**: trilho de departamentos com agentes trabalhando e precisando de atenção, barra com "Ir para…" (Ctrl/⌘ + K), faixa da sala com os agentes daquela sala em todas as telas e "Ver a sala em 3D". Presença dos agentes numa consulta leve (`/api/sede/agentes`).
- **Design system Bluemotion Studio** (`docs/DESIGN_SYSTEM.md`): tema escuro de estúdio aplicado às 62 telas por tokens e componentes, cor por departamento, vidro, tipografia Sora/Manrope, indicadores, carregamento com brilho e transições.
- **Login como entrada da sede**, com a sede vista do alto.
- **Palco na sala de Eventos** (treliça, moving heads, line arrays) com o painel da sala como telão; sede em luz de fim de tarde.
- Ficha do agente com "Atribuir tarefa" (permissão `company.assign`).
### Alterado
- O painel executivo (antiga "Visão geral") está em `/diretoria`. `/sede` e `/empresa/escritorio` levam à página inicial. A tela Empresa passou a se chamar **Agentes de IA** (Tecnologia e IA).
- Quem não tem acesso à visão da empresa entra direto no primeiro módulo que pode usar.
### Removido
- Menu lateral antigo (`Sidebar.tsx`, `nav.ts`), substituído pelo trilho de departamentos.
### Testes
- `tests/unit/agencia.test.ts`: toda estação abre uma tela que existe, nenhuma rota em dois departamentos, toda tela tem departamento, portas da sede com destino real. 152 testes no total.
- Os 9 cenários no navegador passaram a navegar como na agência (sala → módulo) e o da Empresa percorre sede → sala de Eventos → "Ver em 3D".

## [0.13.0] — 2026-12-16 — Sede Digital
### Adicionado
- **Sede Digital** (`/sede`, menu "Sede digital"): a Bluemotion numa sede 3D navegável com 13 ambientes (recepção, diretoria/centro de comando, comercial, atendimento, marketing, criação, estúdio audiovisual, eventos e mídia LED, financeiro, tecnologia e IA, sala de reuniões, convivência e operações). Plano e dependências em `docs/SEDE_DIGITAL.md`.
- Os 23 agentes têm mesa, computador e figura própria. A postura mostra o estado gravado no banco (trabalhando, disponível, aguardando aprovação, falha, pausado); o monitor mostra a tarefa atual; vagas planejadas aparecem como mesa reservada. Um agente só caminha quando há uma mensagem real (delegação, relatório ou escalonamento) e vai até quem a recebeu.
- Cada sala tem um painel com números reais do sistema (`src/server/hq/state.ts`, rota `/api/sede/estado`), respeitando permissões: quem não vê valores financeiros recebe "sem permissão". Módulos que ainda não existem aparecem como dependência, sem número inventado. As luzes dos servidores só piscam com o worker rodando.
- Navegação: visão geral, modo caminhar (teclado e mouse, com colisão), voo até cada sala, atalho para a Diretoria, tela cheia, menu rápido de salas e agentes, ficha do agente com histórico, detalhe da sala com links para as telas, abertura na primeira visita (com "Pular" e "Não mostrar de novo") e lista quando o 3D não abre.
### Alterado
- `/empresa/escritorio` redireciona para a Sede Digital, que substitui o escritório 3D v1 (removidos `Office3D.tsx`, `OfficeView.tsx` e `lib/office-layout.ts`, sem uso). A rota `/api/empresa/estado` continua.
### Testes
- `tests/unit/sede-layout.test.ts` (planta: salas, mesas, rotas e colisão) e `tests/integration/sede-digital.test.ts` (painéis, histórico, permissões e sinal do worker). O cenário E2E da Empresa passou a percorrer a sede: abertura, estados, caminhada causada pela delegação, Diretoria, clique no agente, modo caminhar e redirecionamento.

## [0.12.1] — 2026-12-16
### Corrigido
- **Configurações › Memória do Jarvis** dava erro 500 e a ferramenta `buscar_memoria` falhava quando chamada sem termo: a consulta ordenava pela constante 0, que o PostgreSQL lê como posição de coluna (erro 42P10). Sem termo, a lista agora é ordenada só pela data.
- **Relatórios dos agentes cortados pela metade**: cada resposta do modelo numa tarefa tinha limite de 3.000 tokens, e o texto que parava no limite era gravado como se estivesse completo (o primeiro radar de oportunidades saiu com 2 das 5 oportunidades). O limite passou a 8.000 e, quando ainda assim o texto é cortado, o agente é chamado para continuar de onde parou (até 3 vezes); se mesmo assim não terminar, o relatório avisa que foi cortado.
### Testes
- Testes de regressão em `tests/integration/rbac.test.ts` (memória) e `tests/integration/empresa-autonoma.test.ts` (relatório longo). 142 no total.

## [0.12.0] — 2026-12-16 — Missão contínua e radar de oportunidades
### Adicionado
- **Diretriz estratégica do proprietário** (`src/server/agents/directive.ts`): a "missão contínua" de 16/12/2026 entra no prompt do Jarvis e de todos os agentes, em toda conversa e tarefa. Eles passam a procurar novas receitas, escala e melhorias, a estruturar cada oportunidade (posicionamento, público, entrega, preço, margem, aquisição, investimento, retorno) e a registrar no relatório uma seção "OPORTUNIDADE IDENTIFICADA". A matriz de autonomia não muda: investimentos, contratos, compromissos financeiros e alterações críticas continuam passando por aprovação.
- **Rotina "Radar de oportunidades da semana"** (`agentes.radar_semanal`, segundas às 10h, nível 2): o Agente de Inteligência de Mercado entrega de 3 a 5 oportunidades classificadas por potencial financeiro, facilidade, velocidade e impacto, priorizando o que gera dinheiro mais rápido, sem repetir radares anteriores.
### Corrigido
- O prompt do Jarvis dizia que Mídia LED e WhatsApp não existiam. Agora ele sabe que os módulos existem (/midia, /anuncie, /whatsapp) e orienta o usuário a abrir as telas, já que ainda não tem ferramentas para consultá-los.
### Testes
- 2 cenários novos em `tests/integration/operacao-comercial.test.ts` (140 no total).

## [0.11.0] — 2026-12-15 — WhatsApp pela Zernio
### Adicionado
- **Provedor Zernio** (parceira oficial da Meta pela qual a Bluemotion ligou o número do aplicativo WhatsApp Business em coexistência). Basta `WHATSAPP_ZERNIO_API_KEY`: o sistema acha a conta de WhatsApp da chave, responde dentro da conversa da Zernio e abre conversa com modelo quando precisa.
- Botão "Conectar o webhook na Zernio" em WhatsApp › Configurações: cria (ou atualiza) o webhook com os eventos de mensagem e um segredo gerado pelo sistema, e manda um evento de teste. O webhook confere a `X-Zernio-Signature` de cada chamada.
- Mensagens da equipe pelo celular (`source: whatsapp_business_app`) ou pelo painel da Zernio (`sentVia: human`) entram na conversa e pausam o agente; o eco do que o próprio sistema enviou é ignorado. Entrega, leitura, falha e custo chegam pelos eventos da Zernio.
- Migração `0009_whatsapp_zernio` (coluna `provider_conversation_id`).
### Testes
- 3 cenários novos da Zernio em `tests/integration/whatsapp.test.ts` (21 no arquivo).

## [0.10.1] — 2026-12-15
### Alterado
- WhatsApp pela 360dialog: basta a variável `WHATSAPP_D360_API_KEY`. O provedor é escolhido pela presença da chave e o segredo do webhook é derivado dela com a `ENCRYPTION_KEY` do servidor (`WHATSAPP_PROVIDER` e `WHATSAPP_WEBHOOK_SECRET` ficam opcionais).
### Corrigido
- O serviço web passa a ter a mesma `ENCRYPTION_KEY` do worker (referência no Railway); antes, a conexão com o Microsoft 365 falharia no web.

## [0.10.0] — 2026-12-15 — WhatsApp com o número do aplicativo WhatsApp Business
### Adicionado
- **Provedor 360dialog** (parceiro oficial da Meta), necessário para ligar à API o número que já está no aplicativo WhatsApp Business do celular (coexistência). `WHATSAPP_PROVIDER=360dialog`, `WHATSAPP_D360_API_KEY` e `WHATSAPP_WEBHOOK_SECRET`; botão "Conectar o webhook na 360dialog" em WhatsApp › Configurações. O webhook só aceita chamadas com o cabeçalho secreto.
- **Respostas da equipe pelo celular** (`smb_message_echoes`) aparecem na conversa como "Equipe (pelo celular)", sem custo, e o agente fica quieto naquela conversa pelo tempo configurado (12 h por padrão). Se a pessoa escrever depois disso, o agente volta; assumir pelo sistema continua definitivo.
- Configuração "o agente fica quieto por (horas)" e aviso para desligar a saudação e a mensagem de ausência do aplicativo.
- Migração `0008_whatsapp_aplicativo` (uma coluna nova).
### Testes
- 3 cenários novos em `tests/integration/whatsapp.test.ts` (mensagens pelo celular, pausa configurável e 360dialog).

## [0.9.0] — 2026-12-15 — Agentes no WhatsApp
### Adicionado
- **WhatsApp pela API oficial da Meta** (`/whatsapp`, permissões `whatsapp.view`, `whatsapp.reply`, `whatsapp.manage`): o agente de atendimento responde sozinho quem escreve para a Bluemotion, com base nos serviços cadastrados, nas telas de LED com preço e no texto que a direção escreve. Ele se apresenta como assistente virtual, não fecha negócio, não dá desconto nem promete prazo.
- **Lead automático no CRM:** quando a pessoa informa nome (ou empresa) e o que precisa, o sistema cria a empresa, o contato e a oportunidade em "Primeiro contato" e avisa a equipe comercial.
- **Passagem para a equipe:** pedido de humano, reclamação, negociação, assunto fora do conhecimento, falha da IA ou do envio, teto atingido ou conversa longa (30 respostas em 24 h) colocam a conversa com a equipe e o agente fica quieto. A equipe assume, responde pelo sistema e devolve ao agente.
- **Permissão e descadastro:** o agente pergunta uma vez se pode mandar novidades; só registra "aceitou" com um sim claro. SAIR, PARAR ou STOP descadastram na hora.
- **Retomada de conversas** (desligada por padrão): modelo aprovado enviado só a quem aceitou, de segunda a sábado das 9h às 18h, uma vez por pessoa, e só com teto mensal definido.
- **Custo e teto:** custo de cada mensagem pela categoria informada pela Meta, gasto estimado do mês na tela e teto mensal opcional.
- Webhook `/api/whatsapp/webhook` com verificação do token e da assinatura; mensagens repetidas são ignoradas; a resposta sai na hora (após 4 s, para juntar mensagens seguidas) e a automação "Responder mensagens pendentes" (a cada 2 min) cobre o que ficar para trás.
- Migração `0007_whatsapp` (só acrescenta tabelas).
### Testes
- `tests/integration/whatsapp.test.ts` (14 cenários, Meta simulada sem rede e IA roteirizada) e E2E `tests/e2e/operacao-whatsapp.spec.ts`.

## [0.8.0] — 2026-12-15 — Mídia LED com venda automática
### Adicionado
- **Mídia LED** (`/midia`, permissões `media.view` e `media.manage`): pontos (ParkCity Sumaré, shopping de Mogi Mirim e painel do centro de Sumaré, informados pelo proprietário), telas com tamanho, inserção, ciclo, horário e preço por semana, ocupação do dia, situação de conexão de cada tela, reservas e receita.
- **Página pública de reserva** (`/anuncie`): o anunciante escolhe telas e semanas, envia a arte (PNG, JPG ou WebP), informa CPF/CNPJ e o que anuncia e aceita os termos (`/anuncie/termos`). Sem vaga dupla (bloqueio por tela no banco), mesma proporção para todas as telas da reserva, início a partir do dia seguinte.
- **Verificação automática da arte**, sem aprovação humana: palavras proibidas recusam na hora; a IA analisa a imagem contra as regras gerais (eleitoral, álcool, tabaco, apostas, armas, adulto, medicamentos, promessas enganosas, sinalização de trânsito) e, nos pontos com a restrição ligada, contra a lista de produtos e serviços vendidos nos shoppings (editável em Mídia LED › Regras). Na dúvida, recusa. Recusada não gera cobrança.
- **Cobrança e nota pelo Asaas**: cliente e cobrança criados só depois da aprovação, vencimento em 2 dias; webhook autenticado confirma o pagamento, coloca o anúncio na programação, cadastra o anunciante como cliente no CRM, avisa a direção e agenda a nota fiscal (quando a configuração fiscal existir). Não pago até o dia seguinte ao vencimento: expira, libera a vaga e remove a cobrança.
- **Player das telas** (`/tela/<token>`): o software da tela abre o link uma vez; a programação atualiza sozinha a cada minuto, funciona com a última programação se a internet cair, distribui os anúncios no ciclo e preenche as vagas livres com "Sua marca nesta tela" e QR code para `/anuncie`.
- **Comprovante de exibição**: o player envia as exibições a cada minuto; o anunciante vê na página da reserva (`/anuncie/pedido/<token>`) e a equipe na ficha da reserva.
- Automações: verificar anúncios e criar cobranças (5 min), liberar vagas não pagas (hora em hora), telas fora do ar (15 min).
- Bloco de imagem no adaptador de IA (Anthropic e OpenAI) para a verificação de artes.
- Migração `0006_midia_led` (só acrescenta tabelas).
### Corrigido
- O worker confere a lista de automações a cada 5 minutos. Antes, se ele subisse antes do web cadastrar as automações de uma versão nova, elas só passavam a rodar no reinício seguinte; mudanças de horário e liga/desliga também passam a valer sem reiniciar.
### Testes
- `tests/integration/midia-led.test.ts` (16 cenários, Asaas simulado sem rede e IA roteirizada) e E2E `tests/e2e/operacao-midia.spec.ts`.

## [0.7.0] — 2026-12-14 — operação comercial
### Adicionado
- **Importar prospecção** (`/comercial/importar`, exige `crm.edit` e `clients.create`): planilha CSV/Excel em que cada linha vira lead com oportunidade na etapa "Lead identificado", responsável (quem importa), próxima ação e data. Colunas reconhecidas pelo nome (Empresa, Segmento, Cidade, Site, Gatilho, Oferta, Argumento, Frentes, Potencial, Prioridade, Próxima ação, Data, Fonte). Conferência antes de gravar; empresa existente é reaproveitada e nunca sobrescrita; oportunidade aberta com o mesmo título é pulada; cada linha é gravada isoladamente. Gatilho, oferta, argumento e fonte ficam no histórico da oportunidade ("Qualificação da prospecção"). Nomes de pessoas não são importados. Planilha-modelo em `/comercial/importar/modelo`.
- **Resultados comerciais** (`/comercial/resultados`): seis etapas medidas separadamente no mês (fuso de São Paulo) — atividade registrada (com as tarefas concluídas pelos agentes), oportunidades abertas, propostas enviadas, em negociação, contratos fechados e dinheiro recebido. Registros automáticos (etapa, proposta, importação) não contam como atividade. Valores só para quem tem `dashboard.view_financial`.
- **Recebimentos** (`opportunity_receipts`): na oportunidade fechada, quem tem `finance.edit` registra o valor e a data em que o dinheiro entrou. É a única fonte de "dinheiro recebido": contrato fechado não é tratado como pago.
- **Metas do mês** (definidas por quem tem `company.manage`): novas oportunidades, propostas, contratos, valor fechado e recebido. Sem meta, o painel diz "Meta não definida".
- **Rotinas dos agentes** (automações de nível 2, categoria Agentes): Agente Comercial nos dias úteis às 8h (ações vencidas ou de hoje viram follow-ups preparados para aprovação), qualificação semanal de leads (segunda, 9h), pautas de conteúdo da semana pelo Agente de Marketing (segunda, 8h30) e relatório comercial do mês pelo Agente de BI (dia 1, 8h). Só criam tarefa quando há trabalho real, nunca duas abertas da mesma rotina, com a direção como mandante; não rodam com IA ausente ou pausada nem com agentes pausados.
- **Pesquisa web dos agentes**: ferramenta de servidor da Anthropic (`web_search_20250305`, até 3 buscas por chamada, ajustável por `AGENTS_WEB_SEARCH_MAX_USES`) para o Agente Comercial e o de Inteligência de Mercado. Desligada por padrão; liga em Configurações › Sistema e precisa estar habilitada no Console da Anthropic. As fontes citadas ficam junto do texto; o custo das buscas (US$ 10 por 1.000) entra no limite mensal de IA. Se a organização recusar, a chamada é refeita sem pesquisa e a tarefa registra o aviso.
- Menu "Resultados comerciais"; botões "Resultados" e "Importar leads" no funil.
- Migração `0005_operacao_comercial` (só acrescenta a tabela `opportunity_receipts`).
### Testes
- `tests/integration/operacao-comercial.test.ts` (12 cenários) e E2E `tests/e2e/operacao-comercial.spec.ts`.

## [0.6.0] — 2026-12-14 — núcleo da empresa autônoma
### Adicionado
- **Estrutura da empresa**: 22 departamentos com missão e área do organograma (os 8 originais mantêm o slug) e 23 cargos de agente, cada um com departamento, superior, responsabilidades, ferramentas e situação real: operacional (6), limitado (11, o módulo principal do departamento ainda não existe) ou vaga planejada (6, sem ferramentas, não recebe tarefas). Definições no código (`server/ai/agents/definitions.ts`, `server/agents/org.ts`), sincronizadas no banco pelo `npm run setup`.
- **Jarvis como CEO**: além da conversa, atribui trabalho aos departamentos (`atribuir_tarefa`), acompanha (`acompanhar_tarefas`) e consulta os indicadores (`indicadores_empresa`). Um pedido como "precisamos aumentar o faturamento em 30%" vira tarefa para o próprio Jarvis em modo de gestão, que divide entre as áreas.
- **Runtime dos agentes** (`server/agents/runtime.ts`): fila em `agent_tasks` executada pelo worker a cada minuto (`agents.dispatch`), um trabalho por agente por vez, seguro com vários workers (`SKIP LOCKED`). O agente age com a **interseção** das permissões do mandante (quem autorizou), das ferramentas do cargo e do seu teto de autonomia. Novas tentativas com espera crescente (1, 2, 4 min), escalonamento ao superior quando esgota, pausa automática após 3 falhas seguidas com aviso aos gestores, recuperação de tarefas abandonadas por um worker que caiu. Sem chave de IA, com a IA pausada ou com os agentes pausados, as tarefas esperam na fila sem gastar tentativas.
- **Matriz de autonomia em 4 níveis** (`tool_autonomy` + `level` nas ferramentas): 1 executa; 2 executa se o teto do agente permitir; 3 e acima do teto vão para a central de aprovações (a tarefa espera e termina quando a decisão sai); 4 nunca é executado pelo sistema, em nenhum modo — o agente prepara com `preparar_acao_humana` e vira pendência da pessoa.
- **Comunicação entre agentes** (`agent_messages`): delegação, relatório, escalonamento, registro e aprovação, sempre ligados a uma tarefa. Delegação com subtarefas (até 3 níveis e 5 subtarefas), retomada automática da tarefa-mãe para consolidar os resultados; `escalar` leva ao superior (que recebe uma tarefa com o contexto) ou direto ao mandante.
- **Indicadores reais** (`server/agents/metrics.ts`): autonomia real (concluídas sem intervenção humana ÷ concluídas, "sem dados" quando não há), taxa de sucesso, intervenções humanas, fila e custo de IA por agente e por tarefa (`ai_usage.agent_task_id`).
- **Telas**: Empresa (organograma com estado real, fila, "precisa de você", atribuir tarefa, processar a próxima tarefa), ficha do agente (cargo, ferramentas com o nível de cada uma, indicadores, histórico, comunicação, teto e pausa), detalhe da tarefa (resultado, mensagens, subtarefas, ferramentas executadas, custo, cancelar, devolver à fila) e Matriz de autonomia (editável por quem tem `company.manage`).
- **Escritório 3D, versão 1** (Three.js, `/empresa/escritorio`): uma sala por departamento, um personagem por agente, postura e luz conforme o estado gravado no banco, linhas entre salas para as mensagens reais dos últimos 15 minutos, clique no personagem abre os detalhes, lista lateral como alternativa em texto. Atualiza a cada 5 s por `/api/empresa/estado`.
- Permissões `company.view`, `company.assign`, `company.manage`, concedidas uma única vez a perfis existentes (Direção: as três; Comercial e Operações: ver e atribuir) por `PERMISSION_GRANTS`, sem desfazer remoções posteriores do administrador.
- Interruptor "Pausar agentes autônomos" em Configurações › Sistema.
- `.env.example` (estava citado no README e não existia).
- `CONTINUIDADE.md`: estado, decisões e como retomar.
- Migração `0004_empresa_autonoma` (só acrescenta: tabelas `agents`, `agent_tasks`, `agent_messages`, `tool_autonomy`; colunas opcionais em `departments`, `ai_usage`, `ai_tool_executions`).
### Corrigido
- O limite mensal de IA passou a contar o mês no fuso de São Paulo (antes, meia-noite UTC do dia 1).
- Avisos de automações (resumo diário) passaram a respeitar as permissões efetivas — departamento e exceções individuais —, não só o perfil (`usersWithEffectivePermission`).
### Testes
- `tests/integration/empresa-autonoma.test.ts` (13 cenários) e `tests/unit/escritorio-3d.test.ts` (4); E2E `tests/e2e/empresa.spec.ts` com o 3D renderizado no Chrome (SwiftShader) e clique real num personagem.

## [0.5.0] — 2026-12-10 — histórico financeiro realizado
### Adicionado
- **Histórico financeiro** (menu próprio, permissão `finance.view`): importa os CSVs gerados a partir da planilha de vendas da Bluemotion (set/2025 a dez/2026) e mostra o desempenho realizado.
  - **Panorama** por ano ou período todo: faturamento com NF, recebido, a receber, sem confirmação de recebimento, previsto sem NF, custos, lucro bruto e margem, despesas gerais, ticket médio, evolução mês a mês, clientes com maior volume, despesas por categoria e projetos de maior e menor valor.
  - **Projetos**: cada projeto histórico vira um projeto do sistema (código BM-…), com cliente reaproveitado quando já existe; a ficha do projeto ganha o bloco "Histórico financeiro realizado" com os lançamentos (NF, vencimento, pagamento, status), tabelas de custo operacional, fornecedores e pontos de conferência.
  - **Sócios** (nova permissão `finance.view_partners`): Agnaldo e Cristiano mês a mês — participação, fixo, ajustes, total da planilha e registros de pagamento/saldo. A coluna "LIQUIDO" (set/2025–mai/2026) fica separada até confirmação.
  - **Despesas e ajustes**: folha, gasto fixo, deslocamento, estornos, multas e demais deduções, com o efeito em cada sócio.
  - **Conferência**: as inconsistências encontradas na planilha (duplicidades, fórmulas, estornos, informações ausentes), com gravidade e registro de quem conferiu, quando e o quê.
  - **Arquivos e importação**: envio de vários CSVs de uma vez, conferência completa antes de gravar (tudo ou nada), recusa de carga repetida, **desfazer carga** e consulta das abas auxiliares preservadas (folha, fluxo de caixa, aba "teste", equipamentos, pautas, conferência dos totais).
- Migração `0003_historico_financeiro` (tabelas `history_*`, `project_history` e coluna `projects.legacy_code`).
- Testes: `tests/unit/historico.test.ts` e `tests/integration/historico-financeiro.test.ts` (importação, separação faturado × recebido × previsto, permissões dos sócios, conferência, carga repetida, desfazer e reimportar).
### Segurança
- Os dados financeiros não ficam no repositório (`.gitignore` bloqueia `*.csv`); entram só pela tela, com permissão financeira e auditoria (`history.import`, `history.undo`, `history.issue_update`).
- Adicionado `.gitignore` (dependências, build e variáveis de ambiente).

## [0.4.0] — 2026-12-10 — importação inteligente de projetos
### Adicionado
- **Importar projetos** (menu próprio e atalho em Projetos): envio de CSV, Excel (.xlsx) e Excel antigo (.xls), por arrastar e soltar ou seleção no computador; planilha-modelo opcional.
- Leitura inteligente: encontra a aba e a linha do cabeçalho; reconhece as colunas pelo nome (dezenas de variações) e pelo conteúdo (datas, valores em R$, palavras de status, clientes e pessoas já cadastrados); datas, valores e status no padrão brasileiro; área do projeto pelo texto; etapas e pendências viram tarefas; o Jarvis sugere as colunas que sobrarem (se a IA estiver ativa).
- Conferência antes de importar: correspondência editável das colunas, campos obrigatórios faltando, colunas não reconhecidas, problemas por linha, duplicados (no sistema e na planilha), clientes existentes/novos/parecidos, correção manual de cada campo e exclusão de linhas.
- Importação usando as regras do cadastro (clientes, projetos, tarefas, permissões, auditoria), linha a linha, sem sobrescrever nada; resultado por linha; dados originais guardados e exibidos na ficha do projeto.
- Histórico de importações (arquivo, data e hora, usuário, projetos identificados, importados, pulados e com problemas) e aviso quando a mesma planilha já foi importada.
- Permissão `projects.import` (administrador automaticamente; Direção e Operações por padrão em instalações novas).
- Banco: `project_imports` e `project_import_rows` (migração `0002`, só adiciona tabelas).
### Alterado
- Menu: o item mais específico fica destacado (em "Importar projetos", não acende também "Projetos"). "Voz" saiu de "Próximos módulos".
- Testes de navegador em ordem explícita (Processo 1 primeiro, com o banco limpo).

## [0.3.1] — 2026-12-09
### Adicionado
- Botão **Interromper** (e tecla Esc) enquanto o Jarvis fala: para a fala na hora e volta a ouvir.
- Seletor **Voz do Jarvis** com as vozes em português do Brasil do navegador; a escolha fica salva no navegador e toca uma amostra.
### Corrigido
- Escolha automática da voz: vozes neurais ("Natural"/"Online", como no Edge) e a do Google vêm antes das vozes locais do Windows, que são as mais robóticas.

## [0.3.0] — 2026-12-09 — conversa por voz com o Jarvis
### Adicionado
- Botão de microfone no Jarvis: ouve em português do Brasil, envia a pergunta, responde falando e volta a ouvir; encerra sozinho quando a pessoa fica em silêncio. Tocar no microfone enquanto o Jarvis fala interrompe a fala. Sem escuta permanente.
- Leitura em voz sem a marcação do texto (negrito, listas, links, código) e em trechos curtos (evita o corte de falas longas no Chrome).
- Mensagens claras para microfone bloqueado, sem microfone ou sem internet; aviso para navegadores sem reconhecimento de voz.
- `ANTHROPIC_BASE_URL` opcional (testes locais ou proxy corporativo).
- Testes: `tests/unit/speech.test.ts` e `npm run test:e2e:voz` (navegador real, microfone/voz simulados, IA substituída por servidor local).
### Corrigido
- O chat do Jarvis não é mais remontado após cada resposta (a remontagem cortava a voz e as etapas detalhadas); só recomeça ao trocar de conversa.

## [0.2.1] — 2026-12-09
### Implantação
- Dockerfile reorganizado para a Railway (que não escolhe alvo): o estágio padrão `app` roda web, worker (`npm run worker`) e migrações (`npm run setup` como pré-deploy), só com dependências de produção.
- `tsx` e `dotenv` passaram a dependências de produção (worker e migrações em TypeScript).
- Arquivos estáticos copiados para dentro do servidor standalone no build.
- Passo a passo da Railway atualizado em `docs/DEPLOYMENT.md`.

## [0.2.0] — 2026-12-09 — propostas no formato da Bluemotion (Fase 2.1)

### Adicionado
- Itens de proposta com **seção** (ambiente/categoria, ex.: "Loja 01 — Som e iluminação", "Logística") e **unidade** (un., kit, prof., diária…), conforme os orçamentos reais da empresa.
- Subtotais por seção no editor, na ficha da proposta e no PDF; a unidade vem do catálogo; a nova versão preserva seções e unidades.
- Ferramenta `criar_proposta` do Jarvis 1.1 aceita `secao` e `unidade`.
- Migração `0001_proposal_sections` (duas colunas opcionais, sem impacto em propostas existentes).
- Testes: agrupamento, persistência, nova versão, PDF; E2E com seções.

## [0.1.0] — 2026-12-09 — primeira entrega funcional (MVP, Fases 1 e 2)

### Adicionado
- Fundação: Next.js 16, PostgreSQL 16 + Drizzle, migração inicial, bootstrap idempotente de dados de referência (perfis, departamentos, etapas do funil, políticas de aprovação, automações e pacotes Blue Start, Blue Flow e Blue Motion, sem preços).
- Autenticação com Argon2id, sessões com hash, expiração, bloqueio por tentativas, links de senha de uso único; login Microsoft (Entra ID) pronto para ser ativado.
- Permissões: 10 perfis, permissões por departamento e exceções individuais, editáveis na interface.
- Clientes e contatos, com ficha completa e deduplicação por CNPJ e nome.
- Comercial: funil em quadro (arrastar e soltar), oportunidades, histórico de atividades, motivo de perda obrigatório, etapas personalizáveis.
- Propostas: catálogo de serviços, custo e margem ao vivo, aprovação interna, PDF (sem custos), envio, aceite ou recusa, nova versão; o aceite fecha a oportunidade e converte o lead em cliente.
- Projetos a partir da proposta aceita, com equipe e valor contratado; tarefas com responsável, prazo, prioridade e carga por pessoa.
- Central de aprovações com execução transacional da ação aprovada.
- Jarvis: conversa com histórico, 33 ferramentas, 10 agentes, memória em 8 níveis, aprovação de ações sensíveis, idempotência, custos por pessoa, agente e modelo, limite mensal, interruptor.
- Automações (nível 1): propostas sem retorno, oportunidades paradas, próximas ações, tarefas atrasadas, projetos em risco, resumo diário; worker com pg-boss.
- Configurações: integrações, usuários, perfis, sistema, custos de IA, memória, auditoria.
- Testes: 36 automatizados (unitários e de integração com banco real) + 2 cenários E2E no navegador, com evidências.
- Docker (alvos `web` e `tools`), docker-compose e documentação completa.

### Alterado
- A cotação do dólar deixou de ter um valor padrão inventado; só é usada se for configurada.

### Corrigido
- Contato de oportunidade agora é validado contra o cliente.
- Link da notificação de tarefas atrasadas apontava para um filtro inexistente.

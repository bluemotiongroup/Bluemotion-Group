# Manual de uso — BLUEMOTION OS

## Entrar
- Use o e-mail cadastrado e a senha que você definiu pelo link enviado pelo administrador. Quando o login Microsoft estiver ativo, use **Entrar com Microsoft 365**.
- Esqueceu a senha? Peça ao administrador um novo link (vale 1 hora e só funciona uma vez).
- Depois de 5 tentativas erradas, o acesso fica bloqueado por 15 minutos.

## Visão geral
Mostra o que precisa da sua atenção agora (tarefas atrasadas, propostas sem retorno, próximas ações vencidas, aprovações) e os números do período escolhido. Os números vêm só do que está registrado no sistema. Valores financeiros aparecem apenas para quem tem permissão.

## O caminho do negócio
1. **Clientes → Novo cliente:** cadastre a empresa como *Lead*. Se o nome ou o CNPJ já existir, o sistema avisa e não duplica.
2. **Na ficha do cliente:** adicione contatos (com a base de contato, para a LGPD) e registre ligações, reuniões e visitas no histórico.
3. **Oportunidade:** pela ficha ou em **Comercial → Nova oportunidade**. Informe valor estimado, frentes (audiovisual, eventos…) e a próxima ação com data.
4. **Funil (Comercial):** arraste o cartão entre etapas (no celular, use o seletor do cartão). Para marcar como perdida, o motivo é obrigatório.
   **Vendas do dia (Comercial):** todo dia útil, a partir das 8h, leia as mensagens que o agente escreveu, ajuste, aprove e envie. Toque em **Já enviei** para agendar o retorno e em **Respondeu** quando a empresa responder.
5. **Preparar proposta:** pela oportunidade. Escolha itens do catálogo ou itens livres, informe quantidade, valor e custo (o custo é interno). O total e a margem aparecem ao vivo.
6. **Enviar para aprovação:** quem tem permissão aprova ou devolve com observação, pela proposta ou pela central de **Aprovações**.
7. **Aprovada:** baixe o **PDF** (sem custos e margens), envie ao cliente e clique **Registrar envio ao cliente**.
8. **Decisão do cliente:** **Cliente aceitou** fecha a oportunidade e transforma o lead em cliente. **Cliente recusou** pede o motivo. Para mudar algo, use **Nova versão**.
9. **Criar projeto:** na proposta aceita. O valor contratado vem da proposta; defina equipe, datas e situação.
10. **Tarefas:** no projeto ou em **Tarefas**. Cada tarefa tem responsável, prazo e prioridade, e a situação muda direto na lista.

## Jarvis
- Abra pelo menu ou digite na barra do topo (**Ctrl + J**). Exemplos: "como está a operação hoje?", "o que está atrasado?", "crie uma tarefa para revisar o vídeo da RAD ROUTES amanhã", "prepare uma proposta para…".
- O Jarvis só vê e faz o que **você** tem permissão para ver e fazer. Ele mostra as etapas que executou e a origem dos dados.
- Enviar e-mail, convidar pessoas externas e excluir registros nunca acontecem direto: viram um pedido em **Aprovações**.
- Confira números antes de decisões importantes.

## Aprovações
Mostram a ação, quem pediu, qual agente preparou, os dados envolvidos, as consequências, o custo e os destinatários. Aprove (com observação opcional) ou rejeite (com motivo). A ação aprovada é executada na hora e registrada.

## Automações e notificações
Avisos automáticos chegam no sino do topo. Quem tem permissão liga e desliga cada automação e pode executá-la na hora em **Automações**.

## Configurações
- **Integrações:** conecte sua conta Microsoft 365.
- **Memória do Jarvis:** registre fatos importantes com a origem (ex.: "cliente X prefere reuniões às segundas — informado pelo cliente em 10/12").
- **Administração** (quem tem permissão): usuários, perfis e permissões, interruptores, custos de IA e auditoria.

## Conversar com o Jarvis por voz
1. Abra **Jarvis** e toque no **microfone**, ao lado do botão de enviar. Na primeira vez, o navegador pede permissão para usar o microfone: escolha **Permitir**.
2. Fale a pergunta. O texto aparece na caixa enquanto você fala e é enviado quando você para.
3. O Jarvis responde por escrito e em voz alta, e volta a ouvir. Para continuar, é só falar de novo. Se você ficar em silêncio, a conversa por voz se encerra sozinha.
4. Para interromper o Jarvis enquanto ele fala, toque em **Interromper** (ou aperte **Esc**): ele para na hora e volta a ouvir. Para encerrar, toque em **Encerrar voz**.
5. Para trocar a voz, use **Voz do Jarvis**, embaixo da caixa de texto. As vozes mais naturais e gratuitas estão no **Microsoft Edge** (Antonio, Francisca e Thalita, marcadas como "Natural"); no Chrome, a melhor é "Google português do Brasil".

Funciona no Chrome, no Edge e no Safari (computador e celular). A transcrição da fala é feita pelo serviço de voz do próprio navegador (no Chrome, pelo Google). O Jarvis só escuta depois do toque no microfone.

## Importar projetos de planilhas
Use para trazer para o sistema os trabalhos que hoje estão em Excel ou CSV.
1. Abra **Importar projetos** no menu (ou **Projetos** → **Importar planilha**).
2. Arraste a planilha para a área indicada ou clique para escolher no computador. Pode ser a planilha que vocês já usam: o sistema encontra o cabeçalho (mesmo abaixo de um título), a aba certa e reconhece as colunas pelo nome e pelo conteúdo. Se preferir, baixe a **planilha-modelo**.
3. Na **conferência**, confira:
   - **Correspondência das colunas**: escolha o campo certo para cada coluna ou "Ignorar". Colunas ignoradas continuam guardadas nos dados originais.
   - **Projetos encontrados**: corrija nome, cliente, responsável, datas, status, área e valor direto na tabela; desmarque o que não deve entrar. Use os filtros "Com problemas" e "Duplicados".
   - Clientes: "Já cadastrado" usa o cadastro existente; "Cliente novo" cria um; se houver um parecido, escolha "Usar …" ou "É outro cliente".
   - Duplicados: por padrão são pulados (nada é alterado); dá para escolher "Criar outro projeto mesmo assim".
   - Etapas e pendências viram tarefas do projeto (itens marcados com ✓ ou "(ok)" entram como concluídos). Fornecedores e observações vão para a descrição.
4. Clique em **Importar** e confirme. Nada é gravado antes disso; **Descartar** apaga a planilha sem importar.
5. O **resultado** mostra, linha a linha, o que foi importado, pulado ou teve problema. Os projetos já aparecem em Projetos, na visão geral e para o Jarvis. Na ficha de cada projeto, **Origem: planilha importada** mostra os dados originais.
6. O **histórico** fica na própria tela de importação, com arquivo, data, quem importou e os números.


## Histórico financeiro
Em **Histórico financeiro** fica o desempenho realizado da Bluemotion importado da planilha de vendas (set/2025 em diante).
- **Panorama**: escolha 2025, 2026 ou o período todo. "Faturamento" só conta lançamentos com NF; "Recebido" só o que a planilha confirma como pago; o que está sem status aparece como "sem confirmação". Lucro bruto = faturamento − descontos/custos; não é saldo de caixa.
- **Projetos**: cada projeto histórico tem código BM-… e abre a ficha com lançamentos, custos e pontos de conferência.
- **Sócios** (só quem tem a permissão "Ver valores e distribuições dos sócios"): valores do Agnaldo e do Cristiano mês a mês.
- **Conferência**: para cada ponto, escolha "Conferido", "Corrigido" ou "Desconsiderado" e escreva o que verificou. Fica registrado quem conferiu e quando.
- **Arquivos e importação**: selecione todos os CSVs de uma vez e clique em **Importar histórico**. Se algum arquivo tiver problema, nada é gravado. Para recarregar, use **Desfazer** na carga atual e envie de novo.

## Empresa e agentes (0.6.0)
- **Empresa** (menu): o organograma com o estado real de cada agente, as tarefas recentes, o que depende de você e o formulário para atribuir uma tarefa.
- **Atribuir uma tarefa:** escolha o responsável (o Jarvis divide trabalhos grandes entre as áreas), escreva o objetivo, o contexto e o critério de pronto. O agente trabalha em segundo plano e não faz perguntas: se faltar algo, ele escala para o superior ou para você.
- **Pelo Jarvis:** "Jarvis, precisamos aumentar o faturamento em 30%" — ele cria a tarefa e informa o número e o link. Pergunte depois "como estão as tarefas dos agentes?".
- **O que depende de você:** aprovações de ações preparadas por agentes, tarefas escaladas para você e ações de nível 4 (pagar, assinar, emitir nota), que viram tarefas suas em **Tarefas**.
- **Ficha do agente:** cargo, ferramentas com o nível de autonomia de cada uma, indicadores, histórico e mensagens. Gestores ajustam o teto de autonomia e pausam ou reativam o agente.
- **Matriz de autonomia:** o nível de cada ferramenta. Gestores podem mudar; ações com efeito externo nunca ficam abaixo do nível 3.
- **Como navegar:** o sistema é a sede da Bluemotion. Você entra pela recepção (a sede em 3D) e chega a qualquer área de três jeitos: pelo menu de departamentos à esquerda (cada um é uma sala, com os módulos dela), pelo **Ir para…** (Ctrl + K) ou pela própria sede, clicando numa sala e em "Entrar", numa placa de porta ou chegando caminhando a uma porta e apertando E. No topo de cada tela aparecem o caminho (Sede › Departamento › Módulo) e a faixa da sala, com os agentes que trabalham ali e o botão "Ver a sala em 3D". O painel executivo fica em Diretoria.
- **Sede digital:** a empresa numa sede 3D. Cada pessoa é um agente, na mesa do seu departamento: sentado e digitando quando trabalha (o monitor mostra a tarefa), de pé quando disponível, com a mão levantada e aro âmbar quando espera aprovação, curvado com aro vermelho quando a última execução falhou. Mesas com "Vaga planejada" são cargos sem agente ainda. Os painéis das salas mostram números reais; clique numa sala, painel, computador ou agente para ver detalhes e links. Use "Caminhar" para andar pela sede (W A S D ou setas, arraste para olhar, Esc volta) e "Diretoria" para voltar ao centro de comando.
- **Sem chave de IA** as tarefas ficam na fila e a tela avisa. Em produção, o serviço worker (`npm run worker`) precisa estar rodando para os agentes trabalharem.

## Bluemotion Experience (0.15.0)
- **Abrir:** na sede, clique em **Conheça a Bluemotion**; ou no menu, **Recepção › Conheça a Bluemotion** e depois **Começar**. Abre em tela cheia, com som (use fones ou caixas).
- **Durante o filme:** mexa o mouse para ver os controles. Espaço pausa e continua, ← e → mudam de capítulo, M liga e desliga o som. Os marcadores na barra levam direto a cada departamento.
- **Telas reais:** quando a câmera entra num painel ou monitor, o que aparece é a tela verdadeira do sistema, com os seus dados. "Abrir esta tela" sai do filme e abre essa tela.
- **Explorar livremente:** a câmera fica com você, na sala onde o filme estava. Escolha salas, entre nelas, caminhe. "Voltar ao filme" continua de onde parou.
- **Sair:** botão Sair (ou Esc duas vezes). Você volta à sede exatamente como estava.

## Sede na Faria Lima (0.16.0)
- **Hora do dia:** na barra de baixo da sede, escolha Agora (segue o relógio de São Paulo), Manhã, Meio-dia, Tarde, Fim de tarde, Pôr do sol ou Noite. À noite as janelas das torres, os postes e os faróis acendem.
- **Caminhar:** começa na praça, diante da entrada. Entre pela porta principal, percorra os corredores, chegue a uma porta e aperte E para abrir a tela daquela área. Dá para sair de novo e andar pela praça e pela calçada da avenida.
- **Visão geral:** do alto, o forro some e a sede aparece em corte, como uma maquete. Clique numa sala para aproximar.
- **Computadores mais simples:** a sede escolhe sozinha a qualidade da imagem (alta, média ou leve) e reduz se ficar lenta.


## Visual da plataforma (0.17.0)
- A plataforma usa a **logo oficial** em todas as telas e no PDF da proposta, e as cores vêm dela: azul Bluemotion e prata lunar sobre a noite.
- Com o mouse, a luz dos painéis acompanha o ponteiro. No celular e no tablet, o menu abre pelo botão no canto do topo.
- Enquanto uma tela carrega, aparece o esqueleto dela com a lua em órbita. Se algo falhar, a tela explica o que houve e oferece **Tentar de novo** ou **Voltar à sede**. Os seus dados não mudam.
- Quem prefere menos movimento pode ativar a opção de **reduzir movimento** do sistema operacional, e as animações são desligadas.

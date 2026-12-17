# Bluemotion Experience (0.15.0)

Apresentação cinematográfica da Bluemotion **dentro do sistema**, gravada em tempo real na própria sede 3D. Não é vídeo, site nem produto à parte: usa a mesma cena, os mesmos agentes, as mesmas salas e as mesmas telas do BLUEMOTION OS.

> **0.16.0:** o filme passou para o prédio novo na Faria Lima. A abertura é um voo de drone sobre a avenida; as passagens entre salas são só por corredores e portas (o prédio agora tem forro); o final sai pela porta principal e sobe sobre a avenida. O filme roda sempre na luz de fim de tarde e volta à hora escolhida ao sair.

## Como abrir
- Na sede (página inicial), botão **Conheça a Bluemotion** no cartão de boas-vindas.
- No menu, **Recepção › Conheça a Bluemotion** (`/?experiencia=1`): abre a sede com o convite "Começar". O navegador só libera som depois de um clique, por isso o filme começa no clique.
- Abre em tela cheia. **Sair** sai da tela cheia (no teclado, o primeiro Esc sai da tela cheia e o segundo sai da apresentação), devolve a câmera e as sobreposições da sede e, se veio pelo menu, volta para `/`.

## O que acontece
Cerca de 5 min 40 s em 11 capítulos, com câmera contínua (sem cortes):

| # | Capítulo | O que a câmera faz | Tela real atravessada |
|---|---|---|---|
| 0 | Abertura | Chega pela praça em hora azul, sobe a marquise e revela a fachada | — |
| 1 | Recepção | Atravessa as portas automáticas | — |
| 2 | Diretoria | Percorre o corredor, entra no centro de comando, aproxima do painel | Painel executivo (`/diretoria`) |
| 3 | Comercial | Aproxima do monitor do Agente Comercial e entra nele | Funil comercial / CRM (`/comercial`) |
| 4 | Marketing | Corredor e painel da sala | `/departamentos/marketing` |
| 5 | Criação e design | Corredor e painel da sala | `/departamentos/criacao` |
| 6 | Estúdio audiovisual | Sobe por cima das paredes e desce no estúdio | `/departamentos/estudio` |
| 7 | Eventos e Mídia LED | Palco com o telão de dados | Mídia LED (`/midia`) |
| 8 | Financeiro | Sobe e desce no financeiro | Visão financeira (`/historico`) |
| 9 | Tecnologia e IA | Racks e mesas dos agentes | Agentes de IA (`/empresa`) |
| 10 | Final | Sobe até a vista aérea com a marca | — |

Se a pessoa não tem permissão para a tela do módulo, o mergulho mostra a página do departamento, que só traz o que ela pode ver.

## Dados reais, sempre
- As legendas mostram os números do painel da própria sala (`/api/sede/estado`) e o agente principal com o **estado gravado no banco**: trabalhando, disponível, aguardando aprovação, falha ou pausado. Nada é inventado: agente parado aparece parado, falha aparece como falha, racks ficam apagados com o worker parado.
- Ao atravessar uma tela, a câmera mostra a página verdadeira do sistema (num quadro da mesma origem, sem o menu), presa nos cantos do painel ou do monitor e depois expandida para a tela inteira. A página rola devagar e "Abrir esta tela" leva a ela de verdade.
- O cartão final traz o número real de agentes com ferramentas e de agentes trabalhando agora.

## Dois modos
- **Filme**: pausar/continuar (espaço), capítulo anterior/próximo (← →), marcadores de capítulo na barra, reiniciar, som (M), Explorar livremente e Sair. Os controles somem com o mouse parado e voltam ao mexer.
- **Exploração livre**: a câmera volta para a pessoa no ponto onde o filme estava, focada na sala do capítulo. Voltam o menu de salas, a ficha da sala com "Entrar em…", o modo caminhar e todas as funções da sede. **Voltar ao filme** voa de volta ao quadro do filme e continua de onde parou.

## Como funciona (código)
| Arquivo | Papel |
|---|---|
| `src/lib/experience/tour.ts` | Roteiro: cenas, pontos de câmera, alvos, campo de visão, pausas, sinais de som e mergulhos. Montado a partir das mesas reais. |
| `src/lib/experience/director.ts` | Câmera: curvas Catmull-Rom centrípetas, andar por distância (velocidade sem saltos), pausas com chegada lenta, quadro determinístico para qualquer instante. |
| `src/app/(app)/sede/scene/cinema-post.ts` | Pós-processamento: profundidade de campo, bloom, vinheta e grão. Reduz a qualidade sozinho se o quadro passar de 40 ms. |
| `src/app/(app)/sede/scene/index.ts` | `api.cinema`: liga o diretor ao laço da cena, inclina a câmera nas curvas, abre as portas automáticas, projeta os cantos das telas. |
| `src/app/(app)/sede/experience/audio.ts` | Trilha original gerada no navegador (Web Audio): camadas que crescem com a intensidade de cada cena, efeitos de porta, corredor, subida, revelação, logo e mergulho. Nenhum arquivo de música de terceiros. |
| `src/app/(app)/sede/experience/Experience.tsx` | Interface: faixas de cinema, legendas, mergulho (homografia CSS `matrix3d`), controles, cartão final e exploração livre. |

O roteiro tem testes (`tests/unit/experiencia.test.ts`): ordem das cenas, duração entre 3 e 6 min, câmera nunca atravessando paredes abaixo da altura delas (e a 30 cm delas, no mínimo), variação de velocidade suave, mergulho em todos os departamentos com rotas que existem e o mesmo quadro em buscas repetidas.

## Segurança
Para mostrar as telas reais, o sistema passou a permitir ser exibido em quadro **só pela própria origem** (`X-Frame-Options: SAMEORIGIN` e `frame-ancestors 'self'`). Sites de fora continuam sem poder exibir o sistema. O quadro respeita a sessão e as permissões de quem está assistindo.

## Desempenho
- Qualidade alta (com profundidade de campo e bloom) em computadores com placa de vídeo; o sistema desce para média e leve sozinho se ficar lento.
- O sistema principal não muda quando a experiência não está aberta: o pós-processamento só é criado ao começar o filme e é descartado ao sair.

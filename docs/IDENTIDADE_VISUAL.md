# Identidade visual — Luz Lunar (0.17.0)

A plataforma parte da **logo oficial da Bluemotion**: uma lua azul iluminada pela direita, com o lado escuro sumindo na noite, ao lado do wordmark branco "bluemotion" com "marketing" e ®. Toda a direção de arte vem daí. A luz chega sempre do alto à direita, como no símbolo. As superfícies são de vidro escuro com profundidade. O azul Bluemotion fica para a ação e a prata lunar para o texto.

## Logo
| Arquivo | Uso |
|---|---|
| `public/marca/bluemotion-logo.png` | **Arquivo oficial, sem alteração** (837×196, fundo transparente). Fica no menu lateral, no topo do celular, no login, na redefinição de senha, no carregamento e na abertura da sede, no filme Bluemotion Experience, na página pública de anúncios, no player das telas de LED, no 404 e na tela de erro geral. |
| `public/marca/bluemotion-simbolo.png` | O símbolo (a lua), **recortado do arquivo oficial** sem redesenho. Usado onde o lockup não cabe: menu lateral recolhido e ícones do navegador (`src/app/icon.png`, `src/app/apple-icon.png`). |
| `src/server/brand/logo.ts` | A mesma logo embutida para o servidor (cabeçalho do PDF da proposta). Se o PNG mudar, regere com `node scripts/marca-embutir.mjs`. |

Regras:
- **O wordmark é branco**: a logo só vai sobre fundo escuro. Não existe versão para fundo claro no arquivo recebido. Por isso, em superfícies claras (PDF da proposta, letreiros da sede 3D), ela fica sobre uma faixa ou placa escura da marca. Não recolorimos nem criamos variação.
- Nunca redesenhar, distorcer, mudar proporção ou aplicar efeitos que alterem a logo. Sombra externa suave é permitida para separar do fundo.
- Componentes: `<BrandLogo width>` (lockup) e `<BrandSymbol size>` (símbolo), em `src/components/ui.tsx`, servem o arquivo original sem reprocessar (`unoptimized`).
- Na sede 3D, a logo é desenhada a partir do mesmo arquivo (`withLogo`, `drawLogo` e `logoPlateTexture` em `scene/common.ts`). Ela aparece nos painéis das salas, na tela da recepção, no letreiro da marquise, no totem da praça e no abrigo de ônibus.

**Pendência do dono:** se houver versão vetorial (SVG ou PDF) ou versão para fundo claro, envie. A logo fica mais nítida em telas grandes, e o PDF poderia usar a versão clara.

## Cores (tokens em `src/app/globals.css`)
| Token | Valor | Papel |
|---|---|---|
| `brand` | `#1E1EAF` | Azul da logo (medido no arquivo oficial). |
| `motion` | `#2E2EE0` | Azul de ação: botões principais, barras, seleção. Texto branco por cima (contraste 8,7:1). |
| `motion-dark` | `#8C8EFF` | Azul claro para links e destaques sobre o escuro (6,9:1). |
| `canvas` / `panel` / `raised` / `sunken` | `#04050E` / `#0A0C21` / `#111433` / `#06071A` | Noite azulada em camadas. |
| `ink` / `ink-2` / `ink-3` | `#EEF0FA` / `#AFB4D3` / `#8A90B6` | Prata lunar. Todos acima de 6:1 sobre os painéis. |
| `rec` / `pending` / `done` | `#FF6B78` / `#F5B54A` / `#3DD68C` | Estados. |
| `d-*` | | Cor de cada departamento, a mesma da sala na sede 3D. Usada com parcimônia: marcador, linha e brilho. |

## Materiais e luz
- **Céu** (`components/brand/Sky.tsx`, `.bm-sky`): é uma camada fixa atrás de tudo, com uma lua fotorrealista no alto à direita (arte da marca, gerada por código: `public/marca/lua-*.webp`), um feixe de luz diagonal, estrelas finas, grão de filme e vinheta. Fica estática, então não pesa na rolagem.
- **Vidro** (`.glass`, `.glass-strong`): fundo escuro translúcido com desfoque, uma luz no topo que pega a borda (mais forte à direita) e um reflexo que segue o ponteiro (`PointerLight`, só com mouse e um ouvinte para a página toda).
- **Botões** (`.btn-*`): o principal tem gradiente azul, luz no topo, brilho que atravessa ao apontar e um leve afundar no clique. O secundário é de vidro.
- **Campos** (`.field`): vidro afundado. No foco, a borda fica azul e surge um brilho. O seletor tem seta própria.
- **Títulos** (`.title-lunar`): prata com a luz vindo de cima. **Rótulos** (`.eyebrow-lit`): traço na cor do departamento.
- **Medidores** (`<Meter>`): crescem ao aparecer, com brilho na ponta.

## Movimento
- **Troca de tela**: React `ViewTransition`. A tela anterior some em 140 ms e a nova sobe e entra em foco em 420 ms. O menu e o topo ficam parados.
- **Entradas**: `.bm-enter` e `.bm-stagger` (cascata). Os modais abrem com escala e o fundo desfoca.
- **Carregamento**: `loading.tsx` mostra o esqueleto da tela e a órbita da marca (`<Orbit>`). Não há tela branca.
- **Erros**: `error.tsx` ("Esta tela saiu de órbita", com tentar de novo e voltar), `not-found.tsx` (404 com a lua) e `global-error.tsx`.
- Com `prefers-reduced-motion`, todas as animações e transições são desligadas.

## Responsividade
- Itens de grade não alargam a coluna pelo conteúdo (`.grid > * { min-width: 0 }`), então nenhuma tela ganha rolagem lateral no celular. O que for largo, como tabelas e o funil, rola dentro do próprio bloco.
- No celular, o topo mostra a logo e o menu abre como gaveta. Os vidros usam desfoque menor.

## Auditoria
`scripts/auditoria-visual.mjs` abre todas as telas em computador (1440×900), tablet (834×1194) e celular (390×844) com um usuário de teste. Ele registra erros de console, falhas de rede, tempo de carregamento e rolagem lateral, e grava uma captura de cada tela. Uso:
```bash
BASE=http://localhost:3300 OUT=/tmp/auditoria PW_CHROME_PATH=/usr/bin/google-chrome node scripts/auditoria-visual.mjs
```

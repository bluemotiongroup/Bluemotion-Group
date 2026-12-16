# Bluemotion Studio — design system da sede digital

A linguagem visual do sistema inteiro. Referência: estúdio à noite e sala de controle de evento. A sede 3D, as páginas dos departamentos e todos os módulos usam os mesmos tokens e componentes, então o sistema parece um produto só.

## Princípios
1. **A agência é a interface.** Toda tela pertence a uma sala da sede (`src/lib/agency.ts`), mostra onde você está ("Sede › Departamento › Módulo") e quem trabalha ali.
2. **Fundo profundo, conteúdo em vidro.** Superfícies escuras com painéis translúcidos (`.glass`, `.glass-strong`) e linhas finas de luz. Nada de páginas brancas.
3. **Cor com critério.** Azul da marca para ação. Cada departamento tem uma cor, usada com parcimônia: marcador, linha de luz no topo de cards (`.dept-line`), aba ativa e ícone. Verde, âmbar e vermelho só para estado (feito, atenção, falha).
4. **Nada decorativo finge trabalho.** Animações de "ao vivo" (`.bm-live`) só aparecem quando há um fato real por trás (agente trabalhando, worker rodando).
5. **Menos na tela.** Títulos grandes, rótulos curtos (eyebrow), espaço generoso e uma ação principal por área.

## Tokens (`src/app/globals.css`)
| Grupo | Tokens |
|---|---|
| Superfícies | `canvas` #060A17 (fundo), `panel` #0C1329, `raised` #121B36, `sunken` #080D1E (campos), `line` / `line-strong` (linhas de 12% e 24%) |
| Texto | `ink` #EEF2FF, `ink-2` #AAB6D8, `ink-3` #8090B8 |
| Marca e estados | `motion` #3D66F5 (ação), `motion-dark` #5C80FF (hover), `done` #43D893, `pending` #F6B94F, `rec` #FF6B70, cada um com `-soft` translúcido |
| Palco | `studio` #15235A (cartões de destaque da marca) |
| Departamentos | `d-diretoria` #5B7CFF, `d-comercial` #14B8A6, `d-atendimento` #10B981, `d-marketing` #EC4899, `d-criacao` #A855F7, `d-estudio` #8B5CF6, `d-eventos` #F97316, `d-financeiro` #0EA5E9, `d-operacoes` #94A3B8, `d-tecnologia` #06B6D4 |
| Forma | `--radius-panel` 16px, `--radius-control` 10px, `--shadow-glass` |
| Variável | `--dept`: cor do departamento da tela atual (definida pelo shell; usada pelas abas e `.dept-line`) |

## Tipografia
- **Sora** (display): títulos, números grandes e eyebrows. Tracking negativo nos títulos (−0,015 a −0,03em).
- **Manrope** (texto): corpo, formulários e tabelas. Números em `tabular-nums` (`.tabular`).
- Escala: título de página 28–32px; título de sala 40–48px; seção 16–20px; corpo 14–15px; rótulos 11–12.5px; eyebrow 11px em caixa alta com 0,16em.

## Componentes (`src/components/ui.tsx`, `forms.tsx`)
- **Button / ButtonLink**: `primary` (azul com brilho), `secondary` (vidro com borda), `ghost`, `danger`.
- **Input / Select / Textarea / Field**: campo afundado (`sunken`), foco com anel azul.
- **Panel**: painel de vidro com cabeçalho opcional.
- **PageHeader**: eyebrow opcional, título grande, subtítulo e ações.
- **Kpi**: indicador grande (com link opcional) para salas e painéis executivos.
- **Badge**: tons `neutral`, `motion`, `done`, `pending`, `rec`, `studio`.
- **Notice**: aviso com barra lateral na cor do tom.
- **Table** (+ `th`, `td`): cabeçalho em caixa alta, linhas com realce ao passar o mouse.
- **Tabs**: abas por link com sublinhado na cor do departamento.
- **EmptyState**, **KeyValues**, **Stat**, **Skeleton** (carregamento com brilho que corre, no lugar de spinners).
- Diálogos (`ReasonButton`, "Ir para…"): `glass-strong` com fundo desfocado.

## Navegação (shell, `src/components/shell/`)
- **Trilho de departamentos** (`DeptRail`): as salas da agência, com a cor de cada uma, agentes trabalhando (verde) e precisando de atenção (âmbar). O departamento atual se abre com os módulos. Pode ser recolhido.
- **Barra superior**: "Sede › Departamento › Módulo", **Ir para…** (Ctrl/⌘ + K, qualquer sala ou módulo), **Jarvis** (Ctrl/⌘ + J), notificações e pessoa.
- **Faixa da sala** (`RoomStrip`): no topo de cada módulo, a sala, os agentes dela ao vivo e "Ver a sala em 3D".
- **Página da sala** (`/departamentos/[chave]`): imagem da sala renderizada da sede, números do painel da sala, estações de trabalho (módulos), equipe de IA, atividade e "a construir".
- **Sede** (`/`): a página inicial; portas, painéis, computadores e pisos são clicáveis e levam às telas.

## Movimento
- Entrada de conteúdo: `.bm-enter` (sobe 6px e aparece em 350ms).
- Ao vivo: `.bm-live` (pulsa), só com fato real.
- Transição da sede para uma sala: véu desfocado com "Entrando · <sala>".
- Tudo respeita `prefers-reduced-motion`.

## Imagens das salas
`public/sede/salas/<sala>.jpg` e `public/sede/sede-aerea.jpg` são renderizadas da própria sede 3D, sem agentes, placas ou números (não congelam um estado). Para gerar de novo, com o sistema rodando e logado: `window.__bmOffice.capture("<sala>" | "aerea", largura, altura)` devolve o JPEG.

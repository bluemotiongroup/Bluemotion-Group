# Sede na Faria Lima — reconstrução arquitetônica (0.16.0)

A sede 3D deixou de ser uma maquete de salas sem teto e passou a ser a **agência instalada no pavilhão de um empreendimento corporativo na Av. Brigadeiro Faria Lima**, com o entorno urbano em 3D, materiais físicos, luz do sol na hora real de São Paulo e interiores redesenhados. Nenhuma função foi removida: as 13 salas, os 23 agentes com estado real, os painéis com dados reais, as portas que levam às telas, o modo caminhar e a Bluemotion Experience continuam funcionando sobre o novo prédio.

## O que mudou

### Análise do que existia (0.15.0)
- Salas sem forro: de dentro se via o céu preto por cima das paredes de vidro de 3,2 m.
- Texturas simples, sem relevo; iluminação fixa ("hora azul"); nenhum entorno além de uma praça e um gramado.
- Móveis feitos de caixas, plantas de esferas facetadas, pessoas em cápsulas.
- O filme subia por cima das paredes, o que só funcionava porque não havia teto.

### Contexto urbano (`scene/city.ts`, `scene/traffic.ts`, `lib/faria-lima.ts`)
- **Avenida de seis pistas** (três por sentido, mão à direita) com faixas tracejadas e de borda, **canteiro central arborizado com ciclovia vermelha** e **calçadas largas** com meio-fio.
- **Rua transversal com semáforo** (ciclo real: avenida verde, amarelo, vermelho total, transversal), faixas de pedestres e linhas de retenção.
- **Ponto de ônibus**, postes de iluminação a cada 26 m com **poças de luz no chão à noite**, árvores de copa larga nas calçadas, no canteiro e na praça.
- **Torre do empreendimento** atrás do pavilhão (148 m, portaria de vidro, fuste com brises, coroamento) e **dezenas de torres de vidro e concreto** em volta, com quatro estilos de fachada (pele de vidro, brises verticais claros, grelha de concreto, vidro escuro com faixas), **janelas acesas à noite** e um anel de silhuetas no horizonte, na névoa.
- **Praça arborizada** do outro lado da avenida (mantém a vista da sede aberta para a cidade).
- **Trânsito**: carros, SUVs e ônibus com silhueta extrudada, rodas com aro, frisos, faróis e lanternas que acendem à noite; cada veículo mantém distância do da frente (modelo de seguimento) e para no vermelho. **Pedestres** andam pelas calçadas nos dois sentidos.
- Inspirado na região, sem reproduzir nenhum edifício real.

### O prédio (`scene/architecture.ts`)
- **Pavilhão de vidro do piso ao forro** com montantes a cada 1,5 m, travessa, **brises verticais de alumínio** por fora e platibanda; vedação cega no fundo do estúdio e do palco (eles não têm janela).
- **Pé-direito de 4,2 m** com forro em todas as salas: **ripado de madeira** (recepção, diretoria, reuniões, café), **branco acústico com rasgos de luz** (escritórios) e **preto aberto com trilhos e spots** (estúdio, palco, tecnologia). Corredores com downlights.
- **Pilares de concreto** embutidos nas divisórias; divisórias de vidro até o forro com caixilho preto e faixa de privacidade; **parede ripada** dos dois lados do telão da recepção.
- **Marquise** com forro de madeira, filete de luz, pilares finos e o letreiro da marca na platibanda (acende à noite); portas automáticas.
- Visto do alto, o forro some e a sede aparece em corte, como uma maquete; da altura dos olhos, o forro está lá.

### Interiores (`scene/furniture.ts`)
- **Recepção executiva** com balcão de mármore e frente ripada com faixa de luz, **sala de espera** com sofás, poltronas de couro, mesas de mármore, tapetes, luminárias de arco, plantas e quadros.
- **Sala de reuniões executiva** com mesa de nogueira para 10, cadeiras executivas, pendentes e **vista para a avenida** pela fachada.
- **Diretoria** com mesa executiva do Jarvis, estar com sofá de couro e poltronas, mesa redonda, estante, aparador e tapete.
- **Estúdio** com ciclorama, câmeras (uma com teleprompter), softboxes, painéis de LED, mesa de podcast e a nova **ilha de edição** (bancada com dois monitores por posto e caixas de som, painéis acústicos).
- **Eventos**: palco com treliça, moving heads e line arrays emoldurando o telão, **plateia** e cases.
- **Central de IA (Tecnologia)**: sala de servidores envidraçada, piso elevado, telas e faixa de luz no forro.
- **Café e convivência**: balcão com máquina de espresso, moedor, geladeira e prateleiras, bancos, mesa coletiva com pendentes, estar com sofás.
- Escritórios com **cabines telefônicas** (Comercial), quadros e murais, arquivos, impressora, estantes com livros.
- Cadeiras ergonômicas com base de cinco pés, mesas de pés finos com divisória acústica, objetos de uso (cadernos, canecas, plantas) que variam de mesa para mesa.

### Materiais e luz (`scene/textures.ts`, `scene/sky.ts`, `scene/cinema-post.ts`)
- **Texturas PBR** (cor, relevo e rugosidade) desenhadas pelo próprio código: concreto polido em placas, assoalho de carvalho e de nogueira, lâmina de madeira dos móveis, carpete em placas, mármore, granito, asfalto, calçada, ripado, feltro, gesso, metal escovado, grama, resina. São geradas uma vez por `scripts/sede-texturas.mjs` e servidas como arquivos (`public/sede/tex/`, 4,7 MB, guardados em cache por uma semana): o navegador só baixa e decodifica, sem travar a página.
- UV em metros: cada superfície tem a escala real (réguas de 20 cm, placas de carpete de 50 cm, placas de concreto de 1,2 m).
- **Céu físico** (espalhamento atmosférico) com o **sol na posição real de São Paulo** (`lib/solar.ts`, testado); à noite, cúpula escura com o brilho alaranjado da cidade e estrelas.
- **Mapa de ambiente** gerado do próprio céu (reflexos e luz difusa coerentes com a hora) e **reflexo do entorno no vidro da fachada** (câmera cúbica na praça, atualizada a cada 4 s, no nível alto).
- **Sombras suaves** do sol (mapa de 4096 px no nível alto), **oclusão de ambiente (GTAO)**, brilho nas luzes e telas (bloom), antisserrilhado (SMAA), luzes internas quentes e neutras.
- **Adaptação do olho**: dentro do prédio a exposição sobe, como a vista se acostuma à luz interna.
- **Hora do dia**: seletor na barra da sede (Agora, Manhã, Meio-dia, Tarde, Fim de tarde, Pôr do sol, Noite). "Agora" acompanha o relógio de São Paulo.

### Pessoas
- Proporções reais (1,74 m), tronco afunilado com ombros, cabeça menor, braços com cotovelo e pernas com joelho, roupas em tons sóbrios com um toque da cor do departamento, cabelos variados.
- Movimentos: digitando de verdade (antebraços no teclado) quando trabalhando, respiração, troca de apoio e olhar em volta quando de pé, curvado quando há falha, caminhada com balanço dos braços. O estado continua sendo o gravado no banco.

### Navegação e filme
- **Caminhar** começa na praça, diante da entrada: dá para entrar pela porta principal, percorrer os corredores e as salas, sair de novo e andar pela praça e pela calçada da Faria Lima.
- **Bluemotion Experience** refeita para o novo prédio: abre com um voo de drone sobre a avenida, entra pela porta principal, cruza a sede só por corredores e portas (testado: nunca atravessa parede nem o forro) e termina saindo pela porta principal e subindo sobre a Faria Lima. O filme é sempre na luz de fim de tarde e volta à hora escolhida ao sair.

## Qualidade automática
| Nível | Quando | O que entra |
|---|---|---|
| Alta | computador com placa de vídeo | tudo: GTAO, bloom, SMAA, sombras 4096, reflexo do entorno, 14 luzes internas, trânsito denso |
| Média | celular ou tela de toque | bloom, SMAA, sombras 2048, 6 luzes internas, trânsito médio |
| Leve | sem placa de vídeo (renderização por software) | cena direta, só cor nas texturas, sombras 1024, trânsito leve |

Se a média de quadros passar de ~42 ms, a fotografia desce sozinha um nível. `localStorage["bm-sede-qualidade"]` força um nível (para testes).

## Limitações (o que não foi simulado)
- **Iluminação global de verdade** (luz rebatendo nas paredes, como num render de arquitetura de horas) não roda em tempo real no navegador com WebGL. Ela é aproximada com luz do céu, mapa de ambiente, oclusão de ambiente e luzes internas.
- **Transparência física do vidro** (refração) não é usada: o vidro é translúcido com reflexo, o que mantém o desempenho.
- **Pessoas** continuam estilizadas (sem rosto, sem roupas de tecido simulado); o movimento é procedural, não captura de movimento.
- O trânsito e os pedestres são ambientação: não representam dados do sistema.
- Os testes automáticos rodam sem placa de vídeo, no nível leve; o nível alto foi conferido em capturas.

## Arquivos
| Arquivo | Papel |
|---|---|
| `src/lib/faria-lima.ts` | Planta do entorno: avenida, canteiro, calçadas, transversal, torre, praça e lotes das torres |
| `src/lib/solar.ts` | Posição do sol em São Paulo, luz do dia e horas locais (testes em `tests/unit/solar.test.ts`) |
| `src/lib/hq-layout.ts` | Planta da sede (agora com `CEILING_H` 4,2 m e `ROOF_H` 5,4 m) |
| `src/app/(app)/sede/scene/textures.ts` | Geradores das texturas e carregamento dos arquivos |
| `src/app/(app)/sede/scene/common.ts` | Materiais físicos e UV em metros |
| `src/app/(app)/sede/scene/architecture.ts` | Pavilhão, forros, fachada, marquise e interiores |
| `src/app/(app)/sede/scene/furniture.ts` | Mobiliário |
| `src/app/(app)/sede/scene/city.ts` / `traffic.ts` | Entorno urbano / trânsito e pedestres |
| `src/app/(app)/sede/scene/sky.ts` | Céu, sol, noite, luzes internas e horas predefinidas |
| `src/app/(app)/sede/scene/cinema-post.ts` | Pós-processamento (GTAO, bloom, SMAA; no filme, DOF, vinheta e grão) |
| `scripts/sede-texturas.mjs` | Regera as texturas em `public/sede/tex/` |

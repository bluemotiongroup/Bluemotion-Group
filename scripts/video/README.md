# Vídeo de apresentação da Bluemotion

Grava, quadro a quadro, o voo da Bluemotion Experience pela sede 3D, com letreiros e trilha original, e monta um MP4 1080p30. Nada é filmado de tela: cada quadro é desenhado pela própria cena, num relógio virtual, então o resultado não depende da velocidade da máquina.

## Como funciona
- `edl.mjs`: o roteiro de edição. Cada trecho do voo (tempo do roteiro `T0 → T1`) dura um número inteiro de compassos da trilha (92 BPM), para que os cortes caiam no tempo forte.
- `lib.mjs`: abre o sistema, entra, começa o filme e congela o relógio da página (`performance.now` e `requestAnimationFrame`). Esconde a interface do filme e liga a tela da marca nos painéis (`__bmOffice.brandPanels()`).
- `overlay.js`: letreiros desenhados pela página a cada quadro (abertura, cartão de cada departamento, números da agência, final), sem animação CSS.
- `render.mjs`: `stills <quadros>` gera imagens para revisar; `segs <trechos>` grava cada trecho num MP4 próprio, com meia transição de cada lado.
- `audio.mjs`: toca a trilha da Experience (`src/app/(app)/sede/experience/audio.ts`) fora de tempo real (OfflineAudioContext), com o arranjo do vídeo, a intensidade por departamento e efeitos nos cortes.
- `montar.mjs`: junta os trechos com transições de 1/3 s, aplica a correção de cor e põe a trilha.

## Rodar
```bash
# 1. Banco limpo só com a configuração real (departamentos, agentes, serviços); nome precisa terminar em _e2e
E2E_DATABASE_URL=postgres://postgres:devpass@localhost:5432/bluemotion_video_e2e npx tsx scripts/e2e-db.ts
npm run build
DATABASE_URL=postgres://postgres:devpass@localhost:5432/bluemotion_video_e2e APP_ENV=development APP_URL=http://localhost:3300 npx next start -p 3300 &

# 2. Quadros (dois processos dividem os trechos; cerca de 1,2 s por quadro em cada um, sem placa de vídeo)
export PW_CHROME_PATH=/usr/bin/google-chrome OUT=/tmp/video
Q=media node scripts/video/render.mjs segs 0,2,5,8,10 &
Q=media node scripts/video/render.mjs segs 1,3,4,6,7,9,11

# 3. Trilha e montagem
npx esbuild "src/app/(app)/sede/experience/audio.ts" --bundle --format=iife --global-name=BM --outfile=$OUT/score.js
node scripts/video/audio.mjs
ffmpeg -y -ss 0.1 -i $OUT/trilha-raw.wav -t 143.4667 -af "volume='if(lt(t,16.5),0.62,if(lt(t,19.8),0.62+(t-16.5)/3.3*0.38,1))':eval=frame,loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=141.6:d=1.85" -ar 48000 $OUT/trilha.wav
node scripts/video/montar.mjs
```

## Dados
A versão gravada em 16/12/2026 usa um banco limpo: não há dados de cliente, e os agentes aparecem disponíveis, porque nada está sendo executado ali. Os painéis mostram a tela da marca em vez de números. Para gravar com a operação real, aponte `BASE` para um servidor com os dados de produção e tire o `brandPanels()`.

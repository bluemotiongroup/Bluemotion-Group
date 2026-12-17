# Vídeo vertical da sede (Reels, TikTok, Shorts)

Vídeo de cerca de 58 s em 1080x1920, 30 fps, que apresenta a sede digital da Bluemotion na Faria Lima e o que a agência entrega. Cada quadro é desenhado pela própria cena 3D num relógio virtual, então o resultado não depende da velocidade da máquina.

## Peças
- `plano.mjs`: o roteiro. São 12 planos com duração inteira em compassos da trilha (104 BPM), para os cortes caírem no tempo forte. Cada plano tem a hora do dia e o caminho da câmera (posição, alvo e lente).
- `lib.mjs`: entra no sistema, põe o canvas da sede em tela cheia, congela o relógio da página e conduz a câmera por `__bmOffice.shot()`. A imagem sai direto do canvas, sem a interface.
- `quadros.mjs`: imagens soltas de cada plano (início, meio e fim), para revisar o enquadramento.
- `render.mjs`: grava cada plano num MP4 próprio, sem letreiros.
- `letreiros.mjs` e `letreiros.js`: camada de textos separada (fundo transparente). Mudar um texto não exige gravar a sede de novo.
- `trilha.mjs`: trilha original da Bluemotion Experience a 104 BPM, com o arranjo do vídeo e efeitos nos cortes.
- `montar.mjs`: junta os planos, monta o cartão final, aplica a correção de cor e põe os letreiros e a trilha.

## Rodar
```bash
# Banco limpo com a configuração real; os agentes ativos aparecem trabalhando
E2E_DATABASE_URL=postgres://postgres:devpass@localhost:5432/bluemotion_video_e2e npx tsx scripts/e2e-db.ts
psql postgres://postgres:devpass@localhost:5432/bluemotion_video_e2e -c "update agents set state='working' where capability <> 'planned'"
npm run build
DATABASE_URL=postgres://postgres:devpass@localhost:5432/bluemotion_video_e2e APP_ENV=development APP_URL=http://localhost:3300 npx next start -p 3300 &

export PW_CHROME_PATH=/usr/bin/google-chrome OUT=/tmp/social
# Planos 3D, em dois processos (900x1600, ampliados para 1080x1920 na montagem; cerca de 2 s por quadro sem placa de vídeo)
RW=900 RH=1600 node scripts/video-social/render.mjs avenida,entrada,diretoria,estudio,tecnologia,noite &
RW=900 RH=1600 node scripts/video-social/render.mjs fachada,maquete,marketing,eventos,subida
# Letreiros, trilha e montagem
node scripts/video-social/letreiros.mjs mov
npx esbuild "src/app/(app)/sede/experience/audio.ts" --bundle --format=iife --global-name=BM --outfile=$OUT/score.js
node scripts/video-social/trilha.mjs
ffmpeg -y -ss 0.1 -i $OUT/trilha-raw.wav -t 57.7 -af "loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=56.2:d=1.5" -ar 48000 $OUT/trilha.wav
node scripts/video-social/montar.mjs
```

## Dados
O vídeo é gravado num banco limpo, sem dados de cliente. Os painéis das salas mostram a tela da marca. A sede da Faria Lima é a sede digital do BluemotionOS: o prédio não existe, e os textos dizem isso.

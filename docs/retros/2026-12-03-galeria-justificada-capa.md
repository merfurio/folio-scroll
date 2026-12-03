# 2026-12-03 — Galeria justificada + capa ecrã inteiro

## Feito
- Galeria do projeto: lê proporção real de cada vídeo/foto (metadata/naturalWidth) → `--r`; layout justificado: junta media lado a lado até encher a largura com altura ≤ 90% do ecrã; última fila enche se ≤ 30% acima do limite, senão centrada. Mobile: 1 por linha. Recalcula no resize (`js/project.js` `mediaRatio`, `layoutGallery`; `css/style.css` `.proj-gallery`, `.g`)
- Removidas formas fixas wide/half/half
- Capa: começa 72% 16:9 (mobile 4:5) e cresce com o scroll até ecrã inteiro de ponta a ponta, como o hero da home (`project.html` `.proj-hero__slot`; `css/style.css`; `js/project.js` tween `--p`)
- Deploy: commits `9a25f7c`, `257de7f`, `1da80d1`; hosting publicado, `/.git/config` 404 verificado

## Decisões e porquê
- Proporção lida no browser (sonda `preload=metadata`), não guardada no content.json → zero trabalho no dashboard; custo: pequeno salto de layout até a metadata chegar (fallback 16:9)
- Larguras em `calc(%)` por item, sem mover nós no DOM → vídeos não param ao recalcular
- Capa com espaço reservado de 100svh e media absoluta (`cqw` + `--p`) → crescer não desloca triggers do ScrollTrigger abaixo
- Capa ficou com proporção fixa (pedido do utilizador): só a galeria segue o formato do ficheiro

## Problemas / armadilhas
- Limite 90vh fazia 3 verticais encolher e centrar em ecrãs baixos (1440×760) → margem desalinhada com logo/◐; resolvido com tolerância 30% na última fila
- `firebase use` neste dir aponta para `conjugate-3da26`; deploy só com `--project crisfolio-site --account miguelmdesignio@gmail.com`, corrido pelo utilizador (classificador bloqueia)
- Conteúdo live vem do Firestore, não do content.json → testes de casos usaram rascunho `folio-draft` + `?preview=1` (limpo no fim)
- Browser em cache servia `project.html` antigo → usar `?v=` ao testar
- `preview_start` lê `/Users/miguel/Documents/CLAUDE/.claude/launch.json` (adicionada entrada `folio-scroll`)

## Próximo passo
1. Dashboard: adicionar media sem fechar/voltar ao início; arrastar para ordenar a galeria; reorganizar o editor de cada projeto
2. Testar galeria e capa em telemóvel/tablet reais

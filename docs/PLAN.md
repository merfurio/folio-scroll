# folio-scroll

Site de Cristiana Fernandes (crisvisualmedia.pt), videógrafa e fotógrafa com scroll interativo (referência: accordion.net.au/about-us).
Stack: HTML/CSS/JS puro + GSAP/ScrollTrigger + Lenis + SplitType (CDN). Sem build.

## Estado
- [x] Loader, hero (media expande, título em blend), trabalho (scroll horizontal), ethos (pin + contador + índice + reveal por palavra), marquee, serviços, contacto
- [x] Vídeo com autoplay no scroll (lazy load, play ao entrar, pausa ao sair, muted+loop+playsinline). Clips de teste em media/
- [ ] Trocar clips de teste por vídeos reais (H.264 mp4, ≤1080p, ~3–8 MB cada, sem áudio) + fotos
- [ ] Textos, nome, contactos reais
- [x] Páginas de projeto (project.html?p=N, dados em content.json) + transição de cortina entre páginas (sem Barba)
- [x] Galeria do projeto justificada: proporção real de cada vídeo/foto (9:16, 16:9…), junta lado a lado até encher a largura, altura máx. 90% do ecrã; mobile 1 por linha. Última fila enche a largura se ficar até 30% acima do limite (`js/project.js` layoutGallery)
- [x] Capa do projeto: começa 72% 16:9 (mobile 4:5) e cresce com o scroll até ecrã inteiro, de ponta a ponta (como o hero da home); espaço de 1 ecrã reservado (`.proj-hero__slot`, var `--p`)
- [ ] Email e redes reais (hoje ola@exemplo.pt)
- [x] Mobile afinado (375px): nav compacta, hero, cartões verticais, ethos, contacto, páginas de projeto. Falta testar em telemóvel real + tablet (incl. galeria justificada e capa ecrã inteiro)
- [x] Deploy provisório no GitHub Pages: https://merfurio.github.io/folio-scroll/ (repo público). Backup; produção é o Firebase Hosting

## Correr
python3 -m http.server 5188  →  http://localhost:5188

## Conteúdo editável + dashboard
- [x] Todo o conteúdo em `content.json` (site, tema/cores, hero, projetos, sobre, serviços, contacto); o site renderiza a partir dele (`js/content.js`)
- [x] Dashboard `admin.html` (modo local: rascunho + exportar content.json; pré-visualização ao vivo desktop/telemóvel)
- [x] Projeto Firebase `crisfolio-site` (conta miguelmdesignio, Spark), app web criada, config em `firebase-config.js`, Hosting no ar: https://crisfolio-site.web.app
- [x] Firebase: login Google, Firestore, regras deployadas, docs `admins/<email>` (Miguel + Cristiana). Login e publicar testados
- [x] Cloudinary unsigned (`window.CLOUDINARY`), upload testado; botão "Carregar" — **desligado 2026-12-04** (quota 171%)
- [x] Media em `media/site/` (66 ficheiros comprimidos, 290 MB) servida pelo Hosting; dashboard "Da pasta" (ADR 0003). Ficheiro novo: comprimir → `media/site/` → commit → deploy
- [ ] Vigiar tráfego do Hosting (Spark ~360 MB/dia); apagar media antiga na Cloudinary
- [x] Modo escuro (site + dashboard), botão ◐
- [x] Dashboard instalável (PWA, scope `/admin`)
- [x] Domínio https://crisvisualmedia.pt (admin: https://crisvisualmedia.pt/admin), `www` redireciona; domínios autorizados no Auth
- [ ] Dashboard: adicionar media sem fechar tudo/voltar ao início; arrastar para ordenar galeria; editor de projeto mais intuitivo
- [ ] Testar PWA em telemóvel/tablet reais (login Google na app instalada; iOS pode precisar de redirect)
- [ ] Substituir ícone: C caligráfico dourado sobre verde-petróleo #232e30 (trocar se houver logo final)

## Deploy (Firebase Hosting)
```
firebase deploy --only hosting --project crisfolio-site --account miguelmdesignio@gmail.com
```
Atenção: `firebase.json` ignora `.git`, `docs`, `*.rules`. Se mudares a lista, confirma que `/.git/config` dá 404 depois do deploy.

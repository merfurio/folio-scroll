# 0003 — Media servida pelo Firebase Hosting (substitui uploads Cloudinary)

Data: 2026-12-04 · Estado: aceite · Substitui parcialmente 0002

## Contexto
Conta Cloudinary `o5tclchv` (grátis) chegou a 171% dos créditos em 30 dias: originais de 55–90 MB, versões leves geradas (transformações HD) e testes. Acesso garantido só até 18 dez. Quota é janela móvel de 30 dias → não desce a tempo. Firebase Storage exige Blaze (cartão) — recusado; R2 exige cartão.

## Decisão
- Ficheiros comprimidos localmente (H.264, sem som, ≤3 Mbps, faststart; fotos JPG ≤2400 px) em `media/site/`, versionados no repo e publicados com `firebase deploy`.
- `content.json`/Firestore apontam para `media/site/…`.
- Upload Cloudinary desligado (`window.CLOUDINARY = null`). Dashboard escolhe ficheiros da pasta ("Da pasta"), lista em `media/site/index.json` gerada no `predeploy`.

## Consequências
- 0 € e sem cartão. Hosting Spark: 10 GB guardados, ~360 MB/dia de tráfego (~20–35 visitas/dia com vários vídeos). Se passar, o site pode ficar em baixo até ao dia seguinte.
- A Cristiana já não carrega ficheiros: envia ao Miguel → comprimir → `media/site/` → commit → deploy.
- `vidUrl` (Cloudinary) mantém-se inofensivo para links antigos; fallback para original.
- Cloudinary pode ser apagada/abandonada depois de confirmar que nada a usa.

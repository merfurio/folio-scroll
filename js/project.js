/* página de projeto: lê ?p=N, preenche e anima */
window.contentReady.then((C) => {
const PROJECTS = C.projects;
const idx = Math.min(PROJECTS.length, Math.max(1, parseInt(new URLSearchParams(location.search).get('p'), 10) || 1)) - 1;
const P = PROJECTS[idx];
const NEXT = PROJECTS[(idx + 1) % PROJECTS.length];

renderChrome(C, P.title);
document.getElementById('footMail').textContent = C.site.email;
document.getElementById('footName').textContent = `© ${new Date().getFullYear()} ${C.site.name}`;
document.querySelector('.proj-hero__type').textContent = `${pad2(idx + 1)} / ${pad2(PROJECTS.length)} — ${P.type}`;
document.querySelector('.proj-hero__title span').textContent = P.title.toUpperCase();
document.getElementById('mClient').textContent = P.client;
document.getElementById('mYear').textContent = P.year;
document.getElementById('mServices').textContent = P.services;
document.getElementById('projText').textContent = P.text;
const nx = document.getElementById('projNext');
nx.href = `project.html?p=${((idx + 1) % PROJECTS.length) + 1}`;
nx.querySelector('.proj-next__t').textContent = NEXT.title.toUpperCase();
fitText();

const cover = document.getElementById('projCover');
cover.dataset.label = 'CAPA';
cover.innerHTML = `<div class="proj-hero__media-inner">${mediaHTML(P.cover, { eager: true, alt: P.title })}</div>`;

const gal = document.getElementById('projGallery');
gal.innerHTML = P.gallery
  .map((s, i) => `<figure class="g" data-label="${pad2(i + 1)}" data-src="${esc(s)}" style="--h:${(idx * 60 + i * 90) % 360}"><div class="g__in">${mediaHTML(s, { alt: P.title })}</div></figure>`)
  .join('');
initVideos();
markImages();

/* proporção real do ficheiro (9:16, 16:9…) → bloco ajusta-se sem cortar */
function mediaRatio(src) {
  return new Promise((res) => {
    if (!src) return res(0);
    const m = isImgSrc(src) ? new Image() : document.createElement('video');
    const ok = () => res(isImgSrc(src) ? m.naturalWidth / m.naturalHeight : m.videoWidth / m.videoHeight);
    m.onerror = () => {
      if (!isImgSrc(src) && m.src !== src) { m.src = src; return; } /* versão leve falhou → original */
      res(0);
    };
    if (isImgSrc(src)) m.onload = ok;
    else { m.preload = 'metadata'; m.muted = true; m.onloadedmetadata = ok; }
    m.src = isImgSrc(src) ? src : vidUrl(src);
  });
}
let refT;
const refresh = () => { clearTimeout(refT); refT = setTimeout(() => ScrollTrigger.refresh(), 120); };
const setRatio = (el, src) => mediaRatio(src).then((r) => {
  if (r > 0 && isFinite(r)) { el.style.setProperty('--r', r); refresh(); }
  return r;
});
/* galeria justificada: junta media lado a lado até a linha encher a largura
   sem passar de ~90% da altura do ecrã (ex.: 3 verticais numa linha, 1 horizontal sozinho) */
const figs = [...gal.children];
function layoutGallery() {
  const cs = getComputedStyle(gal);
  const W = gal.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const gap = parseFloat(cs.columnGap) || 0;
  const maxH = innerHeight * 0.9;
  const place = (row, fill) => {
    const sum = row.reduce((a, g) => a + g._r, 0), n = row.length;
    row.forEach((g) => {
      g.style.width = fill ? `calc((100% - ${(n - 1) * gap}px) * ${g._r / sum} - .5px)` : `${maxH * g._r}px`;
    });
  };
  let row = [];
  figs.forEach((g) => {
    row.push(g);
    const sum = row.reduce((a, x) => a + x._r, 0);
    if ((W - gap * (row.length - 1)) / sum <= maxH) { place(row, true); row = []; }
  });
  if (row.length) {
    /* sobra: enche a largura se ficar até 30% mais alta que o limite (ex.: 3 verticais num ecrã baixo);
       senão fica com a altura máx., centrada (ex.: 1 vertical sozinho) */
    const sum = row.reduce((a, x) => a + x._r, 0);
    place(row, (W - gap * (row.length - 1)) / sum <= maxH * 1.3);
  }
  refresh();
}
Promise.all(figs.map((g) => setRatio(g, g.dataset.src))).then((rs) => {
  figs.forEach((g, i) => { g._r = rs[i] > 0 ? rs[i] : 16 / 9; });
  layoutGallery();
  let lt;
  window.addEventListener('resize', () => { clearTimeout(lt); lt = setTimeout(layoutGallery, 150); });
});

/* entrada */
const tl = gsap.timeline({ delay: ARRIVED ? 0.5 : 0.1 });
tl.from('.proj-hero__type', { opacity: 0, y: 12, duration: 0.7 })
  .from('.proj-hero__title span', { yPercent: 110, duration: 1.2, ease: 'power4.out' }, '-=.4')
  .from('.proj-hero__media', { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'power4.out' }, '-=.8')
  .from('.nav', { opacity: 0, duration: 0.6 }, '-=.6')
  .add(() => lenis.start());

/* capa: parallax + escala ao scroll */
gsap.fromTo('.proj-hero__media-inner', { yPercent: -6, scale: 1.12 }, {
  yPercent: 6, scale: 1, ease: 'none',
  scrollTrigger: { trigger: '.proj-hero__media', start: 'top bottom', end: 'bottom top', scrub: true },
});
/* capa cresce até ocupar o ecrã inteiro, de ponta a ponta (como o hero da página inicial) */
gsap.fromTo('.proj-hero__media', { '--p': 0 }, {
  '--p': 1, ease: 'none',
  scrollTrigger: { trigger: '.proj-hero__slot', start: 0, end: 'top top', scrub: true },
});

/* meta */
gsap.from('.proj-meta dl', { y: 30, opacity: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.proj-meta', start: 'top 85%' } });

/* texto: palavras acendem com o scroll */
const words = new SplitType('#projText', { types: 'words', wordClass: 'word' }).words;
gsap.set(words, { opacity: 0.12 });
gsap.to(words, {
  opacity: 1, stagger: 0.1, ease: 'none',
  scrollTrigger: { trigger: '.proj-text', start: 'top 80%', end: 'bottom 45%', scrub: 0.5 },
});

/* galeria: revela com clip + parallax interior */
gsap.utils.toArray('.g').forEach((g) => {
  gsap.from(g, { clipPath: 'inset(12% 8% 12% 8%)', duration: 1.2, ease: 'power4.out', scrollTrigger: { trigger: g, start: 'top 85%' } });
  gsap.fromTo(g.querySelector('.g__in'), { yPercent: -8, scale: 1.15 }, {
    yPercent: 8, scale: 1.05, ease: 'none',
    scrollTrigger: { trigger: g, start: 'top bottom', end: 'bottom top', scrub: true },
  });
});

/* próximo projeto */
gsap.from('.proj-next__t', { yPercent: 40, opacity: 0, duration: 1, ease: 'power4.out', scrollTrigger: { trigger: '.proj-next', start: 'top 75%' } });

document.readyState === 'complete' ? ScrollTrigger.refresh() : window.addEventListener('load', () => ScrollTrigger.refresh());
});

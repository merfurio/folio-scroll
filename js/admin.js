/* Dashboard: edita content.json (textos, cores, vídeos, imagens, projetos).
   Modo local (sem Firebase): rascunho no browser + exportar content.json.
   Modo Firebase: login Google e publicar no Firestore. Upload de ficheiros: Cloudinary. */

const DRAFT_KEY = 'folio-draft';
const FB = window.FIREBASE_CONFIG;
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
  return n;
};
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => {
  const ks = p.split('.'); const last = ks.pop();
  ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v;
};
const isImg = (s) => /\.(jpe?g|png|webp|avif|gif|svg)(\?|$)/i.test(s || '');

let toastT;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), 2600);
}

/* ---------- esquema do editor ---------- */
const F = {
  text: (path, label, extra = {}) => ({ type: 'text', path, label, ...extra }),
  area: (path, label, extra = {}) => ({ type: 'area', path, label, ...extra }),
  color: (path, label, extra = {}) => ({ type: 'color', path, label, ...extra }),
  media: (path, label, extra = {}) => ({ type: 'media', path, label, ...extra }),
};
const SECTIONS = [
  { id: 'geral', label: 'Geral', fields: [
    F.text('site.name', 'Nome'),
    F.text('site.role', 'Profissão (título da página)'),
    F.area('site.description', 'Descrição (Google / partilhas)'),
    F.text('site.email', 'Email de contacto'),
    { type: 'list', path: 'site.socials', label: 'Redes sociais', itemLabel: (i) => i.label || 'Rede', add: { label: '', url: '' }, fields: [F.text('label', 'Nome'), F.text('url', 'Link (https://…)')] },
  ] },
  { id: 'cores', label: 'Cores', fields: [
    F.color('theme.bg', 'Fundo'),
    F.color('theme.fg', 'Texto e blocos escuros'),
    F.color('theme.accent', 'Cor de destaque', { hint: 'Faixa do marquee, barra de progresso e hover do contacto.' }),
  ] },
  { id: 'hero', label: 'Início', fields: [
    F.text('hero.line1', 'Título — linha 1'),
    F.text('hero.line2', 'Título — linha 2'),
    F.area('hero.sub', 'Frase por baixo do título'),
    F.media('hero.media', 'Showreel (vídeo ou foto)'),
  ] },
  { id: 'projetos', label: 'Projetos', fields: [
    F.text('work.title', 'Título da secção'),
    { type: 'list', path: 'projects', label: 'Projetos', itemLabel: (i) => i.title || 'Projeto', collapsed: true,
      onOpen: (i) => showInPreview(String(i + 1)),
      add: { title: 'Novo projeto', type: '', client: '', year: String(new Date().getFullYear()), services: '', cover: '', text: '', gallery: [] },
      fields: [
        { type: 'group', label: 'Informação', cols: 2, fields: [
          F.text('title', 'Título'), F.text('type', 'Tipo (ex: Filme institucional)'),
          F.text('client', 'Cliente'), F.text('year', 'Ano'), F.text('services', 'Serviços'),
        ] },
        { type: 'group', label: 'Capa', fields: [F.media('cover', 'Vídeo ou foto do topo da página')] },
        { type: 'group', label: 'Descrição', fields: [F.area('text', 'Texto que acende com o scroll')] },
        { type: 'group', label: 'Galeria', fields: [{ type: 'medialist', path: 'gallery', label: 'Arrasta para mudar a ordem. O site junta-os lado a lado conforme o formato.' }] },
      ] },
  ] },
  { id: 'sobre', label: 'Sobre', fields: [
    F.text('ethos.title', 'Título da secção'),
    { type: 'list', path: 'ethos.items', label: 'Textos (passam um a um com o scroll)', itemLabel: (i) => i.label || 'Texto', add: { label: '', text: '' },
      fields: [F.text('label', 'Nome no índice'), F.area('text', 'Texto')] },
  ] },
  { id: 'servicos', label: 'Serviços', fields: [
    F.text('services.title', 'Título da secção'),
    F.text('marquee', 'Faixa em movimento', { hint: 'Texto que repete na faixa colorida.' }),
    { type: 'list', path: 'services.items', label: 'Serviços', itemLabel: (i) => i.title || 'Serviço', add: { title: '', desc: '' },
      fields: [F.text('title', 'Nome'), F.text('desc', 'Descrição curta')] },
  ] },
  { id: 'contacto', label: 'Contacto', fields: [
    F.text('contact.kicker', 'Pergunta'), F.text('contact.line1', 'Texto grande — linha 1'), F.text('contact.line2', 'Texto grande — linha 2'),
  ] },
];

/* ---------- estado ---------- */
let content = null;
let published = null;
let section = SECTIONS[0].id;
let fb = null; // { user, publish, google, logout, isAdmin }
let dirty = false;

async function loadPublished() {
  if (FB) {
    try {
      const r = await fetch(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents/site/content`, { cache: 'no-cache' });
      if (r.ok) return JSON.parse((await r.json()).fields.json.stringValue);
    } catch (e) { /* cai para content.json */ }
  }
  return (await fetch('content.json', { cache: 'no-cache' })).json();
}

/* ---------- ficheiros publicados com o site (media/site/index.json, gerado no deploy) ---------- */
let MEDIA_LIST = [];
fetch('media/site/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((l) => { MEDIA_LIST = l; }).catch(() => {});
const NO_UPLOAD = 'Sem upload direto: envia o ficheiro ao Miguel; depois de publicado escolhe-o em "Da pasta".';
/* escolher um ficheiro da pasta: janela simples com pesquisa e miniaturas */
function pickFromFolder(onPick, multiple = false) {
  if (!MEDIA_LIST.length) return toast('Lista de ficheiros ainda não disponível', true);
  const chosen = new Set();
  const q = el('input', { type: 'search', placeholder: 'Procurar…', class: 'pick__q' });
  const grid = el('div', { class: 'pick__grid' });
  const ok = el('button', { class: 'btn btn--primary', type: 'button', hidden: !multiple }, 'Adicionar');
  const close = () => dlg.remove();
  const paint = () => {
    const t = q.value.toLowerCase();
    grid.replaceChildren(...MEDIA_LIST.filter((n) => n.toLowerCase().includes(t)).map((n) => {
      const src = 'media/site/' + n;
      const b = el('button', { class: 'pick__it' + (chosen.has(src) ? ' on' : ''), type: 'button', title: n, onclick: () => {
        if (!multiple) { onPick([src]); close(); return; }
        chosen.has(src) ? chosen.delete(src) : chosen.add(src); b.classList.toggle('on'); ok.textContent = `Adicionar (${chosen.size})`;
      } },
        isImg(n) ? el('img', { src, loading: 'lazy' }) : el('video', { src: src + '#t=0.5', muted: true, preload: 'metadata' }),
        el('span', {}, n));
      return b;
    }));
  };
  ok.addEventListener('click', () => { if (chosen.size) onPick([...chosen]); close(); });
  const dlg = el('div', { class: 'pick', onclick: (e) => { if (e.target === dlg) close(); } },
    el('div', { class: 'pick__box' },
      el('div', { class: 'pick__bar' }, el('b', {}, 'Escolher da pasta'), q, ok, el('button', { class: 'btn', type: 'button', onclick: close }, 'Fechar')),
      grid));
  q.addEventListener('input', paint);
  document.body.append(dlg); paint(); q.focus();
}

/* ---------- controlos ---------- */
const OPEN = new WeakSet();      /* itens abertos: sobrevivem a re-render e a mudanças de ordem */
const UPLOADS = new WeakMap();   /* galeria → estado do upload múltiplo */

/* arrastar para ordenar (rato e toque). Filhos [data-sort] de box; pega em [data-handle] */
function sortable(box, onDone) {
  box.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-handle]');
    const it = h?.closest('[data-sort]');
    if (!it || it.parentElement !== box || e.button) return;
    e.preventDefault();
    const items = () => [...box.children].filter((c) => c.hasAttribute('data-sort'));
    const from = items().indexOf(it);
    const ed = $('#editor');
    let moved = false, scrollT = null, lastY = e.clientY;
    const autoScroll = () => {
      const r = ed.getBoundingClientRect();
      const d = lastY < r.top + 60 ? -12 : lastY > r.bottom - 60 ? 12 : 0;
      if (d) ed.scrollTop += d;
      scrollT = requestAnimationFrame(autoScroll);
    };
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
      if (!moved) { moved = true; it.classList.add('dragging'); document.body.classList.add('is-sorting'); autoScroll(); }
      lastY = ev.clientY;
      let best = null, bd = Infinity;
      items().forEach((c) => {
        if (c === it) return;
        const r = c.getBoundingClientRect();
        const d = Math.hypot(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2));
        if (d < bd) { bd = d; best = c; }
      });
      if (!best) return;
      const r = best.getBoundingClientRect();
      const row = r.width < box.clientWidth * 0.8; /* grelha: compara na horizontal; lista: na vertical */
      const after = row ? ev.clientX > r.left + r.width / 2 : ev.clientY > r.top + r.height / 2;
      box.insertBefore(it, after ? best.nextSibling : best);
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      cancelAnimationFrame(scrollT);
      it.classList.remove('dragging'); document.body.classList.remove('is-sorting');
      const to = items().indexOf(it);
      if (moved && to !== from) onDone(from, to);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}
const moveItem = (arr, from, to) => arr.splice(to, 0, arr.splice(from, 1)[0]);

function onChange() {
  dirty = true;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(content)); } catch (e) { toast('Rascunho demasiado grande para guardar', true); }
  updateState();
  schedulePreview();
}

function fieldEl(spec, obj, rerender) {
  const base = spec.path;
  const get = () => getPath(obj, base);
  const set = (v) => { setPath(obj, base, v); onChange(); };
  const hint = spec.hint ? el('small', {}, spec.hint) : null;

  if (spec.type === 'text') {
    return el('label', { class: 'f' }, el('span', {}, spec.label), el('input', { type: 'text', value: get() ?? '', oninput: (e) => set(e.target.value) }), hint);
  }
  if (spec.type === 'area') {
    const ta = el('textarea', { oninput: (e) => set(e.target.value) }); ta.value = get() ?? '';
    return el('label', { class: 'f' }, el('span', {}, spec.label), ta, hint);
  }
  if (spec.type === 'color') {
    const val = get() || '#000000';
    const pick = el('input', { type: 'color', value: val });
    const txt = el('input', { type: 'text', value: val });
    pick.addEventListener('input', () => { txt.value = pick.value; set(pick.value); });
    txt.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(txt.value)) { pick.value = txt.value; set(txt.value); } });
    return el('div', { class: 'f' }, el('span', {}, spec.label), el('div', { class: 'color' }, pick, txt), hint);
  }
  if (spec.type === 'media') return mediaEl(spec.label, get(), set, hint);
  if (spec.type === 'group') {
    const grid = el('div', { class: 'grp__grid' + (spec.cols ? ' cols' : '') }, ...spec.fields.map((f) => fieldEl(f, obj, rerender)));
    return el('section', { class: 'grp' }, el('h3', {}, spec.label), grid);
  }
  if (spec.type === 'medialist') return galleryEl(spec, get() || (setPath(obj, base, []), get()), rerender);
  if (spec.type === 'list') {
    const arr = get() || (setPath(obj, base, []), get());
    const wrap = el('div', { class: 'f' }, el('span', {}, spec.label));
    const box = el('div', { class: 'sortbox' });
    arr.forEach((it, i) => {
      const open = spec.collapsed ? OPEN.has(it) : true;
      const item = el('div', { class: 'item' + (open ? '' : ' closed'), 'data-sort': '' });
      const title = el('b', {}, spec.itemLabel(it));
      const head = el('div', { class: 'item__head', onclick: (e) => {
        if (e.target.closest('.icon,[data-handle]')) return;
        const nowOpen = item.classList.toggle('closed') === false;
        nowOpen ? OPEN.add(it) : OPEN.delete(it);
        if (nowOpen && spec.onOpen) spec.onOpen(i);
      } },
        el('span', { class: 'grip', 'data-handle': '', title: 'Arrastar para mudar a ordem' }, '⠿'),
        el('span', { class: 'n' }, String(i + 1).padStart(2, '0')), title,
        el('span', { class: 'chev' }, '▾'),
        el('button', { class: 'icon danger', title: 'Remover', onclick: () => { if (confirm('Remover este item?')) { arr.splice(i, 1); onChange(); rerender(); } } }, '×'));
      const body = el('div', { class: 'item__body' });
      spec.fields.forEach((f) => {
        const sub = fieldEl(f, it, rerender);
        sub.addEventListener('input', () => { title.textContent = spec.itemLabel(it); });
        body.append(sub);
      });
      item.append(head, body);
      box.append(item);
    });
    sortable(box, (from, to) => { moveItem(arr, from, to); onChange(); rerender(); });
    wrap.append(box, el('button', { class: 'add', onclick: () => {
      const n = structuredClone(spec.add); arr.push(n); OPEN.add(n); onChange(); rerender();
      if (spec.onOpen) spec.onOpen(arr.length - 1);
    } }, '+ Adicionar'));
    return wrap;
  }
  return el('div');
}

/* galeria: grelha de miniaturas, arrastar para ordenar, vários ficheiros de uma vez */
function galleryEl(spec, arr, rerender) {
  const wrap = el('div', { class: 'f' }, el('small', { class: 'gal__hint' }, spec.label));
  const grid = el('div', { class: 'gal' });
  const pickOne = (onFile) => {
    if (!CLD) { pickFromFolder(([src]) => onFile(null, src)); return; }
    if (!canUpload()) { toast('Entra primeiro para carregar ficheiros', true); return; }
    const f = el('input', { type: 'file', accept: 'video/mp4,video/webm,image/*' });
    f.addEventListener('change', () => f.files[0] && onFile(f.files[0]));
    f.click();
  };
  arr.forEach((src, i) => {
    const thumb = el('div', { class: 'gal__thumb', 'data-handle': '', title: 'Arrastar para mudar a ordem' });
    if (src) thumb.append(isImg(src) ? el('img', { src, draggable: 'false' }) : el('video', { src: src + '#t=0.5', muted: true, playsinline: true, preload: 'metadata' }));
    else thumb.append(el('span', { class: 'gal__empty' }, 'vazio'));
    const prog = el('div', { class: 'media__prog', hidden: true }, el('i'));
    const tile = el('div', { class: 'gal__tile', 'data-sort': '' },
      thumb,
      el('span', { class: 'gal__n' }, String(i + 1).padStart(2, '0')),
      el('div', { class: 'gal__act' },
        el('button', { class: 'icon', type: 'button', title: 'Trocar ficheiro', onclick: () => pickOne(async (file, picked) => {
          if (picked) { arr[i] = picked; onChange(); rerender(); return; }
          prog.hidden = false;
          try { arr[i] = await upload(file, (p) => (prog.firstChild.style.width = p + '%')); onChange(); rerender(); toast('Ficheiro trocado'); }
          catch (e) { prog.hidden = true; toast('Falha ao carregar: ' + (e.code || e.message), true); }
        }) }, '⇄'),
        el('button', { class: 'icon', type: 'button', title: 'Editar link', onclick: () => {
          const v = prompt('Link do vídeo ou foto', src || '');
          if (v != null) { arr[i] = v.trim(); onChange(); rerender(); }
        } }, '🔗'),
        el('button', { class: 'icon danger', type: 'button', title: 'Remover', onclick: () => { if (confirm('Remover da galeria?')) { arr.splice(i, 1); onChange(); rerender(); } } }, '×')),
      prog);
    grid.append(tile);
  });
  /* tile de adicionar: escolhe vários ficheiros, carrega um a um pela ordem */
  const st = UPLOADS.get(arr);
  const addTxt = el('span', {}, st ? `A carregar ${st.i}/${st.n} · ${st.p}%` : (CLD ? '+ Adicionar\nvídeos ou fotos' : '+ Adicionar\nda pasta'));
  const add = el('button', { class: 'gal__add', type: 'button', disabled: !!st, onclick: () => {
    if (!CLD) return pickFromFolder((srcs) => { arr.push(...srcs); onChange(); rerender(); }, true);
    if (!canUpload()) return toast('Entra primeiro para carregar ficheiros', true);
    const f = el('input', { type: 'file', accept: 'video/mp4,video/webm,image/*', multiple: true });
    f.addEventListener('change', async () => {
      const files = [...f.files]; if (!files.length) return;
      const s = { i: 0, n: files.length, p: 0 }; UPLOADS.set(arr, s);
      let fails = 0;
      for (const file of files) {
        s.i++; s.p = 0; rerender();
        try {
          const url = await upload(file, (p) => { s.p = p; const t = document.querySelector('.gal__add span'); if (t) t.textContent = `A carregar ${s.i}/${s.n} · ${p}%`; });
          arr.push(url); onChange();
        } catch (e) { fails++; console.error(e); }
      }
      UPLOADS.delete(arr); rerender();
      toast(fails ? `${files.length - fails} carregados, ${fails} falharam` : `${files.length} ficheiro(s) adicionados`, !!fails);
    });
    f.click();
  } }, addTxt);
  grid.append(add);
  sortable(grid, (from, to) => { moveItem(arr, from, to); onChange(); rerender(); });
  const link = el('button', { class: 'btn btn--sm gal__link', type: 'button', onclick: () => {
    const v = prompt('Link do vídeo ou foto (https://… ou media/ficheiro.mp4)');
    if (v && v.trim()) { arr.push(v.trim()); onChange(); rerender(); }
  } }, 'Adicionar por link');
  wrap.append(grid, link);
  if (!CLD) wrap.append(el('small', {}, NO_UPLOAD));
  return wrap;
}

function mediaEl(label, value, set, hint) {
  const thumb = el('div', { class: 'media__thumb' });
  const paintThumb = (src) => {
    thumb.replaceChildren();
    if (!src) return;
    thumb.append(isImg(src) ? el('img', { src }) : el('video', { src, muted: true, playsinline: true, preload: 'metadata' }));
  };
  paintThumb(value);
  const input = el('input', { type: 'text', value: value ?? '', placeholder: 'media/ficheiro.mp4 ou https://…',
    oninput: (e) => { set(e.target.value); paintThumb(e.target.value); } });
  const prog = el('div', { class: 'media__prog', hidden: true }, el('i'));
  const file = el('input', { type: 'file', accept: 'video/mp4,video/webm,image/*', hidden: true });
  const btn = el('button', { class: 'btn btn--sm', type: 'button', onclick: () => {
    if (!CLD) return toast(NO_UPLOAD, true);
    if (!canUpload()) return toast('Entra primeiro para carregar ficheiros', true);
    file.click();
  } }, 'Carregar');
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    try {
      prog.hidden = false;
      const url = await upload(f, (p) => (prog.firstChild.style.width = p + '%'));
      input.value = url; set(url); paintThumb(url); toast('Ficheiro carregado');
    } catch (e) { console.error(e); toast('Falha ao carregar: ' + (e.code || e.message), true); }
    prog.hidden = true; prog.firstChild.style.width = '0'; file.value = '';
  });
  const fromDir = el('button', { class: 'btn btn--sm', type: 'button', onclick: () => pickFromFolder(([src]) => { input.value = src; set(src); paintThumb(src); }) }, 'Da pasta');
  if (!CLD) btn.hidden = true;
  return el('div', { class: 'f' }, el('span', {}, label),
    el('div', { class: 'media' }, thumb, el('div', { class: 'media__body' }, el('div', { class: 'media__row' }, input, fromDir, btn, file), prog)), hint);
}

/* ---------- render ---------- */
function renderSide() {
  const side = $('#side'); side.replaceChildren();
  SECTIONS.forEach((s) => side.append(el('button', { class: s.id === section ? 'on' : '', onclick: () => { section = s.id; renderSide(); renderEditor(); } }, s.label)));
}
function renderEditor() {
  const ed = $('#editor'); const top = ed.scrollTop;
  const s = SECTIONS.find((x) => x.id === section);
  ed.replaceChildren(el('h2', {}, s.label), ...s.fields.map((f) => fieldEl(f, content, renderEditor)));
  ed.scrollTop = top;
}
function updateState() {
  $('#state').textContent = dirty ? 'Alterações por publicar' : 'Tudo publicado';
}

/* ---------- pré-visualização ---------- */
let pvT;
function pvUrl() {
  const v = $('#pvPage').value;
  return v === 'home' ? 'index.html?preview=1' : `project.html?p=${v}&preview=1`;
}
function fillPvPages() {
  const sel = $('#pvPage'); const cur = sel.value || 'home'; sel.replaceChildren(el('option', { value: 'home' }, 'Página inicial'));
  (content.projects || []).forEach((p, i) => sel.append(el('option', { value: String(i + 1) }, `Projeto ${i + 1} — ${p.title || ''}`)));
  sel.value = [...sel.options].some((o) => o.value === cur) ? cur : 'home';
}
function showInPreview(v) {
  fillPvPages();
  const sel = $('#pvPage');
  if (sel.value === v) return;
  sel.value = v; try { sessionStorage.removeItem('folio-prev-y'); } catch (e) { /* sem storage */ }
  reloadPreview();
}
function schedulePreview() { clearTimeout(pvT); pvT = setTimeout(reloadPreview, 700); }
function reloadPreview() {
  const f = $('#pv');
  try { sessionStorage.setItem('folio-prev-y', String(f.contentWindow.scrollY || 0)); } catch (e) { /* ainda sem página */ }
  fillPvPages();
  const url = pvUrl();
  if (f.getAttribute('src') === url) f.contentWindow.location.reload(); else f.src = url;
}

/* ---------- upload (Cloudinary, sem Storage do Firebase) ---------- */
const CLD = window.CLOUDINARY;
const canUpload = () => !!CLD && (!FB || !!fb?.user);
/* pede já à Cloudinary as versões leves que o site usa (js/content.js vidUrl), para o 1.º visitante não esperar */
function warmVideo(url) {
  [1080, 1920].forEach((w) => {
    const u = url.replace(/\/video\/upload\/(v\d+\/)/, `/video/upload/q_auto,vc_h264,ac_none,w_${w},c_limit/$1`);
    fetch(u, { mode: 'no-cors' }).catch(() => {});
  });
}
function upload(file, onProg) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', CLD.uploadPreset);
    fd.append('folder', 'site');
    const x = new XMLHttpRequest();
    x.open('POST', `https://api.cloudinary.com/v1_1/${CLD.cloudName}/auto/upload`);
    x.upload.onprogress = (e) => e.lengthComputable && onProg(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      let r = {}; try { r = JSON.parse(x.responseText); } catch (e) { /* resposta inválida */ }
      if (x.status !== 200 || !r.secure_url) return reject(new Error(r.error?.message || 'HTTP ' + x.status));
      // fotos: otimiza e limita a largura; vídeos ficam como enviados
      if (r.resource_type === 'video') warmVideo(r.secure_url);
      resolve(r.resource_type === 'image' ? r.secure_url.replace('/upload/', '/upload/q_auto,f_auto,w_2400,c_limit/') : r.secure_url);
    };
    x.onerror = () => reject(new Error('sem ligação'));
    x.send(fd);
  });
}

/* ---------- Firebase ---------- */
async function initFirebase() {
  const [{ initializeApp }, A, S] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(FB);
  const auth = A.getAuth(app), db = S.getFirestore(app);
  fb = {
    user: null,
    async publish(json) { await S.setDoc(S.doc(db, 'site', 'content'), { json: JSON.stringify(json), updatedAt: S.serverTimestamp() }); },
    google: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    logout: () => A.signOut(auth),
    // só quem tem o documento admins/<email> pode editar (as regras também o impõem)
    async isAdmin(u) {
      if (!u?.email || !u.emailVerified) return false;
      try { return (await S.getDoc(S.doc(db, 'admins', u.email))).exists(); } catch (e) { return false; }
    },
  };
  return new Promise((resolve) => {
    A.onAuthStateChanged(auth, async (u) => {
      const ok = u ? await fb.isAdmin(u) : false;
      fb.user = ok ? u : null;
      $('#login').hidden = ok;
      $('#btnLogout').hidden = !ok;
      $('#btnGoogle').hidden = !!u && !ok;
      $('#btnLoginOut').hidden = !(u && !ok);
      $('#loginMsg').textContent = u && !ok
        ? `A conta ${u.email} não tem permissão para editar este site.`
        : 'Entra com a tua conta Google para editar o site.';
      setBadge();
      resolve();
    });
  });
}
function setBadge() {
  const b = $('#badge');
  if (!FB) { b.textContent = 'Modo local'; b.className = 'badge local'; $('#btnPublish').textContent = 'Descarregar content.json'; return; }
  b.textContent = fb?.user ? `Firebase · ${fb.user.email}` : 'Firebase · sem sessão';
  b.className = 'badge ' + (fb?.user ? 'ok' : '');
  $('#btnPublish').textContent = 'Publicar';
}

/* ---------- ações ---------- */
function download(name, text) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove();
}
async function publish() {
  if (!FB) { download('content.json', JSON.stringify(content, null, 2)); dirty = false; updateState(); return toast('content.json descarregado. Substitui o ficheiro na raiz do site.'); }
  if (!fb?.user) return toast('Entra primeiro', true);
  const b = $('#btnPublish'); b.disabled = true; b.textContent = 'A publicar…';
  try { await fb.publish(content); published = structuredClone(content); dirty = false; localStorage.removeItem(DRAFT_KEY); updateState(); toast('Publicado. O site já mostra as alterações.'); }
  catch (e) { console.error(e); toast('Falha ao publicar: ' + (e.code || e.message), true); }
  b.disabled = false; setBadge();
}

async function main() {
  published = await loadPublished();
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch (e) { /* ignora */ }
  content = draft || structuredClone(published);
  dirty = !!draft;

  $('#btnPublish').addEventListener('click', publish);
  $('#btnExport').addEventListener('click', () => download('content.json', JSON.stringify(content, null, 2)));
  $('#btnReset').addEventListener('click', () => {
    if (!confirm('Descartar todas as alterações por publicar?')) return;
    localStorage.removeItem(DRAFT_KEY); content = structuredClone(published); dirty = false;
    renderEditor(); updateState(); reloadPreview(); toast('Rascunho descartado');
  });
  $('#btnImport').addEventListener('click', () => $('#fileImport').click());
  $('#fileImport').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (!j.site || !j.projects) throw new Error('formato inválido'); content = j; onChange(); renderEditor(); toast('Importado'); }
    catch (err) { toast('Ficheiro inválido: ' + err.message, true); }
    e.target.value = '';
  });
  $('#btnLogout').addEventListener('click', () => fb.logout());
  $('#btnGoogle').addEventListener('click', async () => {
    $('#loginErr').textContent = '';
    try { await fb.google(); }
    catch (err) { if (err.code !== 'auth/popup-closed-by-user') $('#loginErr').textContent = 'Não foi possível entrar: ' + (err.code || err.message); }
  });
  $('#btnLoginOut').addEventListener('click', () => fb.logout());
  $('#pvPage').addEventListener('change', reloadPreview);
  $('#pvReload').addEventListener('click', reloadPreview);
  document.querySelectorAll('[data-dev]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-dev]').forEach((x) => x.classList.toggle('is-on', x === b));
    $('#previewPane').classList.toggle('mobile', b.dataset.dev === 'mobile');
  }));
  window.addEventListener('beforeunload', (e) => { if (dirty && FB) { e.preventDefault(); e.returnValue = ''; } });

  renderSide(); renderEditor(); updateState(); setBadge(); fillPvPages();
  $('#pv').src = pvUrl();
  if (FB) { $('#login').hidden = false; initFirebase().catch((e) => { console.error(e); toast('Não foi possível ligar ao Firebase', true); }); }
}
main();

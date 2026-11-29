// AIRS4MC shared behaviour: mobile nav, active link, countdown, logo/photo loader
document.addEventListener('DOMContentLoaded', () => {
  // ---- Light / dark theme switch (light is the default; the choice is remembered) ----
  const root = document.documentElement;
  const sw = document.getElementById('theme-switch');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const applyTheme = (t, save) => {
    if (t === 'dark') root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    if (sw) {
      const label = t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
      sw.setAttribute('aria-checked', t === 'dark' ? 'true' : 'false');
      sw.setAttribute('aria-label', label);
      sw.title = label;
    }
    if (metaTheme) metaTheme.setAttribute('content', t === 'dark' ? '#131D23' : '#FFFFFF');
    if (save) { try { localStorage.setItem('airs4mc-theme', t); } catch (e) {} }
  };
  applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light', false);
  if (sw) sw.addEventListener('click', () => {
    root.classList.add('theme-anim');
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
    setTimeout(() => root.classList.remove('theme-anim'), 400);
  });

  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    links.querySelectorAll('a').forEach(a =>
      a.addEventListener('click', () => links.classList.remove('open'))
    );
  }

  // highlight current page in nav
  const path = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(a => {
    if (a.getAttribute('href') === path) a.classList.add('active');
  });

  // countdown to 11 Jan 2027 (IST)
  const cd = document.getElementById('countdown');
  if (cd) {
    const start = new Date('2027-01-11T09:00:00+05:30').getTime();
    const end = new Date('2027-01-22T18:00:00+05:30').getTime();
    const render = () => {
      const now = Date.now();
      if (now >= end) { cd.textContent = 'The school has concluded'; return; }
      if (now >= start) { cd.textContent = 'The school is underway'; return; }
      const days = Math.ceil((start - now) / 86400000);
      cd.textContent = days + (days === 1 ? ' day to go' : ' days to go');
    };
    render();
    setInterval(render, 3600000);
  }

  // Logos (logo-*) and committee photos (photo-*): the page looks for a file
  // with the base name in the repository, trying common image extensions.
  // If none is found, a text name (logos) or initials (photos) is shown.
  const LOGO_EXT = ['png', 'jpg', 'jpeg', 'svg', 'webp'];
  const PHOTO_EXT = ['jpg', 'jpeg', 'png', 'webp'];
  document.querySelectorAll('img[data-base]').forEach(img => {
    const base = img.dataset.base;
    const exts = base.indexOf('photo-') === 0 ? PHOTO_EXT : LOGO_EXT;
    const holder = img.parentNode;
    let i = 0;
    const tryNext = () => {
      if (i >= exts.length) { holder.classList.add('no-img'); img.remove(); return; }
      const url = base + '.' + exts[i++];
      const probe = new Image();
      probe.onload = () => { img.src = url; holder.classList.add('has-img'); };
      probe.onerror = tryNext;
      probe.src = url;
    };
    tryNext();
  });

  // Hero background image (img-hero-terra-modis.*): used only if the file exists
  const hero = document.querySelector('.hero[data-bg]');
  if (hero) {
    const base = hero.dataset.bg, exts = ['jpg', 'jpeg', 'png', 'webp'];
    let k = 0;
    const next = () => {
      if (k >= exts.length) return;
      const url = base + '.' + exts[k++];
      const probe = new Image();
      probe.onload = () => { hero.style.backgroundImage = 'url("' + url + '")'; hero.classList.add('has-bg'); };
      probe.onerror = next;
      probe.src = url;
    };
    next();
  }

  if (document.getElementById('p-table')) initParticipants();
  if (document.getElementById('updates-list')) initUpdatesGallery();
  initKeyDates();
});

// ---------- Selected participants: table filled from selected-participants.csv ----------
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/)[0] || '';
  // Excel in French/German locales saves with ';' instead of ','
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows.map(r => r.map(x => x.trim()));
}

async function initParticipants() {
  const toolbar = document.getElementById('p-toolbar');
  const table = document.getElementById('p-table');
  const empty = document.getElementById('p-empty');
  const countEl = document.getElementById('p-count');
  const search = document.getElementById('p-search');
  const pdf = document.getElementById('p-pdf');
  let hasPdf = false, rows = [];

  try { const r = await fetch('selected-participants.pdf', { method: 'HEAD' }); hasPdf = r.ok; } catch (e) {}
  try {
    const r = await fetch('selected-participants.csv', { cache: 'no-store' });
    if (r.ok) {
      const buf = await r.arrayBuffer();
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
      catch (e) { text = new TextDecoder('windows-1252').decode(buf); }   // older Excel "CSV" files
      rows = parseCSV(text);
    }
  } catch (e) {}

  if (hasPdf) pdf.hidden = false;
  if (rows.length < 2) {
    if (hasPdf) { toolbar.hidden = false; countEl.textContent = 'The list of selected participants is available as a PDF.'; }
    else empty.hidden = false;
    return;
  }

  const head = rows[0], body = rows.slice(1);
  const thead = table.tHead, tbody = table.tBodies[0];
  const trh = document.createElement('tr');
  ['#'].concat(head).forEach(h => { const th = document.createElement('th'); th.textContent = h; trh.appendChild(th); });
  thead.appendChild(trh);

  const render = (q) => {
    tbody.textContent = '';
    const needle = (q || '').toLowerCase();
    let shown = 0;
    body.forEach(r => {
      if (needle && r.join(' ').toLowerCase().indexOf(needle) === -1) return;
      shown++;
      const tr = document.createElement('tr');
      const n = document.createElement('td'); n.textContent = shown; tr.appendChild(n);
      head.forEach((_, i) => { const td = document.createElement('td'); td.textContent = r[i] || ''; tr.appendChild(td); });
      tbody.appendChild(tr);
    });
    countEl.textContent = needle
      ? shown + ' of ' + body.length + ' selected participants'
      : body.length + ' selected participants';
  };
  render('');
  toolbar.hidden = false;
  table.hidden = false;
  search.addEventListener('input', () => render(search.value));
}

// ---------- Updates & Gallery: filled from updates.csv and gallery.csv ----------
async function fetchCSV(url) {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { text = new TextDecoder('windows-1252').decode(buf); }
    return parseCSV(text);
  } catch (e) { return null; }
}

function parseDateLoose(str) {
  str = (str || '').trim();
  let m;
  if ((m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return new Date(+m[1], +m[2] - 1, +m[3]);
  if ((m = str.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/))) return new Date(+m[3], +m[2] - 1, +m[1]);   // day first
  const d = new Date(str);
  return isNaN(d) ? null : d;
}

function colIndex(head, names, fallback) {
  const h = head.map(x => x.toLowerCase().trim());
  for (const n of names) { const i = h.indexOf(n); if (i >= 0) return i; }
  return fallback;
}

function safeLink(url) {
  url = (url || '').trim();
  if (!url) return '';
  if (/^(https?:|mailto:)/i.test(url)) return url;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '';          // any other scheme (e.g. javascript:) is ignored
  return url;                                                // relative link to a file in the repository
}

async function initUpdatesGallery() {
  // ---- updates ----
  const list = document.getElementById('updates-list');
  const uEmpty = document.getElementById('updates-empty');
  const urows = await fetchCSV('updates.csv');
  if (!urows || urows.length < 2) { uEmpty.hidden = false; }
  else {
    const head = urows[0];
    const iD = colIndex(head, ['date'], 0), iT = colIndex(head, ['title'], 1),
          iX = colIndex(head, ['text', 'description', 'details'], 2), iL = colIndex(head, ['link', 'url'], 3);
    let items = urows.slice(1).map(r => ({ raw: r[iD] || '', date: parseDateLoose(r[iD]), title: r[iT] || '', text: r[iX] || '', link: safeLink(r[iL]) }))
                      .filter(it => it.title || it.text);
    if (items.every(it => it.date)) items.sort((a, b) => b.date - a.date);       // newest first
    items.forEach(it => {
      const row = document.createElement('article'); row.className = 'u-row';
      const d = document.createElement('div'); d.className = 'u-date';
      d.textContent = it.date ? it.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : it.raw;
      const body = document.createElement('div');
      if (it.title) { const h = document.createElement('h3'); h.textContent = it.title; body.appendChild(h); }
      if (it.text) { const p = document.createElement('p'); p.textContent = it.text; body.appendChild(p); }
      if (it.link) { const a = document.createElement('a'); a.className = 'text-link'; a.href = it.link; a.textContent = 'Read more →'; if (/^https?:/i.test(it.link)) { a.target = '_blank'; a.rel = 'noopener'; } body.appendChild(a); }
      row.appendChild(d); row.appendChild(body); list.appendChild(row);
    });
    if (!items.length) uEmpty.hidden = false;
  }

  // ---- gallery ----
  const grid = document.getElementById('gallery-grid');
  const gEmpty = document.getElementById('gallery-empty');
  const grows = await fetchCSV('gallery.csv');
  const photos = [];
  if (grows && grows.length > 1) {
    const head = grows[0];
    const iF = colIndex(head, ['file', 'filename', 'photo', 'image'], 0), iC = colIndex(head, ['caption', 'description', 'title'], 1);
    grows.slice(1).forEach(r => {
      const file = (r[iF] || '').trim();
      if (!file || /[\\/]/.test(file)) return;
      photos.push({ file, caption: (r[iC] || '').trim() });
    });
  }
  if (!photos.length) { gEmpty.hidden = false; return; }

  const shown = [];
  photos.forEach(ph => {
    const fig = document.createElement('figure');
    const img = document.createElement('img');
    img.loading = 'lazy'; img.alt = ph.caption || 'Photo from the school'; img.src = encodeURI(ph.file);
    img.addEventListener('error', () => fig.remove());                       // wrong file name: skip it quietly
    fig.appendChild(img);
    if (ph.caption) { const c = document.createElement('figcaption'); c.textContent = ph.caption; fig.appendChild(c); }
    fig.tabIndex = 0; fig.setAttribute('role', 'button'); fig.setAttribute('aria-label', 'Open photo: ' + (ph.caption || ph.file));
    grid.appendChild(fig); shown.push({ ph, fig });
  });

  // ---- lightbox ----
  const lb = document.getElementById('lightbox'), lbImg = document.getElementById('lb-img'), lbCap = document.getElementById('lb-cap');
  let cur = 0, opener = null;
  const visible = () => shown.filter(x => x.fig.isConnected);
  const show = (i) => {
    const v = visible(); if (!v.length) return;
    cur = (i + v.length) % v.length;
    lbImg.src = encodeURI(v[cur].ph.file); lbImg.alt = v[cur].ph.caption || '';
    lbCap.textContent = v[cur].ph.caption || '';
  };
  const open = (fig) => { opener = fig; show(visible().findIndex(x => x.fig === fig)); lb.hidden = false; document.body.style.overflow = 'hidden'; document.getElementById('lb-close').focus(); };
  const close = () => { lb.hidden = true; document.body.style.overflow = ''; lbImg.removeAttribute('src'); if (opener) opener.focus(); };
  shown.forEach(x => {
    x.fig.addEventListener('click', () => open(x.fig));
    x.fig.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(x.fig); } });
  });
  document.getElementById('lb-close').addEventListener('click', close);
  document.getElementById('lb-prev').addEventListener('click', () => show(cur - 1));
  document.getElementById('lb-next').addEventListener('click', () => show(cur + 1));
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  document.addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'ArrowRight') show(cur + 1);
  });
}

// ---------- Important dates: marks each milestone as completed / next / in progress / to be announced ----------
function initKeyDates() {
  const rows = Array.prototype.slice.call(document.querySelectorAll('.d-row'));
  if (!rows.length) return;
  const now = Date.now();
  const at = (iso, endOfDay) => {
    const p = iso.split('-').map(Number);
    return endOfDay ? new Date(p[0], p[1] - 1, p[2], 23, 59, 59).getTime() : new Date(p[0], p[1] - 1, p[2], 0, 0, 0).getTime();
  };
  const chip = (row, text) => {
    const c = document.createElement('span'); c.className = 'd-chip'; c.textContent = text;
    row.querySelector('.d-date').appendChild(c);
  };
  let nextDone = false;
  rows.forEach(row => {
    const st = row.dataset.start;
    if (!st) { row.classList.add('tbd'); chip(row, 'To be announced'); return; }
    const start = at(st, false), end = at(row.dataset.end || st, true);
    if (now > end) { row.classList.add('past'); chip(row, 'Completed'); }
    else if (now >= start) { row.classList.add('live'); chip(row, 'In progress'); }
    else if (!nextDone) { row.classList.add('next'); chip(row, 'Next'); nextDone = true; }
  });
}

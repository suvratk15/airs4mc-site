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

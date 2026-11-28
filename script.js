// AIRS4MC shared behaviour: mobile nav, active link, countdown, logo/photo loader
document.addEventListener('DOMContentLoaded', () => {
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
});

// Spiro Home prototype: carousel pager, category chips, tab bar (Scrolled=false|true), toasts.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const screen = $('#screen');

  // ---- Fit: the design is 375 wide; scale it to the phone's width ----
  // Done in script (CSS zoom) because the viewport tag is ignored inside an iframe.
  const device = $('.device');
  const desktopPreview = matchMedia('(min-width: 600px) and (hover: hover)');
  function fit() {
    if (desktopPreview.matches) {
      device.style.zoom = ''; device.style.width = ''; device.style.height = '';
      return;
    }
    const z = window.innerWidth / 375;
    device.style.zoom = z;
    device.style.width = '375px';
    device.style.height = `${window.innerHeight / z}px`;
  }
  fit();
  window.addEventListener('resize', fit);
  desktopPreview.addEventListener('change', fit);

  // ---- Pressed state: .is-pressed while a finger is down; cleared when the press turns into a scroll ----
  const PRESSABLE = '.offer-card, .nearby-card, .view-all, .product, .chip, .avatar, .wallet-chip, .vehicle-line, .att-card, .strip-tile, .tab';
  let pressed = null;
  const release = () => { if (pressed) pressed.classList.remove('is-pressed'); pressed = null; };
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest(PRESSABLE);
    if (!el) return;
    release();
    pressed = el;
    el.classList.add('is-pressed');
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, release));
  document.addEventListener('scroll', release, { capture: true, passive: true });

  // ---- Toast ----
  const toast = $('#toast');
  let toastTimer;
  function say(msg) {
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 1800);
  }

  // ---- Snapping rails with a pager (Needs attention, offers): pager follows the card in front; dots scroll to a card ----
  function railPager(track, dots) {
    const items = [...track.children];
    const step = () => items[1].offsetLeft - items[0].offsetLeft;
    const activeIndex = () => {
      const max = track.scrollWidth - track.clientWidth;
      if (track.scrollLeft >= max - 2) return items.length - 1;
      return Math.round(track.scrollLeft / step());
    };
    const sync = () => {
      const i = activeIndex();
      dots.forEach((d, k) => { d.classList.toggle('is-active', k === i); d.setAttribute('aria-selected', k === i); });
    };
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    dots.forEach((d, k) => d.addEventListener('click', () => track.scrollTo({ left: k * step(), behavior: 'smooth' })));
    sync();
  }
  const track = $('#carousel');
  const cards = $$('.offer-card', track);
  railPager(track, $$('#pager .dot'));
  railPager($('#attention'), $$('#att-pager .dot'));
  $$('.att-card, .strip-tile').forEach(el => el.addEventListener('click', e => { e.preventDefault(); say(el.dataset.msg + ' (next round)'); }));

  const offerNames = { refer: 'Refer & Earn', postpaid: 'Spiro Postpaid', spares: 'Spares Store' };
  cards.forEach(c => c.addEventListener('click', e => { e.preventDefault(); say(`${offerNames[c.dataset.offer]} opens here (next round)`); }));

  // ---- Nearby category chips ----
  $$('#chips .chip').forEach(chip => chip.addEventListener('click', () => {
    $$('#chips .chip').forEach(c => c.classList.toggle('is-selected', c === chip));
  }));
  $('.nearby-card').addEventListener('click', e => { e.preventDefault(); say('Station detail comes next'); });
  $$('.view-all, .product').forEach(el => el.addEventListener('click', e => { e.preventDefault(); say('Not in this prototype yet'); }));

  // ---- Tab bar ----
  const bar = $('#tabbar');
  const tabs = $$('.tab', bar);
  const lozenge = $('.tab-lozenge', bar);
  tabs.forEach(t => {
    const ico = $('.ico', t);
    t.dataset.icon ||= ico.style.getPropertyValue('--icon').replace(/^url\(|\)$/g, '');
  });
  function setTab(t) {
    const i = tabs.indexOf(t);
    tabs.forEach(x => {
      const on = x === t;
      x.classList.toggle('is-active', on);
      const src = on ? (x.dataset.activeIcon || x.dataset.icon) : x.dataset.icon;
      $('.ico', x).style.setProperty('--icon', `url(${src})`);
    });
    lozenge.style.transform = `translateX(${i * 100}%)`;
  }
  // ---- Page transition (same as the CAPP build, both directions):
  // the current page shrinks a little and fades out, then the next one grows in from
  // slightly small and fades in. Top nav, bottom strip and tab bar stay put.
  const views = { home: screen };
  $$('.page').forEach(p => { views[p.dataset.page] = p; });
  let shownView = screen;
  const OUT = { duration: 140, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' };
  const IN = { duration: 380, delay: 100, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'backwards' };
  function showPage(name) {
    const next = views[name || 'home'];
    const prev = shownView;
    if (next === prev) return;
    shownView = next;
    Object.values(views).forEach(v => {
      v.getAnimations().forEach(a => a.cancel());
      if (v !== next && v !== prev) v.classList.remove('is-on'); // a quick second tap mid-transition
    });
    next.classList.add('is-on');
    next.setAttribute('aria-hidden', 'false');
    prev.setAttribute('aria-hidden', 'true');
    prev.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.95)' }], OUT)
      .finished.then(a => { if (shownView !== prev) { prev.classList.remove('is-on'); a.cancel(); } }).catch(() => {});
    next.animate([{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'scale(1)' }], IN);
  }
  // Any tab tap brings a scrolled (narrow) bar back to full size.
  // Active Home tap also scrolls Home to the top; another tab opens its page.
  let current = 'home';
  // After a tab tap the bar stays full size until the finger scrolls Home again.
  // Without this, leftover momentum (or the smooth scroll to top) re-collapses it.
  let holdOpen = false;
  tabs.forEach(t => t.addEventListener('click', () => {
    holdOpen = true;
    bar.classList.remove('is-scrolled');
    const name = t.dataset.tab;
    current = name;
    if (name === 'home' && t.classList.contains('is-active')) screen.scrollTo({ top: 0, behavior: 'smooth' });
    setTab(t);
    showPage(name === 'home' ? null : name);
    appbar.classList.toggle('is-scrolled', name === 'home' && screen.scrollTop > 4);
  }));

  // Scrolled=true while scrolling down past the hero; expands on scroll up or near the top.
  let lastY = 0;
  const appbar = $('#appbar');
  const letGo = () => { holdOpen = false; };
  screen.addEventListener('touchstart', letGo, { passive: true });
  screen.addEventListener('wheel', letGo, { passive: true });
  screen.addEventListener('scroll', () => {
    const y = screen.scrollTop;
    if (current !== 'home') { lastY = y; return; }
    appbar.classList.toggle('is-scrolled', y > 4);
    if (holdOpen) { lastY = y; return; }
    if (y < 80) bar.classList.remove('is-scrolled');
    else if (y > lastY + 4) bar.classList.add('is-scrolled');
    else if (y < lastY - 4) bar.classList.remove('is-scrolled');
    lastY = y;
  }, { passive: true });
})();

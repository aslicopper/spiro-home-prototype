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
  const PRESSABLE = '#top-more, .ostrip, .bdx-cta, .bdx-pay, .bdx-switch, .pay-opt, .pay-go, .pay-cc, .mbike, .mbike-all, #mybk-back, .offer-card, .nearby-card, .view-all, .product, .chip, .lead-logo, .wallet-chip, .att-card, .strip-tile, .station-card, .topic, .tickets-chip, .tab, .bike-hit, .hfoot, .fcat, .fhist, .ffilter, .fpick-opt, .fh-row, .fd-go, .fd-heart, .sv-cta, .ao-cta, .sheet-x, .fsearch-close, .fd-x, .fhistory-back, .mrow, .mbike-show, .more-avatar, .more-hi, .chat-back, .chat-end, .creply, .cbub-go, .ctk-btn, .ccentre, .fd-go, .fd-heart, .csheet-x, .cmap-back, .ctopic, .ccontinue, .chat-send, .cstar, .bd-back';
  let pressed = null;
  const release = () => { if (pressed) pressed.classList.remove('is-pressed'); pressed = null; };
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest(PRESSABLE);
    if (!el) return;
    release();
    pressed = el.matches('.bike-hit') ? $('#bike') : el; // the bike scales, not its hit area
    pressed.classList.add('is-pressed');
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

  // ---- Snapping rails with a pager (Needs attention, offers): pager follows the card in front; dots scroll to a card.
  // refresh() rebuilds the dots when the rail's cards change (debug menu).
  function railPager(track, pagerEl) {
    let items = [], dots = [];
    const step = () => (items.length > 1 ? items[1].offsetLeft - items[0].offsetLeft : 1);
    const activeIndex = () => {
      const max = track.scrollWidth - track.clientWidth;
      if (max > 0 && track.scrollLeft >= max - 2) return items.length - 1;
      return Math.round(track.scrollLeft / step());
    };
    const sync = () => {
      const i = activeIndex();
      dots.forEach((d, k) => { d.classList.toggle('is-active', k === i); d.setAttribute('aria-selected', k === i); });
    };
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    const refresh = () => {
      items = [...track.children];
      pagerEl.innerHTML = items.map((_, k) => `<button class="dot" aria-label="Item ${k + 1}"></button>`).join('');
      dots = [...pagerEl.children];
      dots.forEach((d, k) => d.addEventListener('click', () => track.scrollTo({ left: k * step(), behavior: 'smooth' })));
      pagerEl.hidden = items.length < 2;
      track.scrollLeft = 0;
      sync();
    };
    refresh();
    return { refresh };
  }
  const track = $('#carousel');
  const cards = $$('.offer-card', track);
  const offerPager = railPager(track, $('#pager'));
  // Home/Offer carousel (6418:19973): Offers=1 is one hero card (335 x 335), Offers=2/3 compact cards that peek
  // Offer strip (8186:20962): its own feed section below Needs attention / For you / Nearby, or off (default).
  // While it shows, For you leaves Postpaid out (S1-S3 show Refer and Spares).
  const oStrip = $('#offer-strip');
  const STRIP_AFTER = { attention: '#attention-section', foryou: '.section-foryou', nearby: '.section-nearby' };
  function renderOffers() {
    const at = STRIP_AFTER[settings.offerStrip];
    oStrip.hidden = !at;
    if (at) $(at).after(oStrip);
    const n = +settings.offers;
    track.replaceChildren(...cards.filter(c => !(at && c.dataset.offer === 'postpaid')).slice(0, n));
    track.parentElement.classList.toggle('is-hero', n === 1);
    offerPager.refresh();
  }

  // Home starts clean (Parked, 3 offers, no Needs attention, bottom strip off); extras are added from the debug menu.
  // ---- Home content that the debug menu can change: vehicle state, Needs attention, bottom strip ----
  const DEFAULTS = {
    vehicle: 'parked',
    connection: 'online', // Hero/Toast: soft offline keeps the stats, hard offline shows the footer only
    offers: '3',
    attention: { battery: false, bill: false, service: false },
    stripOn: 'off', // Bottom strip removed from Home (2026-12-10); kept as a backup behind this setting
    strip: { booked: false, rate: false, code: false, ready: false, offer: false },
    nav: 'now', // Bottom nav: now / wallet (W1, 2026-12-18)
    offerStrip: 'off', // Offer strip slot: off / attention / foryou / nearby (2026-12-15)
    appOpen: 'none', // a sheet over Home after the app opens (F1 rate swap, F2 rate service, F3 offer)
  };
  const KEY = 'spiro-home-proto-settings-v2'; // v2 (2026-12-03): clean default, older saved choices are dropped
  const clone = o => JSON.parse(JSON.stringify(o));
  let settings = clone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved) settings = { ...clone(DEFAULTS), ...saved, attention: { ...DEFAULTS.attention, ...saved.attention }, strip: { ...DEFAULTS.strip, ...saved.strip } };
  } catch (e) { /* storage blocked: use defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } };

  // ---- Hero/Platform (7499:25576): Hero/Stats + Hero/Bike footer online, Hero/Service status on SV1–SV5 ----
  // Buckets follow the swap legend: 100, 90–99, 41–89, 21–40, 1–20. Gauge fill uses Figma's per-bucket defaults.
  const BUCKETS = [
    { min: 100, fill: 1, tone: 'success', batt: 'hero-batt-90.svg' },
    { min: 90, fill: .96, tone: 'success', batt: 'hero-batt-90.svg' },
    { min: 41, fill: .85, tone: 'success', batt: 'hero-batt-41.svg' },
    { min: 21, fill: .35, tone: 'warning', batt: 'hero-batt-21.svg' },
    { min: 1, fill: .12, tone: 'danger', batt: 'hero-batt-1.svg' },
  ];
  const bucket = pct => BUCKETS.find(k => pct >= k.min) || BUCKETS[BUCKETS.length - 1];
  const BIKES = {
    running: { state: 'Running', range: 5, pct: 7, img: 'assets/bike-running.png', scaled: true },
    parked: { state: 'Parked', range: 76, pct: 78, img: 'assets/bike.png' },
  };
  // 225 degree ring: r 51.6 around the gauge centre, gap at the bottom, drawn clockwise from the lower left
  const R = 51.6, C = 54.5, A0 = 157.5, SWEEP = 225;
  const pt = deg => { const t = deg * Math.PI / 180; return `${(C + R * Math.cos(t)).toFixed(2)} ${(C + R * Math.sin(t)).toFixed(2)}`; };
  const arcPath = f => `M${pt(A0)}A${R} ${R} 0 ${SWEEP * f > 180 ? 1 : 0} 1 ${pt(A0 + SWEEP * f)}`;
  const stateIcon = st => st === 'Running'
    ? `<img class="st is-running" src="assets/hero-state-running.svg" width="26" height="26" alt=""><img class="sp1" src="assets/hero-speed-1.svg" width="7" height="1" alt=""><img class="sp2" src="assets/hero-speed-2.svg" width="10" height="1" alt=""><img class="sp3" src="assets/hero-speed-3.svg" width="3" height="1" alt="">`
    : `<img class="st${st === 'Charging' ? ' is-charging' : ''}" src="assets/hero-state-${st.toLowerCase()}.svg" alt="">`;
  const statsHTML = v => {
    const k = bucket(v.pct);
    return `<div class="hstats">
        <div class="hcol hcol-l"><span class="hico">${stateIcon(v.state)}</span><p class="heading-18">${v.state}</p></div>
        <div class="hgauge" data-tone="${k.tone}">
          <svg width="109" height="109" viewBox="0 0 109 109" aria-hidden="true"><path class="trk" d="${arcPath(1)}" fill="none" stroke-width="6" stroke-linecap="round"/><path class="arc" d="${arcPath(k.fill)}" fill="none" stroke-width="6" stroke-linecap="round"/></svg>
          <p class="display-44">${v.range}</p>
          <p class="hgauge-unit">km left <img src="assets/alert-circle.svg" width="16" height="16" alt=""></p>
        </div>
        <div class="hcol hcol-r"><span class="hico"><img class="bt" src="assets/${k.batt}" alt=""></span><p class="heading-18">${v.pct}%</p></div>
      </div>`;
  };
  const footerLoadingHTML = `<div class="hfoot is-loading" aria-hidden="true"><div class="hfoot-row"><span class="skel hfoot-sk-l"></span><span class="skel hfoot-sk-r"></span></div></div>`;
  const footerHTML = `<div class="hfoot"><div class="hfoot-row"><p class="heading-14">Ekon 450m • KMGL413G</p><button class="hfoot-link">Bike details →</button></div></div>`;
  // Service states (SV1–SV5): same words and actions as the service ticket
  const STEPS = ['Booked', 'Estimate', 'Service', 'Ready'];
  const SERVICE = {
    booked: { title: 'Service booked', sub: 'Take it to Stima Plaza', done: 1, cur: 0, cta: 'View service ticket' },
    otp: { otp: '347475', place: 'Stima Plaza Service Centre · until 10 pm', cta: 'View service ticket' },
    estimate: { title: 'Estimate ready', sub: 'KES 1,888.48 · 6 items', done: 2, cur: 1, cta: 'View and approve', dark: true },
    servicing: { title: 'Being serviced', sub: 'Ready today by 5:00 pm', done: 2, prog: true, cur: 2, cta: 'View service ticket' },
    pickup: { title: 'Ready for pickup', sub: 'Stima Plaza · until 10 pm', done: 4, cur: 3, cta: 'Directions', dark: true },
  };
  const serviceHTML = s => `<div class="sv${s.otp ? ' is-otp' : ''}">` + (s.otp
    ? `<div class="sv-code"><p class="body-14">Share this OTP when you arrive</p><div class="sv-digits">${[...s.otp].map(d => `<span class="heading-24">${d}</span>`).join('')}</div></div>
       <p class="sv-place body-14">${s.place}</p>`
    : `<div class="sv-status"><p class="heading-18">${s.title}</p><p class="body-14 ellipsis">${s.sub}</p></div>
       <div class="sv-steps"><div class="sv-segs">${STEPS.map((_, k) => `<span class="${k < s.done ? 'is-done' : (s.prog && k === s.done ? 'is-prog' : '')}"></span>`).join('')}</div>
       <div class="sv-labels">${STEPS.map((l, k) => `<span class="${k === s.cur ? 'is-cur' : ''}">${l}</span>`).join('')}</div></div>`)
    + `<button class="sv-cta button-16${s.dark ? ' is-dark' : ''}">${s.cta}</button></div>`;
  $('#front-panel').addEventListener('click', e => {
    if (e.target.closest('.hfoot')) return openBike();
    const b = e.target.closest('.sv-cta');
    if (b) say(`${b.textContent} opens here (next round)`);
  });

  // ---- Bike details placeholder: the hero bike and the bike footer open it, in every state ----
  const openBike = () => openBikeDetails('KMGL413G'); // the bike on Home
  $('#bike-hit').addEventListener('click', openBike);
  // Back online (C3 7649:73459): stats return at once, the toast turns green, then tucks behind the panel.
  let tuckTimer;
  function backOnline() {
    const hero = $('.hero'), t = $('#hero-toast');
    settings.connection = 'online';
    save();
    renderVehicle();
    hero.classList.add('has-toast');
    t.hidden = false;
    t.classList.add('is-success');
    $('#hero-toast-text').textContent = 'Back online';
    tuckTimer = setTimeout(() => {
      hero.classList.add('is-tucking');
      t.classList.add('is-tucked');
      hero.classList.remove('has-toast');
      tuckTimer = setTimeout(() => {
        t.hidden = true;
        t.classList.remove('is-success', 'is-tucked');
        hero.classList.remove('is-tucking');
      }, 400);
    }, 2000);
  }
  // mode 'loading': the Loading preset (Hero/Bike visual State=Loading 7786:19555): hard offline layout, no toast,
  //   ghost bike, footer State=Loading (7806:19891). Under the ghost the Parked bike waits at opacity 0.
  // mode 'settle': the same layout with the real footer, while the Parked bike dissolves in (then the real state follows).
  function renderVehicle(mode) {
    const pre = !!mode;
    const service = pre ? null : SERVICE[settings.vehicle];
    const bike = pre ? BIKES.parked : (BIKES[settings.vehicle] || BIKES.running); // service screens show the Running render, as in Figma
    const offline = !pre && settings.connection !== 'online';
    const hard = pre || settings.connection === 'hard';
    const foot = mode === 'loading' ? footerLoadingHTML : footerHTML;
    $('#front-panel').innerHTML = service ? serviceHTML(service) + foot : (hard ? '' : statsHTML(bike)) + foot;
    $('.hero').classList.toggle('is-tall', !!service);
    clearTimeout(tuckTimer);
    $('.hero').classList.remove('is-tucking');
    $('.hero').classList.toggle('is-hard', hard && !service);
    $('.hero').classList.toggle('has-toast', offline);
    $('#hero-toast').hidden = !offline;
    $('#hero-toast').classList.remove('is-success', 'is-tucked');
    $('#hero-toast-text').textContent = 'Offline · Since 2 hours';
    const img = $('#bike');
    img.src = bike.img;
    img.classList.toggle('is-scaled', !!bike.scaled);
  }

  // Needs attention cards (in the order Figma shows them)
  const ATTENTION = [
    { key: 'battery', danger: true, icon: 'battery-low-icon.svg', title: 'Battery running low', detail: '1.2 km • Ngara Swap Station', action: 'Swap', msg: 'Swap station route opens here' },
    { key: 'bill', icon: 'att-dues.svg', title: 'Postpaid bill due', detail: 'KES 2,400 by 15 Nov', warn: true, action: 'Pay', msg: 'Postpaid bill opens here' },
    { key: 'service', icon: 'att-wrench.svg', title: 'Service due in 120 km', detail: '1.8 km • Ngara centre', action: 'Book', msg: 'Service booking opens here' },
  ];
  const attRail = $('#attention');
  const attPager = railPager(attRail, $('#att-pager'));
  function renderAttention() {
    const list = ATTENTION.filter(a => settings.attention[a.key]);
    attRail.innerHTML = list.map(a => `
      <a class="att-card${a.danger ? ' is-danger' : ''}" href="#" data-msg="${a.msg}">
        <span class="att-icon"><img src="assets/${a.icon}" width="20" height="20" alt=""></span>
        <span class="att-copy"><span class="heading-16">${a.title}</span><span class="body-14 ${a.warn ? 'is-warning' : 'muted'}">${a.detail}</span></span>
        <span class="att-action">${a.action}</span>
      </a>`).join('');
    attRail.classList.toggle('is-single', list.length === 1);
    $('#attention-section').hidden = list.length === 0;
    attPager.refresh();
  }

  // Bottom strip tiles: Home/Bottom strip item (4701:2649), one per Trailing variant (S1–S5).
  // Live activities first, the dismissible offer last.
  const STRIP = [
    { key: 'booked', trailing: 'chevron', icon: 'icon-wrench.svg', title: 'Service booked', sub: 'Kibera Service Centre', msg: 'Service booking details' },
    { key: 'rate', trailing: 'stars', title: 'Rate your swap', sub: 'Ngara Swap Station' }, // Show icon=false
    { key: 'code', trailing: 'code', icon: 'icon-wrench.svg', title: 'Ready to start service', sub: 'Show at Ngara centre', code: '4821', msg: 'Service check-in code' },
    { key: 'ready', trailing: 'button', icon: 'icon-wrench.svg', title: 'Your bike is ready', sub: 'Ngara centre • until 18:00', action: 'Navigate', msg: 'Directions to Ngara centre' },
    { key: 'offer', trailing: 'dismiss', icon: 'gift.svg', title: '5 free swaps this week', sub: 'Refer a friend • ends Sunday', msg: 'Refer & Earn' },
  ];
  const strip = $('#strip');
  const DISMISS = '<button class="strip-dismiss" aria-label="Dismiss"><img src="assets/x.svg" width="16" height="16" alt=""></button>';
  const trailingHTML = t => ({
    chevron: '<img class="strip-chevron" src="assets/strip-chevron.svg" width="20" height="20" alt="">',
    stars: `<span class="stars" role="radiogroup" aria-label="Rate your swap">${[1, 2, 3, 4, 5].map(n => `<button class="star" data-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}"><span class="ico"></span></button>`).join('')}</span>` + DISMISS,
    code: `<span class="strip-code heading-18">${t.code}</span>`,
    button: `<span class="strip-action">${t.action}</span>`,
    dismiss: DISMISS,
  }[t.trailing]);
  function renderStrip() {
    const list = settings.stripOn === 'on' ? STRIP.filter(t => settings.strip[t.key]) : [];
    strip.innerHTML = list.map(t => `
      <a class="strip-tile${t.icon ? '' : ' no-lead'}" href="#" data-key="${t.key}" data-msg="${t.msg || ''}">
        ${t.icon ? `<span class="strip-lead"><span class="ico" style="--icon:url(assets/${t.icon})"></span></span>` : ''}
        <span class="strip-copy"><span class="heading-16 ellipsis">${t.title}</span><span class="body-14 muted ellipsis">${t.sub}</span></span>
        ${trailingHTML(t)}
      </a>`).join('');
    strip.classList.toggle('is-single', list.length === 1);
    strip.scrollLeft = 0;
    $('#view-home').classList.toggle('has-strip', list.length > 0);
  }
  strip.addEventListener('click', e => {
    const tile = e.target.closest('.strip-tile');
    if (!tile) return;
    e.preventDefault();
    const star = e.target.closest('.star');
    if (star) {
      const n = +star.dataset.star;
      $$('.star', tile).forEach((s, k) => s.classList.toggle('is-on', k < n));
      say(`Thanks! You rated ${n} of 5`);
      return;
    }
    if (e.target.closest('.strip-dismiss')) {
      tile.classList.add('is-leaving');
      setTimeout(() => { settings.strip[tile.dataset.key] = false; save(); renderStrip(); }, 300);
      return;
    }
    if (tile.dataset.key === 'rate') return; // the stars are the action
    say(`${tile.dataset.msg} (next round)`);
  });
  attRail.addEventListener('click', e => {
    const card = e.target.closest('.att-card');
    if (!card) return;
    e.preventDefault();
    say(`${card.dataset.msg} (next round)`);
  });

  function renderHome() { applyNav(); renderVehicle(); renderAttention(); renderOffers(); renderStrip(); }

  const offerNames = { refer: 'Refer & Earn', postpaid: 'Spiro Postpaid', spares: 'Spares Store' };
  [...cards, $('.ostrip', oStrip)].forEach(c => c.addEventListener('click', e => { e.preventDefault(); say(`${offerNames[c.dataset.offer]} opens here (next round)`); }));

  // ---- Nearby category chips: pins (Map/Pin Type), the nearest place and View all follow the chip (N1 6119:16341) ----
  const NEARBY = {
    swap: { name: 'Ngara', status: '<span class="status heading-14"><img src="assets/battery-charging.svg" width="16" height="16" alt="">Available</span>', dist: '1.2 km', ride: '4 min ride', all: 'View all swap stations' },
    service: { name: 'Covenat Swap/ Spares', status: '<span class="status heading-14">Open</span>', dist: '1.2 km', ride: '3 min ride', all: 'View all service centres' }, // nairobi-map: nearest real centre in data/nairobi-stations.js
  };
  function switchPins(map, cat) {
    if (map.dataset.cat === cat) return;
    map.classList.add('is-switching');
    setTimeout(() => { map.dataset.cat = cat; map.classList.remove('is-switching'); }, 180);
  }
  $$('#chips .chip').forEach(chip => chip.addEventListener('click', () => {
    $$('#chips .chip').forEach(c => c.classList.toggle('is-selected', c === chip));
    const n = NEARBY[chip.dataset.cat];
    switchPins($('#nearby-map'), chip.dataset.cat);
    $('#nearby-name').textContent = n.name;
    $('#nearby-meta').innerHTML = `${n.status}<span>•</span><span>${n.dist}</span><span>•</span><span>${n.ride}</span>`;
    $('#nearby-all').textContent = n.all;
  }));
  $$('.view-all:not(#nearby-all), .product').forEach(el => el.addEventListener('click', e => { e.preventDefault(); say('Not in this prototype yet'); }));

  // ---- Tab bar ----
  const bar = $('#tabbar');
  const tabs = $$('.tab', bar);
  const lozenge = $('.tab-lozenge', bar);
  tabs.forEach(t => {
    const ico = $('.ico', t);
    t.dataset.icon ||= ico.style.getPropertyValue('--icon').replace(/^url\(|\)$/g, '');
  });
  // Bottom nav: Now (Home, Find us, Support, More) or Wallet tab (W1: Wallet in place of More, More in the top bar)
  const navTabs = () => tabs.filter(x => x.dataset.tab !== (settings.nav === 'wallet' ? 'more' : 'wallet'));
  function applyNav() {
    document.documentElement.dataset.nav = settings.nav;
    setTab(tabs.find(x => x.classList.contains('is-active')) || tabs[0]);
  }
  function setTab(t) {
    const i = navTabs().indexOf(t); // -1: More opened from the top bar in W1, no tab is active
    lozenge.classList.toggle('is-off', i < 0);
    tabs.forEach(x => {
      const on = x === t;
      x.classList.toggle('is-active', on);
      const src = on ? (x.dataset.activeIcon || x.dataset.icon) : x.dataset.icon;
      $('.ico', x).style.setProperty('--icon', `url(${src})`);
    });
    if (i >= 0) lozenge.style.transform = `translateX(${i * 100}%)`;
  }
  // ---- Page transition (same as the CAPP build, both directions):
  // the current page shrinks a little and fades out, then the next one grows in from
  // slightly small and fades in. Each tab is one view (Home's top nav and strip move with Home);
  // only the tab bar stays put.
  const views = {};
  $$('.view').forEach(v => { views[v.dataset.page] = v; });
  let shownView = views.home;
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
    if (t.dataset.tab === 'wallet') { say('Wallet opens here (next round)'); return; } // no wallet page yet
    holdOpen = true;
    bar.classList.remove('is-scrolled');
    const name = t.dataset.tab;
    current = name;
    if (name === 'home' && t.classList.contains('is-active')) screen.scrollTo({ top: 0, behavior: 'smooth' });
    setTab(t);
    showPage(name === 'home' ? null : name);
    if (name === 'support') setTimeout(() => current === 'support' && say('Tap “Bike issue” to see the support flow'), 500);
    syncTabbar();
    appbar.classList.toggle('is-scrolled', name === 'home' && screen.scrollTop > 4);
  }));

  // ---- More tab: rows and buttons are toasts this round; Support and the Nearby rows jump to their tabs ----
  const moreView = $('#view-more');
  const goTab = name => $(`.tab[data-tab="${name}"]`).click();
  moreView.addEventListener('click', e => {
    const row = e.target.closest('.mrow');
    if (row) {
      const n = row.dataset.row;
      if (n === 'Support') return goTab('support');
      if (n === 'Swap Stations Nearby' || n === 'Service Centres Nearby') return goTab('find');
      return say(n === 'Log out' ? 'Log out asks to confirm here (next round)' : `${n} opens here (next round)`);
    }
    if (e.target.closest('#more-profile, #more-avatar')) return say('Profile opens here (next round)');
    const bk = e.target.closest('.mbike');
    if (bk) return openBikeDetails(bk.dataset.plate);
    if (e.target.closest('#mbike-all')) return openMyBikes();
  });
  // My vehicles: More/Bike row list (Y2). Plan figures are placeholders. The first bike is the one on Home.
  // ?bikes=1 (Y1, no Selected pill), 2 (Y2, default) or 5 (Y3: two rows + View all, then My bikes Y4).
  const bikesParam = +new URLSearchParams(location.search).get('bikes');
  const MY_BIKES = [
    ['KMGL413G', 'green', 'KES 1,450 due 15 Dec'],
    ['KMGL789X', 'blue', 'KES 1,450 overdue', true],
    ['KMGL233G', 'red', 'KES 1,450 due 16 Dec'],
    ['KMGL423G', 'yellow', 'KES 1,450 due 17 Dec'],
    ['KMGL812G', 'black', 'KES 1,450 due 18 Dec'],
  ].slice(0, [1, 2, 5].includes(bikesParam) ? bikesParam : 2);
  const bikeRow = ([plate, colour, plan, overdue], k) => {
    const sel = k === 0 && MY_BIKES.length > 1;
    return `<button class="mbike${sel ? ' is-selected' : ''}" data-plate="${plate}">
      <span class="mbike-thumb"><img class="${colour === 'green' ? 'is-home' : 'is-asset'}" src="assets/more/bikes/${colour}.png?v=2" alt=""></span>
      <span class="mbike-info"><span class="heading-16 mbike-plate">${plate}</span><span class="mbike-model-row"><span class="body-16 mbike-model">Ekon 450m</span>${sel ? '<span class="mbike-sel caps-12">Selected</span>' : ''}</span><span class="body-14 mbike-plan${overdue ? ' is-overdue' : ''}">${plan}</span></span>
      <span class="mbike-chev" aria-hidden="true"></span></button>`;
  };
  $('#mbike-list').innerHTML = MY_BIKES.slice(0, 2).map(bikeRow).join('') +
    (MY_BIKES.length > 2 ? `<button class="mbike-all heading-16" id="mbike-all">View all bikes (${MY_BIKES.length})</button>` : '');
  $('#mybk-list').innerHTML = MY_BIKES.map(bikeRow).join('');
  const myBikes = $('#my-bikes');
  function openMyBikes() { myBikes.querySelector('.mybk-scroll').scrollTop = 0; myBikes.classList.add('is-on'); myBikes.setAttribute('aria-hidden', 'false'); }
  function closeMyBikes() { myBikes.classList.remove('is-on'); myBikes.setAttribute('aria-hidden', 'true'); }
  $('#mybk-back').addEventListener('click', closeMyBikes);
  myBikes.addEventListener('click', e => { const bk = e.target.closest('.mbike'); if (bk) openBikeDetails(bk.dataset.plate); });

  // ---- Bike details (More Y9 / Y10): one page for any bike. The bike on Home (KMGL413G) has no button;
  //      every other bike shows "Show on Home" (a toast for now: switching Home is still an exploration).
  //      Plan figures are placeholders from the More page brief (2026-12-11).
  const BIKE_INFO = {
    KMGL413G: { colour: 'green', due: '15 Dec 2026', paid: 32, from: 'Dec 2028' },
    KMGL789X: { colour: 'blue', due: '8 Dec 2026', overdue: true, paid: 12, from: 'Apr 2029' },
    KMGL233G: { colour: 'red', due: '16 Dec 2026', paid: 20, from: 'Jun 2028' },
    KMGL423G: { colour: 'yellow', due: '17 Dec 2026', paid: 20, from: 'Jun 2028' },
    KMGL812G: { colour: 'black', due: '18 Dec 2026', paid: 20, from: 'Jun 2028' },
  };
  const bdPage = $('#bike-details'), bdScroll = $('#bd-scroll');
  const kv = (k, v, cls = '') => `<div class="bdx-row body-16"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  $('#bd-stats').innerHTML = statsHTML(BIKES.parked);
  function openBikeDetails(plate) {
    const b = BIKE_INFO[plate] || BIKE_INFO.KMGL413G, onHome = plate === 'KMGL413G';
    $('#bd-plate').textContent = plate;
    const img = $('#bd-bike');
    img.src = onHome ? 'assets/bike.png' : `assets/more/bikes/${b.colour}.png?v=2`;
    img.classList.toggle('is-scaled', !onHome); // 332 renders, framed at 1.10 like Hero/Bike visual
    $('#bd-rent').classList.toggle('is-overdue', !!b.overdue);
    $('#bd-weeks').textContent = `${b.paid} weeks`;
    $('#bd-bar').style.width = `${(b.paid / 104 * 100).toFixed(2)}%`;
    $('#bd-from').textContent = `Bike is yours from ${b.from}`;
    $('#bd-due').textContent = b.due;
    $('#bd-spec').innerHTML = kv('Registration No', plate) + kv('Model', 'Ekon 450m') + kv('Odometer', '5427km') +
      kv('Battery Health', 'Good') + kv('Chassis No', '1234567890') + kv('Battery No', '123456789098765');
    const show = $('#bd-show');
    show.classList.toggle('is-home', onHome); // the bike on Home: "Showing on Home", not tappable
    show.disabled = onHome;
    $('#bd-show-label').textContent = onHome ? 'Showing on Home' : 'Show on Home';
    show.dataset.plate = plate;
    bdScroll.scrollTop = 0;
    bdPage.classList.add('is-on');
    bdPage.setAttribute('aria-hidden', 'false');
  }
  $('#bd-back').addEventListener('click', () => { bdPage.classList.remove('is-on'); bdPage.setAttribute('aria-hidden', 'true'); });
  $('#bd-show').addEventListener('click', e => say(`${e.currentTarget.dataset.plate} will show on Home (next round)`));
  $('#bd-switch').addEventListener('click', () => say('Bike switcher opens here (next round)'));
  $('#bd-pay').addEventListener('click', () => showAppOpen('pay'));
  $$('.tab').forEach(t => t.addEventListener('click', () => { if (t.dataset.tab !== 'more' && t.dataset.tab !== 'wallet') closeMyBikes(); }));
  $('#top-more').addEventListener('click', () => goTab('more')); // W1: More from the top bar opens the More page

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

  // ---- Find us (Figma section "Find us" 6920:16444) ----
  // Category dropdown + picker (M9), History button (Swap history), sheet down/up/search (M1, M2, M7),
  // filters, favourites, station detail (M3). Station names after the first and the closed ones are ours.
  const CATS = {
    swap: { label: 'Swap stations', icon: 'swap-filled.svg', search: 'Search swap stations...',
      pins: [['Westlands', 20, 148], ['Parklands', 276, 128], ['Kilimani', 299, 308], ['Upper Hill', 48, 338], ['Kileleshwa', 210, 88], ['Ngara', 176, 176]] },
    service: { label: 'Service centres', icon: 'wrench-filled.svg', search: 'Search service centres...',
      pins: [['Westlands', 20, 148], ['Industrial Area', 263, 128], ['Kilimani', 299, 308], ['Upper Hill', 48, 338], ['Pangani', 217, 88], ['Ngara', 176, 176]] },
    charging: { label: 'Charging stations', icon: 'plug-filled.svg', search: 'Search charging points...', // ours: not in the M9 picker yet
      pins: [['Westlands', 20, 148], ['Parklands', 276, 128], ['Kilimani', 299, 308], ['Upper Hill', 48, 338], ['Pangani', 217, 88], ['Ngara', 176, 176]] },
  };
  // [name, address, open, distance, availability (ok | busy | none), minutes, hours line]
  const S = (name, addr, open, dist, a, mins, hours) => ({ name, addr, open, dist, a, mins, hours });
  const STATIONS = {
    swap: [
      S('Stima Plaza Swap Station', 'Stima Plaza, Kolobot Road, Parklands, Nairobi, Kenya', 'Open', '1.3 km', 'ok', '4 mins', 'Until 10 pm'),
      S('Ngara Swap Station', 'Ngara Road, opposite Ngara Market, Nairobi', 'Open 24 hours', '3 km', 'ok', '8 mins', 'All day'),
      S('Pangani Swap Station', 'Thika Road, Pangani, Nairobi', 'Closes soon', '3.3 km', 'busy', '9 mins', 'Until 8 pm'),
      S('Kangemi Jogoo Road Swap Station', 'Jogoo Road, Kangemi, Nairobi', 'Open', '3.3 km', 'ok', '9 mins', 'Until 10 pm'),
      S('Kilimani Swap Station', 'Argwings Kodhek Road, Kilimani, Nairobi', 'Closed', '4.1 km', 'none', '12 mins', 'Opens 6 am'),
    ],
    service: [
      S('Stima Plaza Swap Centre', 'Stima Plaza, Kolobot Road, Parklands, Nairobi, Kenya', 'Open', '3.3 km', 'none', '9 mins', 'Until 6 pm'),
      S('Ngara Service Centre', 'Ngara Road, next to Ngara Market, Nairobi', 'Open', '1.8 km', 'none', '6 mins', 'Until 6 pm'),
      S('Industrial Area Service Centre', 'Enterprise Road, Industrial Area, Nairobi', 'Closes soon', '5.1 km', 'none', '14 mins', 'Until 5 pm'),
      S('Kibera Service Centre', 'Kibera Drive, Kibera, Nairobi', 'Closed', '4.2 km', 'none', '12 mins', 'Opens 8 am'),
    ],
    charging: [
      S('Stima Plaza Charging Point', 'Stima Plaza, Kolobot Road, Parklands, Nairobi, Kenya', 'Open', '1.3 km', 'ok', '4 mins', 'Until 10 pm'),
      S('Ngara Charging Point', 'Ngara Road, opposite Ngara Market, Nairobi', 'Open 24 hours', '3 km', 'ok', '8 mins', 'All day'),
      S('Pangani Charging Point', 'Thika Road, Pangani, Nairobi', 'Closes soon', '3.3 km', 'busy', '9 mins', 'Until 8 pm'),
    ],
  };
  /* nairobi-map: real Nairobi stations from the website map (map.js) */ const NM = window.NairobiMap; if (NM) NM.adopt(CATS, STATIONS); /* /nairobi-map */
  const fview = $('#view-find');
  const fmap = $('#fmap');
  const sheet = $('#fsheet');
  const flist = $('#fsheet-list');
  const fsearch = $('#fsearch');
  const fdetail = $('#fdetail');
  const fpick = $('#fpick');
  const fhistory = $('#fhistory');
  const favs = new Set();
  let cat = 'swap', filter = 'all', detailAt = null, beforeDetail = 'down';
  const dot = '<img src="assets/dot-gray.svg" width="4" height="4" alt="">';
  const openClass = o => (o === 'Closes soon' ? 'st-soon' : o === 'Closed' ? 'st-closed' : 'st-open');
  const avail = a => (a === 'ok'
    ? dot + '<span class="avail is-ok"><img src="assets/batt-green.svg" width="20" height="20" alt="">Available</span>'
    : a === 'busy' ? dot + '<span class="avail is-busy"><img src="assets/batt-red.svg" width="20" height="20" alt="">High demand</span>' : '');
  const heartImg = on => `<img src="assets/${on ? 'heart-on' : 'heart'}.svg" width="20" height="17.593" alt="">`;
  function renderPins() {
    if (NM) return NM.renderPins(cat); // nairobi-map
    $('#fpins').innerHTML = CATS[cat].pins.map(([n, x, y]) =>
      `<span class="fpin-named" data-name="${n}" style="left:${x}px;top:${y}px"><span class="fpin-icon"><img src="assets/fpin-named.svg" alt=""><span class="pin-dot"></span></span><span class="fpin-label">${n}</span></span>`).join('');
  }
  function renderStations() {
    const q = fsearch.value.trim().toLowerCase();
    $('.frecent').textContent = q ? 'Results' : 'Recent';
    const list = STATIONS[cat].map((s, i) => ({ ...s, i })).filter(s =>
      (!q || `${s.name} ${s.addr}`.toLowerCase().includes(q)) &&
      (filter === 'all' || (filter === 'open' && s.open !== 'Closed') || (filter === 'available' && s.a === 'ok') || (filter === 'fav' && favs.has(s.name))));
    flist.innerHTML = list.map(s => `
        <a class="station-card" href="#" data-i="${s.i}">
          <span class="station-top"><span class="station-names"><span class="heading-18">${s.name}</span><span class="body-16 station-addr">${s.addr}</span></span><span class="heart" role="button" aria-label="Favourite" aria-pressed="${favs.has(s.name)}">${heartImg(favs.has(s.name))}</span></span>
          <span class="station-meta-row heading-16"><span class="${openClass(s.open)}">${s.open}</span>${dot}<span class="dist">${s.dist}</span>${avail(s.a)}</span>
        </a>`).join('');
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'fempty body-16';
      p.textContent = q ? `Nothing matches "${fsearch.value.trim()}"` : filter === 'fav' ? 'Tap the heart on a place to keep it here.' : 'Nothing matches this filter.';
      flist.append(p);
    }
  }
  function setCat(next) {
    cat = next;
    const c = CATS[cat];
    $('#fcat-label').textContent = c.label;
    $('#fcat-ico').style.setProperty('--icon', `url(assets/${c.icon})`);
    fsearch.placeholder = c.search;
    $('#fhist').hidden = false;
    if (fmap.dataset.cat !== cat) {
      fmap.classList.add('is-switching');
      setTimeout(() => { fmap.dataset.cat = cat; renderPins(); fmap.classList.remove('is-switching'); }, 180);
    } else renderPins();
    renderStations();
    flist.scrollTop = 0;
  }

  // Sheet: down (M1, top 484), up (M2, over the top controls), search (M7, top 158; the tab bar hides)
  let sheetState = 'down';
  const sheetOffset = st => (st === 'down' ? 0 : $('#ftop').offsetTop + (st === 'search' ? 106 : 0) - sheet.offsetTop);
  const tabbarHidden = () => sheetState === 'search' || fdetail.classList.contains('is-on') || fhistory.classList.contains('is-on');
  const syncTabbar = () => device.classList.toggle('no-tabbar', current === 'find' && tabbarHidden());
  function placeSheet(st) {
    sheetState = st;
    sheet.dataset.state = st;
    sheet.classList.toggle('is-open', st !== 'down');
    sheet.style.transform = st === 'down' ? '' : `translateY(${sheetOffset(st)}px)`;
    if (st !== 'search' && document.activeElement === fsearch) fsearch.blur();
    syncTabbar();
  }
  // iOS scrolls the page to show the field; put it back while the sheet rises to it
  const unscroll = () => { window.scrollTo(0, 0); [device, fview, sheet].forEach(el => { el.scrollTop = 0; }); };
  fsearch.addEventListener('focus', () => {
    if (sheetState !== 'search') placeSheet('search');
    [0, 60, 300, 550].forEach(t => setTimeout(unscroll, t));
  });
  fsearch.addEventListener('input', renderStations);
  fsearch.addEventListener('keydown', e => { if (e.key === 'Enter') fsearch.blur(); });
  $('#fsearch-close').addEventListener('click', () => { fsearch.value = ''; placeSheet('down'); renderStations(); });
  // Sheet drag (2026-12-10): pull from anywhere in the sheet, not only the grabber.
  // A vertical pull moves the sheet when it is down, or when it is up and the list is at its top and the pull is downward;
  // otherwise the list scrolls. Sideways moves (filter chips) are left alone. A tap on the grabber toggles.
  let drag = null, pend = null, dragged = false;
  const zoomOf = () => parseFloat(device.style.zoom) || 1;
  const startPull = (x, y, target, grab) => {
    if (target.closest('input, .ffilters') && !grab) return;
    pend = { x, y, grab, base: sheetOffset(sheetState) };
  };
  // returns true when the sheet owns this move (the caller then stops the native scroll)
  const movePull = (x, y) => {
    if (pend && !drag) {
      const dx = (x - pend.x) / zoomOf(), dy = (y - pend.y) / zoomOf();
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return !!pend.grab;
      const vertical = Math.abs(dy) > Math.abs(dx);
      const atTop = flist.scrollTop <= 0;
      if (vertical && (pend.grab || sheetState === 'down' || (atTop && dy > 0))) {
        drag = { y: pend.y, moved: 0, base: pend.base };
        sheet.classList.add('is-dragging');
      }
      if (!drag) { pend = null; return false; }
    }
    if (!drag) return false;
    drag.moved = (y - drag.y) / zoomOf();
    sheet.style.transform = `translateY(${Math.max(sheetOffset('up'), Math.min(0, drag.base + drag.moved))}px)`;
    return true;
  };
  const endPull = () => {
    const p = pend;
    pend = null;
    if (!drag) { if (p && p.grab) placeSheet(sheetState === 'down' ? 'up' : 'down'); return; } // a tap on the grabber toggles
    sheet.classList.remove('is-dragging');
    const { moved } = drag;
    drag = null;
    dragged = true;
    setTimeout(() => { dragged = false; }, 0);
    if (moved < -40) placeSheet(sheetState === 'search' ? 'search' : 'up');
    else if (moved > 40) placeSheet('down');
    else placeSheet(sheetState);
  };
  // Touch: own listeners so a pull can stop the list's native scroll once the sheet takes it
  sheet.addEventListener('touchstart', e => { const t = e.touches[0]; if (e.touches.length === 1) startPull(t.clientX, t.clientY, e.target, !!e.target.closest('#fsheet-grab')); }, { passive: true });
  sheet.addEventListener('touchmove', e => { const t = e.touches[0]; if (movePull(t.clientX, t.clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
  sheet.addEventListener('touchend', endPull);
  sheet.addEventListener('touchcancel', endPull);
  // Mouse (desktop preview)
  sheet.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) startPull(e.clientX, e.clientY, e.target, !!e.target.closest('#fsheet-grab')); });
  document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && pend) movePull(e.clientX, e.clientY); });
  document.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && pend) endPull(); });
  // A pull that ends over a card is not a tap on it
  sheet.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); } }, true);

  $('#ffilters').addEventListener('click', e => {
    const f = e.target.closest('.ffilter');
    if (!f) return;
    filter = f.dataset.f;
    $$('.ffilter').forEach(x => x.classList.toggle('is-on', x === f));
    renderStations();
  });
  const toggleFav = name => { if (favs.has(name)) favs.delete(name); else favs.add(name); };
  flist.addEventListener('click', e => {
    const card = e.target.closest('.station-card');
    if (!card) return;
    e.preventDefault();
    const s = STATIONS[cat][+card.dataset.i];
    if (e.target.closest('.heart')) { const y = flist.scrollTop; toggleFav(s.name); renderStations(); flist.scrollTop = y; return; }
    openDetail(+card.dataset.i);
  });
  $('#fpins').addEventListener('click', e => {
    const pin = e.target.closest('.fpin-named');
    if (!pin) return;
    const i = pin.dataset.i ? +pin.dataset.i : STATIONS[cat].findIndex(s => s.name.startsWith(pin.dataset.name)); // nairobi-map: data-i
    openDetail(i < 0 ? 0 : i);
  });

  // M3 Station detail
  function renderDetail() {
    const s = STATIONS[cat][detailAt];
    const fav = favs.has(s.name);
    const block = cat === 'service' ? '' : s.a === 'busy'
      ? `<div class="fd-block is-busy"><span class="fd-ic"><img src="assets/batt-red.svg" width="22.857" height="22.857" alt=""></span><span class="fd-t"><span class="heading-16 is-busy">High demand</span><span class="body-16">Few charged batteries</span></span></div>`
      : s.a === 'ok' ? `<div class="fd-block"><span class="fd-ic"><img src="assets/batt-green-lg.svg" width="22.857" height="22.857" alt=""></span><span class="fd-t"><span class="heading-16">${cat === 'charging' ? 'Chargers free' : 'Batteries available'}</span><span class="body-16">${cat === 'charging' ? '2 of 4 free now' : '100% fully charged'}</span></span></div>` : '';
    const openCls = s.open === 'Closes soon' ? ' is-soon' : s.open === 'Closed' ? ' is-plain' : '';
    fdetail.innerHTML = `
      <div class="fd-top">
        <div class="fd-head"><div class="fd-names"><p class="heading-24">${s.name}</p><p class="body-16 fd-addr">${s.addr}</p></div>
          <button class="fd-x" aria-label="Close"><img src="assets/fu-x.svg" width="20" height="20" alt=""></button></div>
        <div class="fd-info">${block}
          <div class="fd-row">
            <div class="fd-cell"><span class="fd-ic"><img src="assets/fu-clock-22.svg" width="22" height="22" alt=""></span><span class="fd-t"><span class="heading-16${openCls}">${s.open === 'Open 24 hours' ? 'Open' : s.open}</span><span class="body-16">${s.hours}</span></span></div>
            <div class="fd-cell"><span class="fd-ic"><img src="assets/nav-arrow.svg" width="22.857" height="22.857" alt=""></span><span class="fd-t"><span class="heading-16 is-plain">${s.dist}</span><span class="body-16">${s.mins}</span></span></div>
          </div>
        </div>
      </div>
      <div class="fd-actions">
        <button class="fd-heart${fav ? ' is-on' : ''}" aria-label="Favourite" aria-pressed="${fav}">${heartImg(fav)}</button>
        <button class="fd-go heading-16">Navigate →</button>
      </div>`;
  }
  function openDetail(i) {
    detailAt = i;
    beforeDetail = sheetState;
    if (document.activeElement === fsearch) fsearch.blur();
    renderDetail();
    const name = STATIONS[cat][i].name;
    const pins = $$('#fpins .fpin-named');
    const pin = (NM && pins.find(p => +p.dataset.i === i)) || pins.find(p => name.startsWith(p.dataset.name)) || pins.find(p => p.dataset.name === 'Ngara'); // nairobi-map: data-i
    pins.forEach(p => p.classList.toggle('is-picked', p === pin));
    const big = $('.fpin-big');
    big.style.left = `${parseFloat(pin.style.left) - 18}px`;
    big.style.top = `${parseFloat(pin.style.top) - 36}px`;
    growPin(pin);
    if (NM) NM.focus(pin); // nairobi-map
    fview.classList.add('is-selected');
    fdetail.classList.add('is-on');
    fdetail.setAttribute('aria-hidden', 'false');
    syncTabbar();
  }
  // M3 pin Lotties (swap, service). Comp 1000x1000; x, y = small-pin circle centre at the first frame, d = its diameter.
  // Charging has no Lottie and keeps the CSS big pin.
  const PIN_ANIM = { swap: { x: 468.6, y: 522.7, d: 104 }, service: { x: 468.1, y: 516.5, d: 112 } };
  const pinBox = $('.fpin-lottie');
  const pinAnims = {};
  let pinNow = null, pinToken = 0;
  function pinAnim(kind, phase) {
    const key = `${kind}-${phase}`;
    if (!pinAnims[key] && window.lottie) {
      const el = document.createElement('span');
      el.hidden = true;
      pinBox.append(el);
      const a = lottie.loadAnimation({ container: el, renderer: 'svg', loop: false, autoplay: false, path: `assets/lottie/pin-${key}.json?v=4` }); // v3: vector heads, ring inside; v4: heads without SVG filter, sharp in Safari (2026-12-11)
      a.el = el;
      pinAnims[key] = a;
    }
    return pinAnims[key];
  }
  function playPin(a) {
    Object.values(pinAnims).forEach(o => { o.el.hidden = o !== a; });
    const go = () => a.goToAndPlay(0, true);
    if (a.isLoaded) go(); else a.addEventListener('DOMLoaded', go);
  }
  function pinDone() {
    pinToken++;
    if (pinNow) pinNow.pin.classList.remove('is-lottie');
    pinNow = null;
    pinBox.classList.remove('is-on');
    fview.classList.remove('lottie-pin');
  }
  function growPin(pin) {
    pinDone();
    const m = PIN_ANIM[cat], grow = m && pinAnim(cat, 'grow');
    if (!grow) return;
    const s = 24 / m.d * 1000, icon = $('.fpin-icon', pin);
    const cx = pin.offsetLeft + icon.offsetLeft + 12, cy = pin.offsetTop + icon.offsetTop + 12;
    Object.assign(pinBox.style, { width: `${s}px`, height: `${s}px`, left: `${cx - m.x / 1000 * s}px`, top: `${cy - m.y / 1000 * s}px` });
    pinBox.classList.add('is-on');
    fview.classList.add('lottie-pin');
    pin.classList.add('is-lottie');
    pinNow = { pin, kind: cat };
    playPin(grow);
  }
  function shrinkPin(instant) {
    if (!pinNow) return;
    const shrink = pinAnim(pinNow.kind, 'shrink');
    if (instant || !shrink) return pinDone();
    const t = ++pinToken;
    playPin(shrink);
    shrink.addEventListener('complete', function end() {
      shrink.removeEventListener('complete', end);
      if (t === pinToken) pinDone();
    });
  }
  if (window.lottie) ['swap', 'service'].forEach(k => { pinAnim(k, 'grow'); pinAnim(k, 'shrink'); });

  function closeDetail(instant) {
    shrinkPin(instant);
    fview.classList.remove('is-selected');
    fdetail.classList.remove('is-on');
    fdetail.setAttribute('aria-hidden', 'true');
    syncTabbar();
  }
  fdetail.addEventListener('click', e => {
    if (e.target.closest('.fd-x')) closeDetail();
    else if (e.target.closest('.fd-heart')) { toggleFav(STATIONS[cat][detailAt].name); renderDetail(); renderStations(); }
    else if (e.target.closest('.fd-go')) say('Directions open in Maps (next round)');
  });

  // M9 Category picker: Swap stations, Service centres (Figma) and Charging stations (ours)
  function openPicker() {
    $('#fpick-opts').innerHTML = Object.entries(CATS).map(([k, c]) =>
      `<button class="fpick-opt body-16${k === cat ? ' is-on' : ''}" data-cat="${k}"><span class="fcat-ico" style="--icon:url(assets/${c.icon})"></span>${c.label}</button>`).join('');
    fpick.classList.add('is-on');
    fpick.setAttribute('aria-hidden', 'false');
  }
  const closePicker = () => { fpick.classList.remove('is-on'); fpick.setAttribute('aria-hidden', 'true'); };
  $('#fcat').addEventListener('click', openPicker);
  fpick.addEventListener('click', e => {
    const opt = e.target.closest('.fpick-opt');
    if (opt) { $$('.fpick-opt').forEach(o => o.classList.toggle('is-on', o === opt)); if (opt.dataset.cat !== cat) { closeDetail(true); setCat(opt.dataset.cat); } setTimeout(closePicker, 180); return; }
    if (e.target.closest('[data-pick-close]')) closePicker();
  });

  // Swap history (6938:17638)
  const HISTORY = [['Today', 1], ['Yesterday', 5]];
  $('#fhistory-body').innerHTML = '<p class="heading-24">Swap History</p><div class="fh-groups">' + HISTORY.map(([label, n]) =>
    `<div class="fh-group"><p class="caps-12">${label}</p>${Array.from({ length: n }, () => `
      <button class="fh-row"><span class="fh-ic"><img src="assets/hist-swap.svg" width="15.5" height="15.5" alt=""></span>
        <span class="fh-main"><span class="fh-top heading-18"><span class="fh-name">Stima plaza</span><span class="fh-price">KES 124</span><img class="fh-chev" src="assets/hist-chev.svg" width="6" height="10.5" alt=""></span>
        <span class="fh-sub body-14"><span class="fh-when ellipsis">Jun 15, 2025 • 2:34 pm</span><span class="fh-used">70% Used</span></span></span>
      </button>`).join('')}</div>`).join('') + '</div>';
  const openHistory = () => { fhistory.scrollTop = 0; fhistory.classList.add('is-on'); fhistory.setAttribute('aria-hidden', 'false'); syncTabbar(); };
  const closeHistory = () => { fhistory.classList.remove('is-on'); fhistory.setAttribute('aria-hidden', 'true'); syncTabbar(); };
  $('#fhist').addEventListener('click', openHistory);
  $('#fhistory-back').addEventListener('click', closeHistory);
  $('#fhistory-body').addEventListener('click', e => { if (e.target.closest('.fh-row')) say('Swap receipt opens here (next round)'); });

  // Back to the plain Find us page (launch, leaving the tab)
  function resetFind() { closeDetail(true); closePicker(); closeHistory(); if (sheetState !== 'down') placeSheet('down'); }
  setCat('swap');

  // Home > Nearby > View all opens Find us on the same category with the list up.
  const openFindUs = c => {
    resetFind();
    setCat(c);
    $('.tab[data-tab="find"]').click();
    requestAnimationFrame(() => placeSheet('up'));
  };
  $('#nearby-all').addEventListener('click', e => { e.preventDefault(); openFindUs($('#chips .chip.is-selected').dataset.cat); });
  // Nearby card: Find us with that station's detail open (2026-12-10)
  $('.nearby-card').addEventListener('click', e => {
    e.preventDefault();
    const c = $('#chips .chip.is-selected').dataset.cat;
    resetFind();
    setCat(c);
    $('.tab[data-tab="find"]').click();
    const i = STATIONS[c].findIndex(s => s.name.startsWith(NEARBY[c].name));
    setTimeout(() => openDetail(Math.max(0, i)), 260); // after the pins switch to the category
  });

  {
  // ---- Support chat, J flow: Support › Bike issue. Scripted; only the flow's own replies move it on. ----
  const chat = $('#chat'), clist = $('#chat-list');
  let chatRun = 0;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const toEnd = () => clist.scrollTo({ top: clist.scrollHeight, behavior: 'smooth' });
  const live = run => run === chatRun; // false once Back leaves the chat
  const AV = '<span class="cav"><img src="assets/spiro-symbol.svg" alt=""></span>';
  // Prototype guide: a dark pill says where to tap next and the target gets a soft accent ring
  const chint = $('#chat-hint');
  function hint(text, el) {
    $$('.is-hinted', chat).forEach(x => x.classList.remove('is-hinted'));
    chint.textContent = text || '';
    chint.classList.toggle('is-on', !!text);
    if (el) el.classList.add('is-hinted');
  }
  function addMsg(bot, html) {
    const m = document.createElement('div');
    m.className = `cmsg ${bot ? 'is-bot' : 'is-rider'}`;
    m.innerHTML = `${bot ? AV : ''}<div class="ccol">${html}<span class="ctime body-12">${clock()}</span></div>`;
    clist.append(m);
    toEnd();
    return m;
  }
  const bub = t => `<div class="cbub body-14">${t}</div>`;
  const ticket = t => `<div class="ctk${t.more ? ' is-wide' : ''}"><span class="ctk-banner"></span><div class="ctk-body"><div>
      <span class="ctk-badge"><img src="assets/chat/${t.service ? 'wrench' : 'receipt'}.svg" width="21" height="21" alt=""></span>
      <div class="ctk-text"><div class="ctk-row"><span class="heading-14">${t.title}</span>${t.more ? '<span class="ctk-more body-12">+1 more</span>' : ''}</div>
        <span class="ctk-sub body-12">${t.service ? 'Service' : 'Support'} ticket · ${t.id}</span>
        <span class="ctk-detail body-12"><img src="assets/chat/${t.service ? 'pin-14' : 'check-14'}.svg" width="14" height="14" alt="">${t.service ? 'Stima Plaza Service Centre' : 'No visit needed'}</span></div></div>
      <button class="ctk-btn button-14">View details</button></div></div>`;
  const SVC = { service: true, title: 'Less range than expected', id: 'TKT-893047216' };
  const SUP = { service: false, title: 'Recharge not credited', id: 'TKT-893047231' };
  const ctrack = cards => `<div class="ctrack">${cards.map(ticket).join('')}</div>`;
  async function bot(run, html) {
    const m = addMsg(true, '<div class="cbub ctyping"><i></i><i></i><i></i></div>');
    m.querySelector('.ctime').hidden = true;
    await wait(600);
    if (!live(run)) return null;
    m.remove();
    return addMsg(true, html);
  }
  function rider(text) { addMsg(false, bub(text)); }
  // Quick replies: pills under the last bot message. Only `go` answers; the rest are inert.
  function replies(run, list, go) {
    const box = document.createElement('div');
    box.className = 'creplies';
    box.innerHTML = list.map(l => `<button class="creply body-14${l === go ? ' is-go' : ''}">${l}</button>`).join('');
    clist.append(box);
    toEnd();
    if (go) hint(`Tap “${go}”`, box.querySelector('.is-go'));
    return new Promise(res => box.addEventListener('click', e => {
      const b = e.target.closest('.creply.is-go');
      if (!b || !live(run)) return;
      hint('');
      box.classList.add('is-leaving');
      setTimeout(() => { box.remove(); rider(b.textContent); res(b.textContent); }, 220);
    }));
  }
  const dropReplies = () => $$('.creplies', clist).forEach(b => b.remove());
  // Sheets
  function openSheet(id) {
    $$('.csheet', chat).forEach(s => s.classList.toggle('is-on', s.id === id));
    chat.classList.toggle('has-sheet', !!id);
  }
  const tapOnce = (el, sel) => new Promise(res => el.addEventListener('click', function h(e) {
    const t = e.target.closest(sel);
    if (!t) return;
    e.preventDefault();
    el.removeEventListener('click', h);
    res(t);
  }));
  async function runChat() {
    const run = ++chatRun;
    const step = async html => { const m = await bot(run, html); if (!m) throw 0; return m; };
    const ask = async (list, go) => { const r = await replies(run, list, go); await wait(250); if (!live(run)) throw 0; return r; };
    try {
      await wait(450);
      await step(bub("Hi Fredrick, sorry you're having trouble with your bike KMGL 413G.") + bub("What's happening?"));
      await ask(['Bike not starting', 'Bike stops while riding', 'Less range than expected', 'Error on dashboard', 'Brakes not working properly', 'Unusual noise from bike', "Tyre puncture or bike can't move", 'Something else'], 'Less range than expected');
      await step(bub('Does it happen with every battery, or just one?'));
      await ask(['Every battery', 'Just one', 'Not sure'], 'Every battery');
      await step(bub('When did it start?'));
      await ask(['Today', 'This week', 'Longer ago', 'Not sure'], 'This week');
      const m4 = await step(`<div class="cbub body-14">KMGL 413G needs a technician to check the range. Let's book a service at a centre near you.<button class="cbub-go button-14" id="choose-sc">Choose service centre</button></div>`);
      replies(run, ['Not now'], null);
      hint('Tap “Choose service centre”', $('#choose-sc'));
      await tapOnce(m4, '#choose-sc');
      if (!live(run)) throw 0;
      openSheet('csheet-centres');
      hint('Tap “Stima Plaza Service Centre”', $('.ccentre.is-active', chat));
      await tapOnce($('#csheet-centres'), '.ccentre.is-active');
      openSheet('csheet-centre');
      hint('Tap “Choose this centre”', $('#choose-centre'));
      await tapOnce($('#csheet-centre'), '#choose-centre');
      hint('');
      if (!live(run)) throw 0;
      openSheet(null);
      $('#choose-sc').disabled = true;
      dropReplies();
      await wait(350);
      rider('Stima Plaza Service Centre');
      await wait(250);
      await step(bub("Booked at Stima Plaza Service Centre. Here's your service ticket.") + ticket(SVC) + bub('Do you want to add anything else?'));
      await ask(['Add another issue', "No, that's all"], 'Add another issue');
      await step(bub('OK, what would you like to add?'));
      await ask(['Choose from topics', "I'll describe", "No, that's all"], 'Choose from topics');
      $$('.ctopic', chat).forEach(t => t.classList.remove('is-on'));
      $('#ctopic-go').disabled = true;
      openSheet('csheet-topics');
      hint('Pick “Wallet”, then Continue', $('.ctopic.is-active', chat));
      await tapOnce($('#csheet-topics'), '#ctopic-go:not([disabled])');
      hint('');
      if (!live(run)) throw 0;
      openSheet(null);
      await wait(350);
      rider('Wallet');
      await wait(250);
      await step(bub('What went wrong?'));
      await ask(['Money deducted, wallet not updated', 'Recharge not credited', 'Payment failed, amount deducted', 'Transaction status not updated', 'Something else'], 'Recharge not credited');
      await step(bub('When did you recharge?'));
      await ask(['Today', 'Yesterday', 'Earlier'], 'Yesterday');
      await step(bub("I've created a support ticket. No visit needed, we'll update you on it.") + ctrack([SUP, SVC]) + bub('Do you want to add anything else?'));
      await ask(['Add another issue', "No, that's all"], 'Add another issue');
      await step(bub('OK, what would you like to add?'));
      await ask(['Choose from topics', "I'll describe", "No, that's all"], "I'll describe");
      await step(bub("OK, tell me what's wrong."));
      const field = $('#chat-field'), send = $('#chat-send');
      chat.classList.add('has-composer');
      toEnd();
      hint('Tap the message box to type', $('#chat-composer'));
      await tapOnce($('#chat-composer'), '#chat-field');
      hint('');
      const TEXT = 'My seat lock is jammed and the key gets stuck';
      field.textContent = '';
      field.classList.add('is-typed');
      for (let i = 1; i <= TEXT.length; i++) { if (!live(run)) throw 0; field.textContent = TEXT.slice(0, i); await wait(28); }
      send.classList.add('is-ready');
      hint('Tap send', send);
      await tapOnce($('#chat-composer'), '#chat-send.is-ready');
      hint('');
      if (!live(run)) throw 0;
      chat.classList.remove('has-composer');
      rider(TEXT);
      await wait(250);
      await step(bub('Is this a problem with the bike itself?'));
      await ask(['Yes', 'No'], 'Yes');
      await step(bub('Added. Same visit, at Stima Plaza Service Centre.') + ctrack([{ ...SVC, more: true }, SUP]) + bub('Do you want to add anything else?'));
      await ask(['Add another issue', "No, that's all"], "No, that's all");
      await step(bub('All set. Take KMGL 413G to Stima Plaza Service Centre for the range and the seat lock.') + bub("No visit needed for your recharge. We'll update you on it.") + bub('Thanks for contacting Spiro Support. Ride safe.'));
      await wait(500);
      if (!live(run)) throw 0;
      const note = document.createElement('p');
      note.className = 'cnote body-14';
      note.textContent = 'This conversation is marked as closed';
      clist.append(note);
      chat.classList.add('is-closed');
      setTimeout(toEnd, 60);
      setTimeout(() => { if (live(run)) { hint('That’s the whole flow. Rate it, or tap back'); setTimeout(() => live(run) && hint(''), 3500); } }, 900);
    } catch (e) { if (e !== 0) throw e; }
  }
  function resetChat() {
    hint('');
    clist.innerHTML = '';
    chat.classList.remove('is-closed', 'has-composer', 'has-sheet');
    $$('.csheet', chat).forEach(s => s.classList.remove('is-on'));
    $$('.cstar', chat).forEach(s => s.classList.remove('is-on'));
    const f = $('#chat-field');
    f.textContent = "Tell us what's wrong";
    f.classList.remove('is-typed');
    $('#chat-send').classList.remove('is-ready');
  }
  function openChat() {
    resetChat();
    chat.classList.add('is-on');
    chat.setAttribute('aria-hidden', 'false');
    runChat();
  }
  $('#chat-back').addEventListener('click', () => {
    chatRun++;
    hint('');
    chat.classList.remove('is-on');
    chat.setAttribute('aria-hidden', 'true');
    setTimeout(resetChat, 500);
  });
  // Topic sheet: Wallet is the flow's choice; the other rows are inert
  $('#csheet-topics').addEventListener('click', e => {
    const t = e.target.closest('.ctopic.is-active');
    if (!t) return;
    t.classList.add('is-on');
    $('#ctopic-go').disabled = false;
    hint('Tap Continue', $('#ctopic-go'));
  });
  $('#cmap-back').addEventListener('click', () => openSheet('csheet-centres'));
  // Rating: one rating, tapped stars fill warning/default
  $('#chat-stars').addEventListener('click', e => {
    const s = e.target.closest('.cstar');
    if (!s || $('.cstar.is-on', chat)) return;
    const n = +s.dataset.star;
    $$('.cstar', chat).forEach((x, k) => x.classList.toggle('is-on', k < n));
  });
  // ---- Support: topics start a chat; Bike issue runs the J flow ----
  $$('.topic').forEach(t => t.addEventListener('click', () => {
    if (t.textContent.trim() === 'Bike issue') openChat();
    else say(`${t.textContent.trim()} chat opens here (next round)`);
  }));
  }
  $('.tickets-chip').addEventListener('click', () => say('All tickets opens here (next round)'));

  // ---- Prototype settings (debug menu), opened from the Spiro logo on Home ----
  // Each component type has its own settings group. Saved on this device only.
  const dbg = $('#dbg');
  const dbgBody = $('#dbg-body');
  const GROUPS = [
    { title: 'Hero', type: 'radio', key: 'vehicle', options: [
      ['parked', 'Parked · 78%', 'Default'], ['running', 'Running · 7%', 'Low battery'],
      ['booked', 'Service booked', 'SV1 · take it to the centre'], ['otp', 'Service booked · OTP', 'SV2 · share the code at the centre'],
      ['estimate', 'Estimate ready', 'SV3 · approve in the hero'], ['servicing', 'Being serviced', 'SV4 · ready today by 5:00 pm'],
      ['pickup', 'Ready for pickup', 'SV5 · directions in the hero']] },
    { title: 'Bike connection', type: 'seg', key: 'connection', note: 'Offline adds the toast. Offline to Online plays Back online', options: [['online', 'Online'], ['soft', 'Offline'], ['hard', 'Hard offline']] },
    { title: 'Replay', type: 'action', items: [['backonline', 'Bike comes back online', 'Offline toast, then the green Back online toast tucks in']] },
    { title: 'For you offers', type: 'seg', key: 'offers', note: 'One offer shows the hero card', options: [['1', '1 · hero'], ['2', '2'], ['3', '3']] },
    { title: 'Bottom nav', type: 'seg', key: 'nav', note: 'Wallet tab is W1 8361:22974', options: [['now', 'Now'], ['wallet', 'Wallet tab']] },
    { title: 'Offer strip', type: 'radio', key: 'offerStrip', note: 'Postpaid as a strip; For you drops it', options: [
      ['off', 'Off', 'Default · Home as it is'], ['attention', 'Under Needs attention', 'S1 8186:27451'],
      ['foryou', 'Under For you', 'S2 8186:27738'], ['nearby', 'Under Nearby', 'S3 8186:28013']] },
    { title: 'Needs attention', type: 'toggles', key: 'attention', note: 'Hidden when all are off',
      items: ATTENTION.map(a => [a.key, a.title, a.detail]) },
    { title: 'Bottom strip (backup)', type: 'seg', key: 'stripOn', note: 'Removed from Home 2026-12-10', options: [['off', 'Off'], ['on', 'On']] },
    { title: 'Bottom strip tiles', type: 'toggles', key: 'strip', note: 'Only with the strip on. One tile fills the row',
      items: STRIP.map(t => [t.key, t.title, `Trailing: ${t.trailing}`]) },
    { title: 'App open', type: 'radio', key: 'appOpen', note: 'A sheet after Home loads', options: [
      ['none', 'Nothing', 'Home only'], ['rate', 'Rate your last swap', 'F1 · Not now leaves it in the strip (strip on)'],
      ['service', 'Rate a finished service', 'F2'], ['offer', 'An offer', 'F3 · Refer & Earn']] },
  ];
  // The menu edits a draft; Apply saves it and reopens the app (splash, then Home loading).
  let draft = clone(settings);
  function renderDebug() {
    const settings = draft;
    dbgBody.innerHTML = GROUPS.map(g => {
      const head = `<p class="label-12">${g.title.toUpperCase()}${g.note ? ` · ${g.note}` : ''}</p>`;
      if (g.type === 'radio') {
        return `<div class="dbg-group">${head}<div class="dbg-list">${g.options.map(([v, l, d]) =>
          `<button class="dbg-row dbg-radio" role="radio" aria-checked="${settings[g.key] === v}" data-key="${g.key}" data-val="${v}">
            <span class="dbg-row-text"><span class="heading-14">${l}</span><span class="body-14">${d}</span></span><span class="dbg-check"></span></button>`).join('')}</div></div>`;
      }
      if (g.type === 'action') {
        return `<div class="dbg-group">${head}<div class="dbg-list">${g.items.map(([k, l, d]) =>
          `<button class="dbg-row" data-action="${k}"><span class="dbg-row-text"><span class="heading-14">${l}</span><span class="body-14">${d}</span></span></button>`).join('')}</div></div>`;
      }
      if (g.type === 'seg') {
        return `<div class="dbg-group">${head}<div class="dbg-seg">${g.options.map(([v, l]) =>
          `<button class="heading-14${settings[g.key] === v ? ' is-on' : ''}" data-key="${g.key}" data-val="${v}">${l}</button>`).join('')}</div></div>`;
      }
      return `<div class="dbg-group">${head}<div class="dbg-list">${g.items.map(([k, l, d]) =>
        `<button class="dbg-row" role="switch" aria-checked="${!!settings[g.key][k]}" data-group="${g.key}" data-item="${k}">
          <span class="dbg-row-text"><span class="heading-14">${l}</span><span class="body-14">${d}</span></span><span class="dbg-switch"></span></button>`).join('')}</div></div>`;
    }).join('');
  }
  dbgBody.addEventListener('click', e => {
    const act = e.target.closest('[data-action]');
    if (act) { replayBackOnline(); return; }
    const seg = e.target.closest('.dbg-seg button, .dbg-radio');
    const row = e.target.closest('.dbg-row');
    if (seg) { draft[seg.dataset.key] = seg.dataset.val; }
    else if (row) { const g = draft[row.dataset.group]; g[row.dataset.item] = !g[row.dataset.item]; }
    else return;
    renderDebug();
  });
  $('#dbg-reset').addEventListener('click', () => { draft = clone(DEFAULTS); renderDebug(); });
  // Back to Home at the top, so the hero is in view
  function toHomeTop() {
    if (current !== 'home') $('.tab[data-tab="home"]').click();
    screen.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function replayBackOnline() {
    closeDebug();
    toHomeTop();
    settings.connection = 'soft';
    renderVehicle();
    clearTimeout(tuckTimer);
    tuckTimer = setTimeout(backOnline, 1200);
  }
  $('#dbg-apply').addEventListener('click', () => {
    // Offline or Hard offline to Online, with nothing else changed: play Back online on Home instead of reopening the app
    const reconnect = settings.connection !== 'online' && draft.connection === 'online'
      && JSON.stringify({ ...draft, connection: 0 }) === JSON.stringify({ ...settings, connection: 0 });
    closeDebug();
    if (reconnect) { toHomeTop(); tuckTimer = setTimeout(backOnline, 450); return; }
    settings = clone(draft); save(); setTimeout(launch, 250);
  });
  const openDebug = () => { draft = clone(settings); renderDebug(); dbg.classList.add('is-on'); dbg.setAttribute('aria-hidden', 'false'); };
  const closeDebug = () => { dbg.classList.remove('is-on'); dbg.setAttribute('aria-hidden', 'true'); };
  $('#avatar').addEventListener('click', openDebug);

  // ---- App opening: splash Lottie, then Home loading (Generic Idle bike + shimmer), then content ----
  // Runs when the prototype opens and after Apply in the settings menu.
  const launchEl = $('#launch');
  const homeView = $('#view-home');
  const LOADING_MS = 1400;
  let splash = null, splashReady = null, idleBike = null, launchTimer = null;
  if (window.lottie) {
    splash = lottie.loadAnimation({ container: $('#launch-anim'), renderer: 'svg', loop: false, autoplay: false,
      path: 'assets/lottie/splash.json', rendererSettings: { preserveAspectRatio: 'xMidYMid slice' } });
    splashReady = new Promise(res => { splash.addEventListener('DOMLoaded', res); splash.addEventListener('data_failed', res); });
    idleBike = lottie.loadAnimation({ container: $('#bike-loading'), renderer: 'svg', loop: true, autoplay: false,
      path: 'assets/lottie/bike-idle.json' });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const LINE_FRAME = 60; // the white line, full height: the doors take over from here
  const openDoors = () => {
    launchEl.classList.add('is-opening');
    void launchEl.offsetWidth; // commit the closed doors before they part (rAF is throttled in background tabs)
    launchEl.classList.add('is-open');
    return wait(440);
  };
  function playSplash() {
    if (!splash) return wait(900).then(openDoors); // Lottie did not load (offline): first frame, then open
    return Promise.race([splashReady, wait(6000)]).then(() => new Promise(res => {
      if (!splash.isLoaded) return res();
      launchEl.classList.add('is-ready');
      const done = () => { splash.removeEventListener('complete', done); res(); };
      splash.addEventListener('complete', done);
      splash.playSegments([0, LINE_FRAME], true);
    })).then(openDoors);
  }
  // ---- App open sheets (F1–F3), shown once Home has loaded ----
  const aopen = $('#aopen');
  const aSheet = $('#aopen-sheet');
  const X = '<button class="sheet-x" data-aopen-close aria-label="Not now"><img src="assets/fu-x.svg" width="20" height="20" alt=""></button>';
  const RATE = {
    rate: { icon: 'icon-swap-24.svg', title: 'How was your swap?', sub: 'Ngara Swap Station · today, 09:12' },
    service: { icon: 'wrench-filled.svg', title: 'How was the service?', sub: 'Stima Plaza Service Centre · 26 Mar 2026' },
  };
  // Rental dues sheet (More Y11 7898:27229): Pay Later's D6 clear-dues sheet. Wallet KES 50 ticked, M-PESA picked.
  const PAY_HTML = `
      <div class="pay">
        <div class="pay-head">
          <div><p class="pay-title heading-24"><span>Rental dues</span><span>KES 1,450</span></p>
          <button class="pay-break body-16" data-pay="break">View breakdown <i></i></button></div>
          <div class="pay-div"></div>
        </div>
        <button class="pay-opt is-on" data-pay="wallet"><img src="assets/wallet.svg" alt=""><span class="pay-opt-text"><span class="button-16">Use wallet balance</span><span class="body-14">KES 50</span></span><span class="pay-box"></span></button>
        <div class="pay-group"><p class="heading-16">Payment Method</p>
          <div class="pay-opts">
            <button class="pay-opt is-on" data-pay="method" data-name="M-PESA" data-help="M-Pesa"><img src="assets/pay-mpesa.png" alt=""><span class="pay-opt-text"><span class="button-16">M-PESA</span></span><span class="pay-radio"></span></button>
            <button class="pay-opt" data-pay="method" data-name="Airtel Money" data-help="Airtel Money"><img src="assets/pay-airtel.svg" alt=""><span class="pay-opt-text"><span class="button-16">Airtel Money</span></span><span class="pay-radio"></span></button>
          </div>
        </div>
        <div class="pay-group"><p class="heading-16">Enter Mobile Number</p>
          <div class="pay-phone"><button class="pay-cc heading-16" data-pay="cc"><span class="flag">🇰🇪</span>+254<i></i></button><input class="pay-num heading-16" type="tel" inputmode="tel" value="1234 678901" aria-label="Mobile number"></div>
          <p class="pay-help body-12">Enter the mobile number linked to your <span id="pay-help">M-Pesa</span> account</p>
        </div>
        <button class="pay-go button-18" data-pay="go">Pay KES 1,400</button>
      </div>`;
  let aKind = null;
  function showAppOpen(kind) {
    aKind = kind;
    const r = RATE[kind];
    const pay = kind === 'pay';
    aopen.classList.toggle('is-pay', pay);
    aSheet.classList.toggle('is-pay', pay);
    aSheet.setAttribute('aria-label', pay ? 'Rental dues' : r ? r.title : 'Offer');
    aSheet.classList.toggle('is-offer', !r && !pay);
    aSheet.innerHTML = X + (pay ? PAY_HTML : r ? `
      <div class="ao-rate">
        <span class="ao-ic"><span style="--icon:url(assets/${r.icon})"></span></span>
        <div class="ao-text"><p class="heading-18">${r.title}</p><p class="body-14">${r.sub}</p></div>
        <div class="ao-stars">${[1, 2, 3, 4, 5].map(n => `<button class="ao-star" data-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}"><img src="assets/star-36.svg" alt=""></button>`).join('')}</div>
        <p class="ao-hint body-12">Tap a star to rate</p>
      </div>` : `
      <div class="ao-offer">
        <div class="ao-art"><img src="assets/offer-refer.png" alt=""></div>
        <div class="ao-body">
          <div class="ao-head"><p class="heading-24">Ride with a friend,<br>get 5 free swaps</p><p class="body-16">Bring a rider to Spiro. When they get their bike and make their first swap, 5 free swaps land in your wallet.</p></div>
          <button class="ao-cta button-18">Refer now</button>
        </div>
      </div>`);
    aopen.classList.add('is-on');
    aopen.setAttribute('aria-hidden', 'false');
  }
  function closeAppOpen(notNow) {
    if (!aopen.classList.contains('is-on')) return;
    aopen.classList.remove('is-on');
    aopen.setAttribute('aria-hidden', 'true');
    // F4: "Not now" on the swap rating leaves it waiting in the bottom strip
    if (notNow && aKind === 'rate' && settings.stripOn === 'on' && !settings.strip.rate) { settings.strip.rate = true; save(); setTimeout(renderStrip, 300); }
  }
  aopen.addEventListener('click', e => {
    const star = e.target.closest('.ao-star');
    if (star) {
      const n = +star.dataset.star;
      $$('.ao-star', aSheet).forEach((s, k) => { s.classList.toggle('is-on', k < n); $('img', s).src = `assets/${k < n ? 'star-filled' : 'star-36'}.svg`; });
      say(`Thanks! You rated ${n} of 5`);
      setTimeout(() => closeAppOpen(false), 700);
      return;
    }
    if (e.target.closest('.ao-cta')) { say('Refer flow opens here (next round)'); closeAppOpen(false); return; }
    const pb = e.target.closest('[data-pay]');
    if (pb) {
      const k = pb.dataset.pay;
      if (k === 'wallet') { pb.classList.toggle('is-on'); $('.pay-go', aSheet).textContent = `Pay KES ${pb.classList.contains('is-on') ? '1,400' : '1,450'}`; }
      if (k === 'method') { $$('[data-pay="method"]', aSheet).forEach(o => o.classList.toggle('is-on', o === pb)); $('#pay-help').textContent = pb.dataset.help; }
      if (k === 'break') say('Breakdown opens here (next round)');
      if (k === 'cc') say('Country codes open here (next round)');
      if (k === 'go') say(`Payment opens ${$('[data-pay="method"].is-on', aSheet).dataset.name} here (next round)`);
      return;
    }
    if (e.target.closest('[data-aopen-close]')) closeAppOpen(true);
  });

  let launchRun = 0;
  function launch() {
    const run = ++launchRun; // a newer Apply wins over a launch still playing
    clearTimeout(launchTimer);
    // Back to Home, at the top, with the bar full size
    if (current !== 'home') $('.tab[data-tab="home"]').click();
    screen.scrollTop = 0;
    bar.classList.remove('is-scrolled');
    appbar.classList.remove('is-scrolled');
    homeView.classList.remove('is-reveal');
    homeView.classList.add('is-loading');
    resetFind();
    closeAppOpen(false);
    renderHome();
    renderVehicle('loading');
    if (idleBike) idleBike.play();
    launchEl.classList.remove('is-ready', 'is-opening', 'is-open');
    launchEl.classList.add('is-on');
    playSplash().then(() => {
      if (run !== launchRun) return;
      launchEl.classList.remove('is-on', 'is-opening', 'is-open', 'is-ready');
      launchTimer = setTimeout(() => {
        // Ghost → Parked dissolve, 0.4 s ease-out, in the same box. Parked riders land on their real state at once;
        // anyone else lands on Parked first, then the normal state change follows.
        const parked = settings.vehicle === 'parked';
        renderVehicle(parked ? undefined : 'settle');
        homeView.classList.add('is-xfade');
        homeView.classList.remove('is-loading');
        homeView.classList.add('is-reveal');
        setTimeout(() => {
          homeView.classList.remove('is-xfade');
          if (idleBike) idleBike.pause();
          if (!parked && run === launchRun) renderVehicle();
        }, 420);
        setTimeout(() => homeView.classList.remove('is-reveal'), 500);
        if (settings.appOpen !== 'none') launchTimer = setTimeout(() => { if (run === launchRun) showAppOpen(settings.appOpen); }, 650);
      }, LOADING_MS);
    });
  }
  launch();

  $$('[data-close]', dbg).forEach(el => el.addEventListener('click', closeDebug));
})();

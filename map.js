// Find us live map (2026-12-10): the website's Find us map, borrowed. MapLibre GL with the
// OpenFreeMap Positron style (keyless, as in Framer Caude framer/MultiLocationMap.tsx) and the
// website's station data (map_payload RPC), cut to the Nairobi metro in data/nairobi-stations.js.
// The prototype's own pins (fpin-named, the big pin, the Lottie pins) sit on top as DOM and follow
// the map. If MapLibre or WebGL is missing, Find us keeps the static map images and old pins.
(() => {
  const D = window.NAIROBI_STATIONS;
  const box = document.getElementById('fmap-live');
  const fmap = document.getElementById('fmap');
  if (!D || !box || !fmap || !window.maplibregl) return;
  let map;
  try {
    {
      map = new maplibregl.Map({
        container: box,
        style: 'https://tiles.openfreemap.org/styles/positron',
        center: [D.rider.lng, D.rider.lat],
        zoom: 13.6,
        minZoom: 10.5,
        maxZoom: 18,
        maxBounds: [[36.45, -1.55], [37.25, -0.95]], // Nairobi metro, with room to pan
        attributionControl: false, // internal prototype, not public (Ronak, 2026-12-10)
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        renderWorldCopies: false,
      });
    }
  } catch (e) { map = null; }
  if (!map) return;
  map.touchZoomRotate.disableRotation();
  // The rider sits where Figma drew them (centre + 30, 17), so pan the view by that much
  map.panBy([-30, -17], { duration: 0 });
  map.on('load', () => fmap.classList.add('is-live'));

  // Charging is ours (not in the website data): placed at the three places the old list named
  const CHARGING_AT = { 'Stima Plaza': [-1.2737, 36.8234], Ngara: [-1.2753, 36.8225], Pangani: [-1.2725, 36.8332] };
  let stations = null;

  // app.js hands its CATS and STATIONS over; real stations replace the made-up ones
  function adopt(CATS, STATIONS) {
    ['swap', 'service'].forEach(k => {
      STATIONS[k] = D[k].map(s => ({ name: s.name, addr: s.addr, open: s.open, dist: s.dist, a: s.a, mins: s.mins, hours: s.hours, lat: s.lat, lng: s.lng }));
    });
    STATIONS.charging.forEach(s => {
      const at = Object.keys(CHARGING_AT).find(k => s.name.startsWith(k)) || 'Ngara';
      [s.lat, s.lng] = CHARGING_AT[at];
    });
    stations = STATIONS;
  }

  const pinsEl = document.getElementById('fpins');
  const rider = fmap.querySelector('.frider');
  const big = fmap.querySelector('.fpin-big');
  const lottieBox = fmap.querySelector('.fpin-lottie');
  let pins = [], picked = null, lottieDx = null;
  // Short pin labels, as Figma's area names: "Kilimani - Shujaa Mall" › Kilimani, "Westlands 2 (fofo)" › Westlands
  const short = n => n.replace(/\s*\([^)]*\)/g, '').split(' - ')[0].replace(/\s+(fofo|mega|junction)$/i, '').replace(/\s+\d+(\s+fofo)?$/i, '').replace(/\s+fofo$/i, '').trim();

  function renderPins(cat) {
    const list = stations[cat];
    pinsEl.innerHTML = list.map((s, i) =>
      `<span class="fpin-named" data-i="${i}" data-name="${s.name.replace(/"/g, '&quot;')}"><span class="fpin-icon"><img src="assets/fpin-named.svg" alt=""><span class="pin-dot"></span></span><span class="fpin-label">${short(s.name)}</span></span>`).join('');
    pins = [...pinsEl.children].map(el => ({ el, s: list[+el.dataset.i], w: Math.round(el.getBoundingClientRect().width / (box.getBoundingClientRect().width / box.clientWidth || 1)), h: el.offsetHeight }));
    picked = null;
    place();
    labels();
  }

  // Each pin: the point is the bottom of its 24px icon (the teardrop's tip)
  function place() {
    const W = box.clientWidth, H = box.clientHeight;
    for (const p of pins) {
      const pt = map.project([p.s.lng, p.s.lat]);
      p.x = pt.x; p.y = pt.y;
      const off = pt.x < -80 || pt.x > W + 80 || pt.y < -40 || pt.y > H + 60;
      if (off !== p.off) { p.off = off; p.el.style.display = off ? 'none' : ''; }
      if (!off) { p.el.style.left = `${Math.round(pt.x - p.w / 2)}px`; p.el.style.top = `${Math.round(pt.y - 24)}px`; } // whole px: crisp labels
    }
    const r = map.project([D.rider.lng, D.rider.lat]);
    rider.style.left = `${r.x}px`;
    rider.style.top = `${r.y}px`;
    if (picked) {
      big.style.left = `${picked.x - 30}px`;
      big.style.top = `${picked.y - 60}px`; // as app.js: 18 left and 36 up of the 24px icon
      if (lottieDx) { lottieBox.style.left = `${parseFloat(picked.el.style.left) + lottieDx[0]}px`; lottieBox.style.top = `${parseFloat(picked.el.style.top) + lottieDx[1]}px`; }
    }
  }
  // As Figma M1: every pin shown carries its label. Where pin + label would overlap a nearer one, the farther
  // pin steps back until you zoom in. The picked pin always stays.
  function labels() {
    const taken = [];
    const hit = a => taken.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
    const order = pins.filter(p => !p.off).sort((a, b) => (b === picked) - (a === picked));
    for (const p of order) {
      const r = [p.x - p.w / 2 - 3, p.y - 27, p.x + p.w / 2 + 3, p.y - 24 + p.h + 3];
      const ok = p === picked || !hit(r);
      p.el.classList.toggle('is-crowded', !ok);
      if (ok) taken.push(r);
    }
  }
  // White ring on the moving pin: a Ring layer inside the pin Lotties (2026-12-11), so it moves and thins with the head frame for frame.
  map.on('move', () => { if (pins.length) place(); });
  map.on('moveend', () => { if (pins.length) labels(); });
  new ResizeObserver(() => { map.resize(); if (pins.length) { place(); labels(); } }).observe(box);

  // Station detail: keep the picked pin and its big pin together, and bring it into view above the sheet
  function focus(el) {
    picked = pins.find(p => p.el === el) || null;
    if (!picked) return;
    lottieDx = lottieBox.classList.contains('is-on') ? [parseFloat(lottieBox.style.left) - parseFloat(el.style.left), parseFloat(lottieBox.style.top) - parseFloat(el.style.top)] : null; // exact, not offsetLeft's rounded px
    place();
    const want = [box.clientWidth / 2, 230]; // clear of the detail sheet
    map.easeTo({ center: map.unproject([picked.x - want[0] + box.clientWidth / 2, picked.y - want[1] + box.clientHeight / 2]), duration: 500, easing: t => 1 - Math.pow(1 - t, 3) });
  }

  window.NairobiMap = { map, adopt, renderPins, focus };
})();

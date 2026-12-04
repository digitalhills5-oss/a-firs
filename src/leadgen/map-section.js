/**
 * map-section.js — leadgen map block: level tabs (Локация / Инфраструктура / Генплан),
 * places list, «Подробнее» card.
 *
 * The supplied map images are layered on a pannable canvas.
 *
 * Tabs follow the WAI-ARIA tabs pattern: ←/→/Home/End move between tabs and activate them.
 * Each map level keeps its own framing during the camera transition.
 */

const LEVELS = ['location', 'infra', 'genplan'];

function initMapPan(map) {
  const viewport = map.querySelector('[data-map-viewport]');
  let x = 0;
  let y = 0;
  let drag = null;

  function move(nextX, nextY) {
    const maxX = viewport.clientWidth * 0.08;
    const maxY = viewport.clientHeight * 0.08;
    x = Math.max(-maxX, Math.min(nextX, maxX));
    y = Math.max(-maxY, Math.min(nextY, maxY));
    map.style.setProperty('--map-x', `${x}px`);
    map.style.setProperty('--map-y', `${y}px`);
  }

  viewport.addEventListener('keydown', (event) => {
    if (event.target !== viewport) return;
    const delta = { ArrowLeft: [-32, 0], ArrowRight: [32, 0], ArrowUp: [0, -32], ArrowDown: [0, 32] }[event.key];
    if (!delta) return;
    event.preventDefault();
    move(x + delta[0], y + delta[1]);
  });
  viewport.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    drag = { startX: event.clientX - x, startY: event.clientY - y };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', (event) => {
    if (drag && event.isPrimary) move(event.clientX - drag.startX, event.clientY - drag.startY);
  });
  viewport.addEventListener('lostpointercapture', () => { drag = null; });
  viewport.addEventListener('dragstart', (event) => event.preventDefault());
}

export function initMapSection({ gsap } = {}) {
  const map = document.querySelector('[data-map]');
  if (!map) return null;
  const section = map.closest('.map-section');
  const viewport = map.querySelector('[data-map-viewport]');
  const tabs = [...section.querySelectorAll('[data-map-tab]')];
  const layers = [...map.querySelectorAll('[data-map-layer]')];
  const infos = [...section.querySelectorAll('[data-map-info]')];
  const list = map.querySelector('[data-map-list]');
  const pins = map.querySelector('[data-map-pins]');
  const routeButtons = [...map.querySelectorAll('[data-map-route]')];
  let level = map.dataset.level || 'location';
  let shownLevel = level;
  let camera;
  let selection = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  initMapPan(map);
  map.dataset.view = shownLevel;
  let mapStarted = false;
  let mapInView = false;
  let headingReady = true;

  function loadLayer(target = level) {
    const image = layers.find((layer) => layer.dataset.mapLayer === target)?.querySelector('img[data-src]');
    if (image && !image.hasAttribute('src')) {
      image.loading = 'eager';
      if (image.dataset.srcset) image.srcset = image.dataset.srcset;
      image.src = image.dataset.src;
    }
    return image;
  }

  function displayLevel(next, animate) {
    if (shownLevel === next) return;
    const previous = shownLevel;
    const incoming = layers.find((layer) => layer.dataset.mapLayer === next);
    shownLevel = next;
    map.dataset.view = next;
    if (list) list.inert = next !== 'infra';
    if (pins) pins.inert = next !== 'infra';
    camera?.kill();

    const opacity = layers.map((layer) => Number(getComputedStyle(layer).opacity));
    layers.forEach((layer) => {
      const active = layer === incoming;
      layer.classList.toggle('map__layer--active', active);
      layer.setAttribute('aria-hidden', String(!active));
    });

    const clearCamera = () => gsap?.set(layers, { clearProps: 'transform,opacity,zIndex' });
    if (!gsap || reduce.matches || !animate) {
      clearCamera();
      return;
    }

    const forward = LEVELS.indexOf(next) > LEVELS.indexOf(previous);
    const fromLocation = previous === 'location';
    const outgoing = layers.filter((layer, i) => layer !== incoming && opacity[i] > 0.01);
    gsap.set(layers, { opacity: (i) => opacity[i], zIndex: (i, layer) => layer === incoming ? 2 : 1 });
    if (opacity[layers.indexOf(incoming)] < 0.01) {
      gsap.set(incoming, { x: 0, y: 0, scale: forward ? 0.9 : 1.24 });
    }

    camera = gsap.timeline({ onComplete: clearCamera });
    if (outgoing.length) {
      camera.to(outgoing, {
        scale: forward ? (fromLocation ? 1.62 : 1.4) : 0.83,
        x: viewport.clientWidth * (forward ? 0.035 : -0.035),
        y: viewport.clientHeight * (forward ? (fromLocation ? 0.20 : 0.085) : -0.085),
        duration: 0.68,
        ease: 'power2.inOut',
      }, 0).to(outgoing, { opacity: 0, duration: 0.43, ease: 'power2.inOut' }, 0.23);
    }
    camera.to(incoming, { scale: 1, x: 0, y: 0, duration: 0.56, ease: 'power2.out' }, 0.18)
      .to(incoming, { opacity: 1, duration: 0.43, ease: 'power2.inOut' }, 0.23);
  }

  function showMap() {
    if (mapStarted) return;
    mapStarted = true;
    const image = loadLayer();
    const reveal = () => map.classList.replace('is-reveal-pending', 'is-revealed');
    if (image?.decode) image.decode().then(reveal, reveal);
    else reveal();
  }

  function showWhenReady() {
    if (mapInView && headingReady) showMap();
  }

  map.classList.add('is-reveal-pending');
  map.addEventListener('focusin', showMap, { once: true });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      mapInView = entry.isIntersecting;
      showWhenReady();
      if (mapStarted) observer.disconnect();
    });
    observer.observe(map);
  } else {
    showMap();
  }

  const intro = document.querySelector('[data-map-intro]');
  const head = intro?.querySelector('.map-section__head');
  if (head && gsap) {
    gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
      headingReady = false;
      const timeline = gsap.timeline({
        defaults: { ease: 'power2.out' },
        scrollTrigger: {
          trigger: intro,
          start: 'top 23%',
          end: () => `+=${Math.round(Math.max(240, window.innerHeight * 0.42))}`,
          pin: head,
          pinSpacer: intro,
          scrub: true,
        },
      });
      timeline.from(head.querySelectorAll('.reveal-line__inner'), { yPercent: 110, duration: 0.34, stagger: 0.1 }, 0)
        .from(head.querySelector('.map-section__lead'), { y: 12, autoAlpha: 0, duration: 0.24 }, 0.3)
        .to({}, { duration: 0.46 }, 0.54)
        .call(() => { headingReady = true; showWhenReady(); }, [], 1);
      return () => { headingReady = true; showWhenReady(); };
    });
  }

  function setLevel(next, { focus = false } = {}) {
    if (!LEVELS.includes(next)) return;
    level = next;
    map.dataset.level = next;
    tabs.forEach((t) => {
      const on = t.dataset.mapTab === next;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      t.classList.toggle('map-panel__tab--active', on);
      if (on && focus) t.focus();
    });
    infos.forEach((panel) => {
      const hidden = panel.dataset.mapInfo !== next;
      panel.setAttribute('aria-hidden', String(hidden));
      panel.inert = hidden;
    });
    const request = ++selection;
    if (mapStarted) {
      const image = loadLayer(next);
      const ready = () => { if (request === selection) displayLevel(next, !focus); };
      if (image?.decode) image.decode().then(ready, ready);
      else ready();
    } else {
      displayLevel(next, false);
    }
    map.dispatchEvent(new CustomEvent('map:level', { detail: { level: next } }));
  }

  tabs.forEach((t) => t.addEventListener('click', () => setLevel(t.dataset.mapTab)));
  routeButtons.forEach((button) => button.addEventListener('click', () => {
    map.dataset.route = button.dataset.mapRoute;
    routeButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
  }));
  section.querySelector('.map-panel__tabs')?.addEventListener('keydown', (e) => {
    const i = LEVELS.indexOf(level);
    const keys = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: LEVELS.length - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    setLevel(LEVELS[(keys[e.key] + LEVELS.length) % LEVELS.length], { focus: true });
  });

  const placeControls = [...map.querySelectorAll('[data-place]')];
  let highlightFrame;
  function updatePlaceHighlight() {
    cancelAnimationFrame(highlightFrame);
    highlightFrame = requestAnimationFrame(() => {
      const pointed = map.querySelector('[data-place]:hover');
      const focused = map.querySelector('[data-place]:focus-visible');
      const place = (pointed || focused)?.dataset.place;
      placeControls.forEach((control) => {
        control.classList.toggle('is-highlighted', control.dataset.place === place);
      });
    });
  }
  ['pointerover', 'pointerout', 'focusin', 'focusout'].forEach((event) => {
    map.addEventListener(event, updatePlaceHighlight);
  });

  // «Подробнее» card: show only the requested place.
  const modal = document.getElementById('modal-place');
  modal?.addEventListener('modal:open', (e) => {
    const id = e.detail.context?.place;
    let title = '';
    modal.querySelectorAll('[data-place-detail]').forEach((a) => {
      const on = a.dataset.placeDetail === id;
      a.hidden = !on;
      if (on) title = a.querySelector('.place-card__title')?.textContent || '';
    });
    const t = modal.querySelector('[data-place-title]');
    if (t && title) t.textContent = `Подробнее: ${title}`;
  });

  document.querySelectorAll('a[href="#location"], a[href="#genplan"]').forEach((link) => {
    link.addEventListener('click', () => setLevel(link.hash === '#genplan' ? 'genplan' : 'location'));
  });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#genplan') setLevel('genplan');
    if (location.hash === '#location') setLevel('location');
  });
  setLevel(location.hash === '#genplan' ? 'genplan' : level);

  return {
    setLevel,
    getLevel: () => level,
  };
}

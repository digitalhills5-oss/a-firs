/**
 * carousel.js — full-width carousel, one slide per screen, the neighbour peeks in.
 *
 * Markup (slides and their texts are in HTML; JS only moves the track):
 *   <section class="carousel" data-carousel aria-roledescription="карусель" aria-label="Свободные дома">
 *     <div class="carousel__viewport">
 *       <div class="carousel__track">
 *         <article class="carousel__slide" aria-roledescription="слайд" aria-label="1 из 5">…</article>
 *       </div>
 *     </div>
 *     <button class="carousel__arrow carousel__arrow--prev" data-carousel-prev aria-label="Предыдущий дом">…</button>
 *     <button class="carousel__arrow carousel__arrow--next" data-carousel-next aria-label="Следующий дом">…</button>
 *     <div class="carousel__dots" data-carousel-dots></div>   // dots generated if empty
 *     <p class="visually-hidden" aria-live="polite" data-carousel-live></p>
 *   </section>
 *
 * Geometry (CSS): slide width = 100% − var(--carousel-peek) − gap. The track is aligned to the
 * active slide's left edge and clamped, so the next slide peeks on the right and on the last
 * slide the previous one peeks on the left.
 * Input: arrows, dots, ←/→/Home/End when focus is inside, swipe/drag with pointer events
 * (touch, pen, mouse; vertical page scroll stays native through touch-action: pan-y),
 * click/tap on a peeking slide moves to it. Inactive slides are `inert`, so Tab never lands
 * off-screen. A drag never fires the click of a link/button inside the slide.
 * Live region announces «Дом 2 из 5: <aria-label of slide heading>» (data-live-template).
 *
 * API: initCarousel(el, { loop = false }) -> { go(i), next(), prev(), index(), update() }
 * Events: 'carousel:change' on the root (detail: { index, slide }).
 */

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initCarousel(root, { loop = false } = {}) {
  if (!root || root._carousel) return root?._carousel;
  const viewport = root.querySelector('.carousel__viewport');
  const track = root.querySelector('.carousel__track');
  const slides = [...track.children];
  const prevBtn = root.querySelector('[data-carousel-prev]');
  const nextBtn = root.querySelector('[data-carousel-next]');
  const dotsWrap = root.querySelector('[data-carousel-dots]');
  const live = root.querySelector('[data-carousel-live]');
  const total = slides.length;
  let index = 0;
  let offset = 0;

  // Dots
  let dots = dotsWrap ? [...dotsWrap.querySelectorAll('button')] : [];
  if (dotsWrap && !dots.length) {
    slides.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'carousel__dot';
      const name = s.dataset.title || `${i + 1}`;
      b.setAttribute('aria-label', `${dotsWrap.dataset.label || 'Слайд'} ${i + 1}: ${name}`);
      dotsWrap.append(b);
    });
    dots = [...dotsWrap.querySelectorAll('button')];
  }

  slides.forEach((s, i) => {
    s.setAttribute('role', 'group');
    s.setAttribute('aria-roledescription', s.getAttribute('aria-roledescription') || 'слайд');
    if (!s.getAttribute('aria-label')) s.setAttribute('aria-label', `${i + 1} из ${total}`);
    s.querySelectorAll('img').forEach((img) => { img.draggable = false; });
  });

  // Track is position: relative, so offsetLeft is measured from the track (includes its padding).
  // The active slide sits at the left gutter; the last one is clamped to the right gutter,
  // so the previous slide peeks on the left.
  function maxOffset() {
    const pad = slides[0].offsetLeft;
    const last = slides[total - 1];
    return Math.max(0, last.offsetLeft + last.offsetWidth - viewport.clientWidth + pad);
  }
  function targetOffset(i) {
    return Math.min(slides[i].offsetLeft - slides[0].offsetLeft, maxOffset());
  }

  function setTranslate(x, animate) {
    track.style.transition = animate && !reduce() ? '' : 'none';
    track.style.transform = `translate3d(${-x}px, 0, 0)`;
  }

  function render({ animate = true, announce = true } = {}) {
    offset = targetOffset(index);
    setTranslate(offset, animate);
    slides.forEach((s, i) => {
      const active = i === index;
      s.classList.toggle('carousel__slide--active', active);
      s.inert = !active;
      s.setAttribute('aria-hidden', String(!active));
    });
    dots.forEach((d, i) => {
      d.classList.toggle('carousel__dot--active', i === index);
      if (i === index) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });
    if (prevBtn) prevBtn.disabled = !loop && index === 0;
    if (nextBtn) nextBtn.disabled = !loop && index === total - 1;
    root.dataset.position = index === 0 ? 'start' : index === total - 1 ? 'end' : 'middle';
    if (announce && live) {
      const tpl = live.dataset.liveTemplate || '{n} из {total}: {title}';
      live.textContent = tpl.replace('{n}', index + 1).replace('{total}', total).replace('{title}', slides[index].dataset.title || '');
    }
    root.dispatchEvent(new CustomEvent('carousel:change', { detail: { index, slide: slides[index] } }));
  }

  function go(i, opts) {
    const next = loop ? (i + total) % total : Math.max(0, Math.min(total - 1, i));
    const changed = next !== index;
    index = next;
    render({ ...opts, announce: changed });
  }

  prevBtn?.addEventListener('click', (e) => go(index - 1, { animate: e.detail > 0 }));
  nextBtn?.addEventListener('click', (e) => go(index + 1, { animate: e.detail > 0 }));
  dots.forEach((d, i) => d.addEventListener('click', (e) => go(i, { animate: e.detail > 0 })));

  root.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const map = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: total - 1 };
    if (!(e.key in map)) return;
    e.preventDefault();
    const active = document.activeElement;
    const focusFollowsSlide = dots.includes(active) || slides[index].contains(active);
    go(map[e.key], { animate: false });
    if (focusFollowsSlide) dots[index]?.focus({ preventScroll: true });
  });

  // Pointer drag / swipe
  let drag = null;
  let suppressClick = false;
  const DRAG_START = 6;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: offset, t: performance.now(), moved: false, locked: null };
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (drag.locked === null && (Math.abs(dx) > DRAG_START || Math.abs(dy) > DRAG_START)) {
      drag.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.locked === 'x') {
        drag.moved = true;
        viewport.setPointerCapture(e.pointerId);
        root.classList.add('carousel--dragging');
      }
    }
    if (drag.locked !== 'x') return;
    const max = maxOffset();
    let x = drag.start - dx;
    // Rubber band at the edges.
    if (x < 0) x /= 3;
    else if (x > max) x = max + (x - max) / 3;
    setTranslate(x, false);
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    root.classList.remove('carousel--dragging');
    if (!d.moved) {
      // Tap on a peeking (inert) slide: inert content passes the event to the track.
      const hit = slides.findIndex((s) => {
        const r = s.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      });
      if (hit !== -1 && hit !== index && e.type === 'pointerup') go(hit);
      return;
    }
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    const dx = e.clientX - d.x;
    const dt = Math.max(1, performance.now() - d.t);
    const velocity = Math.abs(dx) / dt; // px/ms
    const threshold = viewport.clientWidth * 0.18;
    if (dx < -threshold || (dx < -30 && velocity > 0.45)) go(index + 1);
    else if (dx > threshold || (dx > 30 && velocity > 0.45)) go(index - 1);
    else render({ announce: false });
  }
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener('click', (e) => { if (suppressClick) { e.preventDefault(); e.stopPropagation(); } }, true);
  viewport.addEventListener('dragstart', (e) => e.preventDefault());

  const ro = new ResizeObserver(() => render({ animate: false, announce: false }));
  ro.observe(viewport);

  render({ animate: false, announce: false });
  root.classList.add('carousel--ready');

  root._carousel = { go, next: () => go(index + 1), prev: () => go(index - 1), index: () => index, update: () => render({ animate: false, announce: false }) };
  return root._carousel;
}

export function initCarousels(root = document) {
  return [...root.querySelectorAll('[data-carousel]')].map((el) => initCarousel(el));
}

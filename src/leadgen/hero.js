/**
 * hero.js — leadgen hero: demo loop on the right, scroll-pinned growth, play → full film.
 *
 * Desktop (≥960px, enough height and motion allowed): the section pins; over the first ~60% of the pin the text
 * block floats up and fades, and the video frame grows from the right column to ~82% of the
 * viewport (centre slightly above the middle). Then the play button appears. Play swaps the
 * demo loop for /video/promo-full.mp4 in the same frame (sound, controls); Esc or the close
 * button returns the loop. Scrolling past the pin releases the section; the film pauses when
 * the hero leaves the screen.
 * Growth uses transform (scale + translate) and clip-path inset, so the video is never
 * distorted and layout never recalculates during scroll.
 * Mobile / coarse pointer: no pin, poster only, play opens the fullscreen #modal-video.
 * prefers-reduced-motion: poster only, no pin; play opens #modal-video.
 */
import { openModal } from '../shared/ui/modal.js';

const FULL_SRC = '/video/promo-full.mp4';
const STAGE_QUERY = '(min-width: 960px) and (min-height: 540px) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

export function initHero({ gsap, ScrollTrigger }) {
  const hero = document.querySelector('[data-hero]');
  if (!hero) return;
  const content = hero.querySelector('[data-hero-content]');
  const media = hero.querySelector('[data-hero-media]');
  const frame = hero.querySelector('[data-hero-frame]');
  const video = hero.querySelector('[data-hero-video]');
  const playBtn = hero.querySelector('[data-hero-play]');
  const closeBtn = hero.querySelector('[data-hero-close]');
  const modalVideo = document.querySelector('[data-full-video]');
  const header = document.querySelector('[data-header]');

  let fullMode = false;
  let loopLoaded = false;

  function loadLoop() {
    if (loopLoaded) return;
    loopLoaded = true;
    video.querySelectorAll('source[data-src]').forEach((s) => { s.src = s.dataset.src; });
    video.addEventListener('playing', () => hero.classList.add('hero--video-ready'), { once: true });
    video.load();
    video.play().catch(() => {});
  }

  // Pause the demo when off-screen (saves battery), resume when back.
  const io = new IntersectionObserver(([e]) => {
    if (!hero.classList.contains('hero--stage') || !loopLoaded || fullMode) {
      if (!e.isIntersecting && fullMode) video.pause();
      return;
    }
    if (e.isIntersecting) video.play().catch(() => {});
    else video.pause();
  }, { threshold: 0.05 });
  io.observe(frame);

  // ---- Full film inside the frame (desktop) ----
  function enterFull() {
    fullMode = true;
    hero.classList.add('hero--full');
    video.querySelectorAll('source').forEach((s) => s.remove());
    video.removeAttribute('loop');
    video.muted = false;
    video.controls = true;
    video.poster = '/video/promo-full-poster.webp';
    video.src = FULL_SRC;
    video.play().catch(() => {});
    closeBtn.hidden = false;
    playBtn.hidden = true;
    video.focus({ preventScroll: true });
  }

  function exitFull({ focus = true } = {}) {
    if (!fullMode) return;
    fullMode = false;
    hero.classList.remove('hero--full');
    video.pause();
    video.controls = false;
    video.muted = true;
    video.loop = true;
    video.removeAttribute('src');
    video.removeAttribute('poster');
    ['webm', 'mp4'].forEach((ext) => {
      const s = document.createElement('source');
      s.src = `/video/hero-loop.${ext}`;
      s.type = `video/${ext}`;
      video.append(s);
    });
    video.load();
    video.play().catch(() => {});
    closeBtn.hidden = true;
    playBtn.hidden = false;
    if (focus) playBtn.focus({ preventScroll: true });
  }

  function openModalFilm() {
    if (!modalVideo) return;
    if (!modalVideo.src) {
      modalVideo.poster = '/video/promo-full-poster-960.webp';
      modalVideo.preload = 'auto';
      modalVideo.src = FULL_SRC;
    }
    openModal('modal-video', { trigger: playBtn });
    modalVideo.currentTime = 0;
    modalVideo.play().catch(() => {});
  }
  document.getElementById('modal-video')?.addEventListener('modal:close', () => modalVideo?.pause());

  playBtn.addEventListener('click', () => {
    if (hero.classList.contains('hero--stage')) enterFull();
    else openModalFilm();
  });
  closeBtn.addEventListener('click', () => exitFull());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && fullMode && !document.fullscreenElement) exitFull();
  });

  // ---- Scroll stage (desktop only) ----
  if (gsap && ScrollTrigger) {
    const mm = gsap.matchMedia();
    mm.add(STAGE_QUERY, () => {
      hero.classList.add('hero--stage');

      // Measure both frame positions together on refresh so the scroll tween only sets transforms.
      let start;
      const place = () => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const topInset = (header?.offsetHeight ?? 0) + 10;
        const h = Math.min(vw * 0.82 * 9 / 16, vh * 0.8, vh - topInset - 20);
        const w = h * 16 / 9;
        const left = (vw - w) / 2;
        const top = Math.max(topInset, vh * 0.46 - h / 2);

        // Cover the right column with the scaled final frame and crop the excess.
        const heroRect = hero.getBoundingClientRect();
        const c = media.getBoundingClientRect();
        const cx = c.left - heroRect.left;
        const cy = c.top - heroRect.top;
        const scale = Math.max(c.width / w, c.height / h);
        const dx = (w * scale - c.width) / 2;
        const dy = (h * scale - c.height) / 2;
        const ix = dx / scale;
        const iy = dy / scale;
        const radius = parseFloat(getComputedStyle(frame).getPropertyValue('--hero-radius')) || 24;
        start = {
          x: cx - dx - left,
          y: cy - dy - top,
          scale,
          clipPath: `inset(${iy}px ${ix}px ${iy}px ${ix}px round ${radius / scale}px)`,
        };
        gsap.set(frame, { width: w, height: h, left, top });
      };
      place();
      gsap.set(frame, { ...start, transformOrigin: '0 0' });
      const endRadius = 24;

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: hero,
          start: 'top top',
          end: '+=140%',
          pin: true,
          pinSpacer: hero.closest('[data-hero-spacer]'),
          scrub: 0.6,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onRefreshInit: place,
          onUpdate: (self) => {
            if (self.progress > 0.035 && !fullMode) loadLoop();
            hero.classList.toggle('hero--grown', self.progress > 0.62);
          },
          onLeave: () => { if (fullMode) video.pause(); },
        },
      });
      tl.fromTo(frame,
        { x: () => start.x, y: () => start.y, scale: () => start.scale, clipPath: () => start.clipPath },
        { x: 0, y: 0, scale: 1, clipPath: `inset(0px 0px 0px 0px round ${endRadius}px)`, duration: 0.62, ease: 'power2.inOut', immediateRender: false }, 0)
        .to(content, { yPercent: -18, y: -80, autoAlpha: 0, duration: 0.42, ease: 'power2.out' }, 0)
        .fromTo(playBtn, { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 1, scale: 1, duration: 0.14, ease: 'power2.out' }, 0.58)
        .to({}, { duration: 0.24 }); // hold on the grown frame before releasing the pin

      return () => {
        hero.classList.remove('hero--stage', 'hero--grown');
        gsap.set([frame, content, playBtn], { clearProps: 'all' });
        exitFull({ focus: false });
        video.pause();
        if (loopLoaded) {
          video.querySelectorAll('source').forEach((source) => {
            source.dataset.src ||= source.getAttribute('src');
            source.removeAttribute('src');
          });
          video.load();
          loopLoaded = false;
          hero.classList.remove('hero--video-ready');
        }
      };
    });
  }

  // Mobile / reduced motion: poster only. Nothing to load.
  hero.classList.add('hero--ready');
  return { exitFull };
}

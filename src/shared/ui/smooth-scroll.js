/**
 * smooth-scroll.js — Lenis smooth scroll + anchor navigation + scroll lock.
 *
 * API:
 *   initSmoothScroll({ header = '.header', gsap, ScrollTrigger, offset = 0 })
 *     Starts Lenis (skipped under prefers-reduced-motion and on coarse touch, where
 *     native scroll is better). If gsap + ScrollTrigger are passed, Lenis is driven
 *     by gsap.ticker and ScrollTrigger.update runs on every Lenis scroll.
 *     Intercepts clicks on a[href^="#"] (except href="#" and [data-no-smooth]) and
 *     scrolls to the target minus the fixed header height (+ offset).
 *     Returns the Lenis instance or null.
 *   scrollToTarget(target, { offset, immediate })  // selector | element | number
 *   getLenis()       -> Lenis | null
 *   lockScroll()     // nested-safe: stops Lenis, sets html.is-scroll-locked
 *   unlockScroll()   // counterpart; real unlock when the counter reaches 0
 *
 * CSS contract (shared-ui.css): html.is-scroll-locked { overflow: hidden }
 *   and padding-right: var(--scrollbar-comp) to avoid layout shift.
 */
import Lenis from 'lenis';

let lenis = null;
let headerEl = null;
let extraOffset = 0;
let lockCount = 0;

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const getLenis = () => lenis;

function headerOffset() {
  if (!headerEl) return 0;
  const style = getComputedStyle(headerEl);
  return style.position === 'fixed' || style.position === 'sticky' ? headerEl.offsetHeight : 0;
}

export function scrollToTarget(target, { offset = 0, immediate = false } = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (el == null) return;
  const total = -(headerOffset() + extraOffset) + offset;
  if (lenis) {
    lenis.scrollTo(el, { offset: total, immediate, duration: 1.2 });
    return;
  }
  const top = typeof el === 'number' ? el : el.getBoundingClientRect().top + window.scrollY + total;
  window.scrollTo({ top, behavior: immediate || reduceMotion() ? 'auto' : 'smooth' });
}

function onAnchorClick(e) {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.hasAttribute('data-no-smooth') || e.defaultPrevented) return;
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const id = a.getAttribute('href').slice(1);
  if (!id) return;
  const target = document.getElementById(decodeURIComponent(id));
  if (!target) return;
  e.preventDefault();
  scrollToTarget(target, { immediate: e.detail === 0 });
  history.pushState(null, '', `#${id}`);
  // Move focus for keyboard and screen reader users without a second jump.
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

export function initSmoothScroll({ header = '.header', gsap, ScrollTrigger, offset = 0 } = {}) {
  headerEl = typeof header === 'string' ? document.querySelector(header) : header;
  extraOffset = offset;
  document.addEventListener('click', onAnchorClick);

  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (reduceMotion() || coarse) return null;

  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, anchors: false });
  document.documentElement.classList.add('has-lenis');

  if (gsap && ScrollTrigger) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis && lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const raf = (time) => { lenis?.raf(time); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }

  // Initial hash (page opened with #section): wait for layout, then jump.
  if (location.hash.length > 1) {
    const t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t) window.addEventListener('load', () => scrollToTarget(t, { immediate: true }), { once: true });
  }
  return lenis;
}

export function lockScroll() {
  lockCount += 1;
  if (lockCount > 1) return;
  const comp = window.innerWidth - document.documentElement.clientWidth;
  document.documentElement.style.setProperty('--scrollbar-comp', `${comp}px`);
  document.documentElement.classList.add('is-scroll-locked');
  lenis?.stop();
}

export function unlockScroll() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0) return;
  document.documentElement.classList.remove('is-scroll-locked');
  document.documentElement.style.removeProperty('--scrollbar-comp');
  lenis?.start();
}

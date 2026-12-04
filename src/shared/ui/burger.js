/**
 * burger.js — side menu for mobile.
 *
 * Markup:
 *   <button class="burger" type="button" aria-expanded="false" aria-controls="mobile-menu"
 *           aria-label="Открыть меню" data-burger
 *           data-label-open="Открыть меню" data-label-close="Закрыть меню">…</button>
 *   <div class="drawer" id="mobile-menu" hidden>
 *     <div class="drawer__backdrop" data-drawer-close></div>
 *     <nav class="drawer__panel" aria-label="Меню" tabindex="-1">
 *       <button data-drawer-close aria-label="Закрыть меню">…</button>
 *       <a href="#location">…</a>          // click on any link closes the menu
 *     </nav>
 *   </div>
 *
 * Behaviour: aria-expanded on the button, focus moves to the panel and is trapped, Esc and the
 * backdrop close, focus returns to the button, page scroll is locked (Lenis too). The menu
 * closes itself when the viewport grows to the desktop breakpoint (data-close-at="960").
 * Open state: .drawer--open on the drawer, .burger--active on the button, html.has-drawer.
 *
 * API: initBurger(button = '[data-burger]') -> { open(), close(), toggle(), isOpen() }
 */
import { createFocusTrap } from './focus-trap.js';
import { lockScroll, unlockScroll } from './smooth-scroll.js';

const MS = 320; // matches .drawer transition

export function initBurger(button = '[data-burger]') {
  const btn = typeof button === 'string' ? document.querySelector(button) : button;
  if (!btn) return null;
  const drawer = document.getElementById(btn.getAttribute('aria-controls'));
  if (!drawer) return null;
  const panel = drawer.querySelector('.drawer__panel') || drawer;
  const trap = createFocusTrap(panel);
  let open = false;
  let timer;

  function setOpen(next, { returnFocus = true } = {}) {
    if (next === open) return;
    open = next;
    clearTimeout(timer);
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('burger--active', open);
    btn.setAttribute('aria-label', open ? btn.dataset.labelClose || 'Закрыть меню' : btn.dataset.labelOpen || 'Открыть меню');
    document.documentElement.classList.toggle('has-drawer', open);
    if (open) {
      drawer.hidden = false;
      lockScroll();
      requestAnimationFrame(() => requestAnimationFrame(() => drawer.classList.add('drawer--open')));
      trap.activate();
      panel.focus({ preventScroll: true });
    } else {
      drawer.classList.remove('drawer--open');
      trap.deactivate();
      unlockScroll();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      timer = setTimeout(() => { drawer.hidden = true; }, reduce ? 0 : MS);
      if (returnFocus) btn.focus({ preventScroll: true });
    }
  }

  btn.addEventListener('click', () => setOpen(!open));
  drawer.addEventListener('click', (e) => {
    if (e.target.closest('[data-drawer-close]')) { setOpen(false); return; }
    // Anchor links: close without returning focus; smooth-scroll moves focus to the section.
    if (e.target.closest('a[href]')) setOpen(false, { returnFocus: false });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); } });

  const closeAt = Number(drawer.dataset.closeAt || 960);
  const mq = window.matchMedia(`(min-width: ${closeAt}px)`);
  mq.addEventListener('change', (e) => { if (e.matches && open) setOpen(false, { returnFocus: false }); });

  return { open: () => setOpen(true), close: () => setOpen(false), toggle: () => setOpen(!open), isOpen: () => open };
}

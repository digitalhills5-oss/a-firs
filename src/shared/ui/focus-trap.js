/**
 * focus-trap.js — keeps Tab / Shift+Tab inside a container (modals, drawers).
 *
 * API:
 *   const trap = createFocusTrap(container);
 *   trap.activate();    // starts trapping, remembers document.activeElement
 *   trap.deactivate();  // stops trapping (focus return is the caller's job)
 *   getFocusable(container) -> HTMLElement[] visible, enabled, tabbable elements
 */

const SELECTOR = [
  'a[href]', 'area[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', 'iframe', 'audio[controls]', 'video[controls]',
  '[contenteditable]:not([contenteditable="false"])', '[tabindex]',
].join(',');

export function getFocusable(container) {
  return [...container.querySelectorAll(SELECTOR)].filter((el) => {
    if (el.tabIndex < 0) return false;
    const hiddenAncestor = el.closest('[hidden], [inert]');
    if (hiddenAncestor && container.contains(hiddenAncestor)) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return el.getClientRects().length > 0;
  });
}

export function createFocusTrap(container) {
  function onKeydown(e) {
    if (e.key !== 'Tab') return;
    const items = getFocusable(container);
    if (!items.length) { e.preventDefault(); container.focus?.(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !container.contains(active))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (active === last || !container.contains(active))) { e.preventDefault(); first.focus(); }
  }
  function onFocusIn(e) {
    if (!container.contains(e.target)) {
      const items = getFocusable(container);
      (items[0] || container).focus();
    }
  }
  return {
    activate() { document.addEventListener('keydown', onKeydown, true); document.addEventListener('focusin', onFocusIn); },
    deactivate() { document.removeEventListener('keydown', onKeydown, true); document.removeEventListener('focusin', onFocusIn); },
  };
}

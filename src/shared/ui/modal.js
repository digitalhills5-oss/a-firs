/**
 * modal.js — accessible dialog-like modal windows.
 *
 * Markup (text lives in HTML; the modal is hidden until opened):
 *   <div class="modal" id="modal-consult" hidden>
 *     <div class="modal__backdrop" data-modal-close></div>
 *     <div class="modal__dialog" role="dialog" aria-modal="true" aria-labelledby="modal-consult-title" tabindex="-1">
 *       <button class="modal__close" type="button" data-modal-close aria-label="Закрыть">…</button>
 *       <h2 id="modal-consult-title" data-context-text="title">Консультация</h2>
 *       <form>… <input type="hidden" name="house" data-context="house"> …</form>
 *     </div>
 *   </div>
 *
 * Triggers:
 *   <button data-modal-open="modal-consult"
 *           data-modal-context='{"house":"h127","houseTitle":"Дом 127 м²","source":"carousel"}'>
 *   - every key of data-modal-context is written to [data-context="key"] inside the modal
 *     (input -> value, other elements -> textContent) and to [data-context-text="key"] (textContent);
 *   - keys missing in the new context reset those fields to their initial HTML value.
 *   Close: any [data-modal-close] inside the modal, Esc, click on the backdrop.
 *
 * Behaviour: focus moves into the dialog ([autofocus] or the dialog itself), Tab is trapped,
 * focus returns to the trigger on close, page scroll is locked (Lenis stopped via lockScroll),
 * only one modal is open at a time (opening another one replaces it).
 *
 * API:
 *   initModals(root = document)                // delegates clicks once; safe to call again
 *   openModal(id, { context, trigger })
 *   closeModal(id?)                            // current one when id omitted
 *   getOpenModal() -> HTMLElement | null
 * Events on the .modal element: 'modal:open' / 'modal:close' (detail: { context, trigger }).
 */
import { createFocusTrap } from './focus-trap.js';
import { lockScroll, unlockScroll } from './smooth-scroll.js';

const CLOSE_MS = 260; // matches .modal transition in shared-ui.css
let current = null; // { el, trap, trigger, context, timer }
let initialized = false;

export const getOpenModal = () => current?.el || null;

function applyContext(el, context = {}) {
  el.querySelectorAll('[data-context], [data-context-text]').forEach((node) => {
    const key = node.dataset.context || node.dataset.contextText;
    if (!('initial' in node.dataset)) {
      node.dataset.initial = 'value' in node && node.tagName === 'INPUT' ? node.value : node.textContent;
    }
    const value = context[key] ?? node.dataset.initial;
    if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.tagName === 'SELECT') node.value = value;
    else node.textContent = value;
  });
}

export function openModal(id, { context = {}, trigger = document.activeElement } = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  if (current && current.el !== el) closeModal(undefined, { returnFocus: false, keepLock: true });
  else if (current?.el === el) return;
  else lockScroll();

  clearTimeout(el._closeTimer);
  applyContext(el, context);
  el.hidden = false;
  const dialog = el.querySelector('.modal__dialog') || el;
  const trap = createFocusTrap(dialog);
  trap.activate();
  current = { el, trap, trigger, context };
  document.documentElement.classList.add('has-modal');
  // Next frame so the opening transition runs from the hidden state.
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('modal--open')));
  // Dialog itself gets focus so screen readers announce its title; Tab goes to the first control.
  const auto = dialog.querySelector('[autofocus]') || dialog;
  if (!auto.hasAttribute('tabindex') && auto === dialog) dialog.setAttribute('tabindex', '-1');
  auto.focus({ preventScroll: true });
  el.dispatchEvent(new CustomEvent('modal:open', { detail: { context, trigger } }));
}

export function closeModal(id, { returnFocus = true, keepLock = false } = {}) {
  if (!current || (id && current.el.id !== id)) return;
  const { el, trap, trigger, context } = current;
  current = null;
  trap.deactivate();
  el.classList.remove('modal--open');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el._closeTimer = setTimeout(() => { el.hidden = true; }, reduce ? 0 : CLOSE_MS);
  if (!keepLock) { unlockScroll(); document.documentElement.classList.remove('has-modal'); }
  if (returnFocus && trigger && document.contains(trigger)) trigger.focus({ preventScroll: true });
  el.dispatchEvent(new CustomEvent('modal:close', { detail: { context, trigger } }));
}

function parseContext(trigger) {
  const raw = trigger.dataset.modalContext;
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

export function initModals(root = document) {
  // Hide all modals for assistive tech until opened (HTML already has `hidden`).
  root.querySelectorAll('.modal').forEach((m) => { if (!m.classList.contains('modal--open')) m.hidden = true; });
  if (initialized) return;
  initialized = true;

  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-modal-open]');
    if (opener) {
      e.preventDefault();
      openModal(opener.dataset.modalOpen, { context: parseContext(opener), trigger: opener });
      return;
    }
    const closer = e.target.closest('[data-modal-close]');
    if (closer && current && current.el.contains(closer)) { e.preventDefault(); closeModal(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && current) {
      // Let a fullscreen video inside handle its own Esc first.
      if (document.fullscreenElement) return;
      e.preventDefault();
      closeModal();
    }
  });
}

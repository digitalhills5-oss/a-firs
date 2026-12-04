/**
 * form.js — lead forms: validation, field states, honeypot, UTM, fake submit, thank-you screen.
 *
 * Markup (all texts, error messages included, are in HTML):
 *   <form class="lead-form" data-lead-form="consult" novalidate>
 *     <div class="field" data-field="name">
 *       <label class="field__label" for="consult-name">Имя</label>
 *       <input class="field__input" id="consult-name" name="name" autocomplete="given-name">
 *     </div>
 *     <div class="field" data-field="phone" data-required>
 *       <label class="field__label" for="consult-phone">Телефон</label>
 *       <div class="phone" data-phone> <select data-phone-country> <input id="consult-phone" data-phone-input name="phone"> </div>
 *       <p class="field__error" id="consult-phone-error" data-error="required">Укажите телефон</p>
 *       <p class="field__error" … data-error="invalid">Проверьте номер: не хватает цифр</p>
 *     </div>
 *     <div class="field field--check" data-field="consent" data-required>
 *       <input type="checkbox" name="consent" id="consult-consent"> <label …>Согласен…</label>
 *       <p class="field__error" … data-error="required">Нужно согласие…</p>
 *     </div>
 *     <input type="hidden" name="house" data-context="house">      // filled by modal.js
 *     <input type="hidden" name="utm_source"> … utm_medium/campaign/content/term (filled here)
 *     <div class="lead-form__hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
 *     <button class="btn lead-form__submit" type="submit"><span class="btn__label">Отправить</span></button>
 *     <p class="lead-form__status" role="status" aria-live="polite"></p>
 *   </form>
 *
 * Field states (BEM modifiers on .field): field--focus, field--error, field--success (valid, after
 * the field was touched); the form gets lead-form--loading / lead-form--success.
 * Errors: only the matching [data-error] message is shown; the control gets aria-invalid="true"
 * and aria-describedby pointing to that message.
 * Validation runs on blur (after first interaction), on input once the field is in error, and on submit.
 *
 * After success the form dispatches 'lead:success' (detail: payload) and, if
 * data-success-modal="modal-thanks" is set, opens that modal with context
 * { phone: '+7 (964) …', name } — so the thank-you text in HTML can contain
 * <span data-context-text="phone"></span>. Without it, the [data-success] block inside the form
 * is shown instead of the fields.
 *
 * API:
 *   initLeadForm(form, { onSuccess }) -> { reset(), validate() }
 *   initLeadForms(root = document)
 *   readUtm() -> { utm_source, … } (URL first, then sessionStorage — survives in-site navigation)
 */
import { submitLead } from '../store.js';
import { initPhoneMask } from './phone-mask.js';
import { openModal, getOpenModal } from './modal.js';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const UTM_STORE = 'aperviy:utm';

export function readUtm() {
  const params = new URLSearchParams(location.search);
  const fromUrl = Object.fromEntries(UTM_KEYS.filter((k) => params.get(k)).map((k) => [k, params.get(k).slice(0, 200)]));
  if (Object.keys(fromUrl).length) {
    try { sessionStorage.setItem(UTM_STORE, JSON.stringify(fromUrl)); } catch { /* private mode */ }
    return fromUrl;
  }
  try { return JSON.parse(sessionStorage.getItem(UTM_STORE) || '{}'); } catch { return {}; }
}

function fillUtm(form) {
  const utm = readUtm();
  UTM_KEYS.forEach((k) => {
    let input = form.querySelector(`input[name="${k}"]`);
    if (!input) {
      input = document.createElement('input');
      input.type = 'hidden';
      input.name = k;
      form.append(input);
    }
    input.value = utm[k] || '';
  });
}

export function initLeadForm(form, { onSuccess } = {}) {
  if (form._leadForm) return form._leadForm;
  const fields = [...form.querySelectorAll('[data-field]')];
  const phoneRoot = form.querySelector('[data-phone]');
  const phone = phoneRoot ? initPhoneMask(phoneRoot) : null;
  const submitBtn = form.querySelector('[type="submit"]');
  const status = form.querySelector('.lead-form__status');
  const touched = new Set();
  fillUtm(form);

  const control = (field) => field.querySelector('[data-phone-input]') || field.querySelector('input:not([type="hidden"]), select, textarea');

  // Remember the original aria-describedby (hints) so errors are appended, not replacing them.
  fields.forEach((f) => {
    const c = control(f);
    if (c) c.dataset.describedby = c.getAttribute('aria-describedby') || '';
  });

  function check(field) {
    const name = field.dataset.field;
    const c = control(field);
    const required = field.hasAttribute('data-required');
    if (!c) return null;
    if (c.type === 'checkbox') return required && !c.checked ? 'required' : null;
    if (name === 'phone' && phone) {
      const v = phone.getValue();
      if (v.empty) return required ? 'required' : null;
      return v.valid ? null : 'invalid';
    }
    const value = c.value.trim();
    if (!value) return required ? 'required' : null;
    if (name === 'name' && !/^[\p{L}\s'’.-]{1,60}$/u.test(value)) return 'invalid';
    return null;
  }

  function setState(field, error) {
    const c = control(field);
    field.classList.toggle('field--error', !!error);
    const hasValue = c && (c.type === 'checkbox' ? c.checked : c.value.trim() !== '' && c.value !== '+');
    field.classList.toggle('field--success', !error && touched.has(field) && !!hasValue);
    const messages = field.querySelectorAll('[data-error]');
    let activeId = '';
    messages.forEach((m) => {
      const on = m.dataset.error === error;
      m.hidden = !on;
      if (on) activeId = m.id;
    });
    if (!c) return;
    if (error) c.setAttribute('aria-invalid', 'true');
    else c.removeAttribute('aria-invalid');
    const ids = [c.dataset.describedby, error ? activeId : ''].filter(Boolean).join(' ');
    if (ids) c.setAttribute('aria-describedby', ids);
    else c.removeAttribute('aria-describedby');
  }

  function validate({ focus = false } = {}) {
    let firstInvalid = null;
    fields.forEach((f) => {
      touched.add(f);
      const err = check(f);
      setState(f, err);
      if (err && !firstInvalid) firstInvalid = f;
    });
    if (firstInvalid && focus) control(firstInvalid)?.focus();
    return !firstInvalid;
  }

  fields.forEach((f) => {
    const c = control(f);
    if (!c) return;
    f.querySelectorAll('[data-error]').forEach((m) => { m.hidden = true; });
    c.addEventListener('focus', () => f.classList.add('field--focus'));
    c.addEventListener('blur', () => {
      f.classList.remove('field--focus');
      const hasValue = c.type === 'checkbox' ? false : c.value.trim() !== '' && c.value !== '+';
      if (hasValue) touched.add(f);
      if (touched.has(f)) setState(f, check(f));
    });
    const live = () => { if (f.classList.contains('field--error') || f.classList.contains('field--success')) setState(f, check(f)); };
    c.addEventListener(c.type === 'checkbox' ? 'change' : 'input', () => {
      if (c.type === 'checkbox') touched.add(f);
      live();
    });
  });
  phoneRoot?.addEventListener('phone:change', () => {
    const f = phoneRoot.closest('[data-field]');
    if (f && (f.classList.contains('field--error') || f.classList.contains('field--success'))) setState(f, check(f));
  });
  // Selecting a country should not count as leaving the field with an error.
  phoneRoot?.querySelector('[data-phone-country]')?.addEventListener('focus', () => phoneRoot.closest('[data-field]')?.classList.add('field--focus'));
  phoneRoot?.querySelector('[data-phone-country]')?.addEventListener('blur', () => phoneRoot.closest('[data-field]')?.classList.remove('field--focus'));

  function setLoading(on) {
    form.classList.toggle('lead-form--loading', on);
    form.setAttribute('aria-busy', String(on));
    if (submitBtn) {
      submitBtn.disabled = on;
      submitBtn.classList.toggle('btn--loading', on);
    }
    if (status) status.textContent = on ? (form.dataset.loadingText || 'Отправляем заявку…') : '';
  }

  function reset() {
    form.reset();
    phone?.clear();
    touched.clear();
    fields.forEach((f) => { f.classList.remove('field--error', 'field--success', 'field--focus'); setState(f, null); f.classList.remove('field--success'); });
    form.classList.remove('lead-form--success', 'lead-form--loading');
    form.querySelector('[data-success]')?.setAttribute('hidden', '');
    form.querySelector('.lead-form__body')?.removeAttribute('hidden');
    fillUtm(form);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.classList.contains('lead-form--loading')) return;
    // Honeypot: bots fill hidden fields. Pretend success, send nothing.
    const hp = form.querySelector('.lead-form__hp input');
    const isBot = hp && hp.value.trim() !== '';
    if (!isBot && !validate({ focus: true })) {
      if (status) status.textContent = form.dataset.errorText || 'Проверьте поля, отмеченные красным';
      return;
    }
    const data = Object.fromEntries(new FormData(form).entries());
    delete data.website;
    const pv = phone?.getValue();
    const payload = {
      form: form.dataset.leadForm || 'lead',
      page: location.pathname,
      name: (data.name || '').trim(),
      phone: pv?.e164 || '',
      phoneFormatted: pv?.formatted || '',
      country: pv?.country || '',
      consent: !!data.consent,
      ...Object.fromEntries(Object.entries(data).filter(([k]) => !['name', 'phone', 'consent'].includes(k))),
    };
    setLoading(true);
    try {
      if (!isBot) await submitLead(payload);
      else await new Promise((r) => setTimeout(r, 1000));
    } catch (err) {
      setLoading(false);
      if (status) status.textContent = form.dataset.failText || 'Не получилось отправить. Позвоните нам или попробуйте ещё раз.';
      return;
    }
    setLoading(false);
    form.classList.add('lead-form--success');
    form.dispatchEvent(new CustomEvent('lead:success', { detail: payload, bubbles: true }));
    onSuccess?.(payload);

    const ctx = { phone: payload.phoneFormatted, name: payload.name };
    if (form.dataset.successModal) {
      // openModal swaps the current (form) modal for the thank-you one, keeping the scroll lock;
      // focus later returns to the button that opened the form.
      const inModal = getOpenModal();
      const trigger = inModal && inModal.contains(form) ? form._lastTrigger : submitBtn;
      openModal(form.dataset.successModal, { context: ctx, trigger });
      setTimeout(reset, 400);
    } else {
      const ok = form.querySelector('[data-success]');
      if (ok) {
        ok.querySelectorAll('[data-context-text="phone"]').forEach((n) => { n.textContent = ctx.phone; });
        form.querySelector('.lead-form__body')?.setAttribute('hidden', '');
        ok.hidden = false;
        ok.setAttribute('tabindex', '-1');
        ok.focus();
      }
    }
  });

  // Remember which button opened the modal containing this form (for focus return after thanks).
  form.closest('.modal')?.addEventListener('modal:open', (e) => { form._lastTrigger = e.detail.trigger; });

  form._leadForm = { reset, validate };
  return form._leadForm;
}

export function initLeadForms(root = document) {
  root.querySelectorAll('form[data-lead-form]').forEach((f) => initLeadForm(f));
}

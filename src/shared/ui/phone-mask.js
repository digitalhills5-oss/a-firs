/**
 * phone-mask.js — international phone mask with a country select.
 *
 * Markup (one per phone field; select options are generated only if the select is empty,
 * so the full list can also live in HTML):
 *   <div class="phone" data-phone>
 *     <select class="phone__country" data-phone-country aria-label="Код страны"></select>
 *     <input class="phone__input field__input" type="tel" inputmode="tel" autocomplete="tel-national"
 *            name="phone" data-phone-input>
 *   </div>
 *
 * Countries: RU +7 (default), BY +375, KZ +7, UZ +998, AM +374, GE +995, AE +971, TR +90, DE +49,
 * OTHER (manual input starting with «+», 8–15 digits, E.164).
 * The input holds only the national part, formatted by the country template; the dial code is
 * shown by the select. Typing or pasting a number with «+…» (or «8…» for an 11-digit RU number)
 * switches the country automatically.
 * Caret: kept after the same digit after every reformat; Backspace/Delete skip formatting chars.
 *
 * API:
 *   const phone = initPhoneMask(rootEl, { defaultCountry = 'RU' })
 *   phone.getValue() -> { country, dial, digits, e164, formatted, valid, empty }
 *   phone.setCountry(code), phone.clear(), phone.input, phone.select
 *   initPhoneMasks(root = document) -> Map<rootEl, phone>   // every [data-phone]
 *   getPhoneMask(rootEl) -> phone | undefined
 * Events: 'phone:change' on the root (detail = getValue()).
 */

export const COUNTRIES = [
  { code: 'RU', name: 'Россия', dial: '7', mask: '(###) ###-##-##' },
  { code: 'BY', name: 'Беларусь', dial: '375', mask: '(##) ###-##-##' },
  { code: 'KZ', name: 'Казахстан', dial: '7', mask: '(###) ###-##-##' },
  { code: 'UZ', name: 'Узбекистан', dial: '998', mask: '(##) ###-##-##' },
  { code: 'AM', name: 'Армения', dial: '374', mask: '(##) ###-###' },
  { code: 'GE', name: 'Грузия', dial: '995', mask: '(###) ##-##-##' },
  { code: 'AE', name: 'ОАЭ', dial: '971', mask: '## ###-####' },
  { code: 'TR', name: 'Турция', dial: '90', mask: '(###) ###-##-##' },
  // Germany: national numbers vary in length (7–11 digits after the code).
  { code: 'DE', name: 'Германия', dial: '49', mask: '#### ########', min: 7, max: 11 },
  { code: 'OTHER', name: 'Другая страна', dial: '', mask: '', min: 8, max: 15 },
];

const byCode = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
const slotCount = (mask) => (mask.match(/#/g) || []).length;
const limits = (c) => ({ min: c.min ?? slotCount(c.mask), max: c.max ?? slotCount(c.mask) });
const onlyDigits = (s) => String(s).replace(/\D/g, '');
const instances = new WeakMap();

export const getPhoneMask = (root) => instances.get(root);

function formatDigits(digits, country) {
  if (country.code === 'OTHER') return digits ? `+${digits}` : '';
  let out = '';
  let i = 0;
  for (const ch of country.mask) {
    if (i >= digits.length) break;
    if (ch === '#') out += digits[i++];
    else out += ch;
  }
  return out;
}

// Longest dial-code match; prefers the current country when codes coincide (+7 RU/KZ).
function detectCountry(allDigits, current) {
  let best = null;
  for (const c of COUNTRIES) {
    if (!c.dial || !allDigits.startsWith(c.dial)) continue;
    if (!best || c.dial.length > best.dial.length || (c.dial === best.dial && c.code === current.code)) best = c;
  }
  return best;
}

export function initPhoneMask(root, { defaultCountry = 'RU' } = {}) {
  if (instances.has(root)) return instances.get(root);
  const select = root.querySelector('[data-phone-country]');
  const input = root.querySelector('[data-phone-input]');
  if (!input) return null;

  if (select && !select.options.length) {
    COUNTRIES.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.code;
      opt.textContent = c.dial ? `${c.code} +${c.dial}` : 'Другая';
      opt.title = c.name;
      select.append(opt);
    });
  }
  let country = byCode[select?.value] || byCode[defaultCountry] || COUNTRIES[0];
  if (select) select.value = country.code;
  let digits = '';

  const placeholder = () => (country.code === 'OTHER' ? '+___ ___ ___ ___' : country.mask.replace(/#/g, '_'));

  function render(caretDigitIndex = digits.length) {
    input.value = formatDigits(digits, country);
    input.placeholder = placeholder();
    if (document.activeElement === input) setCaret(caretDigitIndex);
    const value = api.getValue();
    root.classList.toggle('phone--filled', !value.empty);
    root.dispatchEvent(new CustomEvent('phone:change', { detail: value }));
  }

  // Place the caret right after the n-th digit of the formatted value.
  function setCaret(n) {
    const v = input.value;
    let pos = 0;
    if (n > 0) {
      let seen = 0;
      for (let i = 0; i < v.length; i++) {
        if (/\d/.test(v[i])) { seen++; if (seen === n) { pos = i + 1; break; } }
      }
      if (seen < n) pos = v.length;
    } else {
      // Before the first digit (after a leading "(" or "+").
      const first = v.search(/\d/);
      pos = first === -1 ? v.length : first;
    }
    input.setSelectionRange(pos, pos);
  }

  const digitsBefore = (value, pos) => onlyDigits(value.slice(0, pos)).length;

  function setCountryInternal(code, { keepDigits = true } = {}) {
    country = byCode[code] || country;
    if (select) select.value = country.code;
    const { max } = limits(country);
    if (keepDigits) digits = digits.slice(0, max);
  }

  // Interpret a full international string ("+375 29 …", "8 (999) …").
  function applyInternational(raw) {
    let all = onlyDigits(raw);
    const plus = raw.trim().startsWith('+');
    if (!plus && country.code === 'RU' && all.length === 11 && /^[78]/.test(all)) all = all.slice(1);
    else if (plus) {
      const found = detectCountry(all, country);
      if (found) { setCountryInternal(found.code, { keepDigits: false }); all = all.slice(found.dial.length); }
      else setCountryInternal('OTHER', { keepDigits: false });
    } else if (!plus && country.code !== 'OTHER' && country.dial && all.length > limits(country).max && all.startsWith(country.dial)) {
      all = all.slice(country.dial.length);
    }
    digits = all.slice(0, limits(country).max);
  }

  input.addEventListener('beforeinput', (e) => {
    const { selectionStart: s, selectionEnd: end, value } = input;
    if (s !== end) return; // range deletion is handled by the input event
    if (e.inputType === 'deleteContentBackward' && s > 0 && !/\d/.test(value[s - 1])) {
      e.preventDefault();
      const n = digitsBefore(value, s);
      if (n === 0) return;
      digits = digits.slice(0, n - 1) + digits.slice(n);
      render(n - 1);
    } else if (e.inputType === 'deleteContentForward' && s < value.length && !/\d/.test(value[s])) {
      e.preventDefault();
      const n = digitsBefore(value, s);
      if (n >= digits.length) return;
      digits = digits.slice(0, n) + digits.slice(n + 1);
      render(n);
    }
  });

  input.addEventListener('paste', (e) => {
    const text = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    if (!text) return;
    e.preventDefault();
    const { selectionStart: s, selectionEnd: end, value } = input;
    const wholeReplace = (s === 0 && end === value.length) || !digits.length;
    if (wholeReplace || /^\s*\+/.test(text)) {
      applyInternational(text);
      render();
      return;
    }
    const a = digitsBefore(value, s);
    const b = digitsBefore(value, end);
    const ins = onlyDigits(text);
    digits = (digits.slice(0, a) + ins + digits.slice(b)).slice(0, limits(country).max);
    render(Math.min(a + ins.length, digits.length));
  });

  input.addEventListener('input', () => {
    const { value, selectionStart } = input;
    // A "+" typed at the start means a full international number.
    if (/^\s*\+/.test(value) && country.code !== 'OTHER') {
      const rest = onlyDigits(value);
      if (rest.length) { applyInternational(value); } else { setCountryInternal('OTHER', { keepDigits: false }); digits = ''; }
      render();
      if (country.code === 'OTHER' && !digits) { input.value = '+'; input.setSelectionRange(1, 1); }
      return;
    }
    let caretDigits = digitsBefore(value, selectionStart ?? value.length);
    const max = limits(country).max;
    let raw = onlyDigits(value);
    // "8 999 …" / "7 999 …" typed by habit: 11 digits for a +7 country, drop the trunk prefix.
    // Only for bulk input (autofill / drop), not for one more key in a full field.
    if (country.dial === '7' && raw.length === 11 && raw.length - digits.length > 1 && /^[78]/.test(raw)) { raw = raw.slice(1); caretDigits = Math.max(0, caretDigits - 1); }
    digits = raw.slice(0, max);
    render(Math.min(caretDigits, digits.length));
  });

  input.addEventListener('focus', () => {
    if (country.code === 'OTHER' && !digits) { input.value = '+'; requestAnimationFrame(() => input.setSelectionRange(1, 1)); }
  });
  input.addEventListener('blur', () => { if (country.code === 'OTHER' && !digits) input.value = ''; });

  select?.addEventListener('change', () => {
    setCountryInternal(select.value);
    render();
    input.focus();
  });

  const api = {
    input,
    select,
    getValue() {
      const { min, max } = limits(country);
      const full = country.code === 'OTHER' ? digits : country.dial + digits;
      return {
        country: country.code,
        dial: country.dial,
        digits,
        e164: digits ? `+${full}` : '',
        formatted: digits ? (country.dial ? `+${country.dial} ${formatDigits(digits, country)}` : formatDigits(digits, country)) : '',
        valid: digits.length >= min && digits.length <= max,
        empty: digits.length === 0,
      };
    },
    setCountry(code) { setCountryInternal(code); render(); },
    clear() { digits = ''; render(0); },
  };

  instances.set(root, api);
  // Pick up a pre-filled value (autofill, back-forward cache).
  if (input.value) applyInternational(input.value);
  render();
  input.addEventListener('change', () => { if (onlyDigits(input.value) !== digits) { applyInternational(input.value); render(); } });
  return api;
}

export function initPhoneMasks(root = document) {
  const map = new Map();
  root.querySelectorAll('[data-phone]').forEach((el) => map.set(el, initPhoneMask(el)));
  return map;
}

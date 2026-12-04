/**
 * Start each below-the-fold reveal once. Headings keep their real text and line breaks in HTML.
 * Elements already on screen stay visible if the script loads late or the page opens at an anchor.
 */
export function initReveal() {
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      target.classList.replace('is-reveal-pending', 'is-revealed');
      observer.unobserve(target);
    });
  }, { rootMargin: '0px 0px -24px 0px' });

  const belowFold = [...document.querySelectorAll('[data-reveal]')]
    .filter((element) => element.getBoundingClientRect().top >= window.innerHeight);
  belowFold.forEach((element) => {
    element.classList.add('is-reveal-pending');
    observer.observe(element);
  });

  // Keyboard focus or a click can arrive before an entrance finishes.
  document.addEventListener('focusin', ({ target }) => {
    const element = target.closest('[data-reveal]');
    if (!element) return;
    element.classList.remove('is-reveal-pending', 'is-revealed');
    observer.unobserve(element);
  });

  const zoomObserver = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => target.classList.toggle('is-zoom-active', isIntersecting));
  });
  document.querySelectorAll('.img-zoom').forEach((image) => zoomObserver.observe(image));
}

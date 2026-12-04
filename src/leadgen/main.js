// Leadgen landing entry. All texts are in index.html; JS adds behaviour and refreshes
// prices/statuses from /data/*.json (or admin edits in localStorage) via hydrate().
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { loadData, hydrate, getHouse } from '../shared/store.js';
import { initSmoothScroll } from '../shared/ui/smooth-scroll.js';
import { initModals } from '../shared/ui/modal.js';
import { initLeadForms } from '../shared/ui/form.js';
import { initReveal } from '../shared/ui/reveal.js';
import { initBurger } from '../shared/ui/burger.js';
import { initCarousel } from '../shared/ui/carousel.js';
import { initHero } from './hero.js';
import { initMapSection } from './map-section.js';

gsap.registerPlugin(ScrollTrigger);
document.documentElement.classList.add('js');

initSmoothScroll({ header: '[data-header]', gsap, ScrollTrigger });
initModals();
initLeadForms();
initBurger();
initHero({ gsap, ScrollTrigger });
initMapSection({ gsap });
initReveal();

// Header: solid background once the page is scrolled.
const header = document.querySelector('[data-header]');
const onScroll = () => header?.classList.toggle('header--scrolled', window.scrollY > 24);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Houses: hide unavailable houses (admin can switch `available` off), then start the carousel.
function prepareHouses(data) {
  const carousel = document.querySelector('.houses [data-carousel]');
  if (!carousel) return;
  if (data) {
    carousel.querySelectorAll('[data-house]').forEach((slide) => {
      const house = getHouse(data, slide.dataset.house);
      if (house && house.available === false) slide.remove();
    });
  }
  const slides = [...carousel.querySelectorAll('.carousel__slide')];
  if (!slides.length) {
    carousel.hidden = true;
    document.querySelector('.houses__note').textContent = 'Уточните наличие домов у менеджера';
    return;
  }
  slides.forEach((s, i) => s.setAttribute('aria-label', `${s.dataset.title}, ${i + 1} из ${slides.length}`));
  initCarousel(carousel);
}

loadData()
  .then((data) => {
    hydrate(data);
    prepareHouses(data);
    window.addEventListener('aperviy:data', (e) => hydrate(e.detail));
    // Admin in another tab saved new data.
    window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('aperviy:data')) location.reload(); });
  })
  .catch((err) => {
    // Static fallback values from HTML stay on the page.
    console.warn('[leadgen] data not loaded, using HTML values', err);
    prepareHouses(null);
  })
  .finally(() => ScrollTrigger.refresh());

window.addEventListener('load', () => ScrollTrigger.refresh());

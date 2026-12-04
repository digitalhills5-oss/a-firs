// Promo landing page initialization.
import { loadData, hydrate } from '../shared/store.js';
import '../shared/ui/modal.js';
import '../shared/ui/form.js';
import '../shared/ui/phone-mask.js';
import '../shared/ui/reveal.js';
import '../shared/ui/smooth-scroll.js';

async function init() {
  // Load data and hydrate prices
  const data = await loadData();
  hydrate(data);

  // Modal handlers
  document.querySelectorAll('[data-modal-open]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.modalOpen;
      const modal = document.getElementById(`modal-${id}`);
      if (modal) {
        if (btn.dataset.house) {
          const input = modal.querySelector('[data-plot-number]');
          if (input) input.value = btn.dataset.house;
        }
        modal.showModal();
      }
    });
  });

  document.querySelectorAll('[data-modal-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('dialog');
      if (modal) modal.close();
    });
  });

  // Header scroll behavior
  const header = document.querySelector('.promo-header');
  let lastScroll = 0;
  window.addEventListener('scroll', () => {
    const currentScroll = window.pageYOffset;
    if (currentScroll > 100) {
      header.style.background = 'rgba(30, 41, 39, 0.95)';
    } else {
      header.style.background = 'rgba(30, 41, 39, 0.9)';
    }
    lastScroll = currentScroll;
  }, { passive: true });

  // FAQ accordion
  document.querySelectorAll('.promo-faq__question').forEach(q => {
    q.addEventListener('click', () => {
      const item = q.closest('.promo-faq__item');
      const answer = item.querySelector('.promo-faq__answer');
      const isOpen = answer.style.display === 'block';
      
      // Close all
      document.querySelectorAll('.promo-faq__answer').forEach(a => a.style.display = 'none');
      
      // Toggle current
      if (!isOpen) answer.style.display = 'block';
    });
  });

  // Image zoom animation on scroll
  const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -10% 0px'
  };

  const zoomObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.animation = 'imageZoom var(--duration-zoom) var(--ease-standard) forwards';
      }
    });
  }, observerOptions);

  document.querySelectorAll('.promo-nature__card img, .promo-house__gallery img').forEach(img => {
    zoomObserver.observe(img);
  });

  console.log('Promo landing initialized');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

// CSS animation for zoom
const style = document.createElement('style');
style.textContent = `
@keyframes imageZoom {
  from { transform: scale(1); }
  to { transform: scale(1.06); }
}
`;
document.head.appendChild(style);

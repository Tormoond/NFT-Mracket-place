import { onScrollToElement } from './scroll';
import { closeMobileMenu } from './open-close-mobile-menu';

const mobileMenuRef = document.querySelector('.js-mobile-menu');

if (mobileMenuRef) {
  mobileMenuRef.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    event.preventDefault();
    closeMobileMenu();
    onScrollToElement(link.hash.slice(1));
  });
}

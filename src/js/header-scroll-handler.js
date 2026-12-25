import { onScrollToElement } from './scroll';

const headerNavRef = document.querySelector('.js-header-nav');

if (headerNavRef) {
  headerNavRef.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;

    event.preventDefault();
    onScrollToElement(link.hash.slice(1));
  });
}

/** Показує блок «Page not found» замість вмісту сторінки. */
export const showNotFound = () => {
  document.title = 'Page not found | NFT Marketplace';
  document.querySelector('.js-page-content').hidden = true;
  document.querySelector('.js-not-found').hidden = false;
};

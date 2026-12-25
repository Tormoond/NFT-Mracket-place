const mobileMenuRef = document.querySelector('.js-mobile-menu');
const openMenuRef = document.querySelector('.js-open-menu');
const closeMenuRef = document.querySelector('.js-close-menu');

const setMenuState = isOpen => {
  if (!mobileMenuRef || !openMenuRef) return;

  mobileMenuRef.classList.toggle('is-open', isOpen);
  openMenuRef.setAttribute('aria-expanded', String(isOpen));
  document.body.classList.toggle('is-menu-open', isOpen);
};

export const openMobileMenu = () => setMenuState(true);
export const closeMobileMenu = () => setMenuState(false);

if (mobileMenuRef && openMenuRef && closeMenuRef) {
  openMenuRef.addEventListener('click', openMobileMenu);
  closeMenuRef.addEventListener('click', closeMobileMenu);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !mobileMenuRef.classList.contains('is-open'))
      return;
    closeMobileMenu();
    openMenuRef.focus();
  });

  // Щоб кнопка «Назад» показала саму сторінку, а не відкрите на ній меню
  window.addEventListener('pagehide', closeMobileMenu);

  // Меню існує до 1280px, як у макеті: закриваємо при переході на десктоп
  window.matchMedia('(min-width: 1280px)').addEventListener('change', event => {
    if (event.matches) closeMobileMenu();
  });
}

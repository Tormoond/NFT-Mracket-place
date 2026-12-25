import { isMotionOn, watchMotion } from './motion';

const heroRef = document.querySelector('.js-hero');
const homeContentRef = document.querySelector('.js-home-content');

/** Hero стоїть на місці, а решта сторінки наїжджає на нього. */
const initCover = () => {
  let frame = 0;

  const update = () => {
    frame = 0;
    if (!isMotionOn()) return;
    const heroRect = heroRef.getBoundingClientRect();
    const covered =
      heroRect.bottom - homeContentRef.getBoundingClientRect().top;
    const progress = Math.min(Math.max(covered / heroRect.height, 0), 1);
    heroRef.style.setProperty('--cover', progress.toFixed(3));
    heroRef.classList.toggle('is-covered', progress === 1);
  };

  const requestUpdate = () => {
    frame = frame || requestAnimationFrame(update);
  };

  new ResizeObserver(([{ borderBoxSize }]) => {
    const height = Math.round(borderBoxSize[0].blockSize);
    heroRef.style.setProperty('--hero-height', `${height}px`);
    // Поки сторінку не прокрутили, рахувати нічого
    if (window.scrollY) requestUpdate();
  }).observe(heroRef);

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);

  watchMotion(isOn => {
    heroRef.classList.toggle('is-pinned', isOn);
    if (!isOn) heroRef.classList.remove('is-covered');
    else if (window.scrollY) requestUpdate();
  });

  // Фокус із клавіатури не має лишатися під шаром, що наїхав
  heroRef.addEventListener('focusin', event => {
    const { bottom } = event.target.getBoundingClientRect();
    if (bottom > homeContentRef.getBoundingClientRect().top) {
      window.scrollTo({ top: 0 });
    }
  });
};

if (heroRef && homeContentRef) initCover();

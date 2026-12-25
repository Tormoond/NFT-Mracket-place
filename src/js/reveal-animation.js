import { watchMotion } from './motion';

const EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
const STAGGER = 70;
const MAX_STAGGER_STEPS = 6;

const TITLES =
  '.section-title, .highlight-title, .footer-title, .premium-tagline';
const BLOCKS = [
  '.section-heading .lead',
  '.section-action',
  '.digest-image',
  '.digest-text',
  '.digest-form',
  '.highlight-artist',
  '.highlight-countdown',
  '.highlight-button',
  '.info-label',
  '.nft-details-description',
  '.nft-card',
  '.collection-card',
  '.creators-item',
  '.premium-card',
  '.premium-emblem',
  '.premium-description',
  '.premium-prices',
  '.premium-tags',
  '.premium-button',
  '.categories-link',
  '.how-it-works-item',
  '.rankings-row',
  '.footer-about',
  '.footer-link',
  '.footer-digest-text',
  '.footer-form',
].join(', ');

/** Ділить заголовок на слова; заголовки з вкладеними тегами не чіпає. */
const splitWords = titleRef => {
  if (titleRef.children.length) return [];

  const words = titleRef.textContent.trim().split(/\s+/);
  titleRef.textContent = '';
  return words.map((word, index) => {
    const wordRef = document.createElement('span');
    const innerRef = document.createElement('span');
    wordRef.className = 'word';
    innerRef.className = 'word-inner';
    innerRef.textContent = word;
    wordRef.append(innerRef);
    titleRef.append(index ? ' ' : '', wordRef);
    return innerRef;
  });
};

const revealTitle = (titleRef, delay) => {
  splitWords(titleRef).forEach((wordRef, index) =>
    wordRef.animate(
      { transform: ['translateY(1.3em) rotate(6deg)', 'none'] },
      {
        duration: 900,
        delay: delay + index * STAGGER,
        easing: EASING,
        fill: 'backwards',
      }
    )
  );
};

const revealBlock = (blockRef, delay) =>
  blockRef.animate(
    {
      opacity: [0, 1],
      transform: ['translateY(36px)', 'none'],
    },
    { duration: 800, delay, easing: EASING, fill: 'backwards' }
  );

const reveal = (targetRef, delay) => {
  targetRef.classList.remove('is-waiting');
  if (targetRef.matches(TITLES)) revealTitle(targetRef, delay);
  else revealBlock(targetRef, delay);
};

/*
 * Позиції беремо зі спостерігача, а не через getBoundingClientRect: так
 * старт сторінки не чекає на розрахунок усієї розкладки.
 */
const observer = new IntersectionObserver(
  entries => {
    let step = 0;

    entries.forEach(({ target, isIntersecting, boundingClientRect }) => {
      const isWaiting = target.classList.contains('is-waiting');

      if (isWaiting && isIntersecting) {
        reveal(target, Math.min(step, MAX_STAGGER_STEPS) * STAGGER);
        step += 1;
        observer.unobserve(target);
      } else if (!isWaiting && boundingClientRect.top > window.innerHeight) {
        // Перша перевірка: елемент нижче екрана, тож він чекає на появу
        target.classList.add('is-waiting');
      } else if (!isWaiting) {
        // Уже на першому екрані — лишаємо як є
        observer.unobserve(target);
      }
    });
  },
  { rootMargin: '0px 0px -8% 0px' }
);

watchMotion(isOn => {
  const targetRefs = document.querySelectorAll(`${TITLES}, ${BLOCKS}`);
  if (isOn) {
    targetRefs.forEach(targetRef => observer.observe(targetRef));
    return;
  }

  // Анімації вимкнули: показуємо все, що ще чекало або саме з'являлося
  observer.disconnect();
  targetRefs.forEach(targetRef => targetRef.classList.remove('is-waiting'));
  document.getAnimations().forEach(animation => animation.cancel());
});

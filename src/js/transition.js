import { isMotionOn } from './motion';

const isSupported =
  'startViewTransition' in document &&
  CSS.supports('selector(:active-view-transition-type(list))');

/** Чекає кінця переходу між сторінками: важка робота смикала б його. */
export const waitForTransition = () =>
  Promise.allSettled(
    document
      .getAnimations()
      .filter(({ effect }) =>
        effect.pseudoElement?.startsWith('::view-transition')
      )
      .map(({ finished }) => finished)
  );

/**
 * Оновлює список із плавним переходом: картки й рядки, що лишилися, перелітають
 * на нові місця. Вигляд описано в css/base/transition.css.
 * @param {Function} update міняє DOM; браузер викликає її трохи згодом
 */
export const updateWithTransition = update => {
  if (!isSupported || !isMotionOn()) {
    update();
    return;
  }

  const { ready } = document.startViewTransition({ update, types: ['list'] });
  // Наступна дія обриває попередній перехід, і це не помилка
  ready.catch(() => {});
};

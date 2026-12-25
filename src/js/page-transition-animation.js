/*
 * Перехід між сторінками малює сам браузер, його вигляд описано в
 * css/base/transition.css. Тут лише кажемо, що є спільного у старої й нової
 * сторінок: шапка стоїть на місці, а картинка роботи чи митця перелітає,
 * наприклад, із картки в обкладинку. Такі картинки мають атрибут data-nft
 * або data-artist.
 */
import { isMotionOn } from './motion';

const DETAIL_PAGES = { nft: 'nft.html', artist: 'artist.html' };
const SHARED_KEY = 'nft-marketplace-shared';

const headerRef = document.querySelector('.header');
let clickedLinkRef = null;
let sharedRefs = {}; // ім'я → елемент

const isGoingBack = ({ navigationType, from, entry }) =>
  navigationType === 'traverse' && entry.index < from.index;

const isOnScreen = elementRef => {
  const { top, bottom, height } = elementRef.getBoundingClientRect();
  return height > 0 && bottom > 0 && top < window.innerHeight;
};

/** Якщо однакових картинок кілька — та, що найближче до натиснутого посилання. */
const findNearest = imageRefs => {
  let areaRef = clickedLinkRef ?? document.body;
  while (areaRef && !imageRefs.some(ref => areaRef.contains(ref))) {
    areaRef = areaRef.parentElement;
  }
  return imageRefs.find(ref => areaRef?.contains(ref));
};

/** Летить картинка того, що відкривають, а на шляху назад — що закривають. */
const findImage = activation => {
  const { url } = isGoingBack(activation) ? activation.from : activation.entry;
  const { pathname, searchParams } = new URL(url);
  const kind = Object.keys(DETAIL_PAGES).find(key =>
    pathname.endsWith(DETAIL_PAGES[key])
  );
  if (!kind) return null;

  const id = searchParams.get('id');
  const imageRefs = [...document.querySelectorAll(`[data-${kind}]`)];
  return findNearest(
    imageRefs.filter(ref => ref.dataset[kind] === id && isOnScreen(ref))
  );
};

const share = (name, elementRef) => {
  if (!elementRef || !isOnScreen(elementRef)) return;
  elementRef.style.viewTransitionName = name;
  sharedRefs[name] = elementRef;
};

const release = () => {
  Object.values(sharedRefs).forEach(ref => {
    ref.style.viewTransitionName = '';
  });
  sharedRefs = {};
};

/** Перехід обірвано (вимкнено, вкладку сховали, пішли далі) — не помилка. */
const allowSkipping = viewTransition => viewTransition?.ready.catch(() => {});

document.addEventListener('click', event => {
  clickedLinkRef = event.target.closest('a');
});

// Стара сторінка, просто перед знімком
window.addEventListener('pageswap', ({ viewTransition, activation }) => {
  release();
  allowSkipping(viewTransition);
  if (!isMotionOn()) {
    viewTransition?.skipTransition();
    return;
  }
  if (viewTransition && activation) {
    // Відкрите меню лежить у шапці, тож тоді вона йде разом зі сторінкою
    const isMenuOpen = document.body.classList.contains('is-menu-open');
    if (!isMenuOpen) share('header', headerRef);
    share('image', findImage(activation));
  }
  sessionStorage.setItem(SHARED_KEY, Object.keys(sharedRefs).join());
});

// Нова сторінка, просто перед першим кадром
window.addEventListener('pagereveal', async ({ viewTransition }) => {
  const activation = window.navigation?.activation;
  release();
  allowSkipping(viewTransition);
  if (!isMotionOn()) {
    viewTransition?.skipTransition();
    return;
  }
  if (!viewTransition || !activation) return;

  if (isGoingBack(activation)) {
    viewTransition.types.delete('forward');
    viewTransition.types.add('back');
  }

  // Спільне лише те, що було видно й на старій сторінці
  const names = sessionStorage.getItem(SHARED_KEY) ?? '';
  if (names.includes('header')) share('header', headerRef);
  if (names.includes('image')) share('image', findImage(activation));

  const revealedRefs = sharedRefs;
  await viewTransition.finished;
  // Якщо з цієї сторінки вже йдуть далі, імена потрібні новому переходу
  if (sharedRefs === revealedRefs) release();
});

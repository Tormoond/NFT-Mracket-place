/*
 * Чи рухається сайт. Анімації вмикає й вимикає кнопка в шапці
 * (motion-switch-handler.js), а доки нею не користувалися, діє налаштування
 * системи «зменшити рух». Вимкнено — це клас is-still на <html>: за ним CSS
 * зупиняє свої анімації, а скрипти питають isMotionOn(). До першого кадру клас
 * ставить partials/head-links.html.
 */
const STORAGE_KEY = 'nft-marketplace-motion';
const rootRef = document.documentElement;

export const isMotionOn = () => !rootRef.classList.contains('is-still');

const applyMotion = isOn => {
  if (isOn === isMotionOn()) return;
  rootRef.classList.toggle('is-still', !isOn);
  document.dispatchEvent(new CustomEvent('motionchange'));
};

export const setMotion = isOn => {
  try {
    localStorage.setItem(STORAGE_KEY, isOn ? 'on' : 'off');
  } catch {
    // Сховище недоступне: вибір діє, доки не перейдуть на іншу сторінку.
  }
  applyMotion(isOn);
};

/**
 * Виконує action(isOn) одразу й після кожного перемикання.
 * @returns {() => void} припиняє стежити
 */
export const watchMotion = action => {
  const run = () => action(isMotionOn());
  document.addEventListener('motionchange', run);
  run();
  return () => document.removeEventListener('motionchange', run);
};

const syncMotion = () => {
  try {
    const choice = localStorage.getItem(STORAGE_KEY);
    if (choice) applyMotion(choice === 'on');
  } catch {
    // Сховище недоступне: синхронізувати нічого.
  }
};

// Анімації перемкнули в іншій вкладці
window.addEventListener('storage', ({ key }) => {
  if (key === STORAGE_KEY) syncMotion();
});

// Або на сторінці, з якої щойно повернулися кнопкою «Назад»
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) syncMotion();
});

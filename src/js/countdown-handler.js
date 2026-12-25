const PERIOD = 60 * 60 * 60; // 60 годин у секундах
const pad = number => String(number).padStart(2, '0');

/**
 * Демо-таймер: кожен NFT має стале 60-годинне вікно, що повторюється, тому
 * відлік не скидається після оновлення сторінки. Замінити на реальний час
 * завершення аукціону.
 */
const getSecondsLeft = nftId => {
  const offset = [...nftId].reduce(
    (sum, char) => (sum * 31 + char.charCodeAt(0)) % PERIOD,
    0
  );
  return PERIOD - 1 - ((Math.floor(Date.now() / 1000) + offset) % PERIOD);
};

const countdownRef = document.querySelector('.js-countdown');

export const startCountdown = nftId => {
  if (!countdownRef) return;

  const hoursRef = countdownRef.querySelector('.js-hours');
  const minutesRef = countdownRef.querySelector('.js-minutes');
  const secondsRef = countdownRef.querySelector('.js-seconds');

  const update = () => {
    const left = getSecondsLeft(nftId);
    hoursRef.textContent = pad(Math.floor(left / 3600));
    minutesRef.textContent = pad(Math.floor(left / 60) % 60);
    secondsRef.textContent = pad(left % 60);
  };

  update();
  setInterval(update, 1000);
};

if (countdownRef?.dataset.nftId) startCountdown(countdownRef.dataset.nftId);

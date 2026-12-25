/**
 * Стан користувача (акаунт, гаманець, підписки, ставки) живе в localStorage.
 * Коли з'явиться бекенд, запити до API робити звідси.
 */
const STORAGE_KEY = 'nft-marketplace';

const emptyState = {
  account: null, // { username, email }, пароль сюди не потрапляє ніколи
  wallet: null, // { address, provider }
  following: [],
  bids: {}, // найвища ставка з цього браузера за id NFT
  subscribed: [],
};

const readState = () => {
  try {
    return { ...emptyState, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return { ...emptyState };
  }
};

let state = readState();

export const getState = () => state;

export const setState = patch => {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Сховище недоступне або заповнене: стан лишається до перезавантаження.
  }
  document.dispatchEvent(new CustomEvent('statechange'));
};

export const onStateChange = callback =>
  document.addEventListener('statechange', callback);

export const getHighestBid = nft =>
  Math.max(nft.highestBid, state.bids[nft.id] || 0);

// Зміни з інших вкладок
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  state = readState();
  document.dispatchEvent(new CustomEvent('statechange'));
});

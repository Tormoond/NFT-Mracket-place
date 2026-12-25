/**
 * Гаманці-розширення: пошук через EIP-6963, запасний варіант — window.ethereum.
 * Запитується лише адреса, без підписів і транзакцій.
 */
const walletIds = { metamask: 'io.metamask', coinbase: 'com.coinbase.wallet' };
const announcedProviders = new Map();

window.addEventListener('eip6963:announceProvider', ({ detail }) => {
  announcedProviders.set(detail.info.rdns, detail.provider);
});
window.dispatchEvent(new Event('eip6963:requestProvider'));

const findProvider = walletId => {
  const announced = announcedProviders.get(walletIds[walletId]);
  if (announced) return announced;

  const { ethereum } = window;
  const injected = ethereum?.providers || (ethereum ? [ethereum] : []);
  return injected.find(provider =>
    walletId === 'coinbase'
      ? provider.isCoinbaseWallet
      : provider.isMetaMask && !provider.isCoinbaseWallet
  );
};

/** Повертає { address } або { error: 'not-installed' | 'rejected' | 'failed' } */
export const connectWallet = async walletId => {
  const provider = findProvider(walletId);
  if (!provider) return { error: 'not-installed' };

  try {
    const accounts = await provider.request({ method: 'eth_requestAccounts' });
    const address = accounts?.[0];
    return address ? { address } : { error: 'failed' };
  } catch (error) {
    // 4001 — користувач відхилив запит (EIP-1193)
    return { error: error.code === 4001 ? 'rejected' : 'failed' };
  }
};

import { findNft } from './data';
import { formatAddress } from './format';
import { getState, onStateChange, setState } from './storage';
import { showToast, showToastAfterRedirect } from './toast';
import { connectWallet } from './wallet';

const connectWalletRef = document.querySelector('.js-connect-wallet');

const initConnectWallet = () => {
  const optionsRef = connectWalletRef.querySelector('.js-wallet-options');
  const connectedRef = connectWalletRef.querySelector('.js-wallet-connected');
  const messageRef = connectWalletRef.querySelector('.js-wallet-message');
  const buttonRefs = optionsRef.querySelectorAll('[data-wallet]');

  const render = () => {
    const { wallet } = getState();
    optionsRef.hidden = Boolean(wallet);
    connectedRef.hidden = !wallet;
    if (!wallet) return;
    connectedRef.querySelector('.js-wallet-provider').textContent =
      wallet.provider;
    connectedRef.querySelector('.js-wallet-address').textContent =
      formatAddress(wallet.address);
  };

  const showError = (error, { name, install }) => {
    if (error === 'not-installed') {
      messageRef.innerHTML = `${name} isn't installed in this browser. <a class="connect-wallet-link" href="${install}" target="_blank" rel="noreferrer">Install ${name}</a>, then reload this page.`;
    } else if (error === 'rejected') {
      messageRef.textContent = `The request was declined in ${name}. Choose the wallet again to retry.`;
    } else {
      messageRef.textContent = `${name} didn't return an account. Unlock it and try again.`;
    }
  };

  optionsRef.addEventListener('click', async event => {
    const buttonRef = event.target.closest('[data-wallet]');
    if (!buttonRef) return;

    const { wallet, name } = buttonRef.dataset;
    // WalletConnect потребує власного projectId з cloud.reown.com
    if (wallet === 'walletconnect') {
      messageRef.textContent =
        "Wallet Connect isn't available yet. Use Metamask or Coinbase for now.";
      return;
    }

    messageRef.textContent = `Waiting for ${name}…`;
    buttonRefs.forEach(ref => (ref.disabled = true));
    const { address, error } = await connectWallet(wallet);
    buttonRefs.forEach(ref => (ref.disabled = false));

    if (error) {
      showError(error, buttonRef.dataset);
      return;
    }

    messageRef.textContent = '';
    setState({ wallet: { address, provider: name } });

    // Після «Place Bid» повертаємо людину до того самого NFT.
    const nft = findNft(new URLSearchParams(window.location.search).get('nft'));
    if (nft) {
      showToastAfterRedirect(`${name} connected`, `./nft.html?id=${nft.id}`);
    } else {
      showToast(`${name} connected`);
    }
  });

  connectedRef
    .querySelector('.js-disconnect')
    .addEventListener('click', () => setState({ wallet: null }));

  onStateChange(render);
  render();
};

if (connectWalletRef) initConnectWallet();

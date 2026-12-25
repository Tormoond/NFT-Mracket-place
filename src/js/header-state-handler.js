import { formatAddress } from './format';
import { getState, onStateChange } from './storage';

const headerRef = document.querySelector('.header');

const renderHeaderState = () => {
  const { account, wallet } = getState();
  headerRef.querySelectorAll('.js-wallet-label').forEach(labelRef => {
    labelRef.textContent = wallet
      ? formatAddress(wallet.address)
      : 'Connect a wallet';
  });
  headerRef.querySelectorAll('.js-account-label').forEach(labelRef => {
    labelRef.textContent = account ? account.username : 'Sign Up';
  });
};

if (headerRef) {
  headerRef.querySelectorAll('a[href]').forEach(linkRef => {
    if (linkRef.pathname === window.location.pathname) {
      linkRef.setAttribute('aria-current', 'page');
    }
  });

  onStateChange(renderHeaderState);
  renderHeaderState();
}

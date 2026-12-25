const PENDING_KEY = 'nft-marketplace-toast';
let hideTimer;

const regionRef = document.createElement('div');
regionRef.className = 'toast-region';
regionRef.setAttribute('role', 'status');
document.body.append(regionRef);

export const showToast = text => {
  const toastRef = document.createElement('p');
  toastRef.className = 'toast';
  toastRef.textContent = text;
  regionRef.replaceChildren(toastRef);

  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => regionRef.replaceChildren(), 4000);
};

/** Повідомлення, яке з'явиться вже на наступній сторінці. */
export const showToastAfterRedirect = (text, url) => {
  sessionStorage.setItem(PENDING_KEY, text);
  window.location.href = url;
};

const pendingText = sessionStorage.getItem(PENDING_KEY);
if (pendingText) {
  sessionStorage.removeItem(PENDING_KEY);
  showToast(pendingText);
}

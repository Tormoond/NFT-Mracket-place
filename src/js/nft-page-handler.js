import { createArtistLink, createNftCard } from './cards';
import { startCountdown } from './countdown-handler';
import { findNft, getCreatedBy, premium } from './data';
import { formatDate, formatEth, formatWeth } from './format';
import {
  getLargeNftImage,
  getNftImage,
  getNftSrcset,
  getSmallNftImage,
  getWideImage,
} from './images';
import { startLiveCover } from './nft-cover-animation';
import { showNotFound } from './not-found';
import { getHighestBid, getState, onStateChange, setState } from './storage';
import { showToast } from './toast';

// Обкладинка 660×590 на всю ширину, але не вища, ніж дозволяє nft-details.css
const COVER_SIZES =
  '(min-width: 1280px) 627px, (min-width: 768px) 470px, min(100vw, 78vh)';

const nftPageRef = document.querySelector('.js-nft-page');

/** Який рушій оживляє обкладинку: той самий, що й картку цієї роботи. */
const getSceneHook = id => {
  if (id === 'space-walking') return 'js-hero-cover';
  if (premium.some(({ nftId }) => nftId === id)) return 'js-premium-cover';
  return 'js-nft-live-cover';
};

/*
 * Живе полотно лягає під фото .scene-photo, тож рамка збігається з самою
 * роботою. На елемент із data-nft під час переходу прилітає картинка з картки.
 */
const createCover = ({ id, title }) => {
  const image = getNftImage(id);
  const smallImage = getSmallNftImage(id);
  const srcset = getNftSrcset(id);
  const wideImage = getWideImage(id);
  const wideSrcset =
    wideImage && `${wideImage[0]} 1280w, ${wideImage[1]} 1920w`;
  // Доки велике фото вантажиться, на його місці мале: воно вже було в картці
  const placeholder = `style="background-image: url('${smallImage}')"`;
  const art = `
    <div class="nft-cover-art nft-cover-${id} ${getSceneHook(
    id
  )}" data-nft="${id}">
      <img class="nft-cover-image scene-photo" src="${image}" srcset="${srcset}" sizes="${COVER_SIZES}" alt="${title}" fetchpriority="high" ${placeholder} />
    </div>`;
  const wide = alt => `
    <picture class="nft-cover-photo scene-photo">
      <source media="(max-width: 767px)" srcset="${srcset}" sizes="100vw" />
      <img class="nft-cover-image" src="${wideImage[0]}" srcset="${wideSrcset}" sizes="max(100vw, 1280px)" alt="${alt}" fetchpriority="high" ${placeholder} />
    </picture>`;

  if (id === 'magic-mushroom-0324') {
    return `
      <div class="nft-cover-wide nft-cover-magic-mushroom js-premium-cover" data-nft="${id}" data-scene="magic-mushroom-cover">
        ${wide(title)}
      </div>`;
  }
  // Широке фото — та сама робота, домальована обабіч: жива лише середина
  if (wideImage) {
    return `<div class="nft-cover-wide" data-nft="${id}">${wide(
      ''
    )}${art}</div>`;
  }
  return `<img class="nft-cover-backdrop" src="${smallImage}" alt="" />${art}`;
};

const renderNft = nft => {
  const find = selector => nftPageRef.querySelector(selector);

  document.title = `${nft.title} | NFT Marketplace`;
  find('.js-nft-cover').innerHTML = createCover(nft);
  find('.js-nft-title').textContent = nft.title;
  find('.js-nft-date').textContent = `Minted on ${formatDate(nft.mintedOn)}`;
  find('.js-nft-artist').innerHTML = createArtistLink(
    nft.artistId,
    'artist-link-sans artist-link-large'
  );
  find('.js-nft-description').textContent = nft.description;
  find('.js-nft-original').href = getLargeNftImage(nft.id);
  find('.js-nft-price').textContent = formatEth(nft.price);
  find('.js-nft-tags').innerHTML = nft.tags
    .map(
      tag =>
        `<li><a class="nft-details-tag" href="./marketplace.html?q=${tag}">${tag}</a></li>`
    )
    .join('');
  find('.js-artist-page-link').href = `./artist.html?id=${nft.artistId}`;

  const moreNfts = getCreatedBy(nft.artistId).filter(
    item => item.id !== nft.id
  );
  const moreListRef = find('.js-nft-more-list');
  moreListRef.innerHTML = moreNfts
    .slice(0, 9)
    .map(item => createNftCard(item))
    .join('');
  moreListRef.hidden = !moreNfts.length;
  find('.js-nft-more-title').hidden = !moreNfts.length;
};

const initBidDialog = nft => {
  const dialogRef = document.querySelector('.js-bid-dialog');
  const formRef = dialogRef.querySelector('.js-bid-form');
  const connectRef = dialogRef.querySelector('.js-bid-connect');
  const errorRef = dialogRef.querySelector('.js-bid-error');
  const inputRef = formRef.elements.amount;

  const setError = text => {
    errorRef.textContent = text;
    inputRef.setAttribute('aria-invalid', String(Boolean(text)));
  };

  const renderBid = () => {
    const highestBid = getHighestBid(nft);
    const isConnected = Boolean(getState().wallet);
    document.querySelectorAll('.js-nft-highest-bid').forEach(bidRef => {
      bidRef.textContent = formatWeth(highestBid);
    });
    inputRef.placeholder = (highestBid + 0.05).toFixed(2);
    formRef.hidden = !isConnected;
    connectRef.hidden = isConnected;
  };

  dialogRef.querySelector('.js-bid-title').textContent = `Bid on ${nft.title}`;
  connectRef.querySelector('a').href = `./connect-wallet.html?nft=${nft.id}`;

  document.querySelector('.js-open-bid').addEventListener('click', () => {
    setError('');
    formRef.reset();
    dialogRef.showModal();
  });

  dialogRef.addEventListener('click', event => {
    const isBackdrop = event.target === dialogRef;
    if (isBackdrop || event.target.closest('.js-close-bid')) dialogRef.close();
  });

  inputRef.addEventListener('input', () => setError(''));

  formRef.addEventListener('submit', event => {
    event.preventDefault();
    const highestBid = getHighestBid(nft);
    // Рахуємо в сотих, щоб уникнути похибок дробових чисел.
    const cents = Math.round(Number(inputRef.value.replace(',', '.')) * 100);
    if (!Number.isFinite(cents) || cents <= Math.round(highestBid * 100)) {
      setError(`Enter an amount above ${formatWeth(highestBid)}`);
      return;
    }

    const amount = cents / 100;
    setState({ bids: { ...getState().bids, [nft.id]: amount } });
    dialogRef.close();
    showToast(`Demo bid of ${formatWeth(amount)} saved. No funds were moved.`);
  });

  onStateChange(renderBid);
  renderBid();
};

if (nftPageRef) {
  const nft = findNft(new URLSearchParams(window.location.search).get('id'));
  if (nft) {
    renderNft(nft);
    const liveCoverRef = nftPageRef.querySelector('.js-nft-live-cover');
    if (liveCoverRef) startLiveCover(liveCoverRef);
    initBidDialog(nft);
    startCountdown(nft.id);
  } else {
    showNotFound();
  }
}

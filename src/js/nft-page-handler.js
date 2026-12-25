import { createArtistLink, createNftCard } from './cards';
import { startCountdown } from './countdown-handler';
import { findNft, getCreatedBy } from './data';
import { formatDate, formatEth, formatWeth } from './format';
import { getNftImage, getSmallNftImage, getWideImage } from './images';
import { showNotFound } from './not-found';
import { getHighestBid, getState, onStateChange, setState } from './storage';
import { showToast } from './toast';

const nftPageRef = document.querySelector('.js-nft-page');

const renderNft = nft => {
  const find = selector => nftPageRef.querySelector(selector);
  const image = getNftImage(nft.id);
  const smallImage = getSmallNftImage(nft.id);
  const wideImage = getWideImage(nft.id);
  // Доки велике фото вантажиться, на його місці мале: воно вже було в картці
  const coverAttributes = `
    data-nft="${nft.id}" alt="${nft.title}" fetchpriority="high"
    style="background-image: url('${smallImage}')"`;

  document.title = `${nft.title} | NFT Marketplace`;
  find('.js-nft-cover').innerHTML = wideImage
    ? `<picture>
         <source media="(max-width: 767px)" srcset="${image}" />
         <img class="nft-cover-wide" src="${wideImage}" ${coverAttributes} />
       </picture>`
    : `<img class="nft-cover-backdrop" src="${smallImage}" alt="" />
       <img class="nft-cover-art" src="${image}" ${coverAttributes} />`;
  find('.js-nft-title').textContent = nft.title;
  find('.js-nft-date').textContent = `Minted on ${formatDate(nft.mintedOn)}`;
  find('.js-nft-artist').innerHTML = createArtistLink(
    nft.artistId,
    'artist-link-sans artist-link-large'
  );
  find('.js-nft-description').textContent = nft.description;
  find('.js-nft-original').href = image;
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
    initBidDialog(nft);
    startCountdown(nft.id);
  } else {
    showNotFound();
  }
}

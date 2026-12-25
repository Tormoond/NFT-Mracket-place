import { findArtist } from './data';
import { formatEth, formatWeth } from './format';
import {
  getAvatarImage,
  getNftImage,
  getNftSrcset,
  getSmallNftImage,
} from './images';
import { getHighestBid } from './storage';

// Ширина картки в сітці: 1, 2 або 3 колонки
const CARD_SIZES =
  '(min-width: 1100px) 330px, (min-width: 600px) 45vw, calc(100vw - 60px)';

/** Перші картки на екрані вантажимо одразу, решту — під час прокручування. */
const createImageAttributes = (id, isPriority, sizes = CARD_SIZES) => `
  src="${getNftImage(id)}"
  srcset="${getNftSrcset(id)}"
  sizes="${sizes}"
  ${isPriority ? 'fetchpriority="high"' : 'loading="lazy"'}`;

export const createArtistLink = (artistId, className = '') => `
  <a class="artist-link ${className}" href="./artist.html?id=${artistId}">
    <img class="artist-link-avatar" data-artist="${artistId}" src="${getAvatarImage(
  artistId,
  'small'
)}" alt="" width="24" height="24" loading="lazy" />
    <span>${findArtist(artistId).name}</span>
  </a>`;

const createPrices = nft => `
  <dl class="nft-card-prices">
    <div><dt>Price</dt><dd>${formatEth(nft.price)}</dd></div>
    <div><dt>Highest Bid</dt><dd>${formatWeth(getHighestBid(nft))}</dd></div>
  </dl>`;

/*
 * Фото в рамці .js-live-cover оживає, якщо робота має свій світ
 * (live-worlds.js): і на картці роботи, і на обкладинці колекції.
 */
export const createNftCard = (nft, { isPriority } = {}) => `
  <li class="nft-card" style="--item: nft-${nft.id}">
    <div class="nft-card-cover js-live-cover" data-nft="${nft.id}">
      <img class="nft-card-image scene-photo" ${createImageAttributes(
        nft.id,
        isPriority
      )} alt="" width="660" height="590" />
    </div>
    <div class="nft-card-body">
      <h3 class="nft-card-title">
        <a class="card-link" href="./nft.html?id=${nft.id}">${nft.title}</a>
      </h3>
      ${createArtistLink(nft.artistId)}
      ${createPrices(nft)}
    </div>
  </li>`;

/**
 * Картка, на якій фото оживає (premium-animation.js). Власне оформлення дає
 * клас premium-<id> на елементі, що її містить (premium-cards.css).
 */
export const createPremiumCard = (
  nft,
  { heading = 'h3', order = 0, sizes = CARD_SIZES, isPriority, hasPrices } = {}
) => `
  <article class="premium-card js-premium-card">
    <div class="premium-cover js-premium-cover" data-nft="${
      nft.id
    }" data-order="${order}">
      <img class="premium-image scene-photo" ${createImageAttributes(
        nft.id,
        isPriority,
        sizes
      )} alt="" width="660" height="590" />
    </div>
    <div class="premium-card-body">
      <${heading} class="nft-card-title">
        <a class="card-link" href="./nft.html?id=${nft.id}">${nft.title}</a>
      </${heading}>
      ${createArtistLink(nft.artistId)}
      ${hasPrices ? createPrices(nft) : ''}
    </div>
  </article>`;

export const createCollectionCard = (collection, { isPriority } = {}) => {
  const [main, ...thumbs] = (collection.covers || collection.nftIds).slice(
    0,
    3
  );
  return `
  <li class="collection-card" style="--item: collection-${collection.id}">
    <div class="collection-card-cover js-live-cover" data-nft="${main}">
      <img class="collection-card-main scene-photo" ${createImageAttributes(
        main,
        isPriority
      )} alt="" width="330" height="330" />
    </div>
    <div class="collection-card-thumbs">
      ${thumbs
        .map(
          id =>
            `<img src="${getSmallNftImage(
              id
            )}" alt="" width="100" height="100" loading="lazy" />`
        )
        .join('')}
      <span class="collection-card-count">${
        collection.itemsLabel
      }<span class="visually-hidden"> items</span></span>
    </div>
    <h3 class="collection-card-title">
      <a class="card-link" href="./marketplace.html?collection=${
        collection.id
      }">${collection.name}</a>
    </h3>
    ${createArtistLink(collection.curatorId, 'artist-link-sans')}
  </li>`;
};

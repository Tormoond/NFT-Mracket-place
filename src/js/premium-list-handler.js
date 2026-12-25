import { createPremiumCard } from './cards';
import { findNft, premium } from './data';
import { formatEth, formatWeth } from './format';
import { createIcon } from './icon';
import { getHighestBid } from './storage';

const HOME_IDS = ['cryptocity', 'space-travel', 'violet-descent'];
// Ширина картки на сторінці: як у hero
const WIDE_SIZES =
  '(min-width: 1280px) 510px, (min-width: 768px) 42vw, calc(100vw - 60px)';
// Третя картка на головній: на планшеті вона на весь ряд (discover.css)
const ROW_SIZES = '(min-width: 1100px) 330px, calc(100vw - 60px)';

const homeListRef = document.querySelector('.js-discover-list');
const listRef = document.querySelector('.js-premium-list');

const createHomeItem = (nft, order) => `
  <li class="premium-item premium-${nft.id}">
    ${createPremiumCard(nft, {
      order,
      hasPrices: true,
      sizes: order === 2 ? ROW_SIZES : undefined,
    })}
  </li>`;

const padNumber = value => String(value).padStart(2, '0');

const createRow = ({ nftId, emblem, tagline }, index) => {
  const nft = findNft(nftId);
  const tags = nft.tags.map(
    tag =>
      `<li><a class="premium-tag" href="./marketplace.html?q=${tag}">${tag}</a></li>`
  );

  return `
  <li class="premium-item premium-${nft.id}">
    ${createPremiumCard(nft, {
      heading: 'h2',
      sizes: WIDE_SIZES,
      isPriority: !index,
    })}
    <div class="premium-info">
      <p class="premium-number">
        ${createIcon(emblem, 'premium-emblem')}
        <span>${padNumber(index + 1)} / ${padNumber(premium.length)}</span>
      </p>
      <p class="premium-tagline">${tagline}</p>
      <p class="premium-description">${nft.description}</p>
      <dl class="premium-prices">
        <div><dt>Price</dt><dd>${formatEth(nft.price)}</dd></div>
        <div><dt>Highest Bid</dt><dd>${formatWeth(
          getHighestBid(nft)
        )}</dd></div>
      </dl>
      <ul class="premium-tags">${tags.join('')}</ul>
      <a class="button premium-button" href="./nft.html?id=${nft.id}">
        ${createIcon('eye', 'button-icon')}<span>View NFT</span>
        <span class="visually-hidden">${nft.title}</span>
      </a>
    </div>
  </li>`;
};

if (homeListRef) {
  homeListRef.innerHTML = HOME_IDS.map(findNft).map(createHomeItem).join('');
}

if (listRef) {
  listRef.innerHTML = premium.map(createRow).join('');
}

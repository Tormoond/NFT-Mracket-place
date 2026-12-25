import { createCollectionCard } from './cards';
import { artists, collections } from './data';
import { formatEth } from './format';
import { getAvatarImage } from './images';

const trendingListRef = document.querySelector('.js-trending-list');
const creatorsListRef = document.querySelector('.js-creators-list');

const createCreatorCard = (artist, index) => `
  <li class="creators-item">
    <span class="rank creators-rank" aria-hidden="true">${index + 1}</span>
    <img class="creators-avatar" data-artist="${
      artist.id
    }" src="${getAvatarImage(artist.id, 'medium')}" srcset="${getAvatarImage(
  artist.id,
  'medium'
)} 120w, ${getAvatarImage(
  artist.id
)} 240w" sizes="(min-width: 1280px) 120px, 60px" alt="" width="120" height="120" loading="lazy" />
    <div>
      <h3 class="creators-name">
        <a class="card-link" href="./artist.html?id=${artist.id}">${
  artist.name
}</a>
      </h3>
      <p class="creators-sales">Total Sales: <span>${formatEth(
        artist.totalSales
      )}</span></p>
    </div>
  </li>`;

if (trendingListRef) {
  trendingListRef.innerHTML = collections
    .slice(0, 3)
    .map(collection => createCollectionCard(collection))
    .join('');
}

if (creatorsListRef) {
  creatorsListRef.innerHTML = artists
    .slice(0, 12)
    .map(createCreatorCard)
    .join('');
}

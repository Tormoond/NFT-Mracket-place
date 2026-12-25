import { getRankings } from './data';
import { formatNumber } from './format';
import { getAvatarImage } from './images';
import { initTabs } from './tabs';

const rankingsBodyRef = document.querySelector('.js-rankings-body');
const rankingsTabsRef = document.querySelector('.js-rankings-tabs');

const createRow = ({ artist, change, sold, volume }, index) => {
  const isDown = change < 0;
  return `
  <tr class="rankings-row" style="--item: artist-${artist.id}">
    <td class="rankings-cell-rank"><span class="rank">${index + 1}</span></td>
    <td class="rankings-cell-artist">
      <a class="rankings-artist card-link" href="./artist.html?id=${artist.id}">
        <img class="rankings-avatar" data-artist="${
          artist.id
        }" src="${getAvatarImage(
    artist.id,
    'medium'
  )}" alt="" width="60" height="60" loading="lazy" />
        <span class="rankings-name">${artist.name}</span>
      </a>
    </td>
    <td class="rankings-cell-change ${isDown ? 'is-down' : 'is-up'}">${
    isDown ? '−' : '+'
  }${Math.abs(change).toFixed(2)}%</td>
    <td class="rankings-cell-sold">${formatNumber(sold)}</td>
    <td class="rankings-cell-volume">${formatNumber(volume, 1)} ETH</td>
  </tr>`;
};

const renderRankings = period => {
  rankingsBodyRef.innerHTML = getRankings(period).map(createRow).join('');
};

if (rankingsBodyRef && rankingsTabsRef) {
  initTabs(rankingsTabsRef, renderRankings);
  renderRankings('today');
}

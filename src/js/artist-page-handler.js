import { createCollectionCard, createNftCard } from './cards';
import { findArtist, getCreatedBy, getCuratedBy, getOwnedBy } from './data';
import { getAvatarImage } from './images';
import { showNotFound } from './not-found';
import { getState, onStateChange, setState } from './storage';
import { initTabs, setTabCount } from './tabs';
import { showToast } from './toast';

const artistPageRef = document.querySelector('.js-artist-page');

const renderProfile = artist => {
  const find = selector => artistPageRef.querySelector(selector);

  document.title = `${artist.name} | NFT Marketplace`;
  const avatarRef = find('.js-artist-avatar');
  const smallAvatar = getAvatarImage(artist.id, 'small');
  avatarRef.src = getAvatarImage(artist.id);
  avatarRef.dataset.artist = artist.id;
  // Доки великий аватар вантажиться, на його місці малий
  avatarRef.style.backgroundImage = `url('${smallAvatar}')`;
  find('.js-artist-name').textContent = artist.name;
  find('.js-artist-address').textContent = artist.address;
  find('.js-artist-volume').textContent = artist.volume;
  find('.js-artist-sold').textContent = artist.nftsSold;
  find('.js-artist-followers').textContent = artist.followers;
  find('.js-artist-bio').textContent = artist.bio;
};

const initActions = artist => {
  const followRef = artistPageRef.querySelector('.js-follow');

  const renderFollow = () => {
    const isFollowing = getState().following.includes(artist.id);
    followRef.classList.toggle('is-following', isFollowing);
    followRef.setAttribute('aria-pressed', String(isFollowing));
    followRef.querySelector('.js-follow-text').textContent = isFollowing
      ? 'Following'
      : 'Follow';
  };

  followRef.addEventListener('click', () => {
    const { following } = getState();
    setState({
      following: following.includes(artist.id)
        ? following.filter(id => id !== artist.id)
        : [...following, artist.id],
    });
  });

  artistPageRef
    .querySelector('.js-copy-address')
    .addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(artist.address);
        showToast('Demo address copied');
      } catch {
        showToast(`Couldn't copy. The address is ${artist.address}`);
      }
    });

  onStateChange(renderFollow);
  renderFollow();
};

const initWorks = artist => {
  const tabsRef = artistPageRef.querySelector('.js-artist-tabs');
  const listRef = artistPageRef.querySelector('.js-artist-list');
  const emptyRef = artistPageRef.querySelector('.js-artist-empty');
  const works = {
    created: getCreatedBy(artist.id),
    owned: getOwnedBy(artist.id),
    collection: getCuratedBy(artist.id),
  };

  const renderWorks = id => {
    const createCard =
      id === 'collection' ? createCollectionCard : createNftCard;
    listRef.innerHTML = works[id].map(item => createCard(item)).join('');
    listRef.hidden = !works[id].length;
    emptyRef.hidden = works[id].length > 0;
  };

  Object.entries(works).forEach(([id, items]) =>
    setTabCount(tabsRef, id, items.length)
  );
  initTabs(tabsRef, renderWorks);
  renderWorks('created');
};

if (artistPageRef) {
  const artist = findArtist(
    new URLSearchParams(window.location.search).get('id')
  );
  if (artist) {
    renderProfile(artist);
    initActions(artist);
    initWorks(artist);
  } else {
    showNotFound();
  }
}

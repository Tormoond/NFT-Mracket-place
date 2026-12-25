import { createCollectionCard, createNftCard } from './cards';
import {
  collections,
  findArtist,
  findCategory,
  findCollection,
  nfts,
} from './data';
import { createIcon } from './icon';
import { initTabs, setTabCount } from './tabs';
import { updateWithTransition } from './transition';

const PAGE_SIZE = 12;
const PRIORITY_COUNT = 3;
const TYPING_PAUSE = 200;

const catalogRef = document.querySelector('.js-catalog');

const initCatalog = () => {
  const formRef = document.querySelector('.js-search-form');
  const filtersRef = document.querySelector('.js-filters');
  const tabsRef = document.querySelector('.js-catalog-tabs');
  const listRef = catalogRef.querySelector('.js-catalog-list');
  const emptyRef = catalogRef.querySelector('.js-catalog-empty');
  const loadMoreRef = catalogRef.querySelector('.js-load-more');
  const inputRef = formRef.elements.q;

  // Пошук, фільтри й вкладка живуть в адресі: посиланням можна поділитися.
  const params = new URLSearchParams(window.location.search);
  let visibleCount = PAGE_SIZE;
  let searchTimer;

  const matches = (...fields) => {
    const text = fields.join(' ').toLowerCase();
    return inputRef.value
      .toLowerCase()
      .split(/\s+/)
      .every(word => text.includes(word));
  };

  const findNfts = (category, collection) =>
    nfts.filter(
      item =>
        (!category || item.category === category.id) &&
        (!collection || collection.nftIds.includes(item.id)) &&
        matches(item.title, findArtist(item.artistId).name, ...item.tags)
    );

  const findCollections = (category, collection) =>
    collections.filter(
      item =>
        (!collection || item.id === collection.id) &&
        (!category ||
          nfts.some(
            nft => nft.category === category.id && item.nftIds.includes(nft.id)
          )) &&
        matches(item.name, findArtist(item.curatorId).name)
    );

  const render = () => {
    const category = findCategory(params.get('category'));
    const collection = findCollection(params.get('collection'));
    const isCollections = params.get('tab') === 'collections';
    const foundNfts = findNfts(category, collection);
    const foundCollections = findCollections(category, collection);
    const found = isCollections ? foundCollections : foundNfts;

    const createCard = isCollections ? createCollectionCard : createNftCard;

    setActiveTab(isCollections ? 'collections' : 'nfts');
    setTabCount(tabsRef, 'nfts', foundNfts.length);
    setTabCount(tabsRef, 'collections', foundCollections.length);

    filtersRef.innerHTML = [
      ['category', category],
      ['collection', collection],
    ]
      .filter(([, item]) => item)
      .map(
        ([key, item]) => `
        <button class="market-filter" type="button" data-filter="${key}">
          <span class="visually-hidden">Remove filter</span>
          ${item.name}${createIcon('close', 'market-filter-icon')}
        </button>`
      )
      .join('');

    listRef.innerHTML = found
      .slice(0, visibleCount)
      .map((item, index) =>
        createCard(item, { isPriority: index < PRIORITY_COUNT })
      )
      .join('');
    listRef.hidden = !found.length;
    emptyRef.hidden = found.length > 0;
    loadMoreRef.hidden = found.length <= visibleCount;
  };

  const setParams = patch => {
    Object.entries(patch).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      query ? `?${query}` : window.location.pathname
    );
    visibleCount = PAGE_SIZE;
    render();
  };

  const setActiveTab = initTabs(tabsRef, id =>
    setParams({ tab: id === 'collections' ? id : '' })
  );

  inputRef.value = params.get('q') || '';

  const search = () =>
    updateWithTransition(() => setParams({ q: inputRef.value.trim() }));

  inputRef.addEventListener('input', () => {
    // Чекаємо на паузу в набиранні, щоб картки не смикалися на кожній літері
    clearTimeout(searchTimer);
    searchTimer = setTimeout(search, TYPING_PAUSE);
  });
  formRef.addEventListener('submit', event => event.preventDefault());

  filtersRef.addEventListener('click', event => {
    const filterRef = event.target.closest('[data-filter]');
    if (!filterRef) return;
    updateWithTransition(() => setParams({ [filterRef.dataset.filter]: '' }));
    inputRef.focus();
  });

  emptyRef.querySelector('.js-clear-search').addEventListener('click', () => {
    inputRef.value = '';
    updateWithTransition(() =>
      setParams({ q: '', category: '', collection: '' })
    );
    inputRef.focus();
  });

  loadMoreRef.addEventListener('click', () =>
    updateWithTransition(() => {
      const firstNewIndex = visibleCount;
      visibleCount += PAGE_SIZE;
      render();
      listRef.children[firstNewIndex]
        .querySelector('.card-link')
        .focus({ preventScroll: true });
    })
  );

  render();
};

if (catalogRef) initCatalog();

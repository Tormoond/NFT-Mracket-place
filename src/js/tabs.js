import { updateWithTransition } from './transition';

/**
 * Вкладки з керуванням стрілками. Кнопки мають data-tab, панель — id з
 * aria-controls. Повертає функцію, що вмикає вкладку без виклику onChange.
 */
export const initTabs = (tabsRef, onChange) => {
  const tabRefs = [...tabsRef.querySelectorAll('[role="tab"]')];

  const setActive = id => {
    tabRefs.forEach(tabRef => {
      const isActive = tabRef.dataset.tab === id;
      tabRef.classList.toggle('is-active', isActive);
      tabRef.setAttribute('aria-selected', String(isActive));
      tabRef.tabIndex = isActive ? 0 : -1;
      if (isActive) {
        document
          .getElementById(tabRef.getAttribute('aria-controls'))
          .setAttribute('aria-labelledby', tabRef.id);
      }
    });
  };

  const select = tabRef =>
    updateWithTransition(() => {
      setActive(tabRef.dataset.tab);
      onChange(tabRef.dataset.tab);
    });

  tabsRef.addEventListener('click', event => {
    const tabRef = event.target.closest('[role="tab"]');
    if (tabRef) select(tabRef);
  });

  tabsRef.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;

    event.preventDefault();
    const index = tabRefs.indexOf(document.activeElement);
    const nextRef = tabRefs[(index + step + tabRefs.length) % tabRefs.length];
    nextRef.focus();
    select(nextRef);
  });

  return setActive;
};

export const setTabCount = (tabsRef, id, count) => {
  tabsRef.querySelector(`[data-tab="${id}"] .tabs-count`).textContent = count;
};

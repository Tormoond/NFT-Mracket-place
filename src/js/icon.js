import spriteUrl from '../img/icons.svg';

export const createIcon = (name, className = '') =>
  `<svg class="${className}" aria-hidden="true"><use href="${spriteUrl}#icon-${name}"></use></svg>`;

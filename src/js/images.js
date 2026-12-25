// Vite повертає фінальні адреси файлів, тож шляхи працюють і після збірки.
const nftImages = import.meta.glob('../img/nft/**/*.webp', {
  eager: true,
  as: 'url',
});
const avatarImages = import.meta.glob('../img/avatars/**/*.webp', {
  eager: true,
  as: 'url',
});
const wideImages = {
  'the-orbitians': new URL(
    '../img/nft-details/nft-details-the-orbitians.webp',
    import.meta.url
  ).href,
  'magic-mushroom-0324': new URL(
    '../img/highlight/highlight-desktop.webp',
    import.meta.url
  ).href,
};

/** Робота шириною 660px. */
export const getNftImage = id => nftImages[`../img/nft/${id}.webp`];

/** Та сама робота шириною 330px: для мініатюр і звичайних екранів. */
export const getSmallNftImage = id => nftImages[`../img/nft/small/${id}.webp`];

/** Аватар: small — 72px, medium — 120px, без розміру — 240px. */
export const getAvatarImage = (artistId, size = '') =>
  avatarImages[`../img/avatars/${size ? `${size}/` : ''}${artistId}.webp`];

/** Широке зображення для сторінки NFT; є не в кожної роботи. */
export const getWideImage = id => wideImages[id];

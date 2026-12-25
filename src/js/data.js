/**
 * Demo catalogue. Replace the arrays with API responses when a backend exists:
 * other modules only use the exports of this file.
 *
 * Prices are in ETH, highest bids are in wETH. Image files are named after ids:
 * img/nft/<nft id>.webp and img/avatars/<artist id>.webp.
 */
export const categories = [
  { id: 'art', name: 'Art' },
  { id: 'collectibles', name: 'Collectibles' },
  { id: 'music', name: 'Music' },
  { id: 'photography', name: 'Photography' },
  { id: 'video', name: 'Video' },
  { id: 'utility', name: 'Utility' },
  { id: 'sport', name: 'Sport' },
  { id: 'virtual-worlds', name: 'Virtual Worlds' },
];

const artist = (
  id,
  name,
  address,
  totalSales,
  bio,
  volume = '120k+',
  nftsSold = '20k+',
  followers = '1500+'
) => ({ id, name, address, totalSales, bio, volume, nftsSold, followers });

/** Ordered by lifetime sales. */
export const artists = [
  artist(
    'keepitreal',
    'Keepitreal',
    '0x71A4…03Fd',
    34.53,
    'Portraits of very good dogs, in very loud colors.'
  ),
  artist(
    'digilab',
    'DigiLab',
    '0x2bE8…91c0',
    32.13,
    'A two-desk studio building cities in the clouds.'
  ),
  artist(
    'gravityone',
    'GravityOne',
    '0x9D05…aA27',
    28.93,
    'Street sport, frozen mid-air.'
  ),
  artist(
    'juanie',
    'Juanie',
    '0x44F1…6eB3',
    25.3,
    'Painting what instruments sound like.'
  ),
  artist(
    'bluewhale',
    'BlueWhale',
    '0xB1c7…5D90',
    22.22,
    'Deep water, neon light.'
  ),
  artist(
    'mr-fox',
    'Mr Fox',
    '0x08aD…F412',
    19.28,
    'Curator of well-dressed animals.'
  ),
  artist(
    'shroomie',
    'Shroomie',
    '0x5E39…7bC8',
    18.64,
    'Growing glowing things in the dark.'
  ),
  artist(
    'robotica',
    'Robotica',
    '0xF620…1a4E',
    17.05,
    'Robots that never miss a beat.'
  ),
  artist(
    'rustyrobot',
    'RustyRobot',
    '0x3C9b…E807',
    15.92,
    'Useful objects from a rusty future.'
  ),
  artist(
    'animakid',
    'Animakid',
    '0xc0E3…B79C',
    14.47,
    "The internet's friendliest designer kid.",
    '250k+',
    '50k+',
    '3000+'
  ),
  artist(
    'dotgu',
    'Dotgu',
    '0xA85e…2Df6',
    13.8,
    'Faces with a story behind them.'
  ),
  artist(
    'ghiblier',
    'Ghiblier',
    '0x17Cb…90E4',
    12.36,
    'Quiet moments, hand drawn.'
  ),
  artist(
    'orbitian',
    'Orbitian',
    '0xE2d4…4b1A',
    11.9,
    'Dispatches from just above the sky.',
    '180k+',
    '10k+',
    '2400+'
  ),
  artist(
    'moondancer',
    'MoonDancer',
    '0x6F0a…cC53',
    10.74,
    'Blossoms, dusk and slow wind.'
  ),
  artist(
    'nebulakid',
    'NebulaKid',
    '0xD93E…38f9',
    9.61,
    'Travel posters for places no one has been.'
  ),
  artist(
    'spaceone',
    'Spaceone',
    '0x4aB6…75D2',
    8.85,
    'Violet planets and the ships that visit them.'
  ),
  artist(
    'bekind2robots',
    'BeKind2Robots',
    '0x80Fc…D16e',
    7.4,
    'They have feelings too.'
  ),
  artist('puppypower', 'PuppyPower', '0xC57d…0E8B', 6.22, 'One dog at a time.'),
  artist(
    'ice-ape-club',
    'Ice Ape Club',
    '0x29E1…fA64',
    5.18,
    'Members only. Dessert provided.'
  ),
  artist(
    'catch-22',
    'Catch 22',
    '0xB40C…873d',
    4.03,
    'Long walks through empty places.'
  ),
];

const defaultDescription = (title, artistName) =>
  `${title} is a one-of-one piece by ${artistName}.\n\nThe winning bidder receives the full-resolution artwork and the token that proves ownership.`;

const nft = (
  id,
  title,
  artistId,
  category,
  price,
  highestBid,
  mintedOn,
  tags,
  description
) => ({
  id,
  title,
  artistId,
  category,
  price,
  highestBid,
  mintedOn,
  tags,
  description:
    description ||
    defaultDescription(title, artists.find(item => item.id === artistId).name),
});

const orbitiansStory = `The Orbitians
is a collection of 10,000 unique NFTs on the Ethereum blockchain.

There are all sorts of beings in the NFT Universe. The most advanced and friendly of the bunch are Orbitians.

They live in metal space machines, high up in the sky, and only have one foot on Earth.
These Orbitians are a peaceful race, but they have been at war with a group of invaders for many generations. The invaders are called Upside-Downs, because of their inverted bodies that live on the ground, yet do not know any other way to be. Upside-Downs believe that they will be able to win this war if they could only get an eye into Orbitian territory, so they've taken to make human beings their target.`;

/** The order is the marketplace order. */
export const nfts = [
  nft(
    'magic-mushroom-0325',
    'Magic Mushroom 0325',
    'shroomie',
    'art',
    1.63,
    0.33,
    '2022-09-12',
    ['Nature', 'Glow']
  ),
  nft(
    'happy-robot-032',
    'Happy Robot 032',
    'bekind2robots',
    'collectibles',
    1.2,
    0.41,
    '2022-09-14',
    ['Robot', 'Portrait']
  ),
  nft(
    'happy-robot-024',
    'Happy Robot 024',
    'bekind2robots',
    'collectibles',
    1.35,
    0.52,
    '2022-09-14',
    ['Robot', 'Portrait']
  ),
  nft(
    'designer-bear',
    'Designer Bear',
    'orbitian',
    'collectibles',
    2.1,
    0.87,
    '2022-08-30',
    ['Animal', 'Fashion']
  ),
  nft(
    'colorful-dog-0356',
    'Colorful Dog 0356',
    'keepitreal',
    'collectibles',
    1.88,
    0.64,
    '2022-09-02',
    ['Animal', 'Color']
  ),
  nft(
    'dancing-robot-0312',
    'Dancing Robot 0312',
    'robotica',
    'video',
    0.95,
    0.28,
    '2022-09-21',
    ['Robot', 'Dance']
  ),
  nft(
    'cherry-blossom-girl-035',
    'Cherry Blossom Girl 035',
    'moondancer',
    'art',
    2.45,
    1.1,
    '2022-09-05',
    ['Illustration', 'Nature']
  ),
  nft(
    'space-travel',
    'Space Travel',
    'nebulakid',
    'virtual-worlds',
    1.74,
    0.59,
    '2022-09-18',
    ['Space', 'Illustration'],
    'The planet is asleep, the rocket on its head is not. Floating in front of both, one traveller checks the tether and waits for the countdown. Next flight leaves any minute now.'
  ),
  nft(
    'sunset-dimension',
    'Sunset Dimension',
    'animakid',
    'virtual-worlds',
    3.2,
    1.45,
    '2022-09-28',
    ['Space', 'Animation'],
    'A lone pilot parks above the city and switches on the ring. On the other side the sun is setting again, over a world that does not know it is being watched. Stay long enough and the ring turns your way.'
  ),
  nft(
    'desert-walk',
    'Desert Walk',
    'catch-22',
    'video',
    0.72,
    0.19,
    '2022-08-19',
    ['Robot', 'Desert']
  ),
  nft(
    'icecream-ape-0324',
    'IceCream Ape 0324',
    'ice-ape-club',
    'collectibles',
    1.99,
    0.93,
    '2022-07-24',
    ['Animal', 'Dessert']
  ),
  nft(
    'colorful-dog-0344',
    'Colorful Dog 0344',
    'puppypower',
    'collectibles',
    1.41,
    0.37,
    '2022-08-08',
    ['Animal', 'Color']
  ),

  nft(
    'the-orbitians',
    'The Orbitians',
    'orbitian',
    'virtual-worlds',
    4.5,
    2.25,
    '2022-09-30',
    ['Animation', 'Illustration', 'Moon', 'Space'],
    orbitiansStory
  ),
  nft(
    'foxy-life',
    'Foxy Life',
    'orbitian',
    'collectibles',
    1.57,
    0.61,
    '2022-09-01',
    ['Animal', 'Fashion']
  ),
  nft(
    'cat-from-future',
    'Cat From Future',
    'orbitian',
    'collectibles',
    1.82,
    0.74,
    '2022-09-01',
    ['Animal', 'Music']
  ),
  nft(
    'psycho-dog',
    'Psycho Dog',
    'orbitian',
    'collectibles',
    2.04,
    0.98,
    '2022-09-01',
    ['Animal', 'Color']
  ),
  nft(
    'dancing-robot-0375',
    'Dancing Robot 0375',
    'orbitian',
    'video',
    0.88,
    0.24,
    '2022-09-22',
    ['Robot', 'Dance']
  ),
  nft(
    'dancing-robot-0356',
    'Dancing Robot 0356',
    'orbitian',
    'video',
    0.91,
    0.26,
    '2022-09-22',
    ['Robot', 'Dance']
  ),
  nft(
    'dancing-robot-0321',
    'Dancing Robot 0321',
    'orbitian',
    'video',
    0.84,
    0.22,
    '2022-09-22',
    ['Robot', 'Dance']
  ),
  nft(
    'dancing-robot-0512',
    'Dancing Robot 0512',
    'orbitian',
    'video',
    1.06,
    0.35,
    '2022-09-23',
    ['Robot', 'Dance']
  ),
  nft(
    'dancing-robot-0024',
    'Dancing Robot 0024',
    'orbitian',
    'video',
    1.3,
    0.48,
    '2022-09-23',
    ['Robot', 'Dance']
  ),

  nft(
    'distant-galaxy',
    'Distant Galaxy',
    'animakid',
    'virtual-worlds',
    1.63,
    0.33,
    '2022-09-10',
    ['Space', 'Illustration'],
    'The grass is red, the air tastes of static, and the ship has been hovering here since morning. A child in a red cloak walks closer, because nobody said not to.'
  ),
  nft(
    'life-on-edena',
    'Life On Edena',
    'animakid',
    'virtual-worlds',
    1.95,
    0.71,
    '2022-09-11',
    ['Space', 'Illustration'],
    'Balloons drift over a red plain, gardens grow on clouds and a giant wing hangs from nowhere in particular. A boy has been counting the balloons all afternoon. He keeps getting different numbers.'
  ),
  nft(
    'cryptocity',
    'CryptoCity',
    'animakid',
    'virtual-worlds',
    1.49,
    0.44,
    '2022-09-15',
    ['City', 'Neon'],
    'Every deal made below becomes a ribbon of light above. The blue tower signs them, the ribbons carry them, and the night never gets a chance to be dark.'
  ),
  nft(
    'astrofiction',
    'AstroFiction',
    'animakid',
    'art',
    2.38,
    1.02,
    '2022-09-13',
    ['Space', 'Portrait']
  ),
  nft(
    'colorful-dog-0524',
    'ColorfulDog 0524',
    'animakid',
    'collectibles',
    1.77,
    0.66,
    '2022-09-16',
    ['Animal', 'Color']
  ),
  nft(
    'space-tales',
    'Space Tales',
    'animakid',
    'virtual-worlds',
    1.28,
    0.39,
    '2022-09-17',
    ['Space', 'Moon'],
    'Chapter one of a picture book that was never printed. A patched-up rocket, six moons, a very long rope and a hero who promised to be home for dinner.'
  ),
  nft(
    'cherry-blossom-girl-037',
    'Cherry Blossom Girl 037',
    'animakid',
    'art',
    2.6,
    1.18,
    '2022-09-06',
    ['Illustration', 'Nature']
  ),
  nft(
    'dancing-robot-0987',
    'Dancing Robots 0987',
    'animakid',
    'video',
    0.79,
    0.2,
    '2022-09-24',
    ['Robot', 'Dance']
  ),
  nft(
    'icecream-ape',
    'IceCream Ape',
    'animakid',
    'collectibles',
    2.15,
    0.9,
    '2022-07-28',
    ['Animal', 'Portrait']
  ),
  nft(
    'space-walking',
    'Space Walking',
    'animakid',
    'video',
    5.4,
    2.8,
    '2022-10-01',
    ['Space', 'Animation', 'Moon']
  ),

  nft(
    'magic-mushroom-0324',
    'Magic Mushroom 0324',
    'shroomie',
    'art',
    2.9,
    1.36,
    '2022-09-12',
    ['Nature', 'Glow']
  ),
  nft(
    'neon-whales',
    'Neon Whales',
    'bluewhale',
    'art',
    1.54,
    0.47,
    '2022-08-11',
    ['Ocean', 'Neon']
  ),
  nft(
    'liquid-violin',
    'Liquid Violin',
    'juanie',
    'music',
    1.12,
    0.31,
    '2022-08-14',
    ['Music', 'Color']
  ),
  nft(
    'the-old-sailor',
    'The Old Sailor',
    'dotgu',
    'photography',
    0.98,
    0.27,
    '2022-08-20',
    ['Portrait']
  ),
  nft(
    'rusted-key',
    'Rusted Key',
    'rustyrobot',
    'utility',
    0.45,
    0.12,
    '2022-08-22',
    ['Access', 'Object']
  ),
  nft(
    'street-ball',
    'Street Ball',
    'gravityone',
    'sport',
    0.86,
    0.25,
    '2022-08-25',
    ['Basketball']
  ),
  nft(
    'cloud-city',
    'Cloud City',
    'digilab',
    'virtual-worlds',
    1.68,
    0.56,
    '2022-08-27',
    ['City', 'Clouds'],
    'Nobody has seen the ground for years. Towers stand knee-deep in the evening, storms pass below the windows, and the last ferry finds its way home by a single blue lamp.'
  ),
  nft(
    'lilac-citadel',
    'Lilac Citadel',
    'mr-fox',
    'photography',
    1.05,
    0.34,
    '2022-08-28',
    ['Castle', 'Clouds'],
    'A fortress that only surfaces at dusk. The valley fills up with lilac mist, one window lights up, and birds take turns guarding the spire.'
  ),
  nft(
    'morning-paper',
    'Morning Paper',
    'ghiblier',
    'photography',
    1.37,
    0.42,
    '2022-08-29',
    ['Space', 'Portrait']
  ),
  nft(
    'violet-station',
    'Violet Station',
    'spaceone',
    'virtual-worlds',
    1.9,
    0.7,
    '2022-09-19',
    ['Space', 'Ship']
  ),
  nft(
    'violet-descent',
    'Violet Descent',
    'spaceone',
    'virtual-worlds',
    2.02,
    0.81,
    '2022-09-20',
    ['Space', 'Ship'],
    'Two spotters, one very old ship and a valley full of violet dust. The pilot says this is a soft landing. The dust has heard that before.'
  ),
];

/** Works with a live scene, in the order of the premium page. */
export const premium = [
  {
    nftId: 'sunset-dimension',
    emblem: 'portal',
    tagline: 'The last sunset has a door in it.',
  },
  {
    nftId: 'distant-galaxy',
    emblem: 'visitor',
    tagline: 'Something huge came to say hello.',
  },
  {
    nftId: 'life-on-edena',
    emblem: 'balloon',
    tagline: 'Everything here floats, sooner or later.',
  },
  {
    nftId: 'cryptocity',
    emblem: 'crystal',
    tagline: 'A city that runs on light.',
  },
  {
    nftId: 'space-tales',
    emblem: 'burst',
    tagline: 'Once upon a time, slightly above Earth.',
  },
  {
    nftId: 'space-travel',
    emblem: 'orbit',
    tagline: 'Departures are on the top floor.',
  },
  {
    nftId: 'cloud-city',
    emblem: 'storm',
    tagline: 'Street level is a rumour.',
  },
  {
    nftId: 'lilac-citadel',
    emblem: 'window',
    tagline: 'The fog knows the way in.',
  },
  {
    nftId: 'violet-descent',
    emblem: 'landing',
    tagline: 'Hold your hats. It is landing.',
  },
];

export const collections = [
  {
    id: 'dsgn-animals',
    name: 'DSGN Animals',
    curatorId: 'mr-fox',
    itemsLabel: '1025+',
    nftIds: ['psycho-dog', 'cat-from-future', 'designer-bear', 'foxy-life'],
  },
  {
    id: 'magic-mushrooms',
    name: 'Magic Mushrooms',
    curatorId: 'shroomie',
    itemsLabel: '1025+',
    nftIds: ['magic-mushroom-0324', 'magic-mushroom-0325'],
    covers: [
      'magic-mushroom-0324',
      'magic-mushroom-0325',
      'magic-mushroom-0326',
    ],
  },
  {
    id: 'disco-machines',
    name: 'Disco Machines',
    curatorId: 'bekind2robots',
    itemsLabel: '1025+',
    nftIds: [
      'dancing-robot-0512',
      'dancing-robot-0312',
      'dancing-robot-0356',
      'dancing-robot-0375',
      'dancing-robot-0321',
      'dancing-robot-0024',
      'dancing-robot-0987',
    ],
  },
  {
    id: 'outer-space',
    name: 'Outer Space',
    curatorId: 'animakid',
    itemsLabel: '640+',
    nftIds: [
      'distant-galaxy',
      'space-tales',
      'space-travel',
      'life-on-edena',
      'sunset-dimension',
      'astrofiction',
      'space-walking',
    ],
  },
  {
    id: 'good-dogs',
    name: 'Good Dogs',
    curatorId: 'puppypower',
    itemsLabel: '310+',
    nftIds: [
      'colorful-dog-0344',
      'colorful-dog-0356',
      'colorful-dog-0524',
      'psycho-dog',
    ],
  },
  {
    id: 'violet-sky',
    name: 'Violet Sky',
    curatorId: 'spaceone',
    itemsLabel: '88+',
    nftIds: [
      'violet-station',
      'violet-descent',
      'cloud-city',
      'lilac-citadel',
      'neon-whales',
    ],
  },
];

const findById = items => {
  const map = new Map(items.map(item => [item.id, item]));
  return id => map.get(id);
};

export const findArtist = findById(artists);
export const findNft = findById(nfts);
export const findCollection = findById(collections);
export const findCategory = findById(categories);

export const getCreatedBy = artistId =>
  nfts.filter(item => item.artistId === artistId);

/** Demo holdings: a stable slice of other artists' work. */
export const getOwnedBy = artistId => {
  const offset = artists.findIndex(item => item.id === artistId);
  return nfts.filter(
    (item, index) => item.artistId !== artistId && (index + offset) % 7 === 0
  );
};

export const getCuratedBy = artistId =>
  collections.filter(item => item.curatorId === artistId);

const periodScale = { today: 1, week: 5.2, month: 19, all: 96 };

/** Demo leaderboard: stable numbers for each period, sorted by volume. */
export const getRankings = period => {
  const seed = period.length * 13;
  return artists
    .map((item, index) => {
      const wobble = ((index * 37 + seed) % 23) / 23;
      const volume =
        item.totalSales * (0.3 + wobble * 0.35) * periodScale[period];
      return {
        artist: item,
        change: Math.round((wobble * 9 - 1.6) * 100) / 100,
        sold: Math.round(volume * 14 + index),
        volume: Math.round(volume * 10) / 10,
      };
    })
    .sort((a, b) => b.volume - a.volume);
};

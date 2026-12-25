export const formatEth = value => `${value.toFixed(2)} ETH`;
export const formatWeth = value => `${value.toFixed(2)} wETH`;
export const formatNumber = (value, digits = 0) =>
  value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const formatDate = isoDate =>
  new Date(isoDate).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const formatAddress = address =>
  `${address.slice(0, 6)}…${address.slice(-4)}`;

export const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

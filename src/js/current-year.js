const currentYearRef = document.querySelector('.js-current-year');

if (currentYearRef) {
  currentYearRef.textContent = new Date().getFullYear();
}

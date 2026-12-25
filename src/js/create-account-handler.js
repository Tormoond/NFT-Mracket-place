import { isEmail } from './format';
import { getState, onStateChange, setState } from './storage';
import { showToastAfterRedirect } from './toast';

const createAccountRef = document.querySelector('.js-create-account');

const getErrors = ({ username, email, password, confirm }) => ({
  username: username.trim().length < 3 ? 'Use at least 3 characters' : '',
  email: isEmail(email) ? '' : 'Enter a valid email, like name@example.com',
  password: password.length < 8 ? 'Use at least 8 characters' : '',
  confirm: confirm && confirm === password ? '' : "The passwords don't match",
});

const initCreateAccount = () => {
  const formBlockRef = createAccountRef.querySelector('.js-signup');
  const formRef = createAccountRef.querySelector('.js-signup-form');
  const profileRef = createAccountRef.querySelector('.js-profile');

  const setError = (name, text) => {
    formRef.elements[name].setAttribute('aria-invalid', String(Boolean(text)));
    document.getElementById(`${name}-error`).textContent = text;
  };

  const render = () => {
    const { account } = getState();
    formBlockRef.hidden = Boolean(account);
    profileRef.hidden = !account;
    if (!account) return;
    profileRef.querySelector('.js-profile-name').textContent = account.username;
    profileRef.querySelector('.js-profile-email').textContent = account.email;
  };

  formRef.addEventListener('input', event => setError(event.target.name, ''));

  formRef.addEventListener('submit', event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(formRef));
    const errors = Object.entries(getErrors(values));
    errors.forEach(([name, text]) => setError(name, text));

    const firstError = errors.find(([, text]) => text);
    if (firstError) {
      formRef.elements[firstError[0]].focus();
      return;
    }

    // Демо без бекенду: пароль перевіряється у формі й ніде не зберігається.
    const username = values.username.trim();
    setState({ account: { username, email: values.email.trim() } });
    showToastAfterRedirect(
      `Welcome, ${username}! This demo account lives in this browser only.`,
      './marketplace.html'
    );
  });

  profileRef
    .querySelector('.js-sign-out')
    .addEventListener('click', () => setState({ account: null }));

  onStateChange(render);
  render();
};

if (createAccountRef) initCreateAccount();

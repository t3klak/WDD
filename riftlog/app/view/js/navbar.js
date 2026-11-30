// RiftLog - navbar log in / log out buttons (View layer)
// Asks the server who is logged in (GET /api/auth/me) and swaps the buttons:
//   logged out -> "Log in" and "Sign up"
//   logged in  -> the username and a "Log out" button

const authArea = document.getElementById('authArea');

function makeLink(text, href, className) {
  const link = document.createElement('a');
  link.className = className;
  link.href = href;
  link.textContent = text;
  return link;
}

function showLoggedOut() {
  authArea.replaceChildren(
    makeLink('Log in', 'login.html', 'btn btn-outline-light'),
    makeLink('Sign up', 'login.html#signup', 'btn btn-warning'));
}

function showLoggedIn(user) {
  // textContent, so a username can never inject HTML
  const name = document.createElement('span');
  name.className = 'navbar-text text-light fw-semibold me-1';
  name.textContent = user.username;

  const logoutButton = document.createElement('button');
  logoutButton.type = 'button';
  logoutButton.className = 'btn btn-outline-light';
  logoutButton.textContent = 'Log out';
  logoutButton.addEventListener('click', async () => {
    logoutButton.disabled = true;
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/';
  });

  authArea.replaceChildren(name, logoutButton);
}

async function updateNavbar() {
  try {
    const response = await fetch('/api/auth/me');   // 401 = nobody logged in
    if (response.ok) showLoggedIn(await response.json());
    else showLoggedOut();
  } catch {
    showLoggedOut();
  }
}

updateNavbar();

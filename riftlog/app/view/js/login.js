// RiftLog - log in and sign up forms (View layer)
// POST /api/auth/login    { username, password }
// POST /api/auth/register { username, email, password }
// The server sets the session cookie, so all we do afterwards is move to the next page.

// Where to go after logging in. my-matches.js sends people here with ?next=my-matches.html.
// Only plain page names are allowed, so a link can't send users off to another website.
const requestedPage = new URLSearchParams(window.location.search).get('next') ?? '';
const nextPage = /^[a-z-]+\.html$/.test(requestedPage) ? requestedPage : 'my-matches.html';

function showErrors(box, message) {
  box.textContent = message;
  box.hidden = !message;
}

// Sends one of the forms and goes to the next page if it worked
async function submitAuthForm(event, url, errorBox) {
  event.preventDefault();
  const form = event.target;
  showErrors(errorBox, '');

  // Browser checks first (required, length, pattern); the server checks again
  if (!form.reportValidity()) return;

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });

    if (response.ok) {
      window.location.href = nextPage;
      return;
    }

    const body = await response.json().catch(() => null);
    showErrors(errorBox, body?.errors?.join('. ') || body?.message || `Something went wrong (${response.status})`);
  } catch {
    showErrors(errorBox, "Couldn't reach the server. Try again.");
  }
  button.disabled = false;
}

document.getElementById('loginForm').addEventListener('submit', (event) =>
  submitAuthForm(event, '/api/auth/login', document.getElementById('loginErrors')));

document.getElementById('signupForm').addEventListener('submit', (event) =>
  submitAuthForm(event, '/api/auth/register', document.getElementById('signupErrors')));

// "Sign up" in the navbar links to login.html#signup: put the cursor in that form
if (window.location.hash === '#signup') {
  document.getElementById('signupUsername').focus();
} else {
  document.getElementById('loginUsername').focus();
}

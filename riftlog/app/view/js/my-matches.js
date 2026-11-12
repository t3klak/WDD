// RiftLog - My Matches page (View layer)
// Reads, creates, updates and deletes matches through the REST API in matchRoutes.js

// Test player from schema.sql, until login is added in milestone 3
const USER_ID = 1;
const MATCHES_URL = `/api/users/${USER_ID}/matches`;
const CHAMPIONS_URL = '/api/champions';
const DDRAGON_VERSION = '16.21.1';

// Page elements
const matchList = document.getElementById('matchList');
const cardTemplate = document.getElementById('matchCardTemplate');
const loadingMessage = document.getElementById('loadingMessage');
const emptyMessage = document.getElementById('emptyMessage');
const pageStatus = document.getElementById('pageStatus');

const matchForm = document.getElementById('matchForm');
const formErrors = document.getElementById('formErrors');
const saveMatchButton = document.getElementById('saveMatchButton');
const championSelect = document.getElementById('championId');
const playedOnInput = document.getElementById('playedOn');

const matchModal = new bootstrap.Modal(document.getElementById('matchModal'));

// ---------- API helper ----------

// Sends a request and returns the JSON body. Throws an Error with the
// server's message if the response is not OK (400, 404, 500...).
async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json' }
  });

  if (response.status === 204) return null;   // DELETE sends no body

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.errors?.join('. ') || body?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return body;
}

// ---------- Messages ----------

function showStatus(message, type = 'success') {
  pageStatus.innerHTML = '';
  const alert = document.createElement('div');
  alert.className = `alert alert-${type} alert-dismissible fade show`;
  alert.textContent = message;

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'btn-close';
  closeButton.setAttribute('data-bs-dismiss', 'alert');
  closeButton.setAttribute('aria-label', 'Close');
  alert.append(closeButton);

  pageStatus.append(alert);
}

function showFormErrors(message) {
  formErrors.textContent = message;
  formErrors.hidden = !message;
}

// ---------- READ ----------

async function loadChampions() {
  const champions = await apiRequest(CHAMPIONS_URL);
  for (const champion of champions) {
    championSelect.add(new Option(champion.name, champion.id));
  }
}

async function loadMatches() {
  try {
    const matches = await apiRequest(MATCHES_URL);
    renderMatches(matches);
  } catch (error) {
    showStatus(`Couldn't load your matches: ${error.message}`, 'danger');
  } finally {
    loadingMessage.hidden = true;
  }
}

function renderMatches(matches) {
  matchList.replaceChildren();
  emptyMessage.hidden = matches.length > 0;

  for (const match of matches) {
    matchList.append(createMatchCard(match));
  }
}

// Fills in a copy of the card template. textContent is used everywhere, so
// notes typed by a user are shown as plain text and can't inject HTML.
function createMatchCard(match) {
  const card = cardTemplate.content.cloneNode(true);
  const isWin = match.result === 'win';
  const csPerMin = (match.cs / match.durationMin).toFixed(1);

  card.querySelector('.match-card').classList.add(isWin ? 'match-win' : 'match-loss');

  const icon = card.querySelector('.match-icon');
  icon.src = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/champion/${match.championId}.png`;
  icon.alt = match.championName;

  card.querySelector('.match-champion').textContent = match.championName;
  card.querySelector('.match-date').textContent = match.playedOn;

  const resultBadge = card.querySelector('.match-result');
  resultBadge.textContent = isWin ? 'WIN' : 'LOSS';
  resultBadge.classList.add(isWin ? 'text-bg-success' : 'text-bg-danger');

  card.querySelector('.match-kda').textContent = `${match.kills} / ${match.deaths} / ${match.assists}`;
  const csCell = card.querySelector('.match-cs');
  csCell.textContent = match.cs;
  const csPerMinLine = document.createElement('small');
  csPerMinLine.className = 'd-block fw-normal';
  csPerMinLine.textContent = `${csPerMin}/min`;
  csCell.append(csPerMinLine);
  card.querySelector('.match-duration').textContent = `${match.durationMin} min`;

  const notes = card.querySelector('.match-notes');
  if (match.notes) notes.textContent = `"${match.notes}"`;
  else notes.remove();

  return card;
}

// ---------- CREATE ----------

function openMatchForm() {
  matchForm.reset();
  showFormErrors('');

  const today = new Date().toLocaleDateString('en-CA');   // YYYY-MM-DD in local time
  playedOnInput.max = today;
  playedOnInput.value = today;

  matchModal.show();
}

async function saveMatch(event) {
  event.preventDefault();

  // Browser checks first (required fields, min/max); the server checks again
  if (!matchForm.reportValidity()) return;

  const matchData = Object.fromEntries(new FormData(matchForm));

  saveMatchButton.disabled = true;
  try {
    const saved = await apiRequest(MATCHES_URL, { method: 'POST', body: JSON.stringify(matchData) });

    matchModal.hide();
    showStatus(`${saved.championName} match logged.`);
    await loadMatches();
  } catch (error) {
    showFormErrors(error.message);
  } finally {
    saveMatchButton.disabled = false;
  }
}

// ---------- Start ----------

document.getElementById('addMatchButton').addEventListener('click', openMatchForm);
matchForm.addEventListener('submit', saveMatch);

loadChampions().catch((error) => showStatus(`Couldn't load champions: ${error.message}`, 'danger'));
loadMatches();

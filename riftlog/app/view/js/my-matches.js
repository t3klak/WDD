// RiftLog - My Matches page (View layer)
// Reads, creates, updates and deletes matches through the REST API in matchRoutes.js

// The server knows who is logged in from the session cookie,
// so the URL no longer needs a user id
const MATCHES_URL = '/api/matches';
const CHAMPIONS_URL = '/api/champions';
const DDRAGON_VERSION = '16.21.1';

// Page elements
const matchList = document.getElementById('matchList');
const cardTemplate = document.getElementById('matchCardTemplate');
const loadingMessage = document.getElementById('loadingMessage');
const emptyMessage = document.getElementById('emptyMessage');
const pageStatus = document.getElementById('pageStatus');

const matchForm = document.getElementById('matchForm');
const matchModalTitle = document.getElementById('matchModalTitle');
const formErrors = document.getElementById('formErrors');
const saveMatchButton = document.getElementById('saveMatchButton');
const championSelect = document.getElementById('championId');
const playedOnInput = document.getElementById('playedOn');

const filterForm = document.getElementById('filterForm');
const filterChampion = document.getElementById('filterChampion');
const filterFrom = document.getElementById('filterFrom');
const filterTo = document.getElementById('filterTo');
const filterSummary = document.getElementById('filterSummary');

const deleteMessage = document.getElementById('deleteMessage');
const confirmDeleteButton = document.getElementById('confirmDeleteButton');

const matchModal = new bootstrap.Modal(document.getElementById('matchModal'));
const deleteModal = new bootstrap.Modal(document.getElementById('deleteModal'));

// Matches currently on screen, by id, so Edit and Delete can find their data
const matchesById = new Map();
let editingMatchId = null;   // null = adding a new match
let deletingMatchId = null;

// ---------- API helper ----------

// Sends a request and returns the JSON body. Throws an Error with the
// server's message if the response is not OK (400, 404, 500...).
async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json' }
  });

  // 401 = not logged in (or the session ran out): go log in, then come back here
  if (response.status === 401) {
    window.location.href = 'login.html?next=my-matches.html';
    throw new Error('You must be logged in');
  }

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
    championSelect.add(new Option(champion.name, champion.id));   // the match form
    filterChampion.add(new Option(champion.name, champion.id));   // the filter bar
  }
}

// ---------- FILTERS ----------

// The filled-in filters as URL parameters, e.g. "championId=Ahri&result=win".
// Empty boxes are left out. URLSearchParams escapes the values safely.
function filterParams() {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(filterForm)) {
    if (value) params.set(name, value);
  }
  return params;
}

function clearFilters() {
  filterForm.reset();
  filterTo.min = '';
  loadMatches();
}

// "To" can't be before "From", so the date picker only offers valid days
function onFilterChange(event) {
  if (event.target === filterFrom) filterTo.min = filterFrom.value;
  loadMatches();
}

// ---------- READ (with filters) ----------

async function loadMatches() {
  const query = filterParams().toString();          // '' when no filters are set
  const url = query ? `${MATCHES_URL}?${query}` : MATCHES_URL;

  try {
    const matches = await apiRequest(url);
    renderMatches(matches, query !== '');
  } catch (error) {
    showStatus(`Couldn't load your matches: ${error.message}`, 'danger');
  } finally {
    loadingMessage.hidden = true;
  }
}

function renderMatches(matches, filtered = false) {
  matchesById.clear();
  matchList.replaceChildren();

  emptyMessage.hidden = matches.length > 0;
  emptyMessage.textContent = filtered
    ? 'No matches fit these filters. Try changing them, or "Clear filters".'
    : 'No matches logged yet. Use "+ Log match" to add your first one.';

  const plural = matches.length === 1 ? 'match' : 'matches';
  filterSummary.textContent = filtered ? `Showing ${matches.length} ${plural} that fit your filters.` : '';

  for (const match of matches) {
    matchesById.set(match.id, match);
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

  const label = `${match.championName} match from ${match.playedOn}`;
  const editButton = card.querySelector('.match-edit');
  editButton.setAttribute('aria-label', `Edit ${label}`);
  editButton.addEventListener('click', () => openMatchForm(match.id));

  const deleteButton = card.querySelector('.match-delete');
  deleteButton.setAttribute('aria-label', `Delete ${label}`);
  deleteButton.addEventListener('click', () => askToDelete(match.id));

  return card;
}

// ---------- CREATE and UPDATE (same form) ----------

// No id = empty form for a new match; an id = form filled with that match
function openMatchForm(matchId = null) {
  editingMatchId = matchId;
  matchForm.reset();
  showFormErrors('');

  const today = new Date().toLocaleDateString('en-CA');   // YYYY-MM-DD in local time
  playedOnInput.max = today;

  if (matchId === null) {
    matchModalTitle.textContent = 'Log a match';
    playedOnInput.value = today;
  } else {
    const match = matchesById.get(matchId);
    matchModalTitle.textContent = `Edit ${match.championName} match`;
    for (const field of ['championId', 'kills', 'deaths', 'assists', 'cs', 'durationMin', 'playedOn']) {
      matchForm.elements[field].value = match[field];
    }
    matchForm.elements.notes.value = match.notes ?? '';
    document.getElementById(match.result === 'win' ? 'resultWin' : 'resultLoss').checked = true;
  }

  matchModal.show();
}

async function saveMatch(event) {
  event.preventDefault();

  // Browser checks first (required fields, min/max); the server checks again
  if (!matchForm.reportValidity()) return;

  const matchData = Object.fromEntries(new FormData(matchForm));
  const isEditing = editingMatchId !== null;

  saveMatchButton.disabled = true;
  try {
    const saved = await apiRequest(
      isEditing ? `${MATCHES_URL}/${editingMatchId}` : MATCHES_URL,
      { method: isEditing ? 'PUT' : 'POST', body: JSON.stringify(matchData) });

    matchModal.hide();
    showStatus(`${saved.championName} match ${isEditing ? 'updated' : 'logged'}.`);
    await loadMatches();
  } catch (error) {
    showFormErrors(error.message);
  } finally {
    saveMatchButton.disabled = false;
  }
}

// ---------- DELETE ----------

function askToDelete(matchId) {
  deletingMatchId = matchId;
  const match = matchesById.get(matchId);
  deleteMessage.textContent = `Delete your ${match.championName} match from ${match.playedOn}? This can't be undone.`;
  deleteModal.show();
}

async function deleteMatch() {
  const match = matchesById.get(deletingMatchId);

  confirmDeleteButton.disabled = true;
  try {
    await apiRequest(`${MATCHES_URL}/${deletingMatchId}`, { method: 'DELETE' });
    deleteModal.hide();
    showStatus(`${match.championName} match deleted.`);
    await loadMatches();
  } catch (error) {
    deleteModal.hide();
    showStatus(`Couldn't delete the match: ${error.message}`, 'danger');
  } finally {
    confirmDeleteButton.disabled = false;
  }
}

// ---------- Start ----------

document.getElementById('addMatchButton').addEventListener('click', () => openMatchForm());
matchForm.addEventListener('submit', saveMatch);
confirmDeleteButton.addEventListener('click', deleteMatch);


// Filters apply as soon as one changes; Enter in a date box shouldn't reload the page
filterForm.addEventListener('change', onFilterChange);
filterForm.addEventListener('submit', (event) => event.preventDefault());
document.getElementById('clearFiltersButton').addEventListener('click', clearFilters);

loadChampions().catch((error) => showStatus(`Couldn't load champions: ${error.message}`, 'danger'));
loadMatches();

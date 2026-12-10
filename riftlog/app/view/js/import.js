// RiftLog - Import from Riot page (View layer)
// 1. GET  /api/riot/recent  loads the player's recent games from Riot (a preview)
// 2. POST /api/riot/import  saves the ticked games as the user's matches

const DDRAGON_VERSION = '16.21.1';

const lookupForm = document.getElementById('lookupForm');
const lookupButton = document.getElementById('lookupButton');
const riotIdInput = document.getElementById('riotId');
const regionSelect = document.getElementById('region');
const pageStatus = document.getElementById('pageStatus');
const results = document.getElementById('results');
const resultsTitle = document.getElementById('resultsTitle');
const gameList = document.getElementById('gameList');
const cardTemplate = document.getElementById('gameCardTemplate');
const selectAllButton = document.getElementById('selectAllButton');
const importButton = document.getElementById('importButton');

// ---------- API helper (same idea as on My Matches) ----------

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json' }
  });

  // 401 = not logged in: go log in, then come back here
  if (response.status === 401) {
    window.location.href = 'login.html?next=import.html';
    throw new Error('You must be logged in');
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.errors?.join('. ') || body?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return body;
}

// ---------- Messages ----------

// The link is optional, e.g. "Go to My Matches" after an import
function showStatus(message, type = 'success', link = null) {
  const alert = document.createElement('div');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
  if (link) {
    const a = document.createElement('a');
    a.className = 'alert-link ms-2';
    a.href = link.href;
    a.textContent = link.text;
    alert.append(a);
  }
  pageStatus.replaceChildren(alert);
}

// ---------- Remember the last Riot ID (only in this browser) ----------

function loadSavedLookup() {
  try {
    riotIdInput.value = localStorage.getItem('riftlog.riotId') ?? '';
    regionSelect.value = localStorage.getItem('riftlog.region') ?? 'europe';
  } catch { /* storage blocked: just start empty */ }
}

function saveLookup() {
  try {
    localStorage.setItem('riftlog.riotId', riotIdInput.value.trim());
    localStorage.setItem('riftlog.region', regionSelect.value);
  } catch { /* storage blocked: not important */ }
}

// ---------- 1. Preview ----------

async function findGames(event) {
  event.preventDefault();
  if (!lookupForm.reportValidity()) return;

  // URLSearchParams escapes the # in "Name#TAG" so it reaches the server
  const params = new URLSearchParams(new FormData(lookupForm));

  lookupButton.disabled = true;
  lookupButton.textContent = 'Loading...';
  results.hidden = true;
  showStatus('Asking Riot for your games. This can take a few seconds.', 'secondary');

  try {
    const data = await apiRequest(`/api/riot/recent?${params}`);
    saveLookup();
    pageStatus.replaceChildren();
    renderGames(data);
  } catch (error) {
    showStatus(error.message, 'danger');
  } finally {
    lookupButton.disabled = false;
    lookupButton.textContent = 'Find games';
  }
}

function renderGames({ account, matches }) {
  gameList.replaceChildren();
  const importable = matches.filter((m) => m.canImport).length;
  resultsTitle.textContent =
    `${account.gameName}#${account.tagLine}: ${matches.length} games, ${importable} can be imported`;

  for (const match of matches) gameList.append(createGameCard(match));

  results.hidden = false;
  selectAllButton.disabled = importable === 0;
  updateImportButton();
}

// textContent everywhere, so nothing from Riot can inject HTML
function createGameCard(match) {
  const card = cardTemplate.content.cloneNode(true);
  const isWin = match.result === 'win';
  const label = card.querySelector('.import-card');
  label.classList.add(isWin ? 'match-win' : 'match-loss');

  const check = card.querySelector('.game-check');
  check.value = match.riotMatchId;
  check.disabled = !match.canImport;
  check.setAttribute('aria-label', `Import ${match.championName} game from ${match.playedOn}`);
  check.addEventListener('change', updateImportButton);
  if (!match.canImport) label.classList.add('is-disabled');

  const icon = card.querySelector('.match-icon');
  icon.src = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/champion/${match.championId ?? match.championName}.png`;
  icon.alt = '';

  card.querySelector('.match-champion').textContent = match.championName;
  card.querySelector('.match-date').textContent = `${match.playedOn} · ${match.queue}`;

  const badge = card.querySelector('.match-result');
  badge.textContent = isWin ? 'WIN' : 'LOSS';
  badge.classList.add(isWin ? 'text-bg-success' : 'text-bg-danger');

  card.querySelector('.match-kda').textContent = `${match.kills} / ${match.deaths} / ${match.assists}`;
  card.querySelector('.match-cs').textContent = match.cs;
  card.querySelector('.match-duration').textContent = `${match.durationMin} min`;

  const reason = card.querySelector('.game-reason');
  if (match.reason) reason.textContent = match.reason;
  else reason.remove();

  return card;
}

function checkedIds() {
  return [...gameList.querySelectorAll('.game-check:checked')].map((box) => box.value);
}

function updateImportButton() {
  const count = checkedIds().length;
  importButton.disabled = count === 0;
  importButton.textContent = count ? `Import ${count} selected` : 'Import selected';
}

function selectAll() {
  const boxes = [...gameList.querySelectorAll('.game-check:not(:disabled)')];
  const allTicked = boxes.every((box) => box.checked);
  for (const box of boxes) box.checked = !allTicked;
  selectAllButton.textContent = allTicked ? 'Select all' : 'Select none';
  updateImportButton();
}

// ---------- 2. Import ----------

async function importGames() {
  const riotMatchIds = checkedIds();
  importButton.disabled = true;

  try {
    const { imported, skipped } = await apiRequest('/api/riot/import', {
      method: 'POST',
      body: JSON.stringify({ riotMatchIds })
    });

    // Imported games can't be picked again
    for (const box of gameList.querySelectorAll('.game-check:checked')) {
      box.checked = false;
      box.disabled = true;
      box.closest('.import-card').classList.add('is-disabled');
    }

    const extra = skipped ? ` (${skipped} were already in RiftLog)` : '';
    showStatus(`Imported ${imported} ${imported === 1 ? 'game' : 'games'}${extra}.`, 'success',
      { href: 'my-matches.html', text: 'See them in My Matches' });
  } catch (error) {
    showStatus(`Couldn't import: ${error.message}`, 'danger');
  } finally {
    updateImportButton();
  }
}

// ---------- Start ----------

lookupForm.addEventListener('submit', findGames);
selectAllButton.addEventListener('click', selectAll);
importButton.addEventListener('click', importGames);
loadSavedLookup();

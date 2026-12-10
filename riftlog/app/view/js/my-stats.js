// RiftLog - My Stats page (View layer)
// One request to GET /api/matches/stats (see matchRoutes.js), then the numbers
// are put on the page. The server does the adding up with SQL; this file only displays.

const STATS_URL = '/api/matches/stats';
const DDRAGON_VERSION = '16.21.1';   // same champion icons as js/my-matches.js

const loadingMessage = document.getElementById('loadingMessage');
const pageStatus = document.getElementById('pageStatus');
const emptyState = document.getElementById('emptyState');
const statsContent = document.getElementById('statsContent');

// ---------- Helpers ----------

// Makes an element with a class and text. textContent, so nothing can inject HTML.
function el(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== '') element.textContent = text;
  return element;
}

function setText(id, text) {
  document.getElementById(id).textContent = text;
}

function showError(message) {
  pageStatus.replaceChildren(el('div', 'alert alert-danger', message));
}

// ---------- Overview ----------

function showOverview(overall) {
  setText('statGames', overall.games);
  setText('statRecord', `${overall.wins}W ${overall.losses}L`);
  setText('statWinRate', `${overall.winRate}%`);
  setText('statKda', overall.kda);
  setText('statAverages', `${overall.avgKills} / ${overall.avgDeaths} / ${overall.avgAssists} avg`);
  setText('statCs', overall.csPerMin);
}

// ---------- Am I improving? ----------

// For all three stats, higher is better
const TREND_STATS = [
  { key: 'winRate', label: 'Win rate', unit: '%' },
  { key: 'kda', label: 'KDA', unit: '' },
  { key: 'csPerMin', label: 'CS / min', unit: '' }
];

function showTrend(recent) {
  const canCompare = recent.previous5.games > 0;
  document.getElementById('trendHint').hidden = canCompare;
  document.getElementById('trendTable').hidden = !canCompare;
  if (!canCompare) return;

  const rows = TREND_STATS.map(({ key, label, unit }) => {
    const before = recent.previous5[key];
    const now = recent.last5[key];
    const change = Math.round((now - before) * 10) / 10;

    let changeText = 'No change';
    let changeClass = 'trend-same';
    if (change > 0) { changeText = `▲ +${change}${unit}`; changeClass = 'trend-up'; }
    if (change < 0) { changeText = `▼ ${change}${unit}`; changeClass = 'trend-down'; }

    const statName = el('th', '', label);
    statName.scope = 'row';

    const row = el('tr');
    row.append(
      statName,
      el('td', 'text-end', `${before}${unit}`),
      el('td', 'text-end fw-semibold', `${now}${unit}`),
      el('td', `text-end ${changeClass}`, changeText));
    return row;
  });

  document.getElementById('trendRows').replaceChildren(...rows);
}

// ---------- By champion ----------

function createChampionCard(champion) {
  const col = el('div', 'col');
  const card = el('article', 'card champion-stat-card h-100');
  const body = el('div', 'card-body');

  // Icon, name and record
  const header = el('div', 'd-flex align-items-center gap-3 mb-3');
  const icon = el('img', 'match-icon');
  icon.src = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/champion/${champion.championId}.png`;
  icon.alt = '';
  icon.width = 56;
  icon.height = 56;
  const gamesText = `${champion.games} ${champion.games === 1 ? 'game' : 'games'} · ${champion.wins}W ${champion.losses}L`;
  const titles = el('div');
  titles.append(
    el('h3', 'match-champion h5 mb-0', champion.championName),
    el('small', 'match-date', gamesText));
  header.append(icon, titles);

  // Win rate as a bar, so the best champions stand out at a glance
  const barLabel = el('div', 'd-flex justify-content-between small mb-1');
  barLabel.append(el('span', '', 'Win rate'), el('span', 'fw-semibold', `${champion.winRate}%`));

  const bar = el('div', 'progress mb-3');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', `${champion.championName} win rate`);
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(champion.winRate));
  const fill = el('div', `progress-bar ${champion.winRate >= 50 ? 'bg-success' : 'bg-danger'}`);
  fill.style.width = `${champion.winRate}%`;
  bar.append(fill);

  // KDA, average K/D/A and CS/min, laid out like the stats on the match cards
  const stats = el('dl', 'match-stats mb-0');
  const statItems = [
    ['KDA', champion.kda],
    ['K / D / A', `${champion.avgKills} / ${champion.avgDeaths} / ${champion.avgAssists}`],
    ['CS / min', champion.csPerMin]
  ];
  for (const [term, value] of statItems) {
    const item = el('div');
    item.append(el('dt', '', term), el('dd', '', String(value)));
    stats.append(item);
  }

  body.append(header, barLabel, bar, stats);
  card.append(body);
  col.append(card);
  return col;
}

// ---------- Start ----------

async function loadStats() {
  try {
    const response = await fetch(STATS_URL);

    // Not logged in (or the session ran out): log in, then come back here
    if (response.status === 401) {
      window.location.href = 'login.html?next=my-stats.html';
      return;
    }
    if (!response.ok) throw new Error(`the server replied ${response.status}`);

    const stats = await response.json();

    if (stats.overall.games === 0) {
      emptyState.hidden = false;
      return;
    }

    showOverview(stats.overall);
    showTrend(stats.recent);
    document.getElementById('championStats')
      .replaceChildren(...stats.byChampion.map(createChampionCard));
    statsContent.hidden = false;
  } catch (error) {
    showError(`Couldn't load your stats: ${error.message}`);
  } finally {
    loadingMessage.hidden = true;
  }
}

loadStats();
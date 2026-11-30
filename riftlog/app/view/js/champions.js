// RiftLog - champion search and role filter on the home page (View layer)
// PUBLIC feature: no login needed.
// GET /api/champions?search=ahri&role=Mage  -> matching champions from the database

const searchForm = document.getElementById('championSearchForm');
const searchInput = document.getElementById('championSearch');
const roleFilter = document.getElementById('roleFilter');
const championGrid = document.getElementById('championGrid');
const championStatus = document.getElementById('championStatus');

// Builds one card. textContent everywhere, so nothing from the database is run as HTML.
function createChampionCard(champion) {
  const col = document.createElement('div');
  col.className = 'col';

  const card = document.createElement('article');
  card.className = 'card champion-card h-100';

  const img = document.createElement('img');
  img.src = `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${encodeURIComponent(champion.id)}_0.jpg`;
  img.className = 'card-img-top';
  img.alt = `${champion.name} splash art`;
  img.loading = 'lazy';
  img.width = 1215;
  img.height = 717;

  const body = document.createElement('div');
  body.className = 'card-body';

  const name = document.createElement('h3');
  name.className = 'card-title';
  name.textContent = champion.name;

  const title = document.createElement('p');
  title.className = 'card-text champion-title';
  title.textContent = champion.title;

  body.append(name, title);

  // roles is stored as "Mage,Assassin" -> one badge each
  for (const role of champion.roles.split(',')) {
    const badge = document.createElement('span');
    badge.className = `badge role-badge role-${role.trim().toLowerCase()}`;
    badge.textContent = role.trim();
    body.append(badge, ' ');
  }

  card.append(img, body);
  col.append(card);
  return col;
}

async function loadChampions() {
  const params = new URLSearchParams();
  const search = searchInput.value.trim();
  const role = roleFilter.value;
  if (search) params.set('search', search);
  if (role) params.set('role', role);

  championStatus.textContent = 'Loading champions...';
  try {
    const response = await fetch(`/api/champions?${params}`);
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    const champions = await response.json();

    championGrid.replaceChildren(...champions.map(createChampionCard));
    championStatus.textContent = champions.length
      ? `${champions.length} champion${champions.length === 1 ? '' : 's'} found`
      : 'No champions match that search.';
  } catch (error) {
    championStatus.textContent = `Couldn't load champions: ${error.message}`;
  }
}

// Search button / Enter key
searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  loadChampions();
});

// Changing the role filters straight away
roleFilter.addEventListener('change', loadChampions);

// Typing searches too, after a short pause so we don't send a request per key
let typingTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(loadChampions, 300);
});

loadChampions();

// RiftLog - talks to the Riot Games API (Model layer)
// Looks up a Riot ID, gets its recent match ids, and turns each Riot match
// into the same shape as a RiftLog match.
//
// The API key stays on the server: the browser only ever talks to /api/riot,
// so the key is never sent to the user's browser.

// The key lives in config/riot.js (git-ignored). If that file is missing,
// the rest of the app still runs; only the import says it isn't set up.
const riotConfig = await import('../config/riot.js')
  .then((module) => module.default)
  .catch(() => ({}));
const API_KEY = process.env.RIOT_API_KEY || riotConfig.apiKey || '';

// Riot groups servers into 4 regions for accounts and matches,
// e.g. EUW and EUNE both use 'europe'
export const REGIONS = ['europe', 'americas', 'asia', 'sea'];

// The game modes we know by name (queueId -> name)
const QUEUES = {
  400: 'Normal Draft',
  420: 'Ranked Solo/Duo',
  430: 'Normal Blind',
  440: 'Ranked Flex',
  490: 'Quickplay'
};
const SUMMONERS_RIFT = 11;      // mapId of Summoner's Rift
const REMAKE_SECONDS = 300;     // games under 5 minutes are remakes

// An error with an HTTP status, so the route can reply with the right code
export class RiotError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function isConfigured() {
  return API_KEY !== '' && !API_KEY.includes('xxxx');
}

// GET one Riot API URL and return its JSON, or throw a RiotError with a clear message
async function riotGet(region, path) {
  let response;
  try {
    response = await fetch(`https://${region}.api.riotgames.com${path}`, {
      headers: { 'X-Riot-Token': API_KEY }
    });
  } catch {
    throw new RiotError(502, "Couldn't reach the Riot API. Check your internet connection");
  }

  if (response.ok) return response.json();
  if (response.status === 404) throw new RiotError(404, 'No Riot account found with that Riot ID in that region');
  if (response.status === 401 || response.status === 403) {
    throw new RiotError(503, 'The Riot API key is missing or has expired (development keys last 24 hours)');
  }
  if (response.status === 429) throw new RiotError(429, 'Too many requests to Riot. Wait 2 minutes and try again');
  throw new RiotError(502, `The Riot API replied with an error (${response.status})`);
}

// Riot ID (e.g. "Faker#KR1") -> the account's PUUID, Riot's id for a player
export async function getAccount(region, gameName, tagLine) {
  const name = encodeURIComponent(gameName);
  const tag = encodeURIComponent(tagLine);
  return riotGet(region, `/riot/account/v1/accounts/by-riot-id/${name}/${tag}`);
}

// The ids of a player's most recent matches, newest first, e.g. ['EUW1_7123456789', ...]
export async function getRecentMatchIds(region, puuid, count) {
  return riotGet(region,
    `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=0&count=${count}`);
}

export async function getMatch(region, matchId) {
  return riotGet(region, `/lol/match/v5/matches/${encodeURIComponent(matchId)}`);
}

// Turns one Riot match into a RiftLog match for this player.
// championIds maps a lower-case champion id to the id in our champions table,
// e.g. 'missfortune' -> 'MissFortune'.
export function toRiftLogMatch(riotMatch, puuid, championIds) {
  const info = riotMatch.info;
  const me = info.participants.find((p) => p.puuid === puuid);

  // gameDuration is in seconds on modern matches (very old ones used milliseconds)
  const seconds = info.gameEndTimestamp ? info.gameDuration : Math.round(info.gameDuration / 1000);
  const queue = QUEUES[info.queueId] ?? (info.mapId === SUMMONERS_RIFT ? "Summoner's Rift" : 'Other mode');
  const championId = championIds.get(String(me?.championName ?? '').toLowerCase()) ?? null;

  // Why a match can't be imported (null = it can)
  let reason = null;
  if (!me) reason = 'Player not found in this match';
  else if (info.mapId !== SUMMONERS_RIFT) reason = "Not a Summoner's Rift game";
  else if (seconds < REMAKE_SECONDS) reason = 'Remake';
  else if (!championId) reason = `${me.championName} isn't in RiftLog's champion list yet`;

  const capped = (n, max) => Math.min(Math.max(Number(n) || 0, 0), max);

  return {
    riotMatchId: riotMatch.metadata.matchId,
    championId,
    championName: me?.championName ?? 'Unknown',
    result: me?.win ? 'win' : 'loss',
    kills: capped(me?.kills, 99),
    deaths: capped(me?.deaths, 99),
    assists: capped(me?.assists, 99),
    cs: capped((me?.totalMinionsKilled ?? 0) + (me?.neutralMinionsKilled ?? 0), 2000),
    durationMin: capped(Math.round(seconds / 60), 120) || 1,
    playedOn: new Date(info.gameStartTimestamp ?? info.gameCreation).toISOString().slice(0, 10),
    queue,
    canImport: reason === null,
    reason
  };
}

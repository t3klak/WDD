// RiftLog - import recent matches from the Riot Games API (Controller layer)
// Mounted under /api/riot in server.js. Both routes are private.
//   GET  /api/riot/recent?riotId=Name%23TAG&region=europe&count=10
//        -> looks the player up on Riot and returns their recent matches (a preview)
//   POST /api/riot/import   body: { "riotMatchIds": ["EUW1_123...", ...] }
//        -> saves the chosen matches from that preview as the user's matches
//
// The preview is kept in the user's session, so the import saves exactly what
// Riot sent: the browser only picks WHICH matches, it can't change their stats.

import { Router } from 'express';
import * as db from '../model/db.js';
import * as riot from '../model/riot.js';
import requireLogin from './requireLogin.js';

const router = Router();
router.use(requireLogin);   // every route in this file needs a logged-in user

// ---------- Input checks ----------

// "Name#TAG": name 3-16 letters/numbers/spaces, tag 2-5 letters/numbers.
// \p{L} allows letters from any language, since Riot IDs can use them.
function parseLookup(query = {}) {
  const errors = [];
  const riotId = String(query.riotId ?? '').trim();
  const hash = riotId.lastIndexOf('#');
  const gameName = hash > 0 ? riotId.slice(0, hash).trim() : '';
  const tagLine = hash > 0 ? riotId.slice(hash + 1).trim() : '';

  if (!/^[\p{L}\p{N} ._]{3,16}$/u.test(gameName) || !/^[\p{L}\p{N}]{2,5}$/u.test(tagLine)) {
    errors.push('riotId must look like Name#TAG, e.g. Faker#KR1');
  }

  const region = String(query.region ?? 'europe');
  if (!riot.REGIONS.includes(region)) errors.push(`region must be one of: ${riot.REGIONS.join(', ')}`);

  const count = Number(query.count ?? 10);
  if (!Number.isInteger(count) || count < 1 || count > 20) errors.push('count must be a whole number from 1 to 20');

  return { errors, lookup: { gameName, tagLine, region, count } };
}

// Sends a RiotError as a JSON reply; anything else goes to the error handler in server.js
function handleRiotError(error, res, next) {
  if (error instanceof riot.RiotError) {
    return res.status(error.status).json({ type: 'RiotError', message: error.message });
  }
  next(error);
}

function requireRiotKey(req, res, next) {
  if (!riot.isConfigured()) {
    return res.status(503).json({
      type: 'NotConfigured',
      message: 'Riot import is not set up on this server: copy config/riot.example.js to config/riot.js and add an API key'
    });
  }
  next();
}

// ---------- Routes ----------

// PREVIEW: a player's recent matches from Riot, marked importable or not
router.get('/recent', requireRiotKey, async (req, res, next) => {
  const { errors, lookup } = parseLookup(req.query);
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  try {
    const account = await riot.getAccount(lookup.region, lookup.gameName, lookup.tagLine);
    const matchIds = await riot.getRecentMatchIds(lookup.region, account.puuid, lookup.count);

    // Our champion ids, so Riot's champion names can be matched to them
    const champions = await db.getChampions('', '');
    const championIds = new Map(champions.map((c) => [c.id.toLowerCase(), c.id]));

    // One request per match, one after the other, to stay inside Riot's rate limit
    const matches = [];
    for (const matchId of matchIds) {
      matches.push(riot.toRiftLogMatch(await riot.getMatch(lookup.region, matchId), account.puuid, championIds));
    }

    // Matches this user already imported can't be imported twice
    const alreadyImported = await db.getImportedRiotMatchIds(req.session.userId);
    for (const match of matches) {
      if (match.canImport && alreadyImported.has(match.riotMatchId)) {
        match.canImport = false;
        match.reason = 'Already imported';
      }
    }

    // Remember the importable matches for POST /import
    req.session.riotPreview = matches.filter((m) => m.canImport);

    res.json({
      account: { gameName: account.gameName, tagLine: account.tagLine },
      matches
    });
  } catch (error) {
    handleRiotError(error, res, next);
  }
});

// IMPORT: save the chosen matches from the last preview
router.post('/import', async (req, res) => {
  const ids = req.body?.riotMatchIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 20
      || !ids.every((id) => typeof id === 'string' && /^[A-Z0-9]{2,6}_\d{1,15}$/.test(id))) {
    return res.status(400).json({ type: 'ValidationError', errors: ['riotMatchIds must be a list of 1 to 20 Riot match ids'] });
  }

  const preview = new Map((req.session.riotPreview ?? []).map((m) => [m.riotMatchId, m]));
  const missing = ids.filter((id) => !preview.has(id));
  if (missing.length) {
    return res.status(400).json({ type: 'ValidationError', errors: ['Those matches are not in your last search. Search again, then import'] });
  }

  let imported = 0;
  for (const id of new Set(ids)) {
    if (await db.createImportedMatch(req.session.userId, preview.get(id))) imported++;
  }

  // Imported matches drop out of the preview, so they can't be sent again
  req.session.riotPreview = [...preview.values()].filter((m) => !ids.includes(m.riotMatchId));

  res.status(201).json({ imported, skipped: new Set(ids).size - imported });
});

export default router;

// RiftLog - REST API routes for champions and matches (Controller layer)
// Mounted under /api in server.js, so '/champions' here is /api/champions.
//   PUBLIC:  GET /api/champions (search + filter)
//   PRIVATE: everything under /api/matches - requireLogin runs first, and the
//            user id always comes from the session, never from the URL

import { Router } from 'express';
import * as db from '../model/db.js';
import requireLogin from './requireLogin.js';

const router = Router();

// ---------- Input checks ----------

// :matchId in a URL must be a whole number, e.g. /matches/7
router.param('matchId', (req, res, next, value) => {
  if (!/^\d+$/.test(value)) {
    return res.status(400).json({ type: 'BadRequest', message: 'matchId must be a whole number' });
  }
  next();
});

// Checks the match sent from the form. Never trust the browser:
// someone can send anything to the API without using our page.

function parseMatch(body = {}) {
    const errors = [];

    const wholeNumber = (value, field, max) => {
        const n = Number(value);
        if (value === '' || value === undefined || !Number.isInteger(n) || n < 0 || n > max){
            errors.push(`${field} must be a whole number from 0 to ${max}`);
        }
        return n;
    };

    const match = {
        championId: String(body.championId ?? '').trim(),
        result: body.result,
        kills: wholeNumber(body.kills, 'kills', 99),
        deaths: wholeNumber(body.deaths, 'deaths', 99),
        assists: wholeNumber(body.assists, 'assists', 99),
        cs: wholeNumber(body.cs, 'cs', 2000),
        durationMin: wholeNumber(body.durationMin, 'durationMin', 120),
        playedOn: String(body.playedOn ?? ''),
        notes: body.notes ? String(body.notes).trim().slice(0, 255) : null
  };

  if (!match.championId) errors.push('championId is required');
  if (match.result !== 'win' && match.result !== 'loss') errors.push("result must be 'win' or 'loss'");
  if (!isRealDate(match.playedOn)) errors.push('playedOn must be a real date like 2026-11-12');

  return { errors, match };
}

// Must look like 2026-11-12 AND be a real date (rejects 2026-13-45)
function isRealDate(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text)
    && !Number.isNaN(Date.parse(text))
    && new Date(text).toISOString().slice(0, 10) === text;
}

// Checks the optional filters in the URL of GET /api/matches, e.g.
//   /api/matches?championId=Ahri&result=win&from=2026-11-01&to=2026-11-30
// Any filter left out (or empty) is simply not applied.
function parseFilters(query = {}) {
  const errors = [];
  const filters = {};

  const championId = String(query.championId ?? '').trim();
  if (championId) {
    if (/^[A-Za-z]{1,30}$/.test(championId)) filters.championId = championId;
    else errors.push('championId must be letters only, e.g. MissFortune');
  }

  const result = String(query.result ?? '').trim();
  if (result) {
    if (result === 'win' || result === 'loss') filters.result = result;
    else errors.push("result must be 'win' or 'loss'");
  }

  for (const key of ['from', 'to']) {
    const date = String(query[key] ?? '').trim();
    if (date) {
      if (isRealDate(date)) filters[key] = date;
      else errors.push(`${key} must be a real date like 2026-11-12`);
    }
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    errors.push('from must be on or before to');
  }

  return { errors, filters };
}

// Turns totals from the database into the numbers shown on My Stats.
// SUM() comes back from MySQL as text, so everything goes through Number().
function summarise(totals = {}) {
  const games = Number(totals.games ?? 0);
  const wins = Number(totals.wins ?? 0);
  const kills = Number(totals.kills ?? 0);
  const deaths = Number(totals.deaths ?? 0);
  const assists = Number(totals.assists ?? 0);
  const cs = Number(totals.cs ?? 0);
  const minutes = Number(totals.minutes ?? 0);
  const oneDecimal = (n) => Math.round(n * 10) / 10;

  return {
    games,
    wins,
    losses: games - wins,
    winRate: games ? Math.round((wins / games) * 100) : 0,            // %
    kda: oneDecimal((kills + assists) / Math.max(deaths, 1)),          // 0 deaths counts as 1
    avgKills: games ? oneDecimal(kills / games) : 0,
    avgDeaths: games ? oneDecimal(deaths / games) : 0,
    avgAssists: games ? oneDecimal(assists / games) : 0,
    csPerMin: minutes ? oneDecimal(cs / minutes) : 0
  };
}

// Adds up a list of matches into the same totals the database gives us
function totalUp(matches) {
  return matches.reduce((t, m) => ({
    games: t.games + 1,
    wins: t.wins + (m.result === 'win' ? 1 : 0),
    kills: t.kills + m.kills,
    deaths: t.deaths + m.deaths,
    assists: t.assists + m.assists,
    cs: t.cs + m.cs,
    minutes: t.minutes + m.durationMin
  }), { games: 0, wins: 0, kills: 0, deaths: 0, assists: 0, cs: 0, minutes: 0 });
}

// ---------- PUBLIC routes ----------

// READ champions, with optional search and role filter:
//   /api/champions?search=ah&role=Mage
router.get('/champions', async (req, res) => {
  const search = String(req.query.search ?? '').trim().slice(0, 40);
  const role = String(req.query.role ?? '').trim().slice(0, 20);
  res.json(await db.getChampions(search, role));
});

// ---------- PRIVATE routes (must be logged in) ----------

// READ all my matches, with optional filters (see parseFilters)
router.get('/matches', requireLogin, async (req, res) => {
  const { errors, filters } = parseFilters(req.query);
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  res.json(await db.getMatchesByUser(req.session.userId, filters));
});

// READ my stats: overall, per champion, and last 5 games vs the 5 before.
// Must come BEFORE '/matches/:matchId', or Express would treat
// 'stats' as a match id.
router.get('/matches/stats', requireLogin, async (req, res) => {
  const { overall, byChampion, last10 } = await db.getMatchStats(req.session.userId);

  res.json({
    overall: summarise(overall),
    byChampion: byChampion.map((row) => ({
      championId: row.championId,
      championName: row.championName,
      ...summarise(row)
    })),
    recent: {
      last5: summarise(totalUp(last10.slice(0, 5))),
      previous5: summarise(totalUp(last10.slice(5, 10)))
    }
  });
});

// READ one of my matches
router.get('/matches/:matchId', requireLogin, async (req, res) => {
  const match = await db.getMatch(req.session.userId, req.params.matchId);
  if (!match) return res.status(404).json({ type: 'NotFound', message: 'Match not found' });
  res.json(match);
});

// CREATE a match for me
router.post('/matches', requireLogin, async (req, res) => {
  const { errors, match } = parseMatch(req.body);
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  const id = await db.createMatch(req.session.userId, match);
  res.status(201).json(await db.getMatch(req.session.userId, id));
});

// UPDATE one of my matches
router.put('/matches/:matchId', requireLogin, async (req, res) => {
  const { errors, match } = parseMatch(req.body);
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  const changed = await db.updateMatch(req.session.userId, req.params.matchId, match);
  if (!changed) return res.status(404).json({ type: 'NotFound', message: 'Match not found' });
  res.json(await db.getMatch(req.session.userId, req.params.matchId));
});

// DELETE one of my matches
router.delete('/matches/:matchId', requireLogin, async (req, res) => {
  const deleted = await db.deleteMatch(req.session.userId, req.params.matchId);
  if (!deleted) return res.status(404).json({ type: 'NotFound', message: 'Match not found' });
  res.status(204).end();
});

export default router;
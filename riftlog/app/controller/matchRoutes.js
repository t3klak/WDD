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
  // Must look like 2026-11-12 AND be a real date (rejects 2026-13-45)
  const isRealDate = /^\d{4}-\d{2}-\d{2}$/.test(match.playedOn)
    && !Number.isNaN(Date.parse(match.playedOn))
    && new Date(match.playedOn).toISOString().slice(0, 10) === match.playedOn;
  if (!isRealDate) errors.push('playedOn must be a real date like 2026-11-12');

  return { errors, match };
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

// READ all my matches
router.get('/matches', requireLogin, async (req, res) => {
  res.json(await db.getMatchesByUser(req.session.userId));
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
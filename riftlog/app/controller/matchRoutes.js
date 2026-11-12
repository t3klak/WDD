// RiftLog - REST API routes for champions and matches (Controller layer)
// Mounted under /api in server.js, so '/champions' here is /api/champions

import { Router } from "express";
import * as db from '../model/db.js';

const router = Router();

// Input checks

// Any :userId or :matchId in a URL must be a whole number, e.g. /users/1/matches/7
function requireId(req, res, next, value, name) {
    if (!/^\d+$/.test(value)) {
        return res.status(400).json({ type: 'BadRequest', message: `${name} must be a whole number` });
    }
    next();
}
router.param('userId', requireId);
router.param('matchId', requireId);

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

// Routes 

// READ all champs
router.get('/champions', async (req, res) => {
  res.json(await db.getChampions());
});

// READ all matches of a user
router.get('/users/:userId/matches', async (req, res) => {
  res.json(await db.getMatchesByUser(req.params.userId));
});

// READ one match
router.get('/users/:userId/matches/:matchId', async (req, res) => {
  const match = await db.getMatch(req.params.userId, req.params.matchId);
  if (!match) return res.status(404).json({ type: 'NotFound', message: 'Match not found' });
  res.json(match);
});

// CREATE a match
router.post('/users/:userId/matches', async (req, res) => {
  const { errors, match } = parseMatch(req.body);
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  const id = await db.createMatch(req.params.userId, match);
  res.status(201).json(await db.getMatch(req.params.userId, id));
});

// UPDATE a match
router.put('/users/:userId/matches/:matchId', async (req, res) => {
  const { errors, match } = parseMatch(req.body);
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  const changed = await db.updateMatch(req.params.userId, req.params.matchId, match);
  if (!changed) return res.status(404).json({ type: 'NotFound', message: 'Match not found' });
  res.json(await db.getMatch(req.params.userId, req.params.matchId));
});

// DELETE a match
router.delete('/users/:userId/matches/:matchId', async (req, res) => {
  const deleted = await db.deleteMatch(req.params.userId, req.params.matchId);
  if (!deleted) return res.status(404).json({ type: 'NotFound', message: 'Match not found' });
  res.status(204).end();
});

export default router;



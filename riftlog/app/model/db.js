// RiftLog database access (Model Layer)
// Every query uses a prepared statement
// User input can't change the SQL itself

import mysql from 'mysql2/promise';
import details from '../config/mysql.js';

// A pool keeps a few connections open and reuses them rather than opening
// a new connection for every request
const pool = mysql.createPool(details);

// The columns sent to the front end, renamed to camelCase for JS.
const MATCH_COLUMNS = `
  m.id, m.champion_id AS championId, c.name AS championName, m.result,
  m.kills, m.deaths, m.assists, m.cs, m.duration_min AS durationMin,
  DATE_FORMAT(m.played_on, '%Y-%m-%d') AS playedOn, m.notes`;

// READ: champions, optionally filtered (PUBLIC search on the home page).
// LIKE '%ah%' matches any name containing "ah". The % signs are added to the
// VALUE, so the query is still a prepared statement and can't be injected.
export async function getChampions(search = '', role = '') {
  const [rows] = await pool.execute(
    `SELECT id, name, title, roles FROM champions
      WHERE name LIKE ? AND roles LIKE ?
      ORDER BY name`,
    [`%${search}%`, `%${role}%`]);
  return rows;
}

// ---------- Users ----------

// The user with this username, including the password hash (for logging in)
export async function getUserByUsername(username) {
  const [rows] = await pool.execute(
    'SELECT id, username, password_hash FROM users WHERE username = ?',
    [username]);
  return rows[0];
}

// CREATE a user, return the new id. The hash is made in passwords.js first.
export async function createUser(username, email, passwordHash) {
  const [result] = await pool.execute(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
    [username, email, passwordHash]);
  return result.insertId;
}

// READ: one user's matches, newest first, with optional filters.
// The WHERE clause is built from FIXED pieces of SQL only; every value
// still goes in through a ? placeholder, so it stays a prepared statement.
export async function getMatchesByUser(userId, filters = {}) {
  const conditions = ['m.user_id = ?'];
  const values = [userId];

  if (filters.championId) { conditions.push('m.champion_id = ?'); values.push(filters.championId); }
  if (filters.result)     { conditions.push('m.result = ?');      values.push(filters.result); }
  if (filters.from)       { conditions.push('m.played_on >= ?');  values.push(filters.from); }
  if (filters.to)         { conditions.push('m.played_on <= ?');  values.push(filters.to); }

  const [rows] = await pool.execute(
    `SELECT ${MATCH_COLUMNS}
       FROM matches m JOIN champions c ON c.id = m.champion_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY m.played_on DESC, m.id DESC`,
    values);
  return rows;
}

// READ: the numbers for My Stats.
//   overall    - one row of totals for all the user's matches
//   byChampion - one row of totals per champion played (GROUP BY)
//   last10     - the 10 newest matches, to compare the last 5 with the 5 before
// SUM(m.result = 'win') counts wins: the comparison is 1 when true, 0 when false.
const TOTALS = `
  COUNT(*) AS games, SUM(m.result = 'win') AS wins,
  SUM(m.kills) AS kills, SUM(m.deaths) AS deaths, SUM(m.assists) AS assists,
  SUM(m.cs) AS cs, SUM(m.duration_min) AS minutes`;

export async function getMatchStats(userId) {
  const [[overall]] = await pool.execute(
    `SELECT ${TOTALS} FROM matches m WHERE m.user_id = ?`,
    [userId]);

  const [byChampion] = await pool.execute(
    `SELECT m.champion_id AS championId, c.name AS championName, ${TOTALS}
       FROM matches m JOIN champions c ON c.id = m.champion_id
      WHERE m.user_id = ?
      GROUP BY m.champion_id, c.name
      ORDER BY games DESC, c.name`,
    [userId]);

  const [last10] = await pool.execute(
    `SELECT m.result, m.kills, m.deaths, m.assists, m.cs, m.duration_min AS durationMin
       FROM matches m
      WHERE m.user_id = ?
      ORDER BY m.played_on DESC, m.id DESC
      LIMIT 10`,
    [userId]);

  return { overall, byChampion, last10 };
}

// READ: one match (undefined if it doesn't exist or isn't this user's)
export async function getMatch(userId, matchId) {
  const [rows] = await pool.execute(
    `SELECT ${MATCH_COLUMNS}
        FROM matches m JOIN champions c ON c.id = m.champion_id
        WHERE m.user_id = ? AND m.id = ?`,
    [userId, matchId]);

  return rows[0];
}

// CREATE: add a match, return the new match's id
export async function createMatch(userId, match) {
  const [result] = await pool.execute(
    `INSERT INTO matches
        (user_id, champion_id, result, kills, deaths, assists, cs, duration_min, played_on, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, match.championId, match.result, match.kills, match.deaths,
     match.assists, match.cs, match.durationMin, match.playedOn, match.notes]);

  return result.insertId;
}

// UPDATE: change a match, return how many rows changed (0 = not found)
export async function updateMatch(userId, matchId, match) {
  const [result] = await pool.execute(
    `UPDATE matches
        SET champion_id = ?, result = ?, kills = ?, deaths = ?, assists = ?,
            cs = ?, duration_min = ?, played_on = ?, notes = ?
        WHERE id = ? AND user_id = ?`,
    [match.championId, match.result, match.kills, match.deaths, match.assists,
     match.cs, match.durationMin, match.playedOn, match.notes, matchId, userId]);

  return result.affectedRows;
}

// DELETE: remove a match, return how many rows were deleted (0 = not found)
export async function deleteMatch(userId, matchId) {
  const [result] = await pool.execute(
    'DELETE FROM matches WHERE id = ? AND user_id = ?',
    [matchId, userId]);

  return result.affectedRows;
}
// ---------- Riot import (see controller/riotRoutes.js) ----------

// READ: the Riot match ids this user has already imported, as a Set
export async function getImportedRiotMatchIds(userId) {
  const [rows] = await pool.execute(
    'SELECT riot_match_id FROM matches WHERE user_id = ? AND riot_match_id IS NOT NULL',
    [userId]);

  return new Set(rows.map((row) => row.riot_match_id));
}

// CREATE: save one match imported from Riot. Returns true if it was saved,
// false if this user already has it (the UNIQUE key stops duplicates).
export async function createImportedMatch(userId, match) {
  try {
    await pool.execute(
      `INSERT INTO matches
          (user_id, champion_id, result, kills, deaths, assists, cs, duration_min, played_on, notes, riot_match_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, match.championId, match.result, match.kills, match.deaths, match.assists,
       match.cs, match.durationMin, match.playedOn, `Imported from Riot (${match.queue})`, match.riotMatchId]);
    return true;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return false;
    throw error;
  }
}

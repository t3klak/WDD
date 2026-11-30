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

// READ: every match of one user, newest first
export async function getMatchesByUser(userId) {
    const [rows] = await pool.execute(
        `SELECT ${MATCH_COLUMNS}
            FROM matches m JOIN champions c ON c.id = m.champion_id
            WHERE m.user_id = ?
            ORDER BY m.played_on DESC, m.id DESC`,
        [userId]);

    return rows;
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
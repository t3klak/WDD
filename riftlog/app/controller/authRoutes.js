// Riftlog - sign up, log in, log out (Controller Layer)
// Mounted under /api/auth in server.js, so '/login' here is /api/auth/login.

// RiftLog - sign up, log in, log out (Controller layer)
// Mounted under /api/auth in server.js, so '/login' here is /api/auth/login.

import { Router } from 'express';
import * as db from '../model/db.js';
import { hashPassword, verifyPassword } from '../model/passwords.js';
import requireLogin from './requireLogin.js';

const router = Router();

// Logs the user in: a fresh session id is made first (stops "session fixation",
// where an attacker plants a session id before the victim logs in),
// then the user's id is stored in it. Express-session sends it as a cookie.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.id;
      req.session.username = user.username;
      resolve();
    });
  });
}

// SIGN UP: POST /api/auth/register  { username, email, password }
router.post('/register', async (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  const errors = [];
  if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) errors.push('Username must be 3-30 letters, numbers or underscores');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) errors.push('Enter a valid email address');
  if (password.length < 8 || password.length > 100) errors.push('Password must be 8-100 characters');
  if (errors.length) return res.status(400).json({ type: 'ValidationError', errors });

  try {
    const id = await db.createUser(username, email, await hashPassword(password));
    await startSession(req, { id, username });
    res.status(201).json({ id, username });
  } catch (err) {
    // UNIQUE columns in schema.sql stop two accounts with the same username/email
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ type: 'Conflict', message: 'That username or email is already taken' });
    }
    throw err;
  }
});

// LOG IN: POST /api/auth/login  { username, password }
router.post('/login', async (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');

  const user = await db.getUserByUsername(username);
  // Same message for "no such user" and "wrong password",
  // so nobody can use the login form to find out which usernames exist
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return res.status(401).json({ type: 'Unauthorized', message: 'Wrong username or password' });
  }

  await startSession(req, user);
  res.json({ id: user.id, username: user.username });
});

// LOG OUT: POST /api/auth/logout
router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid');
    res.status(204).end();
  });
});

// WHO AM I: GET /api/auth/me  (the navbar uses this to show the username)
router.get('/me', requireLogin, (req, res) => {
  res.json({ id: req.session.userId, username: req.session.username });
});

export default router;
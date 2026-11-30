// RiftLog - password hashing (Model layer)
// Passwords are never stored. We store a random "salt" plus a scrypt hash of
// salt + password. scrypt is built into Node (no package needed) and is
// deliberately slow, so guessing passwords from a stolen hash takes far too long.

import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);   // turn the callback version into a Promise
const KEY_LENGTH = 64;

// Returns "salt:hash" to store in users.password_hash
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scryptAsync(password, salt, KEY_LENGTH);
  return `${salt}:${key.toString('hex')}`;
}

// true if the password matches the stored "salt:hash"
export async function verifyPassword(password, stored) {
  const [salt, hashHex] = String(stored).split(':');
  if (!salt || !hashHex) return false;
  const storedKey = Buffer.from(hashHex, 'hex');
  const key = await scryptAsync(password, salt, KEY_LENGTH);
  // timingSafeEqual takes the same time whether the first or last byte differs,
  // so attackers can't learn anything from how fast the check is
  return storedKey.length === key.length && timingSafeEqual(storedKey, key);
}
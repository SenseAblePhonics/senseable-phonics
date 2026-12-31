// New-style password hashing: PBKDF2-SHA256 with 100,000 iterations (the
// Workers WebCrypto cap). Format: pbkdf2$100000$<saltB64>$<hashB64>
import { toBase64, fromBase64, safeEqual } from './http.js';

const ITERATIONS = 100000;
const enc = new TextEncoder();

async function derive(password, salt, iterations, bits) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const out = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, bits);
  return new Uint8Array(out);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS, 256);
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || typeof password !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  // Workers only allow up to 100,000 PBKDF2 iterations.
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 100000) return false;
  let salt, expected;
  try {
    salt = fromBase64(parts[2]);
    expected = fromBase64(parts[3]);
  } catch (e) {
    return false;
  }
  if (!salt.length || !expected.length) return false;
  const actual = await derive(password, salt, iterations, expected.length * 8);
  if (actual.length !== expected.length) return false;
  return safeEqual(toBase64(actual), toBase64(expected));
}

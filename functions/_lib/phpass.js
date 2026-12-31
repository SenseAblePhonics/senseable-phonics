// WordPress phpass ("Portable") password check, for the accounts migrated from
// the old WordPress site (all 67 users have "$P$B..." hashes).
// Port of Openwall phpass PasswordHash::crypt_private (public domain).
import { md5, utf8 } from './md5.js';

export const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// phpass custom base64 (same alphabet, different bit order than standard base64).
export function encode64(input, count) {
  let output = '';
  let i = 0;
  do {
    let value = input[i++];
    output += ITOA64[value & 0x3f];
    if (i < count) value |= input[i] << 8;
    output += ITOA64[(value >> 6) & 0x3f];
    if (i++ >= count) break;
    if (i < count) value |= input[i] << 16;
    output += ITOA64[(value >> 12) & 0x3f];
    if (i++ >= count) break;
    output += ITOA64[(value >> 18) & 0x3f];
  } while (i < count);
  return output;
}

function concat(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Returns true when `password` matches the stored WordPress hash.
export function phpassVerify(password, stored) {
  if (typeof stored !== 'string' || typeof password !== 'string') return false;
  if (stored.length < 34) return false;
  if (!stored.startsWith('$P$') && !stored.startsWith('$H$')) return false;
  const idx = ITOA64.indexOf(stored[3]);
  // Legal phpass range is 7..30. Real WordPress hashes use "B" (13 -> 8192 rounds).
  // Cap at 18 (262144 rounds) so a bad row cannot stall a request.
  if (idx < 7 || idx > 18) return false;
  const count = 1 << idx;
  const setting = stored.substring(0, 12); // "$P$" + count char + 8-char salt
  const salt = stored.substring(4, 12);
  const pw = utf8(password);
  let hash = md5(salt + password);
  for (let i = 0; i < count; i++) hash = md5(concat(hash, pw));
  const computed = setting + encode64(hash, 16);
  return safeEqual(computed, stored.substring(0, 34));
}

// Creates a WordPress-style portable hash. Only used by tests and tooling.
export function phpassHash(password, setting) {
  const pw = utf8(password);
  const salt = setting.substring(4, 12);
  const count = 1 << ITOA64.indexOf(setting[3]);
  let hash = md5(salt + password);
  for (let i = 0; i < count; i++) hash = md5(concat(hash, pw));
  return setting.substring(0, 12) + encode64(hash, 16);
}

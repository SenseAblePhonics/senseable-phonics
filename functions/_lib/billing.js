// Stripe Checkout + webhook helpers (uses fetch and Web Crypto; no SDK).
// Turn payments on by setting these Pages secrets / variables:
//   STRIPE_SECRET_KEY, STRIPE_PRICE_MONTHLY, STRIPE_PRICE_ANNUAL, STRIPE_WEBHOOK_SECRET

export function billingConfig(env) {
  const secret = env.STRIPE_SECRET_KEY || '';
  const monthly = env.STRIPE_PRICE_MONTHLY || '';
  const annual = env.STRIPE_PRICE_ANNUAL || '';
  // All four must be set. Without the webhook secret, a payment could be taken
  // but the member's plan would never turn on.
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET || '';
  return {
    enabled: Boolean(secret && monthly && annual && webhookSecret),
    secret,
    webhookSecret,
    prices: { monthly, annual },
  };
}

export async function stripePost(secret, path, params) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) body.append(k, String(v));
  }
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Stripe error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export async function stripeGet(secret, path) {
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Stripe error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

// Cancels a Stripe subscription (used when an account is deleted).
export async function stripeCancel(secret, subId) {
  const res = await fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(subId), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${secret}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Stripe error ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

function hexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Checks the Stripe-Signature header against the raw request body.
export async function verifyStripeSignature(rawBody, header, secret) {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !sigs.length) return false;
  const ts = Number(t);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${rawBody}`)));
  const expected = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => hexEqual(s, expected));
}

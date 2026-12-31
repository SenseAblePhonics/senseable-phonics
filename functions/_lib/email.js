// Sends email with Resend (https://resend.com) using a plain fetch call; no SDK.
// Set these on the Cloudflare Pages project (Settings -> Variables and Secrets):
//   RESEND_API_KEY  (from resend.com -> API Keys)
//   MAIL_FROM       (a sender on a domain verified in Resend, e.g. "SenseAble Phonics <hello@send.senseable.com>")
// SITE_URL is used to build links in the email (default https://senseable.com).

export function emailConfig(env) {
  return {
    enabled: Boolean(env.RESEND_API_KEY && env.MAIL_FROM),
    apiKey: env.RESEND_API_KEY || '',
    from: env.MAIL_FROM || '',
    site: (env.SITE_URL || 'https://senseable.com').replace(/\/$/, ''),
  };
}

export async function sendEmail(env, { to, subject, text, html }) {
  const cfg = emailConfig(env);
  if (!cfg.enabled) return { ok: false, skipped: true };
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: cfg.from, to: [to], subject, text, html }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('email send failed:', res.status, detail.slice(0, 300));
    return { ok: false, status: res.status };
  }
  return { ok: true };
}

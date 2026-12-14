/**
 * Sign-in modes and the session cookie they mint.
 *
 *   password — STATIC_LOGINS is set: a fixed list of email/password pairs
 *              (a stopgap until there is a sign-up system).
 *   local    — no STATIC_LOGINS and no EMAIL_SERVER: type an email, you are in
 *              (local dev only — see /api/dev-login).
 *   email    — EMAIL_SERVER is set: magic link.
 *
 * Both password and local mode mint the same database Session row NextAuth's
 * adapter uses, so auth(), requireUser and ownership checks behave identically.
 */
import { randomBytes, timingSafeEqual } from 'crypto';
import type { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export type LoginMode = 'password' | 'local' | 'email';

export function loginMode(): LoginMode {
  if (staticLogins().size > 0) return 'password';
  if (!process.env.EMAIL_SERVER) return 'local';
  return 'email';
}

/**
 * STATIC_LOGINS="ann@example.com:secret1,bob@example.com:secret2"
 * Emails are matched case-insensitively; the password is everything after the
 * first colon, so it may itself contain colons.
 */
function staticLogins(): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of (process.env.STATIC_LOGINS ?? '').split(',')) {
    const i = entry.indexOf(':');
    if (i <= 0) continue;
    const email = entry.slice(0, i).trim().toLowerCase();
    const password = entry.slice(i + 1).trim();
    if (email && password) map.set(email, password);
  }
  return map;
}

export function checkStaticLogin(email: string, password: string): boolean {
  const expected = staticLogins().get(email.trim().toLowerCase());
  if (!expected) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MAX_AGE = 30 * 24 * 60 * 60;

/**
 * Create a session for this email and set the cookie on the response.
 *
 * Auth.js names its cookie with the __Secure- prefix whenever the site is
 * served over HTTPS; a cookie under the plain name is ignored there, which
 * sends every sign-in straight back to /signin.
 */
export async function startSession(response: NextResponse, rawEmail: string, request: Request) {
  const email = rawEmail.trim().toLowerCase();
  const user = await db.user.upsert({
    where: { email },
    update: {},
    create: { email, emailVerified: new Date() },
  });

  const sessionToken = randomBytes(32).toString('hex');
  await db.session.create({
    data: { sessionToken, userId: user.id, expires: new Date(Date.now() + MAX_AGE * 1000) },
  });

  const secure =
    (process.env.AUTH_URL ?? '').startsWith('https://') ||
    request.headers.get('x-forwarded-proto') === 'https' ||
    new URL(request.url).protocol === 'https:';

  response.cookies.set(secure ? '__Secure-authjs.session-token' : 'authjs.session-token', sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: MAX_AGE,
  });
  return response;
}

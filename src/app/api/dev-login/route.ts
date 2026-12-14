/**
 * No-email local mode.
 *
 * Magic-link sign-in needs an SMTP server, and a machine without one (local
 * dev, a laptop demo, a self-hosted trial) would otherwise be locked out of
 * its own app. When EMAIL_SERVER is not configured, this route signs an email
 * address straight in: it upserts the user and mints the same database
 * Session row NextAuth's adapter uses, so everything downstream — auth(),
 * requireUser, ownership checks — behaves identically to a link sign-in.
 *
 * The moment EMAIL_SERVER or STATIC_LOGINS is configured this route disables itself and the
 * sign-in page goes back to the email link. Configure EMAIL_SERVER in
 * production; this exists so the login gate never blocks the machine's owner.
 */

import { NextResponse } from 'next/server';
import { loginMode, startSession } from '@/lib/login';

// Only in local mode: off as soon as STATIC_LOGINS or EMAIL_SERVER is set.
const enabled = () => loginMode() === 'local';

/** The sign-in page asks which mode to render. */
export async function GET() {
  return NextResponse.json({ enabled: enabled() });
}

export async function POST(request: Request) {
  if (!enabled()) {
    return NextResponse.json({ error: 'Disabled: sign-in is configured' }, { status: 404 });
  }
  const { email } = (await request.json()) as { email?: string };
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return NextResponse.json({ error: 'A valid email is required' }, { status: 400 });
  }
  return startSession(NextResponse.json({ ok: true }), email, request);
}

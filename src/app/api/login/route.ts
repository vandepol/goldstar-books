/**
 * Email + password sign-in against STATIC_LOGINS (see lib/login.ts).
 * GET tells the sign-in page which form to show.
 */
import { NextResponse } from 'next/server';
import { checkStaticLogin, loginMode, startSession } from '@/lib/login';

export async function GET() {
  return NextResponse.json({ mode: loginMode() });
}

// Slow down password guessing: a small per-IP failure count, reset on success.
const failures = new Map<string, { count: number; until: number }>();

export async function POST(request: Request) {
  if (loginMode() !== 'password') {
    return NextResponse.json({ error: 'Password sign-in is not enabled' }, { status: 404 });
  }
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  const f = failures.get(ip);
  if (f && f.count >= 5 && Date.now() < f.until) {
    return NextResponse.json(
      { error: 'Too many tries. Please wait a few minutes and try again.' },
      { status: 429 },
    );
  }

  const { email, password } = (await request.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
  };
  if (!email || !password || !checkStaticLogin(email, password)) {
    const count = (f && Date.now() < f.until ? f.count : 0) + 1;
    failures.set(ip, { count, until: Date.now() + 10 * 60 * 1000 });
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ error: 'That email and password don’t match.' }, { status: 401 });
  }

  failures.delete(ip);
  return startSession(NextResponse.json({ ok: true }), email, request);
}

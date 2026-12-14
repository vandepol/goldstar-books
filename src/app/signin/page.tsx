'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';

/**
 * One page, three modes (see lib/login.ts):
 *   password — email + password from the STATIC_LOGINS list
 *   local    — email only, direct sign-in (no email server; local dev)
 *   email    — magic link
 * The page asks the server which mode it is in.
 */
type Mode = 'password' | 'local' | 'email';

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    fetch('/api/login')
      .then((r) => r.json())
      .then((d) => setMode(d.mode))
      .catch(() => setMode('email'));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'password' || mode === 'local') {
        const res = await fetch(mode === 'password' ? '/api/login' : '/api/dev-login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error ?? 'Sign-in failed. Please try again.');
        router.push('/dashboard');
        router.refresh();
        return;
      }
      await signIn('nodemailer', { email, redirect: false });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const input =
    'w-full rounded-xl border-[1.5px] border-[#C9BDA3] bg-white px-4 py-3.5 text-lg outline-none focus:border-sea';

  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <div className="rounded-[18px] bg-page px-8 pb-8 pt-7">
        <h1 className="font-display text-3xl font-medium">Sign in</h1>
        {sent ? (
          <p className="mt-4 text-lg leading-relaxed">
            Check your email — there is a link waiting. No password to forget.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">
              {mode === null
                ? '…'
                : mode === 'password'
                  ? 'Use the email and password you were given.'
                  : mode === 'local'
                    ? 'This machine has no email server set up, so sign-in is direct — just your email, no link to wait for.'
                    : 'One email, one link. Nothing to remember.'}
            </p>
            <form className="mt-6 space-y-4" onSubmit={submit}>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">Email</span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={input}
                />
              </label>
              {mode === 'password' && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">Password</span>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={input}
                  />
                </label>
              )}
              <button
                type="submit"
                disabled={busy || mode === null}
                className="w-full rounded-xl bg-sea px-6 py-4 text-lg font-semibold text-page disabled:opacity-60"
              >
                {busy ? 'Signing in…' : mode === 'email' ? 'Email me a link' : 'Sign in'}
              </button>
              {error && (
                <p role="alert" className="rounded-xl border-[1.5px] border-[#E7A9A5] bg-[#FBE3E1] p-3 text-sm">
                  {error}
                </p>
              )}
            </form>
          </>
        )}
      </div>
    </main>
  );
}

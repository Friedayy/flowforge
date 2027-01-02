'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Mail,
  LockKeyhole,
  UserRound,
} from 'lucide-react';
import { api, authClient } from './auth-client';
import { Brand } from './brand';
import { Illustration } from './illustration';

export function AuthForm({ signup }: { signup: boolean }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (query.has('oauth'))
      setError(
        'Google sign-in was cancelled or unavailable. Try again or use email.',
      );
    if (query.has('registered'))
      setNotice('Sign in to continue with your email and password.');
    fetch(api + '/api/v1/auth-options', { cache: 'no-store' })
      .then((r) => r.json())
      .then((options) => setGoogle(options.data?.google === true))
      .catch(() => setGoogle(false));
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email')).trim().toLowerCase();
    const password = String(data.get('password'));
    setError('');
    setNotice('');
    if (signup && !name) return setError('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return setError('Enter a valid email address.');
    if (password.length < 12 || password.length > 128)
      return setError('Use a password with 12 to 128 characters.');
    setBusy(true);
    try {
      const { error } = signup
        ? await authClient.signUp.email({ name, email, password })
        : await authClient.signIn.email({ email, password });
      if (error) {
        setError(
          error.status === 429
            ? 'Too many attempts. Try again in a minute.'
            : error.status >= 500
              ? 'Sign-in service unavailable. Try again shortly.'
              : signup
                ? 'Check your details and try again.'
                : 'Email or password is incorrect.',
        );
        setBusy(false);
        return;
      }
      location.replace(signup ? '/login?registered=1' : '/dashboard');
    } catch {
      setError('Cannot reach FlowForge. Please try again.');
      setBusy(false);
    }
  }
  async function social() {
    setBusy(true);
    try {
      const result = await authClient.signIn.social({ provider: 'google' });
      if (!result.error) return;
    } catch {
      /* Display a generic provider failure below. */
    }
    setError('Google sign-in is unavailable. Try again or use email.');
    setBusy(false);
  }
  return (
    <div className="auth-layout">
      <aside className="showcase">
        <Brand />
        <div className="art">
          <Illustration />
          <h2>
            Connect your tools.
            <br />
            <span>Automate your flow.</span>
          </h2>
          <p>Build visual workflows, one connection at a time.</p>
        </div>
      </aside>
      <div className="form-side" role="main">
        <div className="form-box">
          <div className="small-logo">
            <Brand />
          </div>
          <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p>
            {signup
              ? 'Get started with your FlowForge workspace.'
              : 'Sign in to your FlowForge workspace.'}
          </p>
          {google && (
            <>
              <button className="google" disabled={busy} onClick={social}>
                Continue with Google
              </button>
              <div className="or">or use email</div>
            </>
          )}
          <form onSubmit={submit} noValidate aria-busy={busy}>
            {signup && (
              <label>
                Full name
                <div className="field">
                  <UserRound />
                  <input
                    required
                    name="name"
                    autoComplete="name"
                    maxLength={80}
                    placeholder="Your name"
                  />
                </div>
              </label>
            )}
            <label>
              Email address
              <div className="field">
                <Mail />
                <input
                  required
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  type="email"
                  placeholder="you@example.com"
                />
              </div>
            </label>
            <label>
              Password
              <div className="field">
                <LockKeyhole />
                <input
                  required
                  name="password"
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  type={visible ? 'text' : 'password'}
                  minLength={12}
                  maxLength={128}
                  placeholder={
                    signup ? 'At least 12 characters' : 'Enter your password'
                  }
                />
                <button
                  type="button"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}
            <button className="primary" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle className="spin" />
                  Please wait…
                </>
              ) : (
                <>
                  {signup ? 'Create account' : 'Sign in'}
                  <ArrowRight />
                </>
              )}
            </button>
          </form>
          <div className="switch">
            {signup ? 'Already have an account?' : 'Don’t have an account?'}{' '}
            <Link href={signup ? '/login' : '/signup'}>
              {signup ? 'Sign in' : 'Sign up'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

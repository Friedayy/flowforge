'use client';
import { useEffect, useState, useRef } from 'react';
import {
  ChevronDown,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MonitorOff,
  UserRound,
  Workflow,
} from 'lucide-react';
import { Brand } from '../brand';
import { authClient, api } from '../auth-client';

interface Profile {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}
export default function Dashboard() {
  const [profile, setProfile] = useState<Profile>();
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let controller: AbortController | undefined;
    function clear() {
      controller?.abort();
      setProfile(undefined);
    }
    async function refresh() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch(api + '/api/v1/me', {
          credentials: 'include',
          cache: 'no-store',
          signal,
        });
        if (response.status === 401) {
          clear();
          location.replace('/login');
          return;
        }
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!signal.aborted) {
          setProfile(result.data);
          setError('');
        }
      } catch {
        if (!signal.aborted) {
          setProfile(undefined);
          setError('Could not load your account.');
        }
      }
    }
    const channel = new BroadcastChannel('flowforge-session');
    channel.onmessage = refresh;
    function restore(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', restore);
    window.addEventListener('pagehide', clear);
    return () => {
      controller?.abort();
      channel.close();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('pagehide', clear);
    };
  }, []);
  async function logout(all: boolean) {
    setBusy(true);
    try {
      const result = all
        ? await authClient.revokeSessions()
        : await authClient.signOut();
      if (result.error) throw new Error();
      setProfile(undefined);
      const channel = new BroadcastChannel('flowforge-session');
      channel.postMessage('changed');
      channel.close();
      location.replace('/login');
    } catch {
      setError('Unable to sign out. Please try again.');
      setBusy(false);
    }
  }
  if (!profile)
    return (
      <div className="waiting" role="status">
        {error ? (
          <>
            {error}
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="spin" />
            Loading workspace…
          </>
        )}
      </div>
    );
  const initials = profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
  return (
    <div
      className="workspace"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setMenu(false);
          toggle.current?.focus();
        }
      }}
    >
      <aside>
        <Brand />
        <nav aria-label="Workspace">
          <button
            aria-current={!account ? 'page' : undefined}
            onClick={() => setAccount(false)}
          >
            <LayoutGrid />
            Overview
          </button>
          <button
            aria-current={account ? 'page' : undefined}
            onClick={() => setAccount(true)}
          >
            <UserRound />
            Account
          </button>
        </nav>
      </aside>
      <div className="workspace-body">
        <div className="bar">
          <span>
            {account ? 'Account' : 'Workspace'} /{' '}
            <strong>{account ? 'Profile' : 'Overview'}</strong>
          </span>
          <div
            className="profile"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
            }}
          >
            <button
              ref={toggle}
              aria-label="Profile menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <span className="avatar">{initials}</span>
              <ChevronDown />
            </button>
            {menu && (
              <div className="dropdown">
                <strong>{profile.name}</strong>
                <small>{profile.email}</small>
                <button
                  onClick={() => {
                    setMenu(false);
                    setAccount(true);
                  }}
                >
                  <UserRound />
                  Account
                </button>
                <button disabled={busy} onClick={() => logout(false)}>
                  <LogOut />
                  Sign out
                </button>
                <button disabled={busy} onClick={() => logout(true)}>
                  <MonitorOff />
                  Sign out all devices
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="desk" role="main">
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {account ? (
            <>
              <h1>Account</h1>
              <div className="details">
                <span className="avatar">{initials}</span>
                <strong>{profile.name}</strong>
                <span>{profile.email}</span>
                <small>
                  {profile.emailVerified
                    ? 'Verified email'
                    : 'Email unverified'}
                </small>
              </div>
            </>
          ) : (
            <>
              <h1>Welcome, {profile.name.split(' ')[0]}</h1>
              <p>This is your personal FlowForge workspace.</p>
              <div className="section-title">
                Workflows <span>Upcoming</span>
              </div>
              <div className="empty">
                <div>
                  <Workflow />
                </div>
                <h2>Your workflows will live here</h2>
                <p>
                  Workflow creation and management are coming in a future
                  release.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

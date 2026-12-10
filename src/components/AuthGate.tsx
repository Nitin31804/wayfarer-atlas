import { useEffect, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import type { UserProfile } from '../types/travel';

interface AuthGateProps {
  onAuthenticated: (user: UserProfile) => void;
}

const COUNTRY_SUGGESTIONS = [
  'India',
  'Japan',
  'Italy',
  'France',
  'Thailand',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Germany',
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [introStage, setIntroStage] = useState<'dropping' | 'opening' | 'zooming' | 'ready'>(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'ready'
      : 'dropping'
  );
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [gmail, setGmail] = useState('');
  const [nativeCountry, setNativeCountry] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signupNotice, setSignupNotice] = useState<string | null>(null);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [accessCode, setAccessCode] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.inviteRequired === 'boolean') {
          setInviteRequired(data.inviteRequired);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (introStage === 'ready') return;
    const t1 = window.setTimeout(() => setIntroStage('opening'), 1050);
    const t2 = window.setTimeout(() => setIntroStage('zooming'), 2250);
    const t3 = window.setTimeout(() => setIntroStage('ready'), 3300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload =
        mode === 'signup'
          ? { name, gmail, nativeCountry, password, ...(inviteRequired ? { accessCode } : {}) }
          : { gmail, password, ...(inviteRequired ? { accessCode } : {}) };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }

      if (mode === 'signup') {
        setMode('login');
        setPassword('');
        setSignupNotice(`Account created for ${data.user?.name || gmail}! Now log in to start planning.`);
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError('Could not reach the auth server. Make sure the backend is running.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gmail: 'demo@gmail.com', password: 'demo123' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Demo login failed.');
        return;
      }
      onAuthenticated(data.user);
    } catch {
      setError('Could not reach the auth server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="auth-shell"
      style={{
        position: 'relative',
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 14px',
        overflowX: 'hidden',
        overflowY: 'auto',
        background: 'radial-gradient(circle at 50% 30%, #ffffff 0%, #faf7f2 68%, #efe7da 100%)',
      }}
    >
      {/* 3D Passport Drop -> Open First Page -> Zoom-In Stage */}
      <div
        className="passport-stage"
        onClick={() => {
          if (introStage !== 'ready') setIntroStage('ready');
        }}
      >
        <div className={`passport-book stage-${introStage}`}>
          {/* Closed -> Swinging Open 3D Passport Front Cover */}
          <div
            aria-hidden="true"
            className={`passport-cover-flap ${
              introStage === 'opening'
                ? 'is-open'
                : introStage === 'zooming' || introStage === 'ready'
                  ? 'is-faded'
                  : ''
            }`}
          >
            <div
              style={{
                fontSize: '0.72rem',
                letterSpacing: '0.24em',
                fontWeight: 700,
                textTransform: 'uppercase',
                opacity: 0.9,
              }}
            >
              7 Continents Edition
            </div>
            <div
              style={{
                width: 82,
                height: 82,
                borderRadius: '50%',
                border: '2px solid rgba(246, 213, 142, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(250, 247, 242, 0.06)',
              }}
            >
              <Compass size={42} color="#f6d58e" strokeWidth={1.6} />
            </div>
            <div className="serif" style={{ fontSize: '1.65rem', fontWeight: 700, letterSpacing: '0.06em' }}>
              WAYFARER
            </div>
            <div
              className="mono"
              style={{
                fontSize: '0.76rem',
                letterSpacing: '0.28em',
                borderTop: '1px solid rgba(246, 213, 142, 0.35)',
                borderBottom: '1px solid rgba(246, 213, 142, 0.35)',
                padding: '6px 14px',
              }}
            >
              PASSPORT
            </div>
          </div>

          {/* First Inside Page of the Passport */}
          <div className="passport-page-card">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 20px',
                background: 'linear-gradient(90deg, rgba(27, 67, 50, 0.08) 0%, rgba(217, 93, 57, 0.08) 100%)',
                borderBottom: '1px dashed rgba(31, 36, 33, 0.16)',
                fontSize: '0.68rem',
                fontWeight: 700,
                color: '#4b5550',
              }}
            >
              <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Compass size={14} color="#d95d39" /> PASSPORT · PAGE 01
              </span>
              <span className="mono" style={{ color: '#2d6a4f' }}>
                WAYFARER ATLAS
              </span>
            </div>

            <div
              className={`auth-form-panel passport-form-reveal ${
                introStage === 'zooming' || introStage === 'ready' ? 'visible-page' : 'hidden-on-drop'
              }`}
              style={{
                padding: '26px 26px 28px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                background: 'transparent',
                color: '#1f2421',
              }}
            >
              <div style={{ marginBottom: 22 }}>
            <h1 className="serif" style={{ margin: '0 0 6px', fontSize: '1.75rem', color: '#1f2421' }}>
              {mode === 'login' ? 'Check-In to Your Atlas' : 'Issue Your Traveler Pass'}
            </h1>
            <p style={{ margin: 0, fontSize: '0.86rem', color: '#5c6460' }}>
              {mode === 'login'
                ? 'Enter your email and password to board.'
                : 'Create your traveler account, then log in to start planning.'}
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 6,
              padding: 4,
              borderRadius: 999,
              background: '#f4efe6',
              border: '1px solid rgba(31, 36, 33, 0.12)',
              marginBottom: 16,
            }}
          >
            <button
              type="button"
              className={`tab-btn ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => {
                setMode('signup');
                setError(null);
                setSignupNotice(null);
              }}
            >
              1. Sign Up
            </button>
            <button
              type="button"
              className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              2. Log In
            </button>
          </div>

          {signupNotice && (
            <div
              style={{
                marginBottom: 12,
                padding: '9px 12px',
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.16)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                color: '#1b4d38',
                fontSize: '0.78rem',
                fontWeight: 600,
              }}
            >
              {signupNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name"
                  style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#1f2421', marginBottom: 4 }}
                >
                  Full Name *
                </label>
                <div className="search-form" style={{ borderRadius: 11, padding: '7px 12px' }}>
                  <User size={15} color="#64748b" />
                  <input
                    id="auth-name"
                    className="search-input"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                    autoComplete="name"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-gmail"
                style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#1f2421', marginBottom: 4 }}
              >
                Email Address *
              </label>
              <div className="search-form" style={{ borderRadius: 11, padding: '7px 12px' }}>
                <Mail size={15} color="#64748b" />
                <input
                  id="auth-gmail"
                  className="search-input"
                  type="email"
                  required
                  value={gmail}
                  onChange={(e) => setGmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-country"
                  style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#1f2421', marginBottom: 4 }}
                >
                  Native Country *
                </label>
                <div className="search-form" style={{ borderRadius: 11, padding: '7px 12px' }}>
                  <Globe size={15} color="#64748b" />
                  <input
                    id="auth-country"
                    className="search-input"
                    type="text"
                    required
                    list="native-country-list"
                    value={nativeCountry}
                    onChange={(e) => setNativeCountry(e.target.value)}
                    placeholder="e.g. India, Japan, USA"
                    autoComplete="country-name"
                  />
                  <datalist id="native-country-list">
                    {COUNTRY_SUGGESTIONS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-password"
                style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#1f2421', marginBottom: 4 }}
              >
                Password *
              </label>
              <div className="search-form" style={{ borderRadius: 11, padding: '7px 12px' }}>
                <Lock size={15} color="#64748b" />
                <input
                  id="auth-password"
                  className="search-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                  style={{ border: 'none', background: 'transparent', color: '#5c6460', cursor: 'pointer', padding: 0 }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {inviteRequired && (
              <div>
                <label
                  htmlFor="auth-access-code"
                  style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#1f2421', marginBottom: 6 }}
                >
                  Private Access Code
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '9px 12px',
                    borderRadius: 12,
                    border: '1px solid rgba(31, 36, 33, 0.16)',
                    background: '#ffffff',
                  }}
                >
                  <input
                    id="auth-access-code"
                    type="password"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    placeholder="Enter invite access code"
                    required
                    autoComplete="off"
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      color: '#1f2421',
                      fontSize: '0.86rem',
                    }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  padding: '8px 11px',
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#b91c1c',
                  fontSize: '0.77rem',
                }}
              >
                {error}
              </div>
            )}

            <button type="submit" className="primary-btn" disabled={loading} style={{ marginTop: 4 }}>
              {loading
                ? 'Verifying Pass...'
                : mode === 'signup'
                  ? 'Issue Boarding Pass & Sign Up'
                  : 'Board Flight · Log In'}
            </button>

            {!inviteRequired && (
              <button
                type="button"
                className="chip"
                disabled={loading}
                onClick={() => void handleDemoLogin()}
                style={{
                  justifyContent: 'center',
                  padding: '10px 14px',
                  fontSize: '0.82rem',
                  color: '#b84422',
                  borderColor: 'rgba(56, 189, 248, 0.35)',
                  background: 'rgba(56, 189, 248, 0.08)',
                }}
              >
                ⚡ Quick Demo Login (demo@gmail.com)
              </button>
            )}
          </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

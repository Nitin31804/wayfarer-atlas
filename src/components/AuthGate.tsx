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
          {/* Closed -> Swinging Open 3D Indian Passport Navy Cover with Gold Foil Ashoka Stambha */}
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
            <div className="passport-cover-spine" />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.12em', opacity: 0.92 }}>
                भारत गणराज्य · REPUBLIC OF INDIA
              </div>
              <div
                className="mono"
                style={{
                  fontSize: '0.94rem',
                  letterSpacing: '0.3em',
                  fontWeight: 700,
                  marginTop: 6,
                }}
              >
                PASSPORT
              </div>
              <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', opacity: 0.82, marginTop: 3 }}>
                WAYFARER ATLAS
              </div>
            </div>

            {/* Gold-Foil Ashoka Stambha (Lion Capital Emblem) */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <svg
                width="104"
                height="128"
                viewBox="0 0 104 128"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-label="Ashoka Stambha Emblem"
              >
                <defs>
                  <linearGradient id="goldFoil" x1="0" y1="0" x2="104" y2="128" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fbe39d" />
                    <stop offset="50%" stopColor="#e6c26e" />
                    <stop offset="100%" stopColor="#c5973b" />
                  </linearGradient>
                </defs>
                {/* Three visible standing lions (sculpted silhouette) */}
                {/* Center Lion */}
                <path
                  d="M52 10C45 10 40 15 40 22C40 26 42 29 44 31L42 54H62L60 31C62 29 64 26 64 22C64 15 59 10 52 10Z"
                  fill="url(#goldFoil)"
                />
                <circle cx="48" cy="19" r="1.4" fill="#081830" />
                <circle cx="56" cy="19" r="1.4" fill="#081830" />
                <path d="M47 25C49 27 55 27 57 25" stroke="#081830" strokeWidth="1.4" strokeLinecap="round" />
                {/* Left Lion */}
                <path
                  d="M36 18C29 18 24 23 24 30C24 35 27 39 30 41L29 54H41V34C41 25 39 18 36 18Z"
                  fill="url(#goldFoil)"
                  opacity="0.94"
                />
                <circle cx="29" cy="27" r="1.2" fill="#081830" />
                {/* Right Lion */}
                <path
                  d="M68 18C75 18 80 23 80 30C80 35 77 39 74 41L75 54H63V34C63 25 65 18 68 18Z"
                  fill="url(#goldFoil)"
                  opacity="0.94"
                />
                <circle cx="75" cy="27" r="1.2" fill="#081830" />
                {/* Abacus Pedestal */}
                <rect x="24" y="56" width="56" height="4" rx="2" fill="url(#goldFoil)" />
                <rect x="22" y="62" width="60" height="22" rx="3" fill="url(#goldFoil)" />
                {/* Ashoka Chakra in Center of Abacus */}
                <circle cx="52" cy="73" r="8" stroke="#081830" strokeWidth="1.6" fill="none" />
                <circle cx="52" cy="73" r="2" fill="#081830" />
                <path
                  d="M52 65V81M44 73H60M46.3 67.3L57.7 78.7M57.7 67.3L46.3 78.7"
                  stroke="#081830"
                  strokeWidth="1.1"
                />
                {/* Inverted Bell Lotus Base */}
                <path
                  d="M27 86H77L83 102C72 99 62 104 52 104C42 104 32 99 21 102L27 86Z"
                  fill="url(#goldFoil)"
                />
                <path d="M35 86L33 100M44 86L43 102M52 86V104M60 86L61 102M69 86L71 100" stroke="#081830" strokeWidth="1.1" opacity="0.6" />
              </svg>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.08em' }}>
                सत्यमेव जयते
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ textAlign: 'center', fontSize: '0.74rem', letterSpacing: '0.2em', fontWeight: 700 }}>
                REPUBLIC OF EXPLORERS
              </div>
              {/* Gold e-Passport Biometric Chip Symbol */}
              <div
                style={{
                  width: 34,
                  height: 22,
                  borderRadius: 4,
                  border: '1.6px solid #e6c26e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                }}
              >
                <div style={{ width: 10, height: 10, borderRadius: '50%', border: '1.5px solid #e6c26e' }} />
                <div style={{ position: 'absolute', left: 0, width: 10, height: 1.5, background: '#e6c26e' }} />
                <div style={{ position: 'absolute', right: 0, width: 10, height: 1.5, background: '#e6c26e' }} />
              </div>
            </div>
          </div>

          {/* First Inside Page of the Passport */}
          <div className="passport-page-card">
            <div className="passport-visa-stamp mono">
              <span>WAYFARER</span>
              <span style={{ fontSize: '0.62rem', margin: '2px 0' }}>IND · 2026</span>
              <span>APPROVED</span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 20px',
                background: 'linear-gradient(90deg, rgba(13, 36, 68, 0.08) 0%, rgba(217, 93, 57, 0.08) 100%)',
                borderBottom: '1px dashed rgba(31, 36, 33, 0.16)',
                fontSize: '0.68rem',
                fontWeight: 700,
                color: '#0d2444',
              }}
            >
              <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Compass size={14} color="#0d2444" /> TYPE: P · CODE: IND
              </span>
              <span className="mono" style={{ color: '#b84422' }}>
                PASSPORT · PAGE 01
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

            {/* Machine-Readable Zone (MRZ) Passport Strip */}
            <div
              className="mono"
              aria-hidden="true"
              style={{
                padding: '10px 18px',
                background: 'rgba(13, 36, 68, 0.05)',
                borderTop: '1px dashed rgba(31, 36, 33, 0.14)',
                fontSize: '0.62rem',
                letterSpacing: '0.08em',
                color: '#4b5550',
                lineHeight: 1.45,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              <div>P&lt;INDWAYFARER&lt;&lt;ATLAS&lt;&lt;TRAVELER&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
              <div>WA2026IND0000001&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  Plane,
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

const BACKDROP_SCENES = [
  {
    label: 'Kyoto, Japan',
    url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1800&q=80',
  },
  {
    label: 'Amalfi Coast, Italy',
    url: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1800&q=80',
  },
  {
    label: 'Paris, France',
    url: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1800&q=80',
  },
  {
    label: 'Agra, India',
    url: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1800&q=80',
  },
  {
    label: 'Tokyo, Japan',
    url: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1800&q=80',
  },
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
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
    const timer = setInterval(() => {
      setSceneIndex((i) => (i + 1) % BACKDROP_SCENES.length);
    }, 6000);
    return () => clearInterval(timer);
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

  const originCode = (nativeCountry.trim() || 'WRLD').slice(0, 4).toUpperCase();

  return (
    <div
      className="auth-shell"
      style={{
        position: 'relative',
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        overflowX: 'hidden',
        overflowY: 'auto',
        background: '#070b14',
      }}
    >
      {/* Full-Bleed Crossfading Destination Photography Backdrop */}
      {BACKDROP_SCENES.map((scene, idx) => (
        <img
          key={scene.url}
          src={scene.url}
          alt={scene.label}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: idx === sceneIndex ? 0.96 : 0,
            filter: 'saturate(1.15) brightness(1.04)',
            transform: idx === sceneIndex ? 'scale(1.03)' : 'scale(1)',
            transition: 'opacity 1.4s ease, transform 6s ease-out',
            pointerEvents: 'none',
          }}
        />
      ))}

      {/* Soft Aesthetic Light-Preserving Gradient */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at center, rgba(15, 23, 42, 0.14) 0%, rgba(15, 23, 42, 0.44) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Destination Pill in Bottom-Right */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          right: 22,
          zIndex: 5,
          padding: '7px 14px',
          borderRadius: 999,
          background: 'rgba(255, 255, 255, 0.18)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255, 255, 255, 0.35)',
          color: '#ffffff',
          fontSize: '0.78rem',
          fontWeight: 600,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
        }}
      >
        📍 {BACKDROP_SCENES[sceneIndex].label}
      </div>

      {/* Digital Boarding Pass / Passport Container */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: '100%',
          maxWidth: 1060,
          minHeight: 'auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          background: 'rgba(13, 20, 36, 0.78)',
          backdropFilter: 'blur(24px) saturate(145%)',
          WebkitBackdropFilter: 'blur(24px) saturate(145%)',
          border: '1px solid rgba(255, 255, 255, 0.26)',
          borderRadius: 28,
          overflow: 'hidden',
          boxShadow: '0 32px 80px rgba(0, 0, 0, 0.45)',
        }}
      >
        {/* Left Stub: Digital Passport & Live Boarding Ticket */}
        <div
          className="auth-pass-panel"
          style={{
            position: 'relative',
            padding: '42px 38px',
            background:
              'linear-gradient(155deg, #0f172a 0%, #111c36 55%, #0b2538 100%)',
            borderRight: '2px dashed rgba(148, 163, 184, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 28,
          }}
        >
          {/* Top Boarding Header */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 24,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Compass size={26} color="#38bdf8" />
                <span className="serif" style={{ fontSize: '1.45rem', fontWeight: 700, color: 'white' }}>
                  Wayfarer Pass
                </span>
              </div>
              <span
                className="mono"
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '4px 11px',
                  borderRadius: 999,
                  background: 'rgba(245, 158, 11, 0.16)',
                  color: '#fbbf24',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                }}
              >
                GLOBAL PASSPORT
              </span>
            </div>

            {/* Flight / Journey Route Visual */}
            <div
              style={{
                padding: '22px 20px',
                borderRadius: 18,
                background: 'rgba(9, 13, 22, 0.65)',
                border: '1px solid rgba(56, 189, 248, 0.22)',
                marginBottom: 22,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>ORIGIN</div>
                  <div className="mono" style={{ fontSize: '2rem', fontWeight: 700, color: 'white' }}>
                    {originCode}
                  </div>
                </div>

                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 14px' }}>
                  <span style={{ flex: 1, height: 1, borderBottom: '1.5px dashed #38bdf8' }} />
                  <Plane size={22} color="#38bdf8" />
                  <span style={{ flex: 1, height: 1, borderBottom: '1.5px dashed #38bdf8' }} />
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>DEST</div>
                  <div className="mono" style={{ fontSize: '2rem', fontWeight: 700, color: '#38bdf8' }}>
                    10+
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 14,
                  marginTop: 18,
                  paddingTop: 14,
                  borderTop: '1px dashed rgba(148, 163, 184, 0.18)',
                  fontSize: '0.82rem',
                }}
              >
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.64rem', fontWeight: 700 }}>PASSENGER</div>
                  <div style={{ color: 'white', fontWeight: 600, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {name.trim() || (gmail ? gmail.split('@')[0] : 'EXPLORER')}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.64rem', fontWeight: 700 }}>TICKET RATES</div>
                  <div style={{ color: '#34d399', fontWeight: 700, marginTop: 2 }}>
                    {nativeCountry.trim() ? `${nativeCountry.trim()} Native` : 'Auto-Matched'}
                  </div>
                </div>
              </div>
            </div>

            {/* Journey Modes Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 8,
                marginBottom: 18,
              }}
            >
              {[
                { emoji: '🧺', title: '1-Day Picnic', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.32)' },
                { emoji: '🗺️', title: 'State Explorer', color: '#34d399', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.32)' },
                { emoji: '🌍', title: 'Country Tour', color: '#a78bfa', bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.32)' },
              ].map((m) => (
                <div
                  key={m.title}
                  style={{
                    padding: '8px 6px',
                    borderRadius: 11,
                    background: m.bg,
                    border: `1px solid ${m.border}`,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <span style={{ fontSize: '0.95rem', lineHeight: 1 }}>{m.emoji}</span>
                  <span style={{ fontSize: '0.67rem', fontWeight: 700, color: m.color, whiteSpace: 'nowrap' }}>
                    {m.title}
                  </span>
                </div>
              ))}
            </div>

            {/* Boarding Pass Details Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 10,
                marginBottom: 18,
              }}
            >
              {[
                { k: 'BUDGET SPLIT', v: 'Travel · Food · Hotels · Shop' },
                { k: 'LIVE PICNIC', v: 'GPS → Nearest Metro' },
                { k: 'MAP FLOW', v: 'Country → State → Places' },
                { k: 'PLACE PHOTOS', v: 'Real-Time Live Images' },
              ].map((item) => (
                <div
                  key={item.k}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 11,
                    background: 'rgba(15, 23, 42, 0.55)',
                    border: '1px solid rgba(148, 163, 184, 0.14)',
                  }}
                >
                  <div style={{ fontSize: '0.6rem', color: '#64748b', fontWeight: 700, letterSpacing: '0.05em' }}>
                    {item.k}
                  </div>
                  <div className="mono" style={{ fontSize: '0.76rem', color: '#e2e8f0', fontWeight: 700, marginTop: 2 }}>
                    {item.v}
                  </div>
                </div>
              ))}
            </div>

            {/* Mini Destination Previews */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {BACKDROP_SCENES.slice(0, 3).map((s) => (
                <div
                  key={s.label}
                  style={{
                    position: 'relative',
                    height: 58,
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: '1px solid rgba(255,255,255,0.16)',
                  }}
                >
                  <img
                    src={s.url}
                    alt={s.label}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(180deg, transparent 30%, rgba(9,13,22,0.85) 100%)',
                      display: 'flex',
                      alignItems: 'flex-end',
                      padding: '4px 6px',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      color: 'white',
                    }}
                  >
                    {s.label.split(',')[0]}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Barcode Strip */}
          <div>
            <div
              style={{
                height: 28,
                borderRadius: 6,
                background:
                  'repeating-linear-gradient(90deg, rgba(226,232,240,0.75) 0px, rgba(226,232,240,0.75) 2px, transparent 2px, transparent 5px, rgba(226,232,240,0.5) 5px, rgba(226,232,240,0.5) 8px, transparent 8px, transparent 10px)',
                opacity: 0.55,
                marginBottom: 8,
              }}
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.68rem',
                color: '#64748b',
              }}
            >
              <span className="mono">PASS NO. WA-2026-INTL</span>
              <span style={{ color: '#34d399', fontWeight: 600 }}>Verified Pass</span>
            </div>
          </div>
        </div>

        {/* Right Main Pass: Login / Sign Up Form */}
        <div
          className="auth-form-panel"
          style={{ padding: '42px 44px', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#fdfbf7', color: '#1f2421' }}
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
                color: '#6ee7b7',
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
                  color: '#fca5a5',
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
                  color: '#7dd3fc',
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
  );
}

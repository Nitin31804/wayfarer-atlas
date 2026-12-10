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
  const [pageTurn, setPageTurn] = useState<'none' | 'next' | 'prev'>('none');
  const [inviteRequired, setInviteRequired] = useState(false);
  const [accessCode, setAccessCode] = useState('');

  function switchPassportPage(nextMode: 'login' | 'signup') {
    if (nextMode === mode) return;
    setPageTurn(nextMode === 'login' ? 'next' : 'prev');
    setMode(nextMode);
    window.setTimeout(() => setPageTurn('none'), 880);
  }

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
        switchPassportPage('login');
        setPassword('');
        setSignupNotice(`Account created for ${data.user?.name || gmail}. Please sign in.`);
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError('Could not reach the server. Please try again.');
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
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }

  const inputBoxStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '9px 12px',
    borderRadius: 6,
    border: '1px solid rgba(13, 36, 68, 0.22)',
    background: 'rgba(255, 255, 255, 0.85)',
  };

  const inputStyle: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    border: 'none',
    outline: 'none',
    background: 'transparent',
    color: '#0f172a',
    fontSize: '0.92rem',
    fontFamily: "'Share Tech Mono', 'JetBrains Mono', monospace",
    letterSpacing: '0.03em',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.7rem',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: '#1e293b',
    marginBottom: 4,
    fontFamily: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
  };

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
        background: '#ffffff',
      }}
    >
      {/* Real Indian Passport Drop -> Open First Page -> Zoom-In Stage */}
      <div
        className="passport-stage"
        style={{ maxWidth: 440 }}
        onClick={() => {
          if (introStage !== 'ready') setIntroStage('ready');
        }}
      >
        <div className={`passport-book stage-${introStage}`}>
          {/* Real Indian Passport Cover Image */}
          <div
            aria-hidden="true"
            className={`passport-cover-flap ${
              introStage === 'opening'
                ? 'is-open'
                : introStage === 'zooming' || introStage === 'ready'
                  ? 'is-faded'
                  : ''
            }`}
          />

          {/* First / Second Inside Page of the Passport */}
          <div className="passport-page-card" style={{ minHeight: 540 }}>
            {pageTurn !== 'none' && (
              <div
                aria-hidden="true"
                className={`passport-paper-leaf ${pageTurn === 'next' ? 'turn-next' : 'turn-prev'}`}
              />
            )}
            {/* Subtle Ashoka Chakra Security Watermark */}
            <svg
              aria-hidden="true"
              width="220"
              height="220"
              viewBox="0 0 100 100"
              style={{
                position: 'absolute',
                top: '50%',
                left: '52%',
                transform: 'translate(-50%, -50%)',
                opacity: 0.045,
                pointerEvents: 'none',
              }}
            >
              <circle cx="50" cy="50" r="42" stroke="#0d2444" strokeWidth="2.5" fill="none" />
              <circle cx="50" cy="50" r="8" stroke="#0d2444" strokeWidth="2" fill="none" />
              <path
                d="M50 8V92M8 50H92M20.3 20.3L79.7 79.7M79.7 20.3L20.3 79.7M34 11.2L66 88.8M66 11.2L34 88.8M11.2 34L88.8 66M88.8 34L11.2 66"
                stroke="#0d2444"
                strokeWidth="1.2"
              />
            </svg>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '11px 18px 11px 24px',
                background: 'rgba(13, 36, 68, 0.06)',
                borderBottom: '1px solid rgba(13, 36, 68, 0.16)',
                fontSize: '0.68rem',
                fontWeight: 700,
                color: '#0d2444',
              }}
            >
              <span className="passport-ocr" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Compass size={14} color="#0d2444" /> भारत गणराज्य · REPUBLIC OF INDIA
              </span>
              <span className="passport-ocr" style={{ fontSize: '0.68rem', color: '#9a3412' }}>
                {mode === 'login' ? 'पृष्ठ / PAGE 02' : 'पृष्ठ / PAGE 01'}
              </span>
            </div>

            <div
              className={`auth-form-panel passport-form-reveal ${
                introStage === 'zooming' || introStage === 'ready' ? 'visible-page' : 'hidden-on-drop'
              }`}
              style={{
                position: 'relative',
                zIndex: 2,
                padding: '20px 22px 20px 26px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                color: '#0f172a',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                <h1 className="passport-ocr" style={{ margin: 0, fontSize: '1.22rem', color: '#0d2444', fontWeight: 700 }}>
                  {mode === 'login' ? 'TRAVELER CHECK-IN' : 'ISSUE PASSPORT PASS'}
                </h1>
                <span className="passport-ocr" style={{ fontSize: '0.66rem', color: '#475569' }}>
                  NO. IND-2026
                </span>
              </div>
              <p style={{ margin: '0 0 14px', fontSize: '0.78rem', color: '#475569' }}>
                {mode === 'login'
                  ? 'Verify credentials to open your Wayfarer Atlas.'
                  : 'Complete holder details to register your Wayfarer account.'}
              </p>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 4,
                  padding: 4,
                  borderRadius: 12,
                  background: '#f4efe6',
                  marginBottom: 16,
                }}
              >
                <button
                  type="button"
                  className={`tab-btn ${mode === 'signup' ? 'active' : ''}`}
                  style={{ borderRadius: 9, padding: '8px 10px' }}
                  onClick={() => {
                    switchPassportPage('signup');
                    setError(null);
                    setSignupNotice(null);
                  }}
                >
                  Sign Up
                </button>
                <button
                  type="button"
                  className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
                  style={{ borderRadius: 9, padding: '8px 10px' }}
                  onClick={() => {
                    switchPassportPage('login');
                    setError(null);
                  }}
                >
                  Log In
                </button>
              </div>

              {signupNotice && (
                <div
                  role="status"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: '0.8rem',
                    fontWeight: 500,
                    marginBottom: 12,
                  }}
                >
                  {signupNotice}
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {mode === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="auth-name" style={labelStyle}>
                        नाम / Full Name
                      </label>
                      <div style={inputBoxStyle}>
                        <User size={16} color="#5c6460" />
                        <input
                          id="auth-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          required
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-country" style={labelStyle}>
                        राष्ट्रीयता / Country
                      </label>
                      <div style={inputBoxStyle}>
                        <Globe size={16} color="#5c6460" />
                        <input
                          id="auth-country"
                          list="auth-country-options"
                          type="text"
                          value={nativeCountry}
                          onChange={(e) => setNativeCountry(e.target.value)}
                          placeholder="e.g. India"
                          required
                          style={inputStyle}
                        />
                        <datalist id="auth-country-options">
                          {COUNTRY_SUGGESTIONS.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-gmail" style={labelStyle}>
                    ईमेल / Email
                  </label>
                  <div style={inputBoxStyle}>
                    <Mail size={16} color="#5c6460" />
                    <input
                      id="auth-gmail"
                      type="email"
                      value={gmail}
                      onChange={(e) => setGmail(e.target.value)}
                      placeholder="you@gmail.com"
                      required
                      autoComplete="email"
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-password" style={labelStyle}>
                    पासवर्ड / Password
                  </label>
                  <div style={inputBoxStyle}>
                    <Lock size={16} color="#5c6460" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((s) => !s)}
                      style={{ border: 'none', background: 'transparent', color: '#5c6460', cursor: 'pointer', padding: 0 }}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {inviteRequired && (
                  <div>
                    <label htmlFor="auth-access-code" style={labelStyle}>
                      प्रवेश कोड / Invite Code
                    </label>
                    <div style={inputBoxStyle}>
                      <Lock size={16} color="#5c6460" />
                      <input
                        id="auth-access-code"
                        type="password"
                        value={accessCode}
                        onChange={(e) => setAccessCode(e.target.value)}
                        placeholder="Enter invite code"
                        required
                        autoComplete="off"
                        style={inputStyle}
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    style={{
                      padding: '9px 11px',
                      borderRadius: 10,
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      color: '#b91c1c',
                      fontSize: '0.8rem',
                    }}
                  >
                    {error}
                  </div>
                )}

                <button type="submit" className="primary-btn" disabled={loading} style={{ marginTop: 4 }}>
                  {loading
                    ? 'Please wait...'
                    : mode === 'signup'
                      ? 'Create account'
                      : 'Sign in'}
                </button>

                {!inviteRequired && (
                  <button
                    type="button"
                    className="chip"
                    disabled={loading}
                    onClick={() => void handleDemoLogin()}
                    style={{ justifyContent: 'center', padding: '10px 14px', fontSize: '0.82rem' }}
                  >
                    Continue with demo account
                  </button>
                )}
              </form>
            </div>

            {/* Authentic OCR Machine-Readable Zone (MRZ) */}
            <div
              className="passport-ocr"
              aria-hidden="true"
              style={{
                padding: '10px 18px 11px 24px',
                background: 'rgba(13, 36, 68, 0.05)',
                borderTop: '1px solid rgba(13, 36, 68, 0.14)',
                fontSize: '0.68rem',
                color: '#334155',
                lineHeight: 1.4,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              <div>P&lt;IND{(name.trim() || 'TRAVELER').toUpperCase().replace(/\s+/g, '<').slice(0, 16)}&lt;&lt;WAYFARER&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
              <div>IND2026ATLAS001&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

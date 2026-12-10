import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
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
  const [introStage, setIntroStage] = useState<'dropping' | 'opening' | 'zooming' | 'ready'>(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'ready'
      : 'dropping'
  );
  const [mode, setMode] = useState<'login' | 'signup'>(() => {
    try {
      return localStorage.getItem('wayfarer_has_registered') === '1' ? 'login' : 'signup';
    } catch {
      return 'signup';
    }
  });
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
    const timer = window.setInterval(() => {
      setSceneIndex((i) => (i + 1) % BACKDROP_SCENES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, []);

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
        if (mode === 'signup' && res.status === 409) {
          try {
            localStorage.setItem('wayfarer_has_registered', '1');
          } catch {
            // ignore
          }
          switchPassportPage('login');
          setSignupNotice('ACCOUNT ALREADY REGISTERED — SIGN IN ON PAGE 02.');
          return;
        }
        setError(data.error || 'Authentication failed.');
        return;
      }

      if (mode === 'signup') {
        try {
          localStorage.setItem('wayfarer_has_registered', '1');
        } catch {
          // ignore
        }
        switchPassportPage('login');
        setPassword('');
        setSignupNotice(`REGISTERED: ${data.user?.name || gmail}. SIGN IN ON PAGE 02.`);
        return;
      }

      try {
        localStorage.setItem('wayfarer_has_registered', '1');
      } catch {
        // ignore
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

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.66rem',
    fontWeight: 700,
    letterSpacing: '0.07em',
    textTransform: 'uppercase',
    color: '#2c3e55',
    marginBottom: 1,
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
        padding: '18px 14px',
        overflowX: 'hidden',
        overflowY: 'auto',
        background: '#0f172a',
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
            opacity: idx === sceneIndex ? 1 : 0,
            transform: idx === sceneIndex ? 'scale(1.04)' : 'scale(1)',
            transition: 'opacity 1.5s ease, transform 6.5s ease-out',
            pointerEvents: 'none',
          }}
        />
      ))}

      {/* Subtle Scrim for Clean Passport Contrast */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(circle at center, rgba(15, 23, 42, 0.22) 0%, rgba(15, 23, 42, 0.56) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Destination Location Pill */}
      <div
        style={{
          position: 'absolute',
          bottom: 16,
          right: 18,
          zIndex: 5,
          padding: '5px 12px',
          borderRadius: 999,
          background: 'rgba(15, 23, 42, 0.58)',
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255, 255, 255, 0.22)',
          color: '#ffffff',
          fontSize: '0.74rem',
          fontWeight: 600,
        }}
      >
        {BACKDROP_SCENES[sceneIndex].label}
      </div>

      {/* Real Indian Passport Drop -> Open First Page -> Zoom-In Stage */}
      <div
        className="passport-stage"
        style={{ maxWidth: 430, zIndex: 10 }}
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

          {/* Real Paper Passport Page 01 / Page 02 */}
          <div className="passport-page-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            {/* Subtle Ashoka Chakra Security Watermark */}
            <svg
              aria-hidden="true"
              width="210"
              height="210"
              viewBox="0 0 100 100"
              style={{
                position: 'absolute',
                top: '52%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                opacity: 0.035,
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

            {pageTurn !== 'none' && (
              <div
                aria-hidden="true"
                className={`passport-paper-leaf ${pageTurn === 'next' ? 'turn-next' : 'turn-prev'}`}
              />
            )}

            {/* Top Official Passport Header */}
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '12px 18px 10px 24px',
                  borderBottom: '1.5px solid rgba(13, 36, 68, 0.2)',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  color: '#0d2444',
                }}
              >
                <span className="passport-ocr" style={{ whiteSpace: 'nowrap' }}>
                  REPUBLIC OF INDIA · भारत गणराज्य
                </span>
                <button
                  type="button"
                  title={mode === 'login' ? 'Turn to Page 01' : 'Turn to Page 02'}
                  className="passport-ocr"
                  onClick={() => {
                    setError(null);
                    if (mode === 'signup') {
                      switchPassportPage('login');
                    } else {
                      setSignupNotice(null);
                      switchPassportPage('signup');
                    }
                  }}
                  style={{
                    border: '1px solid rgba(154, 52, 18, 0.35)',
                    background: 'rgba(154, 52, 18, 0.06)',
                    borderRadius: 4,
                    padding: '2px 7px',
                    color: '#9a3412',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.66rem',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {mode === 'login' ? '◂ PAGE 02' : 'PAGE 01 ▸'}
                </button>
              </div>

              {/* Micro metadata strip */}
              <div
                className="passport-ocr"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '6px 18px 6px 24px',
                  borderBottom: '1px dashed rgba(13, 36, 68, 0.16)',
                  fontSize: '0.62rem',
                  color: '#334155',
                }}
              >
                <span>TYPE: P</span>
                <span>CODE: IND</span>
                <span>NO: WA-2026</span>
              </div>
            </div>

            {/* Printed Ink Form Fields */}
            <div
              className={`auth-form-panel passport-form-reveal ${
                introStage === 'zooming' || introStage === 'ready' ? 'visible-page' : 'hidden-on-drop'
              }`}
              style={{
                position: 'relative',
                zIndex: 2,
                padding: '18px 20px 18px 24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                color: '#0b192c',
              }}
            >
              <div style={{ marginBottom: 14 }}>
                <h1 className="passport-ocr" style={{ margin: 0, fontSize: '1.14rem', color: '#0d2444', fontWeight: 700 }}>
                  {mode === 'login' ? 'HOLDER VERIFICATION' : 'HOLDER REGISTRATION'}
                </h1>
                <div className="passport-ocr" style={{ fontSize: '0.66rem', color: '#475569', marginTop: 3 }}>
                  {mode === 'login' ? 'ENTRY ENDORSEMENT · SIGN IN' : 'PERSONAL PARTICULARS · SIGN UP'}
                </div>
              </div>

              {signupNotice && (
                <div
                  role="status"
                  className="passport-ocr"
                  style={{
                    padding: '7px 10px',
                    border: '1.5px solid #166534',
                    color: '#14532d',
                    background: 'rgba(22, 101, 52, 0.06)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    marginBottom: 10,
                  }}
                >
                  {signupNotice}
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                {mode === 'signup' && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                    <div>
                      <label htmlFor="auth-name" style={labelStyle}>
                        Full Name · नाम
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        className="passport-ruled-input"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Sharma"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="auth-country" style={labelStyle}>
                        Country · राष्ट्रीयता
                      </label>
                      <input
                        id="auth-country"
                        list="auth-country-options"
                        type="text"
                        className="passport-ruled-input"
                        value={nativeCountry}
                        onChange={(e) => setNativeCountry(e.target.value)}
                        placeholder="India"
                        required
                      />
                      <datalist id="auth-country-options">
                        {COUNTRY_SUGGESTIONS.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-gmail" style={labelStyle}>
                    Email Address · ईमेल
                  </label>
                  <input
                    id="auth-gmail"
                    type="email"
                    className="passport-ruled-input"
                    value={gmail}
                    onChange={(e) => setGmail(e.target.value)}
                    placeholder="you@gmail.com"
                    required
                    autoComplete="email"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" style={labelStyle}>
                    Password · पासवर्ड
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      className="passport-ruled-input"
                      style={{ paddingRight: 28 }}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      minLength={6}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((s) => !s)}
                      style={{
                        position: 'absolute',
                        right: 2,
                        border: 'none',
                        background: 'transparent',
                        color: '#334155',
                        cursor: 'pointer',
                        padding: 2,
                      }}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                {inviteRequired && (
                  <div>
                    <label htmlFor="auth-access-code" style={labelStyle}>
                      Invite Code · प्रवेश कोड
                    </label>
                    <input
                      id="auth-access-code"
                      type="password"
                      className="passport-ruled-input"
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder="Enter invite code"
                      required
                      autoComplete="off"
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="passport-ocr"
                    style={{
                      padding: '7px 10px',
                      border: '1.5px solid #b91c1c',
                      background: 'rgba(185, 28, 28, 0.06)',
                      color: '#991b1b',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                    }}
                  >
                    {error}
                  </div>
                )}

                <button type="submit" className="passport-stamp-btn" disabled={loading} style={{ marginTop: 4 }}>
                  {loading
                    ? 'PROCESSING...'
                    : mode === 'signup'
                      ? 'STAMP & REGISTER →'
                      : 'VERIFY & ENTER →'}
                </button>

                {!inviteRequired && (
                  <button
                    type="button"
                    className="passport-page-turn-link"
                    disabled={loading}
                    onClick={() => void handleDemoLogin()}
                    style={{ textAlign: 'center', color: '#0d2444' }}
                  >
                    Demo Traveler Entry
                  </button>
                )}
              </form>
            </div>

            {/* Authentic OCR Machine-Readable Zone (MRZ) */}
            <div
              className="passport-ocr"
              aria-hidden="true"
              style={{
                padding: '9px 18px 10px 24px',
                background: 'rgba(13, 36, 68, 0.045)',
                borderTop: '1px solid rgba(13, 36, 68, 0.16)',
                fontSize: 'clamp(0.56rem, 2.2vw, 0.67rem)',
                color: '#1e293b',
                lineHeight: 1.45,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
            >
              <div>P&lt;IND{(name.trim() || 'TRAVELER').toUpperCase().replace(/\s+/g, '<').slice(0, 14)}&lt;&lt;WAYFARER&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
              <div>WA2026IND0000001&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

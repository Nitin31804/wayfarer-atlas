import { useEffect, useRef, useState } from 'react';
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
    url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=75',
  },
  {
    label: 'Amalfi Coast, Italy',
    url: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1200&q=75',
  },
  {
    label: 'Paris, France',
    url: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=75',
  },
  {
    label: 'Agra, India',
    url: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1200&q=75',
  },
  {
    label: 'Tokyo, Japan',
    url: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=1200&q=75',
  },
];

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [introStage, setIntroStage] = useState<'dropping' | 'opening' | 'zooming' | 'ready'>(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'ready'
      : 'dropping'
  );
  const shouldAnimateIntroRef = useRef(introStage !== 'ready');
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
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [accessCode, setAccessCode] = useState('');

  function switchPassportPage(nextMode: 'login' | 'signup') {
    if (nextMode === mode) return;
    setPageTurn(nextMode === 'login' ? 'next' : 'prev');
    setMode(nextMode);
    window.setTimeout(() => setPageTurn('none'), 1380);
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
        if (active && data && typeof data.demoEnabled === 'boolean') {
          setDemoEnabled(data.demoEnabled);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!shouldAnimateIntroRef.current) return;
    const t1 = window.setTimeout(() => setIntroStage('opening'), 1450);
    const t2 = window.setTimeout(() => setIntroStage('zooming'), 3100);
    const t3 = window.setTimeout(() => setIntroStage('ready'), 4450);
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
          ? { name, gmail, nativeCountry, password }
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
        if (data.requiresLogin || inviteRequired) {
          switchPassportPage('login');
          setPassword('');
          setSignupNotice(`REGISTERED: ${data.user?.name || gmail}. ENTER YOUR INVITE CODE ON PAGE 02 TO SIGN IN.`);
          return;
        }
        onAuthenticated(data.user);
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

      {/* Global Travel Passport Drop -> Open First Page -> Zoom-In Stage */}
      <div
        className="passport-stage"
        style={{ maxWidth: 430, zIndex: 10 }}
        onClick={() => {
          if (introStage !== 'ready') setIntroStage('ready');
        }}
      >
        <div className={`passport-book stage-${introStage}`}>
          {/* Neutral Gold-Foil Global Passport Cover */}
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
            <div className="passport-cover-emboss">
              <div className="passport-cover-eyebrow">GLOBAL TRAVEL</div>
              <svg
                width="92"
                height="92"
                viewBox="0 0 100 100"
                fill="none"
                stroke="#e6c26e"
                strokeWidth="2.4"
                aria-hidden="true"
              >
                <circle cx="50" cy="50" r="38" />
                <ellipse cx="50" cy="50" rx="18" ry="38" />
                <line x1="12" y1="50" x2="88" y2="50" />
                <path d="M18 32 Q50 40 82 32" />
                <path d="M18 68 Q50 60 82 68" />
                <path d="M50 8 L53 16 L50 14 L47 16 Z" fill="#e6c26e" stroke="none" />
              </svg>
              <div className="passport-cover-title">PASSPORT</div>
              <div className="passport-cover-brand">WAYFARER ATLAS</div>
            </div>
          </div>

          {/* Paper Passport Page 01 / Page 02 */}
          <div className="passport-page-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            {/* Subtle Globe Meridian Security Watermark */}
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
                opacity: 0.045,
                pointerEvents: 'none',
              }}
            >
              <circle cx="50" cy="50" r="42" stroke="#0d2444" strokeWidth="2.2" fill="none" />
              <ellipse cx="50" cy="50" rx="20" ry="42" stroke="#0d2444" strokeWidth="1.5" fill="none" />
              <line x1="8" y1="50" x2="92" y2="50" stroke="#0d2444" strokeWidth="1.5" />
              <path d="M14 30 Q50 40 86 30" stroke="#0d2444" strokeWidth="1.3" fill="none" />
              <path d="M14 70 Q50 60 86 70" stroke="#0d2444" strokeWidth="1.3" fill="none" />
            </svg>

            {pageTurn !== 'none' && (
              <div
                aria-hidden="true"
                className={`passport-paper-leaf ${pageTurn === 'next' ? 'turn-next' : 'turn-prev'}`}
              />
            )}

            {/* Top Official Passport Header */}
            <div style={{ background: '#f3ede0' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '12px 18px 10px 22px',
                  borderBottom: '1.5px solid rgba(13, 36, 68, 0.22)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#0d2444',
                }}
              >
                <span className="passport-ocr" style={{ whiteSpace: 'nowrap' }}>
                  WAYFARER ATLAS · GLOBAL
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
                    border: '1px solid rgba(154, 52, 18, 0.4)',
                    background: '#ffffff',
                    borderRadius: 4,
                    padding: '2px 8px',
                    color: '#9a3412',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.68rem',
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
                  padding: '6px 18px 6px 22px',
                  borderBottom: '1px solid rgba(13, 36, 68, 0.14)',
                  fontSize: '0.64rem',
                  color: '#1e293b',
                }}
              >
                <span>TYPE: P</span>
                <span>SCOPE: WORLD</span>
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

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                {mode === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="auth-name" style={labelStyle}>
                        Full Name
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
                        Home Country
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
                  </>
                )}

                <div>
                  <label htmlFor="auth-gmail" style={labelStyle}>
                    Email Address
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
                    Password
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

                {inviteRequired && mode === 'login' && (
                  <div>
                    <label htmlFor="auth-access-code" style={labelStyle}>
                      Invite Code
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

                {!inviteRequired && demoEnabled && (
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
              <div>P&lt;{(nativeCountry.trim().slice(0, 3) || 'GLB').toUpperCase().padEnd(3, '<')}{(name.trim() || 'TRAVELER').toUpperCase().replace(/\s+/g, '<').slice(0, 14)}&lt;&lt;WAYFARER&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
              <div>WA2026GLB0000001&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

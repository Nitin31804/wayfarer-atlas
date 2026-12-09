import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, Eye, Loader2, MapPin, X } from 'lucide-react';

export interface StreetViewTarget {
  name: string;
  lat: number;
  lng: number;
}

interface StreetPhoto {
  id: string;
  url: string;
  thumbUrl: string;
  source: string;
  heading?: number;
  shotDate?: string;
  title?: string;
}

interface StreetViewModalProps {
  target: StreetViewTarget | null;
  onClose: () => void;
}

function compassLabel(deg?: number): string {
  if (deg === undefined || Number.isNaN(deg)) return '';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return `${deg}° ${dirs[Math.round(deg / 45) % 8]}`;
}

export function StreetViewModal({ target, onClose }: StreetViewModalProps) {
  const [photos, setPhotos] = useState<StreetPhoto[]>([]);
  const [index, setIndex] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const targetKey = target ? `${target.lat},${target.lng}` : null;

  useEffect(() => {
    if (!target || !targetKey) return;
    let active = true;

    fetch(`/api/proxy/street-view?lat=${target.lat}&lng=${target.lng}`)
      .then((r) => (r.ok ? r.json() : { photos: [] }))
      .then((data) => {
        if (active) {
          setPhotos(Array.isArray(data?.photos) ? data.photos : []);
          setIndex(0);
          setLoadedKey(targetKey);
        }
      })
      .catch(() => {
        if (active) {
          setPhotos([]);
          setIndex(0);
          setLoadedKey(targetKey);
        }
      });

    return () => {
      active = false;
    };
  }, [target, targetKey]);

  const loading = Boolean(targetKey && loadedKey !== targetKey);

  useEffect(() => {
    if (!target) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && photos.length > 0) setIndex((i) => (i + 1) % photos.length);
      if (e.key === 'ArrowLeft' && photos.length > 0) setIndex((i) => (i - 1 + photos.length) % photos.length);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, photos.length, onClose]);

  if (!target) return null;

  const current = photos[index];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Street View of ${target.name}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2500,
        background: 'rgba(2, 6, 23, 0.88)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 760,
          background: '#0f172a',
          border: '1px solid rgba(56, 189, 248, 0.3)',
          borderRadius: 18,
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '12px 14px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
            background: 'rgba(15, 23, 42, 0.96)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.95rem', color: 'white' }}>
              <Eye size={16} color="#38bdf8" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {target.name} — In-App Street View
              </span>
            </div>
            <div className="mono" style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={11} color="#34d399" />
              {target.lat.toFixed(4)}, {target.lng.toFixed(4)}
              {current?.heading !== undefined && (
                <span style={{ color: '#7dd3fc', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  · <Compass size={11} /> {compassLabel(current.heading)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Street View"
            onClick={onClose}
            style={{
              width: 34,
              height: 34,
              borderRadius: 999,
              border: '1px solid rgba(148, 163, 184, 0.25)',
              background: 'rgba(30, 41, 59, 0.85)',
              color: 'white',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Main Street View Canvas */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: 'min(54vh, 420px)',
            background: '#020617',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: '#94a3b8', fontSize: '0.84rem' }}>
              <Loader2 size={24} color="#38bdf8" className="spin" />
              <span>Loading real street-level imagery nearby...</span>
            </div>
          ) : current ? (
            <>
              <img
                src={current.url}
                alt={current.title || target.name}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                }}
              />

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous street view angle"
                    onClick={() => setIndex((i) => (i - 1 + photos.length) % photos.length)}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 38,
                      height: 38,
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.28)',
                      background: 'rgba(15, 23, 42, 0.76)',
                      color: 'white',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next street view angle"
                    onClick={() => setIndex((i) => (i + 1) % photos.length)}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 38,
                      height: 38,
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.28)',
                      background: 'rgba(15, 23, 42, 0.76)',
                      color: 'white',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}

              <div
                style={{
                  position: 'absolute',
                  left: 10,
                  bottom: 10,
                  padding: '5px 10px',
                  borderRadius: 999,
                  background: 'rgba(2, 6, 23, 0.78)',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  color: '#e2e8f0',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                }}
              >
                {current.source}
                {current.shotDate ? ` · ${current.shotDate}` : ''}
                {current.title && current.source === 'Wikimedia Geo' ? ` · ${current.title}` : ''}
                {` (${index + 1}/${photos.length})`}
              </div>
            </>
          ) : (
            <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: '0.84rem' }}>
              No street-level captures found within 500m of this spot yet.
            </div>
          )}
        </div>

        {/* Thumbnail Strip */}
        {photos.length > 1 && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              padding: '10px 12px',
              overflowX: 'auto',
              background: '#090d16',
              borderTop: '1px solid rgba(148, 163, 184, 0.14)',
            }}
          >
            {photos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setIndex(i)}
                style={{
                  width: 68,
                  height: 46,
                  borderRadius: 8,
                  overflow: 'hidden',
                  padding: 0,
                  border: i === index ? '2px solid #38bdf8' : '1px solid rgba(148,163,184,0.25)',
                  opacity: i === index ? 1 : 0.65,
                  cursor: 'pointer',
                  flexShrink: 0,
                  background: '#0f172a',
                }}
              >
                <img
                  src={p.thumbUrl}
                  alt={`Angle ${i + 1}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

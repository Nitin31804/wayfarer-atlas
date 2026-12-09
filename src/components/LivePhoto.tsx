import { useEffect, useState } from 'react';
import { resolveLiveImage } from '../utils/liveImages';

interface LivePhotoProps {
  query: string;
  fallbackSrc: string;
  alt: string;
  style?: React.CSSProperties;
}

export function LivePhoto({ query, fallbackSrc, alt, style }: LivePhotoProps) {
  const [resolved, setResolved] = useState<{ query: string; url: string } | null>(null);

  useEffect(() => {
    let active = true;
    void resolveLiveImage(query).then((liveUrl) => {
      if (active && liveUrl) {
        setResolved({ query, url: liveUrl });
      }
    });
    return () => {
      active = false;
    };
  }, [query]);

  const src = resolved?.query === query ? resolved.url : fallbackSrc;

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      style={style}
      onError={() => {
        if (src !== fallbackSrc) setResolved(null);
      }}
    />
  );
}

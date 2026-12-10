const imageCache = new Map<string, string>();
const pendingRequests = new Map<string, Promise<string | null>>();

let activeFetches = 0;
const fetchQueue: (() => void)[] = [];
function withImageConcurrency<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeFetches++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeFetches--;
          const next = fetchQueue.shift();
          if (next) next();
        });
    };
    if (activeFetches < 3) {
      run();
    } else {
      fetchQueue.push(run);
    }
  });
}

function isValidPhotoUrl(url: string): boolean {
  return !/(\.svg|logo|icon|flag|coat_of_arms|stemma|crest|seal|emblem|map_of|blank_map|locator|tallest|chart|diagram|graph)/i.test(
    url
  );
}

function titleMatchesQuery(title: string, query: string): boolean {
  const titleLower = title.toLowerCase();
  const words = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['hotel', 'trail', 'canal', 'skyline', 'market'].includes(w));
  if (words.length === 0) return true;
  return words.some((w) => titleLower.includes(w));
}

async function fetchWikipediaImage(query: string): Promise<string | null> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=700&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return null;
    for (const page of Object.values(pages) as { title?: string; thumbnail?: { source?: string } }[]) {
      const src = page?.thumbnail?.source;
      if (src && isValidPhotoUrl(src) && (!page.title || titleMatchesQuery(page.title, query))) {
        return src;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchWikimediaCommonsImage(query: string): Promise<string | null> {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      query
    )}&gsrlimit=3&prop=imageinfo&iiprop=url|mime&iiurlwidth=700&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return null;
    for (const page of Object.values(pages) as {
      title?: string;
      imageinfo?: { thumburl?: string; url?: string; mime?: string }[];
    }[]) {
      const info = page?.imageinfo?.[0];
      const candidate = info?.thumburl || info?.url;
      if (
        info &&
        candidate &&
        /image\/(jpeg|jpg|png|webp)/i.test(info.mime || '') &&
        isValidPhotoUrl(candidate) &&
        (!page.title || titleMatchesQuery(page.title, query))
      ) {
        return candidate;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function cleanImageQuery(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(\.\d+)?\s*km from\b/gi, ' ')
    .replace(/[&/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function resolveLiveImage(query: string): Promise<string | null> {
  const cleaned = cleanImageQuery(query);
  if (!cleaned) return null;

  if (imageCache.has(cleaned)) {
    return imageCache.get(cleaned)!;
  }
  if (pendingRequests.has(cleaned)) {
    return pendingRequests.get(cleaned)!;
  }

  const promise = withImageConcurrency(async () => {
    try {
      const proxyRes = await fetch(`/api/proxy/photo?q=${encodeURIComponent(cleaned)}`);
      if (proxyRes.ok) {
        const proxyData = await proxyRes.json();
        if (proxyData?.url && isValidPhotoUrl(proxyData.url)) {
          imageCache.set(cleaned, proxyData.url);
          return proxyData.url as string;
        }
      }
    } catch {
      // fall back to direct lookup
    }

    const wiki = await fetchWikipediaImage(cleaned);
    if (wiki) {
      imageCache.set(cleaned, wiki);
      return wiki;
    }
    const commons = await fetchWikimediaCommonsImage(cleaned);
    if (commons) {
      imageCache.set(cleaned, commons);
      return commons;
    }

    // Fallback to shorter landmark/city query if full query had no exact match
    const words = cleaned.split(/\s+/);
    if (words.length > 2) {
      const shortQuery = `${words[0]} ${words[words.length - 1]}`;
      const shortWiki = await fetchWikipediaImage(shortQuery);
      if (shortWiki) {
        imageCache.set(cleaned, shortWiki);
        return shortWiki;
      }
      const shortCommons = await fetchWikimediaCommonsImage(shortQuery);
      if (shortCommons) {
        imageCache.set(cleaned, shortCommons);
        return shortCommons;
      }
    }
    return null;
  }).finally(() => {
    pendingRequests.delete(cleaned);
  });

  pendingRequests.set(cleaned, promise);
  return promise;
}

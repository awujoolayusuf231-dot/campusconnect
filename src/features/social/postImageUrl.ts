import { fetchPostImageUrls } from "./api";

// Signed URLs are valid for an hour; refresh a little earlier so a cached URL
// never expires while an <img> is still using it.
const URL_LIFETIME_MS = 50 * 60 * 1000;
const MAX_CACHED_URLS = 500;

type Waiter = { resolve: (url: string) => void; reject: (error: unknown) => void };

const cache = new Map<string, { url: string; expiresAt: number }>();
const queue = new Map<string, Waiter[]>();
let flushHandle: number | null = null;

export function cachedPostImageUrl(path: string): string | null {
  const hit = cache.get(path);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(path);
    return null;
  }
  return hit.url;
}

function remember(path: string, url: string) {
  cache.set(path, { url, expiresAt: Date.now() + URL_LIFETIME_MS });
  if (cache.size > MAX_CACHED_URLS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

function settle(path: string, url: string | null, error: unknown) {
  const waiters = queue.get(path) ?? [];
  queue.delete(path);
  if (url) remember(path, url);
  for (const waiter of waiters) {
    if (url) waiter.resolve(url);
    else waiter.reject(error ?? new Error("This image is no longer available."));
  }
}

async function flush() {
  flushHandle = null;
  const paths = [...queue.keys()];
  if (paths.length === 0) return;
  let urls: Record<string, string> = {};
  let failure: unknown = null;
  try {
    urls = await fetchPostImageUrls(paths);
  } catch (error) {
    failure = error;
  }
  for (const path of paths) settle(path, urls[path] ?? null, failure);
}

/**
 * Resolves a signed URL for a private post image, batching every path requested
 * in the same tick into one Storage call and caching the result for reuse.
 */
export function getPostImageUrl(path: string): Promise<string> {
  const cached = cachedPostImageUrl(path);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    const waiters = queue.get(path) ?? [];
    waiters.push({ resolve, reject });
    queue.set(path, waiters);
    if (flushHandle === null) {
      flushHandle = window.setTimeout(() => { void flush(); }, 0);
    }
  });
}

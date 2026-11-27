import { detectCoverImage, MAX_COVER_SIZE } from '@/lib/coverImageValidation';
import { isAllowedCoverHost, openLibraryCoverSource } from '@/lib/coverUrl';

function isAllowedImportUrl(value: string): boolean {
  if (isAllowedCoverHost(value)) return true;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    if (url.hostname.endsWith('.archive.org')) return true;
    const configuredBase = process.env.COVER_S3_PUBLIC_BASE_URL?.trim();
    if (!configuredBase) return false;
    const base = new URL(configuredBase);
    return (
      base.protocol === 'https:' &&
      url.origin === base.origin &&
      url.pathname.startsWith(`${base.pathname.replace(/\/+$/, '')}/`)
    );
  } catch {
    return false;
  }
}

export async function fetchRemoteCoverImage(
  url: string,
  timeoutMs = 8000
): Promise<{ bytes: Buffer; contentType: string } | null> {
  if (!isAllowedImportUrl(url)) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        Accept: 'image/jpeg,image/png,image/webp',
        'User-Agent': 'PageTurnerBookstore/1.0',
      },
    });
    if (!response.ok || !isAllowedImportUrl(response.url)) return null;

    const declaredLength = Number(response.headers.get('content-length') || 0);
    if (declaredLength > MAX_COVER_SIZE) return null;

    if (!response.body) return null;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_COVER_SIZE) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    if (size === 0) return null;
    const bytes = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), size);

    const detected = detectCoverImage(bytes);
    if (!detected) return null;
    return { bytes, contentType: detected.contentType };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchOpenLibraryCoverImage(
  title: string
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const searchUrl = new URL('https://openlibrary.org/search.json');
  searchUrl.searchParams.set('title', title.trim());
  searchUrl.searchParams.set('fields', 'cover_i');
  searchUrl.searchParams.set('limit', '5');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  let payload: { docs?: Array<{ cover_i?: number }> } = {};
  let lastError: unknown;
  try {
    const response = await fetch(searchUrl, {
      signal: controller.signal,
      redirect: 'error',
      headers: { Accept: 'application/json' },
    });
    if (response.ok) {
      payload = (await response.json()) as { docs?: Array<{ cover_i?: number }> };
    }
  } catch (error) {
    lastError = error;
  } finally {
    clearTimeout(timeout);
  }

  for (const result of (payload.docs || []).slice(0, 3)) {
    if (!Number.isSafeInteger(result.cover_i) || !result.cover_i) continue;
    try {
      const cover = await fetchRemoteCoverImage(
        `https://covers.openlibrary.org/b/id/${result.cover_i}-M.jpg?default=false`
      );
      if (cover) return cover;
    } catch (error) {
      lastError = error;
    }
  }

  try {
    const directCover = await fetchRemoteCoverImage(openLibraryCoverSource(title));
    if (directCover) return directCover;
  } catch (error) {
    lastError = error;
  }

  if (lastError) throw lastError;
  return null;
}

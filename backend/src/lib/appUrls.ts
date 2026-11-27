const DEFAULT_FRONTEND_URL = 'http://localhost:3000';
const DEFAULT_BACKEND_URL = 'http://localhost:3001';

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/** Public origin of the separate frontend application. */
export function getFrontendUrl(): string {
  return trimTrailingSlash(process.env.FRONTEND_URL || DEFAULT_FRONTEND_URL);
}

/** Public origin of this backend application. */
export function getBackendUrl(): string {
  return trimTrailingSlash(process.env.BACKEND_URL || DEFAULT_BACKEND_URL);
}

/** Build an absolute frontend URL from an internal path. */
export function frontendUrl(path: string): string {
  return `${getFrontendUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Origins permitted to make credentialed cross-origin API requests. */
export function getAllowedOrigins(): string[] {
  const configured =
    process.env.CORS_ALLOWED_ORIGINS?.trim() ||
    process.env.FRONTEND_URL ||
    DEFAULT_FRONTEND_URL;
  const origins = configured.split(',').map((value) => value.trim()).filter(Boolean);

  return Array.from(
    new Set(
      origins.map((origin) => {
        let url: URL;
        try {
          url = new URL(origin);
        } catch {
          throw new Error('CORS_ALLOWED_ORIGINS must contain valid HTTP(S) origins.');
        }

        if (
          !['http:', 'https:'].includes(url.protocol) ||
          url.username ||
          url.password ||
          url.origin === 'null'
        ) {
          throw new Error('CORS_ALLOWED_ORIGINS must contain valid HTTP(S) origins.');
        }

        return url.origin;
      })
    )
  );
}

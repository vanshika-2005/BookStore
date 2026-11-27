import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { getAllowedOrigins } from '@/lib/appUrls';

describe('backend CORS middleware', () => {
  beforeEach(() => {
    vi.stubEnv('FRONTEND_URL', 'http://localhost:3000');
    vi.stubEnv('CORS_ALLOWED_ORIGINS', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses the frontend URL by default and allows credentialed requests', () => {
    const response = middleware(
      new NextRequest('http://localhost:3001/api/books', {
        headers: { origin: 'http://localhost:3000' },
      })
    );

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000');
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBe('true');
    expect(response.headers.get('Vary')).toContain('Origin');
  });

  it('normalizes and allows configured production origins', () => {
    vi.stubEnv(
      'CORS_ALLOWED_ORIGINS',
      ' https://books.example.com/, https://shop.example.com '
    );

    expect(getAllowedOrigins()).toEqual([
      'https://books.example.com',
      'https://shop.example.com',
    ]);

    const response = middleware(
      new NextRequest('https://api.example.com/api/books', {
        headers: { origin: 'https://books.example.com' },
      })
    );
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://books.example.com'
    );
  });

  it('does not grant CORS access to unlisted origins', () => {
    const response = middleware(
      new NextRequest('http://localhost:3001/api/books', {
        headers: { origin: 'https://untrusted.example' },
      })
    );

    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBeNull();
    expect(response.headers.get('Vary')).toContain('Origin');
  });

  it('answers allowed preflight requests with the configured CORS headers', () => {
    const response = middleware(
      new NextRequest('http://localhost:3001/api/books', {
        method: 'OPTIONS',
        headers: {
          origin: 'http://localhost:3000',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization,content-type',
        },
      })
    );

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000');
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    expect(response.headers.get('Vary')).toContain('Origin');
  });
});

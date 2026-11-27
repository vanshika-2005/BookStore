import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

describe('frontend route middleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends unauthenticated admin navigation to login with a return path', async () => {
    const response = await middleware(
      new NextRequest('https://books.example.test/admin?tab=orders')
    );
    const location = new URL(response.headers.get('location') || '');

    expect(response.status).toBe(307);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe('/admin?tab=orders');
  });

  it('blocks customer navigation to the admin page', async () => {
    const response = await middleware(
      new NextRequest('https://books.example.test/admin', {
        headers: { cookie: 'bookstore_session=user-1; bookstore_role=customer' },
      })
    );
    const location = new URL(response.headers.get('location') || '');

    expect(response.status).toBe(307);
    expect(location.pathname).toBe('/books');
    expect(location.searchParams.get('forbidden')).toBe('admin');
  });

  it('allows admin page navigation without forwarding frontend cookies to the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const response = await middleware(
      new NextRequest('https://books.example.test/admin', {
        headers: { cookie: 'bookstore_session=user-1; bookstore_role=admin' },
      })
    );

    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

import { NextRequest, NextResponse } from 'next/server';

/**
 * Admin routes are checked against the backend's database-backed admin session.
 * The non-sensitive hint cookie is used only for the other protected-page redirects.
 */
export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const sessionHint = request.cookies.get('bookstore_session')?.value;
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  if (isAdminRoute) {
    const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(
      /\/+$/,
      ''
    );
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/session`, {
        headers: { cookie: request.headers.get('cookie') || '' },
        cache: 'no-store',
      });

      if (response.status === 401) {
        const loginUrl = new URL('/login', request.url);
        loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
        return NextResponse.redirect(loginUrl);
      }
      if (response.status === 403) {
        return NextResponse.redirect(new URL('/home?forbidden=admin', request.url));
      }
      if (!response.ok) {
        return new NextResponse('Unable to verify administrator access.', { status: 503 });
      }
    } catch {
      return new NextResponse('Unable to verify administrator access.', { status: 503 });
    }

    return NextResponse.next();
  }

  if (!sessionHint) {
    const loginUrl = new URL('/login', request.url);
    const nextPath =
      pathname === '/checkout' || pathname.startsWith('/checkout/')
        ? '/cart'
        : `${pathname}${request.nextUrl.search}`;
    loginUrl.searchParams.set('next', nextPath);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/checkout/:path*', '/orders/:path*', '/account/:path*', '/admin/:path*'],
};

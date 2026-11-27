import { NextRequest, NextResponse } from 'next/server';

/**
 * These cookies are navigation hints only. Backend API routes perform the
 * authoritative session and database-role checks; their HTTP-only auth cookie
 * is scoped to the backend origin and is unavailable to this frontend middleware.
 */
export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const sessionHint = request.cookies.get('bookstore_session')?.value;
  const roleHint = request.cookies.get('bookstore_role')?.value;
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  if (isAdminRoute) {
    if (!sessionHint) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);
      return NextResponse.redirect(loginUrl);
    }

    return roleHint === 'admin'
      ? NextResponse.next()
      : NextResponse.redirect(new URL('/books?forbidden=admin', request.url));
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

import { NextRequest, NextResponse } from 'next/server';
import { getAllowedOrigins } from '@/lib/appUrls';

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, X-Requested-With',
    'Access-Control-Max-Age': '86400',
  };
}

function addVaryOrigin(headers: Headers): void {
  const current = headers.get('Vary');
  if (current === '*') return;

  const values = current
    ? current.split(',').map((value) => value.trim()).filter(Boolean)
    : [];
  if (!values.some((value) => value.toLowerCase() === 'origin')) {
    values.push('Origin');
  }
  headers.set('Vary', values.join(', '));
}

export function middleware(request: NextRequest) {
  const origin = request.headers.get('origin') || '';
  const allowed = origin ? getAllowedOrigins().includes(origin) : false;

  if (request.method === 'OPTIONS') {
    const response = new NextResponse(null, {
      status: 204,
      headers: allowed ? corsHeaders(origin) : undefined,
    });
    addVaryOrigin(response.headers);
    return response;
  }

  const response = NextResponse.next();
  if (allowed) {
    for (const [name, value] of Object.entries(corsHeaders(origin))) {
      response.headers.set(name, value);
    }
  }
  addVaryOrigin(response.headers);
  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};

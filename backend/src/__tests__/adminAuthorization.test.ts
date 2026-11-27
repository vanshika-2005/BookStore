import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { connectMock, findByIdMock } = vi.hoisted(() => ({
  connectMock: vi.fn(),
  findByIdMock: vi.fn(),
}));

vi.mock('@/lib/mongodb', () => ({ default: connectMock }));
vi.mock('@/models/User', () => ({ default: { findById: findByIdMock } }));
vi.mock('@/lib/logger', () => ({ default: { error: vi.fn() } }));

import { authorizeAdminRequest } from '@/lib/adminAuthorization';
import { getUserFromRequest, signToken } from '@/lib/auth';

const payload = {
  userId: '64f1a2b3c4d5e6f7a8b9c0d1',
  email: 'user@example.test',
  name: 'Test User',
  role: 'customer' as const,
};

function requestWithToken(token: string): NextRequest {
  return new NextRequest('http://localhost:3001/api/admin/books', {
    headers: { authorization: `Bearer ${token}` },
  });
}

describe('admin API authorization', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters';
    connectMock.mockReset();
    findByIdMock.mockReset();
    connectMock.mockResolvedValue(undefined);
  });

  it('rejects role-hint-only access and altered JWT role claims', async () => {
    const hintOnlyRequest = new NextRequest('http://localhost:3001/api/admin/books', {
      headers: { cookie: 'bookstore_session=customer; bookstore_role=admin' },
    });
    expect((await authorizeAdminRequest(hintOnlyRequest)).authorized).toBe(false);

    const token = signToken(payload);
    const [header, encodedPayload, signature] = token.split('.');
    const decodedPayload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString());
    decodedPayload.role = 'admin';
    const alteredToken = `${header}.${Buffer.from(JSON.stringify(decodedPayload)).toString('base64url')}.${signature}`;

    expect(getUserFromRequest(requestWithToken(alteredToken))).toBeNull();
    const result = await authorizeAdminRequest(requestWithToken(alteredToken));
    expect(result.authorized).toBe(false);
    if (!result.authorized) expect(result.response.status).toBe(401);
  });

  it('rejects a valid customer token using the database role', async () => {
    findByIdMock.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => payload.userId },
        email: payload.email,
        name: payload.name,
        role: 'customer',
      }),
    });

    const result = await authorizeAdminRequest(requestWithToken(signToken(payload)));
    expect(result.authorized).toBe(false);
    if (!result.authorized) expect(result.response.status).toBe(403);
  });

  it('rejects a demo admin token without a database user ID', async () => {
    const token = signToken({
      ...payload,
      userId: 'demo-admin-id-001',
      role: 'admin',
    });
    const result = await authorizeAdminRequest(requestWithToken(token));

    expect(result.authorized).toBe(false);
    if (!result.authorized) expect(result.response.status).toBe(401);
    expect(connectMock).not.toHaveBeenCalled();
  });

  it('authorizes only the current database admin role and fails closed on database errors', async () => {
    findByIdMock.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => payload.userId },
        email: payload.email,
        name: payload.name,
        role: 'admin',
      }),
    });
    const adminToken = signToken({ ...payload, role: 'admin' });
    expect((await authorizeAdminRequest(requestWithToken(adminToken))).authorized).toBe(true);

    connectMock.mockRejectedValueOnce(new Error('database unavailable'));
    const unavailable = await authorizeAdminRequest(requestWithToken(adminToken));
    expect(unavailable.authorized).toBe(false);
    if (!unavailable.authorized) expect(unavailable.response.status).toBe(503);
  });
});

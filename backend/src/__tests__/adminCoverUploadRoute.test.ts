import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  storeCoverImage: vi.fn(),
}));

vi.mock('@/lib/adminAuthorization', () => ({
  authorizeAdminRequest: mocks.authorize,
}));
vi.mock('@/lib/coverStorage', () => ({
  storeCoverImage: mocks.storeCoverImage,
}));
vi.mock('@/lib/logger', () => ({ default: { error: vi.fn() } }));

import { POST } from '@/app/api/admin/books/upload/route';

const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function uploadRequest(bytes: Uint8Array, contentType = 'image/png'): NextRequest {
  const body = new FormData();
  const fileBytes = new Uint8Array(bytes.length);
  fileBytes.set(bytes);
  body.append('file', new Blob([fileBytes.buffer], { type: contentType }), 'cover.png');
  return new NextRequest('http://localhost:3001/api/admin/books/upload', {
    method: 'POST',
    body,
  });
}

describe('admin cover upload route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue({
      authorized: true,
      user: {
        userId: '64f1a2b3c4d5e6f7a8b9c0d1',
        email: 'admin@example.test',
        name: 'Admin',
        role: 'admin',
      },
    });
    mocks.storeCoverImage.mockResolvedValue('/api/covers/64f1a2b3c4d5e6f7a8b9c0d1');
  });

  it('validates image bytes and returns the MongoDB cover URL', async () => {
    const response = await POST(uploadRequest(PNG_SIGNATURE));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.url).toBe('/api/covers/64f1a2b3c4d5e6f7a8b9c0d1');
    expect(mocks.storeCoverImage).toHaveBeenCalledWith(
      expect.stringMatching(/^[0-9a-f-]+\.png$/i),
      Buffer.from(PNG_SIGNATURE),
      'image/png'
    );

    const invalidSignature = await POST(uploadRequest(new Uint8Array([1, 2, 3])));
    expect(invalidSignature.status).toBe(415);
    expect(mocks.storeCoverImage).toHaveBeenCalledOnce();

    const mismatchedType = await POST(uploadRequest(PNG_SIGNATURE, 'image/jpeg'));
    expect(mismatchedType.status).toBe(415);
    expect(mocks.storeCoverImage).toHaveBeenCalledOnce();
  });

  it('refuses unauthenticated uploads and reports storage failures', async () => {
    mocks.authorize.mockResolvedValueOnce({
      authorized: false,
      response: NextResponse.json({ success: false }, { status: 403 }),
    });
    const refused = await POST(uploadRequest(PNG_SIGNATURE));
    expect(refused.status).toBe(403);
    expect(mocks.storeCoverImage).not.toHaveBeenCalled();

    mocks.storeCoverImage.mockRejectedValueOnce(new Error('MongoDB is unavailable'));
    const failed = await POST(uploadRequest(PNG_SIGNATURE));
    expect(failed.status).toBe(500);
    expect((await failed.json()).message).toMatch(/Unable to save/);
  });
});

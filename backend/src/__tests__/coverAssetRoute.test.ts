import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  findById: vi.fn(),
}));

vi.mock('@/lib/mongodb', () => ({ default: mocks.connect }));
vi.mock('@/models/CoverAsset', () => ({
  default: { findById: mocks.findById },
}));
vi.mock('@/lib/logger', () => ({ default: { error: vi.fn() } }));

import { GET } from '@/app/api/covers/[id]/route';

describe('MongoDB cover image route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connect.mockResolvedValue(undefined);
  });

  it('streams stored image bytes with a safe content type and immutable caching', async () => {
    const select = vi.fn().mockResolvedValue({
      contentType: 'image/png',
      data: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    });
    mocks.findById.mockReturnValue({ select });

    const response = await GET(new Request('http://localhost'), {
      params: { id: '64f1a2b3c4d5e6f7a8b9c0d1' },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toContain('max-age=86400');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);
  });

  it('returns 404 for invalid or missing MongoDB assets', async () => {
    const invalid = await GET(new Request('http://localhost'), {
      params: { id: 'not-an-object-id' },
    });
    expect(invalid.status).toBe(404);
    expect(mocks.connect).not.toHaveBeenCalled();

    const select = vi.fn().mockResolvedValue(null);
    mocks.findById.mockReturnValue({ select });
    const missing = await GET(new Request('http://localhost'), {
      params: { id: '64f1a2b3c4d5e6f7a8b9c0d1' },
    });
    expect(missing.status).toBe(404);
  });
});

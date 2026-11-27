import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  findOneAndUpdate: vi.fn(),
  find: vi.fn(),
}));

vi.mock('@/lib/mongodb', () => ({ default: mocks.connect }));
vi.mock('@/models/CoverAsset', () => ({
  default: {
    findOneAndUpdate: mocks.findOneAndUpdate,
    find: mocks.find,
  },
}));

import { getStoredCoverUrls, storeCoverImage } from '@/lib/coverStorage';

describe('MongoDB cover storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.connect.mockResolvedValue(undefined);
  });

  it('stores image bytes in MongoDB and returns the local cover endpoint', async () => {
    const bytes = Buffer.from('image bytes');
    const select = vi.fn().mockResolvedValue({
      _id: { toString: () => '64f1a2b3c4d5e6f7a8b9c0d1' },
    });
    mocks.findOneAndUpdate.mockReturnValue({ select });

    await expect(storeCoverImage('book-123', bytes, 'image/png')).resolves.toBe(
      '/api/covers/64f1a2b3c4d5e6f7a8b9c0d1'
    );
    expect(mocks.connect).toHaveBeenCalledOnce();
    expect(mocks.findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'book-123' },
      { $set: { contentType: 'image/png', data: bytes, size: bytes.length } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  });

  it('returns existing asset URLs for a batch of stable keys', async () => {
    const lean = vi.fn().mockResolvedValue([
      { key: 'book-123', _id: { toString: () => '64f1a2b3c4d5e6f7a8b9c0d1' } },
    ]);
    const select = vi.fn().mockReturnValue({ lean });
    mocks.find.mockReturnValue({ select });

    await expect(getStoredCoverUrls(['book-123'])).resolves.toEqual(
      new Map([['book-123', '/api/covers/64f1a2b3c4d5e6f7a8b9c0d1']])
    );
    expect(mocks.find).toHaveBeenCalledWith({ key: { $in: ['book-123'] } });
  });
});

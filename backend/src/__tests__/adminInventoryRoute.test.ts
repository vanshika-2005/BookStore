import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => {
  const query = {
    sort: vi.fn(),
    skip: vi.fn(),
    limit: vi.fn(),
  };
  query.sort.mockReturnValue(query);
  query.skip.mockReturnValue(query);
  return {
    authorize: vi.fn(),
    connect: vi.fn(),
    count: vi.fn(),
    find: vi.fn(),
    aggregate: vi.fn(),
    query,
  };
});

vi.mock('@/lib/adminAuthorization', () => ({
  authorizeAdminRequest: mocks.authorize,
}));
vi.mock('@/lib/mongodb', () => ({ default: mocks.connect }));
vi.mock('@/models/Book', () => ({
  default: {
    countDocuments: mocks.count,
    find: mocks.find,
    aggregate: mocks.aggregate,
  },
}));
vi.mock('@/services/bookService', () => ({
  serializeBook: (book: unknown) => book,
}));
vi.mock('@/lib/logger', () => ({ default: { error: vi.fn() } }));

import { GET } from '@/app/api/admin/books/route';

describe('admin inventory listing API', () => {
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
    mocks.connect.mockResolvedValue(undefined);
    mocks.count.mockResolvedValue(1278);
    mocks.query.sort.mockReturnValue(mocks.query);
    mocks.query.skip.mockReturnValue(mocks.query);
    mocks.query.limit.mockResolvedValue([{ _id: 'book-1', title: 'Book' }]);
    mocks.find.mockReturnValue(mocks.query);
    mocks.aggregate.mockResolvedValue([{ totalBooks: 1278, totalStockUnits: 4500 }]);
  });

  it('caps page size and returns pagination, inventory summary, and server-side filters', async () => {
    const request = new NextRequest(
      'http://localhost:3001/api/admin/books?page=1&pageSize=1000&stockStatus=low-stock&sortBy=stock&sortOrder=asc'
    );
    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.pagination).toMatchObject({
      page: 1,
      pageSize: 100,
      limit: 100,
      total: 1278,
      totalPages: 13,
    });
    expect(body.summary).toEqual({ totalBooks: 1278, totalStockUnits: 4500 });
    expect(mocks.find).toHaveBeenCalledWith({ stock: { $gt: 0, $lte: 5 } });
    expect(mocks.query.sort).toHaveBeenCalledWith({ stock: 1, _id: 1 });
    expect(mocks.query.skip).toHaveBeenCalledWith(0);
    expect(mocks.query.limit).toHaveBeenCalledWith(100);
    expect(body.data).toHaveLength(1);
  });

  it('rejects invalid pagination and does not query the database', async () => {
    const request = new NextRequest(
      'http://localhost:3001/api/admin/books?page=0&pageSize=25'
    );
    const response = await GET(request);
    expect(response.status).toBe(400);
    expect(mocks.count).not.toHaveBeenCalled();
  });
});

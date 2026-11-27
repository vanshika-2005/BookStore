import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  connect: vi.fn(),
  create: vi.fn(),
  findById: vi.fn(),
  findOne: vi.fn(),
  save: vi.fn(),
  deleteOne: vi.fn(),
}));

vi.mock('@/lib/adminAuthorization', () => ({
  authorizeAdminRequest: mocks.authorize,
}));
vi.mock('@/lib/mongodb', () => ({ default: mocks.connect }));
vi.mock('@/models/Book', () => ({
  default: {
    create: mocks.create,
    findById: mocks.findById,
    findOne: mocks.findOne,
  },
}));
vi.mock('@/services/bookService', () => ({
  serializeBook: (book: unknown) => book,
}));
vi.mock('@/lib/logger', () => ({ default: { error: vi.fn() } }));

import { POST as createBook } from '@/app/api/admin/books/route';
import {
  DELETE as deleteBook,
  PATCH as updateBook,
} from '@/app/api/admin/books/[id]/route';

const BOOK_ID = '64f1a2b3c4d5e6f7a8b9c0d1';

function jsonRequest(method: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost:3001/api/admin/books/${BOOK_ID}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe('admin book create, update, and delete routes', () => {
  const book = {
    _id: BOOK_ID,
    title: 'The Book',
    author: 'A. Writer',
    stock: 0,
    authors: [],
    subjects: [],
    save: mocks.save,
    deleteOne: mocks.deleteOne,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue({
      authorized: true,
      user: {
        userId: BOOK_ID,
        email: 'admin@example.test',
        name: 'Admin',
        role: 'admin',
      },
    });
    mocks.connect.mockResolvedValue(undefined);
    mocks.create.mockImplementation(async (input) => ({ ...input, _id: BOOK_ID }));
    mocks.findById.mockResolvedValue(book);
    mocks.findOne.mockResolvedValue(book);
    mocks.save.mockResolvedValue(undefined);
    mocks.deleteOne.mockResolvedValue(undefined);
  });

  it('creates a validated book and rejects unsupported fields', async () => {
    const response = await createBook(
      jsonRequest('POST', { title: 'The Book', author: 'A. Writer', stock: 3 })
    );
    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'The Book',
        author: 'A. Writer',
        source: 'admin',
        stock: 3,
      })
    );

    const invalid = await createBook(
      jsonRequest('POST', { title: 'The Book', author: 'A. Writer', role: 'admin' })
    );
    expect(invalid.status).toBe(400);
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });

  it('updates and deletes a book through their route handlers', async () => {
    const updated = await updateBook(
      jsonRequest('PATCH', { title: 'Updated title', stock: 4 }),
      { params: { id: BOOK_ID } }
    );
    expect(updated.status).toBe(200);
    expect(book.title).toBe('Updated title');
    expect(book.stock).toBe(4);
    expect(mocks.save).toHaveBeenCalledOnce();

    const deleted = await deleteBook(jsonRequest('DELETE'), {
      params: { id: BOOK_ID },
    });
    expect(deleted.status).toBe(200);
    expect(mocks.deleteOne).toHaveBeenCalledOnce();
  });

  it('refuses create, update, and delete before database access when authorization fails', async () => {
    mocks.authorize.mockResolvedValue({
      authorized: false,
      response: NextResponse.json({ success: false }, { status: 403 }),
    });

    const created = await createBook(jsonRequest('POST', { title: 'The Book', author: 'A. Writer' }));
    const updated = await updateBook(
      jsonRequest('PATCH', { title: 'Updated title' }),
      { params: { id: BOOK_ID } }
    );
    const deleted = await deleteBook(jsonRequest('DELETE'), {
      params: { id: BOOK_ID },
    });

    expect([created.status, updated.status, deleted.status]).toEqual([403, 403, 403]);
    expect(mocks.connect).not.toHaveBeenCalled();
  });
});

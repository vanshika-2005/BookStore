import { beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  connect: vi.fn(),
  findBooks: vi.fn(),
  decrementStock: vi.fn(),
  restoreStock: vi.fn(),
  findOrder: vi.fn(),
  createOrder: vi.fn(),
  loggerError: vi.fn(),
  loggerInfo: vi.fn(),
  loggerWarn: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  getCurrentUserFromRequest: mocks.currentUser,
  getUserFromRequest: vi.fn(),
}));
vi.mock('@/lib/adminAuthorization', () => ({
  authorizeAdminRequest: vi.fn(),
}));
vi.mock('@/lib/mongodb', () => ({ default: mocks.connect }));
vi.mock('@/models/Book', () => ({
  default: {
    find: mocks.findBooks,
    findOneAndUpdate: mocks.decrementStock,
    updateOne: mocks.restoreStock,
  },
}));
vi.mock('@/models/Order', () => ({
  default: {
    findOne: mocks.findOrder,
    create: mocks.createOrder,
  },
}));
vi.mock('@/lib/mail', () => ({
  queueEmail: vi.fn(),
  sendOrderConfirmationEmail: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({
  default: {
    error: mocks.loggerError,
    info: mocks.loggerInfo,
    warn: mocks.loggerWarn,
  },
}));

import { POST } from '@/app/api/orders/route';

const BOOK_ID = '64f1a2b3c4d5e6f7a8b9c0d1';
const USER_ID = '64f1a2b3c4d5e6f7a8b9c0d2';

function orderRequest(quantity: number): NextRequest {
  return new NextRequest('http://localhost:3001/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      requestId: '123e4567-e89b-42d3-a456-426614174000',
      items: [{ bookId: BOOK_ID, qty: quantity }],
      shippingAddress: {
        fullName: 'Test Customer',
        email: 'customer@example.test',
        phone: '1234567890',
        addressLine: '1 Test Road',
        city: 'Test City',
        state: 'Test State',
        postalCode: '12345',
        country: 'India',
      },
    }),
  });
}

describe('order creation inventory rollback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentUser.mockResolvedValue({
      userId: USER_ID,
      email: 'customer@example.test',
      name: 'Test Customer',
      role: 'customer',
    });
    mocks.connect.mockResolvedValue(undefined);
    mocks.findOrder.mockResolvedValue(null);
    mocks.findBooks.mockResolvedValue([
      {
        _id: new mongoose.Types.ObjectId(BOOK_ID),
        sourceId: 'source-book',
        isbn: '9781234567890',
        title: 'Test Book',
        author: 'A. Writer',
        price: 10,
        stock: 3,
      },
    ]);
    mocks.decrementStock.mockResolvedValue({ _id: BOOK_ID });
    mocks.restoreStock.mockResolvedValue({ matchedCount: 1 });
  });

  it('restores deducted stock when the order insert fails', async () => {
    const duplicateError = Object.assign(
      new Error('E11000 duplicate key error index: orderNumber_1 dup key: null'),
      { code: 11000 }
    );
    mocks.createOrder.mockRejectedValue(duplicateError);

    const response = await POST(orderRequest(2));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.message).toMatch(/inventory could not be verified/);
    expect(mocks.decrementStock).toHaveBeenCalledOnce();
    expect(mocks.restoreStock).toHaveBeenCalledWith(
      { _id: expect.any(mongoose.Types.ObjectId) },
      { $inc: { stock: 2 } }
    );
  });
});

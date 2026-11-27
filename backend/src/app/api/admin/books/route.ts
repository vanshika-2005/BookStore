import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import connectToDatabase from '@/lib/mongodb';
import Book from '@/models/Book';
import { authorizeAdminRequest } from '@/lib/adminAuthorization';
import { parseAdminBookInput } from '@/lib/adminBookInput';
import { serializeBook } from '@/services/bookService';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

const PAGE_SIZE_DEFAULT = 25;
const PAGE_SIZE_MAX = 100;
const SORT_FIELDS = new Set([
  'title',
  'author',
  'isbn',
  'price',
  'stock',
  'genre',
  'rating',
  'createdAt',
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: NextRequest) {
  const authorization = await authorizeAdminRequest(request);
  if (!authorization.authorized) return authorization.response;

  const params = request.nextUrl.searchParams;
  const requestedPage = Number(params.get('page') || 1);
  const requestedPageSize = Number(params.get('pageSize') || PAGE_SIZE_DEFAULT);
  const search = (params.get('search') || '').trim();
  const stockStatus = params.get('stockStatus') || 'all';
  const requestedSort = params.get('sortBy') || 'createdAt';
  const sortBy = SORT_FIELDS.has(requestedSort) ? requestedSort : 'createdAt';
  const sortOrder = params.get('sortOrder') === 'asc' ? 1 : -1;

  if (
    !Number.isInteger(requestedPage) ||
    requestedPage < 1 ||
    !Number.isInteger(requestedPageSize) ||
    requestedPageSize < 1 ||
    search.length > 120 ||
    !['all', 'in-stock', 'low-stock', 'out-of-stock'].includes(stockStatus)
  ) {
    return NextResponse.json(
      { success: false, message: 'Invalid inventory filters or pagination.' },
      { status: 400 }
    );
  }

  const pageSize = Math.min(requestedPageSize, PAGE_SIZE_MAX);
  const filter: Record<string, unknown> = {};
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { title: expression },
      { author: expression },
      { isbn: expression },
      { 'authors.name': expression },
    ];
  }
  if (stockStatus === 'in-stock') filter.stock = { $gt: 0 };
  if (stockStatus === 'low-stock') filter.stock = { $gt: 0, $lte: 5 };
  if (stockStatus === 'out-of-stock') filter.stock = { $lte: 0 };

  try {
    await connectToDatabase();
    const total = await Book.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const [books, inventorySummary] = await Promise.all([
      Book.find(filter)
        .sort({ [sortBy]: sortOrder, _id: 1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize),
      Book.aggregate([
        {
          $group: {
            _id: null,
            totalBooks: { $sum: 1 },
            totalStockUnits: { $sum: { $ifNull: ['$stock', 0] } },
          },
        },
      ]),
    ]);

    return NextResponse.json({
      success: true,
      data: books.map(serializeBook),
      summary: {
        totalBooks: inventorySummary[0]?.totalBooks || 0,
        totalStockUnits: inventorySummary[0]?.totalStockUnits || 0,
      },
      pagination: {
        page,
        pageSize,
        limit: pageSize,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    logger.error(
      `Admin inventory list failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    return NextResponse.json(
      { success: false, message: 'Unable to load the book inventory.' },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authorization = await authorizeAdminRequest(request);
  if (!authorization.authorized) return authorization.response;

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: 'A valid JSON book object is required.' },
        { status: 400 }
      );
    }
    const parsed = parseAdminBookInput(body, false);
    if (!parsed.value) {
      return NextResponse.json(
        { success: false, message: parsed.error || 'Invalid book details.' },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const book = await Book.create({
      ...parsed.value,
      source: 'admin',
      sourceId: `admin-${randomUUID()}`,
      authors: [{ name: parsed.value.author! }],
      author: parsed.value.author,
      subjects: parsed.value.genre ? [parsed.value.genre] : [],
      pricingSource: 'admin',
    });
    return NextResponse.json(
      { success: true, data: serializeBook(book) },
      { status: 201 }
    );
  } catch (error) {
    logger.error(
      `Admin book creation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    return NextResponse.json(
      { success: false, message: 'Unable to create the book.' },
      { status: 500 }
    );
  }
}

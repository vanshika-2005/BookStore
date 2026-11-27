import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Book from '@/models/Book';
import { authorizeAdminRequest } from '@/lib/adminAuthorization';
import { parseAdminBookInput } from '@/lib/adminBookInput';
import { serializeBook } from '@/services/bookService';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

async function findBook(id: string) {
  if (/^[a-fA-F0-9]{24}$/.test(id)) {
    const byId = await Book.findById(id);
    if (byId) return byId;
  }
  return Book.findOne({ sourceId: id });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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
    const parsed = parseAdminBookInput(body, true);
    if (!parsed.value) {
      return NextResponse.json(
        { success: false, message: parsed.error || 'Invalid book details.' },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const book = await findBook(params.id);
    if (!book) {
      return NextResponse.json(
        { success: false, message: 'Book not found.' },
        { status: 404 }
      );
    }

    Object.assign(book, parsed.value);
    if (parsed.value.author) {
      book.authors = [{ name: parsed.value.author }];
    }
    if (parsed.value.genre) {
      book.subjects = [parsed.value.genre];
    }
    book.pricingSource = 'admin';
    await book.save();
    return NextResponse.json({ success: true, data: serializeBook(book) });
  } catch (error) {
    logger.error(
      `Admin book update failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    return NextResponse.json(
      { success: false, message: 'Unable to update the book.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authorization = await authorizeAdminRequest(request);
  if (!authorization.authorized) return authorization.response;

  try {
    await connectToDatabase();
    const book = await findBook(params.id);
    if (!book) {
      return NextResponse.json(
        { success: false, message: 'Book not found.' },
        { status: 404 }
      );
    }

    await book.deleteOne();
    return NextResponse.json({
      success: true,
      message: 'Book deleted.',
    });
  } catch (error) {
    logger.error(
      `Admin book deletion failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    return NextResponse.json(
      { success: false, message: 'Unable to delete the book.' },
      { status: 500 }
    );
  }
}

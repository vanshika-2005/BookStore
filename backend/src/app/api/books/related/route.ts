import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Book from '@/models/Book';
import { getBookById, serializeBook } from '@/services/bookService';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id') || '';
  const genre = request.nextUrl.searchParams.get('genre') || '';

  try {
    await connectToDatabase();
    const currentBook = id ? await getBookById(id) : null;
    const relatedGenre = genre || currentBook?.genre || '';
    const query = relatedGenre
      ? { genre: { $regex: relatedGenre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }
      : {};
    const books = await Book.find(query).sort({ downloadCount: -1 }).limit(8);
    return NextResponse.json({
      success: true,
      data: books
        .filter((book) => book._id.toString() !== id && book.sourceId !== id && book.isbn !== id)
        .slice(0, 4)
        .map(serializeBook),
    });
  } catch (error) {
    logger.warn(`Related books lookup failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return NextResponse.json({ success: false, message: 'Unable to load related books.' }, { status: 503 });
  }
}

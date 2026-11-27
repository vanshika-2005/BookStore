import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { listBooks } from '@/services/bookService';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);
  const search = (searchParams.get('search') || '').trim();
  const topic = (searchParams.get('topic') || '').trim();
  const language = (searchParams.get('languages') || '').trim();

  if (search.length > 120 || topic.length > 80 || language.length > 20) {
    return NextResponse.json({ message: 'Filters are too long.' }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const result = await listBooks({
      page,
      limit: 20,
      search,
      category: topic,
      language,
      sortBy: searchParams.get('sort') === 'ascending' ? 'title' : 'popular',
      sortOrder: searchParams.get('sort') === 'ascending' ? 'asc' : undefined,
    });

    const pageLink = (targetPage: number) => {
      const url = new URL(request.url);
      url.searchParams.set('page', String(targetPage));
      return url.toString();
    };

    return NextResponse.json(
      {
        count: result.pagination.total,
        next: result.pagination.hasNextPage ? pageLink(result.pagination.page + 1) : null,
        previous: result.pagination.hasPreviousPage ? pageLink(result.pagination.page - 1) : null,
        results: result.data.map((book) => ({
          id: book.sourceId,
          coverImage: book.coverImage,
          title: book.title,
          authors: book.authors,
          subjects: book.subjects,
          languages: book.languages,
          formats: book.formats,
          download_count: book.downloadCount,
          summaries: book.description ? [book.description] : [],
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error(`Database book catalog lookup failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return NextResponse.json(
      { message: 'Unable to load books from the store database.' },
      { status: 503 }
    );
  }
}

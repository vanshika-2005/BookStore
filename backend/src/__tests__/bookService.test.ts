import { describe, expect, it } from 'vitest';
import { serializeBook } from '@/services/bookService';
import type { IBookDocument } from '@/models/Book';

describe('book serialization', () => {
  it('only exposes MongoDB cover paths and removes remote image formats', () => {
    const book = {
      _id: { toString: () => '64f1a2b3c4d5e6f7a8b9c0d1' },
      source: 'gutendex',
      sourceId: '123',
      title: 'The Book',
      authors: [{ name: 'A. Writer' }],
      author: 'A. Writer',
      subjects: [],
      languages: ['en'],
      coverImage: 'https://www.gutenberg.org/cover.jpg',
      formats: {
        'image/jpeg': 'https://www.gutenberg.org/cover.jpg',
        'text/html': 'https://www.gutenberg.org/ebook.html',
      },
      downloadCount: 1,
      description: '',
      stock: 3,
      pricingSource: 'demo',
    } as unknown as IBookDocument;

    const serialized = serializeBook(book);
    expect(serialized.coverImage).toBe('');
    expect(serialized.formats).toEqual({
      'text/html': 'https://www.gutenberg.org/ebook.html',
    });
  });
});

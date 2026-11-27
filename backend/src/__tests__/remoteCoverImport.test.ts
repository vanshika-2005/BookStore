import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOpenLibraryCoverImage, fetchRemoteCoverImage } from '@/lib/remoteCoverImport';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('remote cover import', () => {
  it('accepts verified image bytes from the allowlisted cover source', async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const response = new Response(bytes, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    Object.defineProperty(response, 'url', {
      value: 'https://ia800703.us.archive.org/covers/cover.jpg',
    });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      fetchRemoteCoverImage('https://covers.openlibrary.org/b/title/example-M.jpg?default=false')
    ).resolves.toEqual({ bytes, contentType: 'image/jpeg' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects unapproved cover hosts without making a network request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchRemoteCoverImage('https://example.com/cover.jpg')).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects redirects outside the approved cover hosts', async () => {
    const response = new Response(Buffer.from([0xff, 0xd8, 0xff]), { status: 200 });
    Object.defineProperty(response, 'url', { value: 'https://example.com/cover.jpg' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

    await expect(
      fetchRemoteCoverImage('https://covers.openlibrary.org/b/title/example-M.jpg?default=false')
    ).resolves.toBeNull();
  });

  it('uses the Open Library search results when a title cover is missing', async () => {
    const search = new Response(JSON.stringify({ docs: [{ cover_i: 12345 }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const image = new Response(bytes, { status: 200 });
    Object.defineProperty(image, 'url', { value: 'https://ia800703.us.archive.org/cover.jpg' });
    const fetchMock = vi.fn().mockResolvedValueOnce(search).mockResolvedValueOnce(image);
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchOpenLibraryCoverImage('A classic book')).resolves.toEqual({
      bytes,
      contentType: 'image/jpeg',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tries the direct title cover when Open Library search has no cover IDs', async () => {
    const search = new Response(JSON.stringify({ docs: [] }), { status: 200 });
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    const image = new Response(bytes, { status: 200 });
    Object.defineProperty(image, 'url', { value: 'https://ia800703.us.archive.org/cover.jpg' });
    const fetchMock = vi.fn().mockResolvedValueOnce(search).mockResolvedValueOnce(image);
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchOpenLibraryCoverImage('A classic book')).resolves.toEqual({
      bytes,
      contentType: 'image/jpeg',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

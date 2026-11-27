import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import connectToDatabase from '../lib/mongodb';
import Book from '../models/Book';
import { detectCoverImage, MAX_COVER_SIZE } from '../lib/coverImageValidation';
import { getStoredCoverUrls, storeCoverImage } from '../lib/coverStorage';
import { isDatabaseCoverUrl, pickCoverSource } from '../lib/coverUrl';
import { fetchOpenLibraryCoverImage, fetchRemoteCoverImage } from '../lib/remoteCoverImport';

function loadEnvFile(fileName: string) {
  const filePath = path.resolve(process.cwd(), fileName);
  try {
    const text = readFileSync(filePath, 'utf8');
    text.split(/\r?\n/).forEach((line: string) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eq = trimmed.indexOf('=');
      if (eq === -1) return;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key]) process.env[key] = value;
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

async function readLegacyLocalCover(url: string): Promise<{ bytes: Buffer; contentType: string } | null> {
  const match = url.match(/^\/uploads\/covers\/([a-zA-Z0-9._-]+)$/);
  if (!match) return null;
  const filePath = path.join(process.cwd(), 'public', 'uploads', 'covers', match[1]);
  const bytes = await readFile(filePath);
  if (bytes.length > MAX_COVER_SIZE) return null;
  const image = detectCoverImage(bytes);
  return image ? { bytes, contentType: image.contentType } : null;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required. Add it to .env.local');

  await connectToDatabase();
  console.log(`Connected to ${uri.startsWith('mongodb+srv') ? 'MongoDB Atlas' : 'local MongoDB'}`);

  const books = await Book.find({ coverImage: { $not: /^\/api\/covers\/[a-f\d]{24}$/i } })
    .select('_id sourceId title coverImage sourceCoverUrl formats')
    .lean();
  const keys = books.map((book) => `book-${book.sourceId || book._id.toString()}`);
  const existingAssets = await getStoredCoverUrls(keys);
  let migrated = 0;
  let unavailable = 0;

  for (let offset = 0; offset < books.length; offset += 8) {
    const batch = books.slice(offset, offset + 8);
    await Promise.all(
      batch.map(async (book) => {
        const key = `book-${book.sourceId || book._id.toString()}`;
        let coverImage = existingAssets.get(key) || '';
        const sourceCoverUrl = book.sourceCoverUrl || pickCoverSource({
          coverImage: book.coverImage,
          formats: book.formats as Record<string, string>,
          sourceId: book.sourceId,
        });

        if (!coverImage && sourceCoverUrl.startsWith('/uploads/covers/')) {
          try {
            const image = await readLegacyLocalCover(sourceCoverUrl);
            if (image) {
              coverImage = await storeCoverImage(key, image.bytes, image.contentType);
            }
          } catch (error) {
            console.warn(
              `Cover migration failed for book ${book._id}: ${error instanceof Error ? error.message : 'Unknown error'}`
            );
          }
        }

        if (!coverImage) {
          try {
            const image = await fetchOpenLibraryCoverImage(book.title || '');
            if (image) {
              coverImage = await storeCoverImage(key, image.bytes, image.contentType);
            }
          } catch (error) {
            console.warn(
              `Cover fallback failed for book ${book._id}: ${error instanceof Error ? error.message : 'Unknown error'}`
            );
          }
        }

        if (!coverImage && sourceCoverUrl && !sourceCoverUrl.startsWith('/uploads/covers/')) {
          try {
            const image = await fetchRemoteCoverImage(sourceCoverUrl);
            if (image) {
              coverImage = await storeCoverImage(key, image.bytes, image.contentType);
            }
          } catch (error) {
            console.warn(
              `Cover migration failed for book ${book._id}: ${error instanceof Error ? error.message : 'Unknown error'}`
            );
          }
        }

        if (!coverImage) {
          unavailable += 1;
          return;
        }

        await Book.updateOne(
          { _id: book._id },
          {
            $set: {
              coverImage,
              ...(sourceCoverUrl && !isDatabaseCoverUrl(sourceCoverUrl) ? { sourceCoverUrl } : {}),
            },
          }
        );
        migrated += 1;
      })
    );
    console.log(`Processed ${Math.min(offset + batch.length, books.length)}/${books.length} books`);
  }

  console.log(`MongoDB covers attached to books: ${migrated}`);
  console.log(`Books with unavailable covers: ${unavailable}`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});

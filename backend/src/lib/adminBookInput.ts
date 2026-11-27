import { isDatabaseCoverUrl } from '@/lib/coverUrl';

export interface AdminBookInput {
  title?: string;
  author?: string;
  isbn?: string;
  description?: string;
  price?: number;
  originalPrice?: number;
  stock?: number;
  genre?: string;
  rating?: number;
  coverImage?: string;
  featured?: boolean;
}

export interface AdminBookInputResult {
  value?: AdminBookInput;
  error?: string;
}

const TEXT_LIMITS: Record<string, number> = {
  title: 500,
  author: 200,
  isbn: 32,
  description: 5000,
  genre: 80,
  coverImage: 2048,
};

const TEXT_FIELDS = Object.keys(TEXT_LIMITS);
const NUMBER_FIELDS = ['price', 'originalPrice', 'stock', 'rating'];

export function parseAdminBookInput(
  body: unknown,
  partial: boolean
): AdminBookInputResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'A book object is required.' };
  }

  const input = body as Record<string, unknown>;
  const value: AdminBookInput = {};
  const allowedFields = [
    ...TEXT_FIELDS,
    ...NUMBER_FIELDS,
    'featured',
  ];
  if (Object.keys(input).some((key) => !allowedFields.includes(key))) {
    return { error: 'The request contains unsupported book fields.' };
  }

  for (const field of TEXT_FIELDS) {
    if (!(field in input)) continue;
    const raw = input[field];
    if (typeof raw !== 'string') {
      return { error: `${field} must be a string.` };
    }
    const text = raw.trim();
    if (text.length > TEXT_LIMITS[field]) {
      return { error: `${field} is too long.` };
    }
    if ((field === 'title' || field === 'author') && !text) {
      return { error: `${field} is required.` };
    }
    if (field === 'coverImage' && text) {
      if (!isDatabaseCoverUrl(text)) {
        return { error: 'Upload the cover image so it can be stored in MongoDB.' };
      }
    }
    (value as Record<string, unknown>)[field] = text;
  }

  for (const field of NUMBER_FIELDS) {
    if (!(field in input)) continue;
    const number = input[field];
    if (typeof number !== 'number' || !Number.isFinite(number)) {
      return { error: `${field} must be a valid number.` };
    }
    if (number < 0 || (field === 'stock' && !Number.isInteger(number))) {
      return { error: `${field} must be a non-negative${field === 'stock' ? ' integer' : ''}.` };
    }
    if (field === 'rating' && number > 5) {
      return { error: 'rating must not exceed 5.' };
    }
    (value as Record<string, unknown>)[field] = number;
  }

  if ('featured' in input) {
    if (typeof input.featured !== 'boolean') {
      return { error: 'featured must be a boolean.' };
    }
    value.featured = input.featured;
  }

  if (!partial && (!value.title || !value.author)) {
    return { error: 'Title and author are required.' };
  }

  if (Object.keys(value).length === 0) {
    return { error: 'At least one book field is required.' };
  }

  return { value };
}

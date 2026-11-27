import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { authorizeAdminRequest } from '@/lib/adminAuthorization';
import { detectCoverImage, MAX_COVER_SIZE } from '@/lib/coverImageValidation';
import { storeCoverImage } from '@/lib/coverStorage';
import logger from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authorization = await authorizeAdminRequest(request);
  if (!authorization.authorized) return authorization.response;

  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_COVER_SIZE + 64 * 1024) {
    return NextResponse.json(
      { success: false, message: 'Cover image must be 5 MB or smaller.' },
      { status: 413 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, message: 'A multipart image upload is required.' },
      { status: 400 }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { success: false, message: 'Choose a cover image to upload.' },
      { status: 400 }
    );
  }
  if (file.size === 0 || file.size > MAX_COVER_SIZE) {
    return NextResponse.json(
      { success: false, message: 'Cover image must be between 1 byte and 5 MB.' },
      { status: 413 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const image = detectCoverImage(bytes);
  if (!image || file.type !== image.contentType) {
    return NextResponse.json(
      { success: false, message: 'Only valid JPEG, PNG, or WebP images are allowed.' },
      { status: 415 }
    );
  }

  const filename = `${randomUUID()}.${image.extension}`;
  let url: string;
  try {
    url = await storeCoverImage(filename, bytes, image.contentType);
  } catch (error) {
    logger.error(
      `Cover image storage failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    return NextResponse.json(
      { success: false, message: 'Unable to save the cover image.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    data: {
      url,
      contentType: image.contentType,
      size: file.size,
    },
  });
}

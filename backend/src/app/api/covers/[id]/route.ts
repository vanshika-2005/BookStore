import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import CoverAsset from '@/models/CoverAsset';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ success: false, message: 'Cover not found.' }, { status: 404 });
  }

  try {
    await connectToDatabase();
    const asset = await CoverAsset.findById(params.id).select('contentType data');
    if (!asset) {
      return NextResponse.json({ success: false, message: 'Cover not found.' }, { status: 404 });
    }

    const bytes = new Uint8Array(asset.data);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': asset.contentType,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    logger.error(`Cover image lookup failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return NextResponse.json(
      { success: false, message: 'Unable to load the cover image.' },
      { status: 503 }
    );
  }
}

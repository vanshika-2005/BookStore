import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { success: false, message: 'Remote cover proxying is disabled. Use a MongoDB-backed cover URL.' },
    { status: 410 }
  );
}

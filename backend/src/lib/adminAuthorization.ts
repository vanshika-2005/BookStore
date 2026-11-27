import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { getUserFromRequest, TokenPayload } from '@/lib/auth';
import logger from '@/lib/logger';
import User from '@/models/User';
import { getAllowedOrigins } from '@/lib/appUrls';

type AdminAuthorization =
  | { authorized: true; user: TokenPayload }
  | { authorized: false; response: NextResponse };

export async function authorizeAdminRequest(
  request: NextRequest
): Promise<AdminAuthorization> {
  const session = getUserFromRequest(request);
  if (!session) {
    return {
      authorized: false,
      response: NextResponse.json(
        { success: false, message: 'Authentication required.' },
        { status: 401 }
      ),
    };
  }

  if (!/^[a-fA-F0-9]{24}$/.test(session.userId)) {
    return {
      authorized: false,
      response: NextResponse.json(
        { success: false, message: 'Authentication required.' },
        { status: 401 }
      ),
    };
  }

  if (['POST', 'PATCH', 'DELETE'].includes(request.method)) {
    const origin = request.headers.get('origin');
    const cookieAuthenticated = Boolean(request.cookies.get('bookstore_token')?.value);
    if (
      (origin && !getAllowedOrigins().includes(origin)) ||
      (cookieAuthenticated && !origin)
    ) {
      return {
        authorized: false,
        response: NextResponse.json(
          { success: false, message: 'Request origin is not allowed.' },
          { status: 403 }
        ),
      };
    }
  }

  try {
    await connectToDatabase();
    const user = await User.findById(session.userId).select('_id email name role');
    if (!user) {
      return {
        authorized: false,
        response: NextResponse.json(
          { success: false, message: 'Authentication required.' },
          { status: 401 }
        ),
      };
    }

    if (user.role !== 'admin') {
      return {
        authorized: false,
        response: NextResponse.json(
          { success: false, message: 'Admin privileges required.' },
          { status: 403 }
        ),
      };
    }

    return {
      authorized: true,
      user: {
        userId: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  } catch (error) {
    logger.error(
      `Admin authorization could not verify the current user: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
    return {
      authorized: false,
      response: NextResponse.json(
        { success: false, message: 'Unable to verify administrator access.' },
        { status: 503 }
      ),
    };
  }
}

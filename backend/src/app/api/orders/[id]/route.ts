import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Order from '@/models/Order';
import { getCurrentUserFromRequest, getUserFromRequest } from '@/lib/auth';
import { authorizeAdminRequest } from '@/lib/adminAuthorization';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'] as const;

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = getUserFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Please log in to view this order.' },
        { status: 401 }
      );
    }

    let user = session;
    if (session.role === 'admin') {
      const authorization = await authorizeAdminRequest(request);
      if (!authorization.authorized) return authorization.response;
      user = authorization.user;
    } else {
      const currentUser = await getCurrentUserFromRequest(request);
      if (!currentUser) {
        return NextResponse.json(
          { success: false, message: 'Please log in to view this order.' },
          { status: 401 }
        );
      }
      user = currentUser;
    }
    if (!user) {
      return NextResponse.json(
        { success: false, message: 'Please log in to view this order.' },
        { status: 401 }
      );
    }

    await connectToDatabase();
    const query = user.role === 'admin'
      ? { orderId: params.id }
      : { orderId: params.id, userId: user.userId };
    const order = await Order.findOne(query);

    if (!order) {
      return NextResponse.json(
        { success: false, message: 'Order not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: order });
  } catch (error) {
    logger.error(`Order lookup failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return NextResponse.json(
      { success: false, message: 'Unable to load this order right now.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authorization = await authorizeAdminRequest(request);
  if (!authorization.authorized) return authorization.response;

  try {
    const body = await request.json();
    const status = body?.status;
    if (!STATUSES.includes(status)) {
      return NextResponse.json(
        { success: false, message: 'Provide a valid order status.' },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const order = await Order.findOneAndUpdate(
      { orderId: params.id },
      { status },
      { new: true }
    );

    if (!order) {
      return NextResponse.json({ success: false, message: 'Order not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: order });
  } catch (error) {
    logger.error(`Order update failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return NextResponse.json(
      { success: false, message: 'Unable to update this order right now.' },
      { status: 500 }
    );
  }
}

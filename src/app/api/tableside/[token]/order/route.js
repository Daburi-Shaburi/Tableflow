import { NextResponse } from 'next/server';
import { createTablesideOrderService } from '../../../../../lib/tableside';

/**
 * POST /api/tableside/[token]/order - Thin controller: places an order for an OCCUPIED table.
 * Server rejects any order if the table is not OCCUPIED or if sessionId does not match active session.
 */
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    const body = await request.json().catch(() => ({}));
    const { items, sessionId } = body;

    const service = createTablesideOrderService();
    const result = await service.placeOrder(token, { items, sessionId });

    if (!result.success) {
      return NextResponse.json(
        {
          message: result.message,
          notOccupied: Boolean(result.notOccupied),
          sessionExpired: Boolean(result.sessionExpired),
        },
        { status: result.statusCode || 400 }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('Error in POST /api/tableside/[token]/order:', err);
    return NextResponse.json(
      { message: 'Failed to process order.', error: err.message },
      { status: 500 }
    );
  }
}

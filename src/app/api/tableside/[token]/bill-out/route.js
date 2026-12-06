import { NextResponse } from 'next/server';
import { createTablesideOrderService } from '../../../../../lib/tableside';

/**
 * POST /api/tableside/[token]/bill-out - Thin controller: customer triggers a billing-out ping.
 * Does not change database table_status (remains OCCUPIED until Front Desk closes the table).
 */
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    const body = await request.json().catch(() => ({}));
    const {
      sessionId,
      paymentMethod,
      proofUrl,
      discountRequested,
    } = body;
    const service = createTablesideOrderService();
    const result = await service.requestBillOut(
      token,
      {
        sessionId,
        paymentMethod,
        proofUrl,
        discountRequested,
      }
    );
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

    return NextResponse.json(result);
  } catch (err) {
    console.error('Error in POST /api/tableside/[token]/bill-out:', err);
    return NextResponse.json(
      { message: 'Failed to send bill out request.', error: err.message },
      { status: 500 }
    );
  }
}

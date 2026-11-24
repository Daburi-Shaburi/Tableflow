import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';

/**
 * POST /api/tables/[id]/ping - Thin controller: sends a billing-out ping for an OCCUPIED table (Front Desk).
 */
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const table = await tableService.pingBillingOut(actor, id);

    return NextResponse.json({
      table: table.toJSON(),
      message: `Billing out ping sent for Table ${table.getTableNumber()}.`,
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/tables/[id]/ping:', err);
    return NextResponse.json(
      { message: 'Unable to send billing-out ping.', error: err.message },
      { status: 500 }
    );
  }
}

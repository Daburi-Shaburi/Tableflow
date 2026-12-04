import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';
import { generateQrDataUrl, getRequestBaseUrl } from '../../../../../lib/tableside/qrGenerator';

/**
 * PATCH /api/tables/[id]/status - Thin controller for opening or closing a table (Front Desk only).
 * - Open  : AVAILABLE -> OCCUPIED (creates a new session ID + unique session QR token)
 * - Close : OCCUPIED -> AVAILABLE (ends the current session + invalidates old QR token)
 */
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const rawAction = String(body.action || '').trim().toLowerCase();
    const rawStatus = String(body.status || body.table_status || '').trim().toUpperCase();

    const { tableService, roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);

    if (rawAction === 'open' || rawStatus === 'OCCUPIED') {
      const { table, sessionId, token } = await tableService.openTable(actor, id, {
        queueId: body.queueId ?? null,
      });
      const baseUrl = getRequestBaseUrl(request);
      const url = `${baseUrl}/t/${token}`;
      const qrDataUrl = await generateQrDataUrl(url);

      return NextResponse.json({
        table: table.toJSON(),
        sessionId,
        token,
        url,
        qr_data_url: qrDataUrl,
        message: `Table ${table.getTableNumber()} is now OCCUPIED.`,
      });
    }

    if (rawAction === 'close' || rawStatus === 'AVAILABLE') {
      const table = await tableService.closeTable(actor, id);
      return NextResponse.json({
        table: table.toJSON(),
        message: `Table ${table.getTableNumber()} is now AVAILABLE.`,
      });
    }

    return NextResponse.json(
      {
        message:
          'Invalid status transition. Allowed values are AVAILABLE (close) and OCCUPIED (open).',
      },
      { status: 400 }
    );
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in PATCH /api/tables/[id]/status:', err);
    return NextResponse.json(
      { message: 'Unable to update table status.', error: err.message },
      { status: 500 }
    );
  }
}

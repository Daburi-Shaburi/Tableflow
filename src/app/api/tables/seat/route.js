import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../lib/tableside';
import { generateQrDataUrl, getRequestBaseUrl } from '../../../../lib/tableside/qrGenerator';

/**
 * POST /api/tables/seat - Thin controller: Front Desk assigns a queue party to AVAILABLE table(s).
 * Transitions each table AVAILABLE -> OCCUPIED via TableService.seatQueueParty() with new session IDs
 * AND brand-new unique per-session QR tokens so previous customers can never access the new session.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const opened = await tableService.seatQueueParty(actor, {
      queueId: body.queueId,
      tableIds: body.tableIds,
    });

    const baseUrl = getRequestBaseUrl(request);
    const sessions = await Promise.all(
      opened.map(async (entry) => {
        const tableJson = entry.table.toJSON();
        const token = entry.token || tableJson.token;
        const url = `${baseUrl}/t/${token}`;
        const qrDataUrl = await generateQrDataUrl(url);

        return {
          table_id: tableJson.table_id,
          table_number: tableJson.table_number,
          capacity: tableJson.capacity,
          table_status: tableJson.table_status,
          is_occupied: tableJson.is_occupied,
          customer_name: tableJson.customer_name,
          queue_number: tableJson.queue_number,
          session_id: entry.sessionId,
          token,
          url,
          qr_data_url: qrDataUrl,
        };
      })
    );

    return NextResponse.json({
      tables: opened.map((entry) => entry.table.toJSON()),
      sessions,
      message: 'Party seated and unique session QR code(s) generated.',
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/tables/seat:', err);
    return NextResponse.json(
      { message: err.message || 'Unable to seat party.' },
      { status: 500 }
    );
  }
}

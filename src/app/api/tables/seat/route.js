import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../lib/tableside';

/**
 * POST /api/tables/seat - Thin controller: Front Desk assigns a queue party to AVAILABLE table(s).
 * Transitions each table AVAILABLE -> OCCUPIED via TableService.seatQueueParty() with new session IDs.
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

    return NextResponse.json({
      tables: opened.map((entry) => entry.table.toJSON()),
      sessions: opened.map((entry) => ({
        table_id: entry.table.getId(),
        session_id: entry.sessionId,
      })),
      message: 'Party seated and table session(s) opened.',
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

import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../lib/tableside';

/**
 * DELETE /api/tables/[id] - Thin controller: deletes a table (Owner only; rejects if OCCUPIED).
 */
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    await tableService.deleteTable(actor, id);

    return NextResponse.json({ message: 'Table deleted successfully.' });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in DELETE /api/tables/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to delete table.', error: err.message },
      { status: 500 }
    );
  }
}

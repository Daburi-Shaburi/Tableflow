import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../lib/tableside';

/**
 * PATCH /api/tables/[id] - Thin controller: updates a table's seating capacity (Owner only; rejects if OCCUPIED).
 */
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const updated = await tableService.updateTableCapacity(actor, id, {
      capacity: body.capacity,
    });

    return NextResponse.json({
      message: 'Table seating capacity updated successfully.',
      table: updated.toJSON(),
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in PATCH /api/tables/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to update table seating capacity.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tables/[id] - Thin controller: soft-deletes a table (Owner only; rejects if OCCUPIED).
 */
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    await tableService.deleteTable(actor, id);

    return NextResponse.json({
      message: 'Table removed while preserving past sales and order history.',
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in DELETE /api/tables/[id]:', err);
    return NextResponse.json(
      { message: err.message || 'Unable to remove table.' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../lib/tableside';

/**
 * GET /api/tables - Thin controller: retrieves all tables via TableService.
 */
export async function GET() {
  try {
    const { tableService } = createTableManagementContext();
    const tables = await tableService.getAllTables();
    return NextResponse.json({ tables: tables.map((t) => t.toJSON()) });
  } catch (err) {
    console.error('Error in GET /api/tables:', err);
    return NextResponse.json(
      { message: 'Unable to fetch tables.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tables - Thin controller: adds a new AVAILABLE table (Owner only).
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const table = await tableService.addTable(actor, {
      capacity: body.capacity,
      tableNumber: body.table_number ?? null,
    });

    return NextResponse.json({ table: table.toJSON() }, { status: 201 });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/tables:', err);
    return NextResponse.json(
      { message: 'Unable to add table.', error: err.message },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';

/**
 * GET /api/tables/[id]/link - Thin controller: returns the stable customer URL (/t/<token>) for a table.
 */
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const urlObj = new URL(request.url);
    const baseUrl = `${urlObj.protocol}//${urlObj.host}`;

    const result = await tableService.getTableLink(actor, id, baseUrl);
    const tableJson = result.table.toJSON();

    return NextResponse.json({
      table_id: tableJson.table_id,
      table_number: tableJson.table_number,
      capacity: tableJson.capacity,
      table_status: tableJson.table_status,
      is_occupied: tableJson.is_occupied,
      token: result.token,
      url: result.url,
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in GET /api/tables/[id]/link:', err);
    return NextResponse.json(
      { message: 'Failed to load table link.', error: err.message },
      { status: 500 }
    );
  }
}

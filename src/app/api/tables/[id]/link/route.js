import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';
import { generateQrDataUrl, getRequestBaseUrl } from '../../../../../lib/tableside/qrGenerator';

/**
 * GET /api/tables/[id]/link - Returns the table's current ordering URL (/t/<token>) and scannable QR code.
 */
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const baseUrl = getRequestBaseUrl(request);

    const result = await tableService.getTableLink(actor, id, baseUrl);
    const tableJson = result.table.toJSON();
    const qrDataUrl = await generateQrDataUrl(result.url);

    return NextResponse.json({
      table_id: tableJson.table_id,
      table_number: tableJson.table_number,
      capacity: tableJson.capacity,
      table_status: tableJson.table_status,
      is_occupied: tableJson.is_occupied,
      customer_name: tableJson.customer_name,
      queue_number: tableJson.queue_number,
      current_session_id: tableJson.current_session_id,
      token: result.token,
      url: result.url,
      qr_data_url: qrDataUrl,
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

/**
 * POST /api/tables/[id]/link - Generates a brand-new unique QR token for this table,
 * immediately invalidating any previous customer's QR link. (Front Desk or Owner only.)
 */
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const baseUrl = getRequestBaseUrl(request);

    const result = await tableService.regenerateTableLink(actor, id, baseUrl);
    const tableJson = result.table.toJSON();
    const qrDataUrl = await generateQrDataUrl(result.url);

    return NextResponse.json({
      table_id: tableJson.table_id,
      table_number: tableJson.table_number,
      capacity: tableJson.capacity,
      table_status: tableJson.table_status,
      is_occupied: tableJson.is_occupied,
      current_session_id: tableJson.current_session_id,
      token: result.token,
      url: result.url,
      qr_data_url: qrDataUrl,
      regenerated: true,
      message: `Generated a new unique QR code for Table ${tableJson.table_number}. Previous links are now disabled.`,
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/tables/[id]/link:', err);
    return NextResponse.json(
      { message: 'Failed to regenerate table QR code.', error: err.message },
      { status: 500 }
    );
  }
}

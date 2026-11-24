import { NextResponse } from 'next/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';

/**
 * GET /api/tables/[id]/qr - Thin controller: generates stable QR code & customer URL for staff.
 */
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const { tableService, roleGuard } = createTableManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    const urlObj = new URL(request.url);
    const baseUrl = `${urlObj.protocol}//${urlObj.host}`;

    const result = await tableService.generateQrCode(actor, id, baseUrl);
    const tableJson = result.table.toJSON();

    return NextResponse.json({
      table_id: tableJson.table_id,
      table_number: tableJson.table_number,
      capacity: tableJson.capacity,
      table_status: tableJson.table_status,
      is_occupied: tableJson.is_occupied,
      token: result.token,
      url: result.url,
      qr_data_url: result.qrDataUrl,
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in GET /api/tables/[id]/qr:', err);
    return NextResponse.json(
      { message: 'Failed to generate QR code.', error: err.message },
      { status: 500 }
    );
  }
}

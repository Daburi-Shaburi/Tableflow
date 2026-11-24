import { NextResponse } from 'next/server';
import { createTablesideOrderService } from '../../../../lib/tableside';

/**
 * GET /api/tableside/[token]
 * Thin controller: fetches tableside data (table, menu, orders, status).
 */
export async function GET(request, { params }) {
  try {
    const { token } = await params;
    const service = createTablesideOrderService();
    const data = await service.getTablesideData(token);

    if (!data.valid) {
      return NextResponse.json(
        { message: data.error || 'Invalid table link.' },
        { status: 404 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    console.error('Error in GET /api/tableside/[token]:', err);
    return NextResponse.json(
      { message: 'Unable to load table data.', error: err.message },
      { status: 500 }
    );
  }
}

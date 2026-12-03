import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import { createTablesideOrderService } from '../../../../../lib/tableside';
import LocalStateStore from '../../../../../lib/tableside/repositories/LocalStateStore';

/**
 * POST /api/tableside/[token]/assistance - Customer assistance request with reason.
 * Verifies the table is OCCUPIED and matches the active sessionId. Allows multiple requests per table.
 */
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    const body = await request.json().catch(() => ({}));
    const { sessionId, reason } = body;
    const cleanReason = String(reason || '').trim().slice(0, 120) || 'General Assistance';

    const service = createTablesideOrderService();
    const table = await service.getTableByToken(token);

    if (!table) {
      return NextResponse.json({ message: 'Invalid table link.' }, { status: 404 });
    }

    if (!table.isOccupied()) {
      return NextResponse.json(
        { message: 'Your table is not open yet. Please wait for staff.', notOccupied: true },
        { status: 403 }
      );
    }

    const activeSessionId = table.getCurrentSessionId();
    if (!sessionId || !activeSessionId || String(sessionId) !== String(activeSessionId)) {
      return NextResponse.json(
        { message: 'This table session is no longer active. Please refresh your page.', sessionExpired: true },
        { status: 403 }
      );
    }

    const supabase = createServerSupabase();

    // Keep request_type = 'Assistance' to satisfy tbl_AssistanceRequest_request_type_check,
    // and store the specific customer reason in `reason` (plus LocalStateStore fallback)
    let insertRes = await supabase
      .from('tbl_AssistanceRequest')
      .insert({
        table_id: table.getId(),
        request_type: 'Assistance',
        reason: cleanReason,
        status: 'Pending',
      })
      .select()
      .single();

    if (
      insertRes.error &&
      (insertRes.error.code === '42703' || String(insertRes.error.message || '').includes('reason'))
    ) {
      insertRes = await supabase
        .from('tbl_AssistanceRequest')
        .insert({
          table_id: table.getId(),
          request_type: 'Assistance',
          status: 'Pending',
        })
        .select()
        .single();
    }

    if (insertRes.error) {
      return NextResponse.json(
        { message: insertRes.error.message || 'Unable to send assistance request.' },
        { status: 500 }
      );
    }

    if (insertRes.data?.request_id) {
      LocalStateStore.setAssistanceReason(insertRes.data.request_id, cleanReason);
    }

    return NextResponse.json(
      { success: true, request: { ...insertRes.data, reason: cleanReason } },
      { status: 201 }
    );
  } catch (err) {
    console.error('Error in POST /api/tableside/[token]/assistance:', err);
    return NextResponse.json(
      { message: 'Unable to send assistance request right now.' },
      { status: 500 }
    );
  }
}

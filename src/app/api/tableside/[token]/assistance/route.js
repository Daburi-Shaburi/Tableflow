import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import { createTablesideOrderService } from '../../../../../lib/tableside';
import { parseUtcTimestamp } from '../../../../../lib/manilaDate';

const COOLDOWN_MS = 60 * 1000; // 60 seconds between assistance requests per table

/**
 * POST /api/tableside/[token]/assistance - Rate-limited customer assistance request.
 * Verifies the table is OCCUPIED, matches the active sessionId, and blocks duplicate Pending requests.
 */
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    const body = await request.json().catch(() => ({}));
    const { sessionId } = body;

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
    const { data: existingPending } = await supabase
      .from('tbl_AssistanceRequest')
      .select('request_id, created_at')
      .eq('table_id', table.getId())
      .eq('status', 'Pending')
      .order('created_at', { ascending: false })
      .limit(1);

    if (existingPending && existingPending.length > 0) {
      const parsedLast = parseUtcTimestamp(existingPending[0].created_at);
      const lastTime = parsedLast ? parsedLast.getTime() : Date.now();
      if (Date.now() - lastTime < COOLDOWN_MS) {
        return NextResponse.json(
          { message: 'Staff has already been notified for your table. Please wait a moment.' },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { message: 'An assistance request is already pending for your table.' },
        { status: 409 }
      );
    }

    const { data: created, error } = await supabase
      .from('tbl_AssistanceRequest')
      .insert({
        table_id: table.getId(),
        request_type: 'Assistance',
        status: 'Pending',
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { message: error.message || 'Unable to send assistance request.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, request: created }, { status: 201 });
  } catch (err) {
    console.error('Error in POST /api/tableside/[token]/assistance:', err);
    return NextResponse.json(
      { message: 'Unable to send assistance request right now.' },
      { status: 500 }
    );
  }
}

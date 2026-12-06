import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import LocalStateStore from '../../../../../lib/tableside/repositories/LocalStateStore';

const ALLOWED = ['pwd', 'senior', 'both'];

// POST /api/tableside/[token]/discount
// Body: { request: 'none' | 'pwd' | 'senior' | 'both' }
// Saves what the guests are applying for on their table. The cashier checks IDs and decides.
export async function POST(request, { params }) {
  try {
    const { token } = await params;
    const body = await request.json().catch(() => ({}));
    const choice = String(body.request ?? 'none').trim().toLowerCase();

    if (choice !== 'none' && !ALLOWED.includes(choice)) {
      return NextResponse.json({ message: 'Invalid discount option.' }, { status: 400 });
    }

    const supabase = createServerSupabase();
    const { data: table, error } = await supabase
      .from('tbl_Table')
      .select('table_id, table_status, start_time, queue_id')
      .eq('token', String(token || '').trim())
      .maybeSingle();

    if (error || !table) {
      return NextResponse.json({ message: 'Table not found.' }, { status: 404 });
    }
    if (String(table.table_status || '').trim().toLowerCase() !== 'occupied') {
      return NextResponse.json({ message: 'This table is not currently in use.' }, { status: 409 });
    }

    // The request is tied to this sitting (start_time), so it never carries over to the next guests.
    const update =
      choice === 'none'
        ? { discount_request: null, discount_request_start: null }
        : { discount_request: choice, discount_request_start: table.start_time };

    const { error: updateError } = await supabase
      .from('tbl_Table')
      .update(update)
      .eq('table_id', table.table_id);

    if (updateError) {
      return NextResponse.json(
        { message: 'Could not save the discount request.', error: updateError.message },
        { status: 500 }
      );
    }

    // Reset cashier verification state on the sitting's queue record so IDs must be verified first.
    if (table.queue_id) {
      const { error: queueError } = await supabase
        .from('tbl_queue')
        .update({
          discount_requested: choice !== 'none',
          discount_type: choice === 'none' ? null : choice,
          discount_pax: 0,
          discount_verified: false,
        })
        .eq('queue_id', table.queue_id);

      if (queueError) {
        console.warn('Could not sync discount request on tbl_queue:', queueError.message);
      }
    }

    LocalStateStore.clearDiscountDecision(table.table_id);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Discount request error:', err);
    return NextResponse.json({ message: 'Internal server error.' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import LocalStateStore from '../../../../lib/tableside/repositories/LocalStateStore';

/**
 * GET /api/waiter/assistance - Returns pending assistance requests with their customer-selected reason.
 */
export async function GET() {
  try {
    const supabase = createServerSupabase();
    const { data, error } = await supabase
      .from('tbl_AssistanceRequest')
      .select('*, tbl_Table ( table_number )')
      .eq('status', 'Pending')
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json(
        { message: error.message || 'Failed to load assistance requests.' },
        { status: 500 }
      );
    }

    const storedReasons = LocalStateStore.getAssistanceReasons();
    const requests = (data || []).map((row) => ({
      ...row,
      reason:
        row.reason ||
        storedReasons[String(row.request_id)] ||
        row.request_type ||
        'General Assistance',
    }));

    return NextResponse.json({ requests });
  } catch (err) {
    console.error('Error in GET /api/waiter/assistance:', err);
    return NextResponse.json(
      { message: 'Unable to load assistance requests.' },
      { status: 500 }
    );
  }
}

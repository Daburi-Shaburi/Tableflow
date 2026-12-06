import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';

/**
 * POST /api/cashier/transactions/breakdown
 * Saves base_total, addons_total, and penalty_total on tbl_Transaction for analytics.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const numTxId = Number(body.transactionId);

    if (!Number.isInteger(numTxId) || numTxId <= 0) {
      return NextResponse.json(
        { message: 'Valid transactionId is required.' },
        { status: 400 }
      );
    }

    const baseTotal = Math.max(0, Number(body.baseTotal) || 0);
    const addonsTotal = Math.max(0, Number(body.addonsTotal) || 0);
    const penaltyTotal = Math.max(0, Number(body.penaltyTotal) || 0);
    const sessionStartTime = body.sessionStartTime || null;
    const sessionEndTime = body.sessionEndTime || null;

    const supabase = createServerSupabase();
    const { error } = await supabase
      .from('tbl_Transaction')
      .update({
        base_total: baseTotal,
        addons_total: addonsTotal,
        penalty_total: penaltyTotal,
        session_start_time: sessionStartTime,
        session_end_time: sessionEndTime,
      })
      .eq('transaction_id', numTxId);

    if (error) {
      return NextResponse.json(
        { message: error.message || 'Failed to save transaction breakdown.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      transactionId: numTxId,
      base_total: baseTotal,
      addons_total: addonsTotal,
      penalty_total: penaltyTotal,
    });
  } catch (err) {
    console.error('Error in POST /api/cashier/transactions/breakdown:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to save transaction breakdown.' },
      { status: 500 }
    );
  }
}

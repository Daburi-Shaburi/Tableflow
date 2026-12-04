import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import OrderRepository from '../../../../../lib/tableside/repositories/OrderRepository';

/**
 * POST /api/cashier/orders/assign-transaction
 * Assigns transaction_id to all tbl_Order rows belonging to the billed tables' current session.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { transactionId, tables } = body;

    if (!transactionId) {
      return NextResponse.json(
        { message: 'transactionId is required.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();
    const orderRepo = new OrderRepository(supabase);
    const updatedOrderIds = await orderRepo.assignTransactionToSessionOrders(
      tables,
      transactionId
    );

    return NextResponse.json({ updatedOrderIds });
  } catch (err) {
    console.error('Error in POST /api/cashier/orders/assign-transaction:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to assign transaction_id to orders.' },
      { status: 500 }
    );
  }
}

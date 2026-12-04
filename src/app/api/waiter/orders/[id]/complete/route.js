import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../../lib/supabase/server';
import OrderRepository from '../../../../../../lib/tableside/repositories/OrderRepository';

/**
 * POST /api/waiter/orders/[id]/complete
 * Marks a Pending order as Completed and deducts inventory + FEFO batches.
 */
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const staffId = body.staffId ?? null;

    const supabase = createServerSupabase();
    const orderRepo = new OrderRepository(supabase);
    const result = await orderRepo.completeOrderAndDeductInventory(id, staffId);

    return NextResponse.json(result);
  } catch (err) {
    console.error('Error in POST /api/waiter/orders/[id]/complete:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to complete order.' },
      { status: 500 }
    );
  }
}

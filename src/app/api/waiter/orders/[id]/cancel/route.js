import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../../lib/supabase/server';
import LocalStateStore from '../../../../../../lib/tableside/repositories/LocalStateStore';

/**
 * POST /api/waiter/orders/[id]/cancel
 * Cancels an entire Pending order or splits out selected unavailable items into a Cancelled order.
 * Body: { orderItemIds?: number[] }
 */
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ message: 'Invalid order ID.' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const requestedItemIds = Array.isArray(body.orderItemIds)
      ? body.orderItemIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0)
      : [];
    const parsedStaffId = Number(body.staffId);
    const staffId = Number.isInteger(parsedStaffId) && parsedStaffId > 0 ? parsedStaffId : null;

    const supabase = createServerSupabase();

    const { data: order, error: findErr } = await supabase
      .from('tbl_Order')
      .select(
        'order_id, table_id, status, order_type, session_id, created_on, tbl_OrderItem ( order_item_id, menu_item_id, quantity, price_at_order, tbl_MenuItem ( item_name ) )'
      )
      .eq('order_id', orderId)
      .maybeSingle();

    if (findErr) {
      return NextResponse.json(
        { message: findErr.message || 'Failed to look up order.' },
        { status: 500 }
      );
    }
    if (!order) {
      return NextResponse.json({ message: 'Order not found.' }, { status: 404 });
    }
    if (String(order.status || '').trim().toLowerCase() !== 'pending') {
      return NextResponse.json(
        { message: `Order #${orderId} is already ${order.status}.` },
        { status: 409 }
      );
    }

    const allItems = order.tbl_OrderItem || [];
    if (allItems.length === 0) {
      const { error: cancelEmptyErr } = await supabase
        .from('tbl_Order')
        .update({
          status: 'Cancelled',
          ...(staffId ? { staff_id: staffId } : {}),
        })
        .eq('order_id', orderId);

      if (cancelEmptyErr) {
        return NextResponse.json({ message: cancelEmptyErr.message }, { status: 500 });
      }
      return NextResponse.json({
        success: true,
        cancelledOrderId: orderId,
        partial: false,
        cancelledItems: [],
      });
    }

    const selectedItems =
      requestedItemIds.length > 0
        ? allItems.filter((it) => requestedItemIds.includes(Number(it.order_item_id)))
        : allItems;

    if (selectedItems.length === 0) {
      return NextResponse.json(
        { message: 'Please select at least one item to cancel.' },
        { status: 400 }
      );
    }

    const cancelledItemNames = selectedItems.map(
      (it) => it.tbl_MenuItem?.item_name || `Item #${it.menu_item_id}`
    );

    if (selectedItems.length >= allItems.length) {
      // Cancel the entire order
      const { error: updErr } = await supabase
        .from('tbl_Order')
        .update({
          status: 'Cancelled',
          ...(staffId ? { staff_id: staffId } : {}),
        })
        .eq('order_id', orderId);

      if (updErr) {
        return NextResponse.json(
          { message: updErr.message || 'Failed to cancel order.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        cancelledOrderId: orderId,
        partial: false,
        cancelledItems: cancelledItemNames,
      });
    }

    // Partial cancel: create split row first, move unavailable items, THEN mark Cancelled
    // so realtime listeners on tbl_Order never read an empty Cancelled order before items move.
    const resolvedSessionId =
      order.session_id || LocalStateStore.getOrderSession(orderId) || null;

    let newOrderRes = await supabase
      .from('tbl_Order')
      .insert({
        table_id: order.table_id,
        order_type: order.order_type || 'Add-on',
        status: 'Pending',
        created_on: order.created_on || new Date().toISOString(),
        ...(staffId ? { staff_id: staffId } : {}),
        ...(resolvedSessionId ? { session_id: resolvedSessionId } : {}),
      })
      .select('order_id')
      .single();

    if (
      newOrderRes.error &&
      (newOrderRes.error.code === '42703' ||
        String(newOrderRes.error.message || '').includes('session_id'))
    ) {
      newOrderRes = await supabase
        .from('tbl_Order')
        .insert({
          table_id: order.table_id,
          order_type: order.order_type || 'Add-on',
          status: 'Pending',
          created_on: order.created_on || new Date().toISOString(),
          ...(staffId ? { staff_id: staffId } : {}),
        })
        .select('order_id')
        .single();
    }

    if (newOrderRes.error || !newOrderRes.data?.order_id) {
      return NextResponse.json(
        { message: newOrderRes.error?.message || 'Failed to record cancelled items.' },
        { status: 500 }
      );
    }

    const cancelledOrderId = newOrderRes.data.order_id;
    if (resolvedSessionId) {
      LocalStateStore.setOrderSession(cancelledOrderId, resolvedSessionId);
    }

    const selectedIds = selectedItems.map((it) => Number(it.order_item_id));
    const { error: moveErr } = await supabase
      .from('tbl_OrderItem')
      .update({ order_id: cancelledOrderId })
      .in('order_item_id', selectedIds);

    if (moveErr) {
      await supabase.from('tbl_Order').delete().eq('order_id', cancelledOrderId);
      return NextResponse.json(
        { message: moveErr.message || 'Failed to move cancelled items.' },
        { status: 500 }
      );
    }

    const { error: markCancelledErr } = await supabase
      .from('tbl_Order')
      .update({
        status: 'Cancelled',
        ...(staffId ? { staff_id: staffId } : {}),
      })
      .eq('order_id', cancelledOrderId);

    if (markCancelledErr) {
      return NextResponse.json(
        { message: markCancelledErr.message || 'Failed to finalize cancelled items.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      cancelledOrderId,
      partial: true,
      cancelledItems: cancelledItemNames,
    });
  } catch (err) {
    console.error('Error in POST /api/waiter/orders/[id]/cancel:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to cancel order.' },
      { status: 500 }
    );
  }
}

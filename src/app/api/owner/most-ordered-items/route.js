import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { getManilaTodayStr } from '../../../../lib/manilaDate';
import {
  getManilaParts,
  isIgnoredTransactionStatus,
  pickTxDate,
  shiftManilaDate,
} from '../../../../lib/ownerAnalytics';

function getPeriodStartDate(period, todayStr) {
  switch (period) {
    case 'all':
      return null;
    case 'today':
      return todayStr;
    case 'week':
      return shiftManilaDate(todayStr, -6);
    case '90':
      return shiftManilaDate(todayStr, -89);
    case 'year':
      return shiftManilaDate(todayStr, -364);
    case 'month':
    default:
      return shiftManilaDate(todayStr, -29);
  }
}

function parseShowMode(rawShow) {
  const s = String(rawShow || 'top10').trim().toLowerCase();
  if (s === '5' || s === 'top5') return { direction: 'desc', limit: 5, isBottom: false };
  if (s === '10' || s === 'top10') return { direction: 'desc', limit: 10, isBottom: false };
  if (s === 'bottom5') return { direction: 'asc', limit: 5, isBottom: true };
  if (s === 'bottom10') return { direction: 'asc', limit: 10, isBottom: true };
  if (s === '0' || s === 'all') return { direction: 'desc', limit: 0, isBottom: false };
  return { direction: 'desc', limit: 10, isBottom: false };
}

/**
 * GET /api/owner/most-ordered-items?category=all&period=month&show=top10
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = String(searchParams.get('category') || 'all').trim();
    const period = String(searchParams.get('period') || 'month').trim().toLowerCase();
    const search = String(searchParams.get('search') || '').trim().toLowerCase();
    const { direction, limit, isBottom } = parseShowMode(
      searchParams.get('show') ?? searchParams.get('limit') ?? 'top10'
    );

    const supabase = createServerSupabase();
    const [
      { data: txRows, error: txErr },
      { data: orderRows, error: ordErr },
      { data: catRows, error: catErr },
      initialMenuRes,
    ] = await Promise.all([
      supabase.from('tbl_Transaction').select('transaction_id, status, created_on'),
      supabase
        .from('tbl_Order')
        .select(
          'order_id, transaction_id, status, order_type, tbl_OrderItem ( menu_item_id, quantity, price_at_order, tbl_MenuItem ( item_name, category_id, tbl_MenuCategory ( category_type ) ) )'
        ),
      supabase.from('tbl_MenuCategory').select('category_id, category_type').order('category_type'),
      supabase
        .from('tbl_MenuItem')
        .select('menu_item_id, item_name, category_id, tbl_MenuCategory ( category_type )')
        .is('deleted_at', null),
    ]);

    let menuRes = initialMenuRes;
    if (
      menuRes.error &&
      (menuRes.error.code === '42703' || String(menuRes.error.message || '').includes('deleted_at'))
    ) {
      menuRes = await supabase
        .from('tbl_MenuItem')
        .select('menu_item_id, item_name, category_id, tbl_MenuCategory ( category_type )');
    }

    const menuRows = menuRes.data;
    const menuErr = menuRes.error;

    if (txErr) {
      return NextResponse.json({ message: txErr.message }, { status: 500 });
    }
    if (ordErr) console.warn('most-ordered-items order load warning:', ordErr.message);
    if (catErr) console.warn('most-ordered-items category load warning:', catErr.message);
    if (menuErr) console.warn('most-ordered-items menu load warning:', menuErr.message);

    const catById = new Map(
      (catRows || []).map((c) => [Number(c.category_id), String(c.category_type || '').trim()])
    );

    const categories = (catRows || [])
      .map((c) => String(c.category_type || '').trim())
      .filter((name) => name && !['unli 199', 'overtime penalties'].includes(name.toLowerCase()));

    const ordersByTxId = new Map();
    for (const ord of orderRows || []) {
      const ordStatus = String(ord.status || '').trim().toLowerCase();
      if (['cancelled', 'canceled', 'removed'].includes(ordStatus)) continue;
      if (String(ord.order_type || '').trim().toLowerCase() === 'initial') continue;
      if (!ord.transaction_id) continue;
      const tid = Number(ord.transaction_id);
      if (!ordersByTxId.has(tid)) ordersByTxId.set(tid, []);
      ordersByTxId.get(tid).push(ord);
    }

    const itemMap = new Map();
    const upsertItem = (key, name, catName, qty, sales) => {
      const existing = itemMap.get(key);
      if (existing) {
        existing.qty += qty;
        existing.sales += sales;
      } else {
        itemMap.set(key, {
          key,
          name,
          category: catName,
          qty,
          sales,
        });
      }
    };

    // Seed all active add-on menu items with 0 so items without orders/sales still appear
    for (const m of menuRows || []) {
      const catName = String(
        m.tbl_MenuCategory?.category_type || catById.get(Number(m.category_id)) || 'Uncategorized'
      ).trim();
      if (['unli 199', 'overtime penalties'].includes(catName.toLowerCase())) continue;
      if (category.toLowerCase() !== 'all' && catName.toLowerCase() !== category.toLowerCase()) {
        continue;
      }
      const key = m.menu_item_id ? `menu-${m.menu_item_id}` : `name-${m.item_name}`;
      upsertItem(key, m.item_name || `Item #${m.menu_item_id}`, catName, 0, 0);
    }

    const todayStr = getManilaTodayStr();
    const startDateStr = getPeriodStartDate(period, todayStr);

    for (const tx of txRows || []) {
      if (isIgnoredTransactionStatus(tx.status)) continue;
      const dt = pickTxDate(tx);
      if (!dt) continue;
      const { dateStr } = getManilaParts(dt);
      if ((startDateStr && dateStr < startDateStr) || dateStr > todayStr) continue;

      const linkedOrders = ordersByTxId.get(Number(tx.transaction_id)) || [];
      for (const ord of linkedOrders) {
        for (const it of ord.tbl_OrderItem || []) {
          const catName = String(it.tbl_MenuItem?.tbl_MenuCategory?.category_type || 'Uncategorized').trim();
          if (['unli 199', 'overtime penalties'].includes(catName.toLowerCase())) continue;
          if (category.toLowerCase() !== 'all' && catName.toLowerCase() !== category.toLowerCase()) {
            continue;
          }
          const qty = Number(it.quantity) || 0;
          if (qty <= 0) continue;
          const rev = (Number(it.price_at_order) || 0) * qty;
          const itemName = it.tbl_MenuItem?.item_name || `Item #${it.menu_item_id}`;
          const key = it.menu_item_id ? `menu-${it.menu_item_id}` : `name-${itemName}`;
          upsertItem(key, itemName, catName, qty, rev);
        }
      }
    }

    const allItems = [...itemMap.values()];
    const totalOrderedQty = allItems.reduce((sum, it) => sum + it.qty, 0);

    allItems.sort((a, b) => {
      if (direction === 'asc') {
        return a.qty - b.qty || a.sales - b.sales || a.name.localeCompare(b.name);
      }
      return b.qty - a.qty || b.sales - a.sales || a.name.localeCompare(b.name);
    });

    const ranked = allItems.map((it, idx) => ({
      ...it,
      rank: idx + 1,
      sharePct: totalOrderedQty > 0 ? Number(((it.qty / totalOrderedQty) * 100).toFixed(1)) : 0,
    }));

    const matching = search
      ? ranked.filter((it) => it.name.toLowerCase().includes(search))
      : ranked;

    const items = limit > 0 ? matching.slice(0, limit) : matching;

    return NextResponse.json({
      categories,
      items,
      totalItemsCount: matching.length,
      totalOrderedQty,
      isBottom,
    });
  } catch (err) {
    console.error('Error in GET /api/owner/most-ordered-items:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to load most ordered items.' },
      { status: 500 }
    );
  }
}

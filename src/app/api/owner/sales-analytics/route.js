import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { getManilaTodayStr } from '../../../../lib/manilaDate';
import { fetchBillingConfig } from '../../../../lib/overtimePenalty';
import {
  formatShortDay,
  getManilaParts,
  isIgnoredTransactionStatus,
  pickTxDate,
  pickTxTotal,
  shiftManilaDate,
} from '../../../../lib/ownerAnalytics';

/**
 * GET /api/owner/sales-analytics?period=week&category=all
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const period = String(searchParams.get('period') || 'week').toLowerCase();
    const category = String(searchParams.get('category') || 'all');

    const supabase = createServerSupabase();

    const [
      { data: txRows, error: txErr },
      { data: orderRows, error: ordErr },
      { data: catRows, error: catErr },
      { data: queueRows, error: qErr },
      billingConfig,
    ] = await Promise.all([
      supabase.from('tbl_Transaction').select('*').order('transaction_id', { ascending: false }),
      supabase
        .from('tbl_Order')
        .select(
          'order_id, transaction_id, status, order_type, created_on, tbl_OrderItem ( menu_item_id, quantity, price_at_order, tbl_MenuItem ( item_name, category_id, tbl_MenuCategory ( category_type ) ) )'
        ),
      supabase.from('tbl_MenuCategory').select('category_id, category_type').order('category_type'),
      supabase.from('tbl_queue').select('queue_id, pax'),
      fetchBillingConfig(supabase),
    ]);

    const basePaxPrice = Number(billingConfig?.base_pax_price) > 0 ? Number(billingConfig.base_pax_price) : 199;

    if (txErr) {
      return NextResponse.json({ message: txErr.message }, { status: 500 });
    }
    if (ordErr) {
      console.warn('sales-analytics order load warning:', ordErr.message);
    }
    if (catErr) {
      console.warn('sales-analytics category load warning:', catErr.message);
    }
    if (qErr) {
      console.warn('sales-analytics queue load warning:', qErr.message);
    }

    const paxByQueueId = new Map((queueRows || []).map((q) => [Number(q.queue_id), Number(q.pax) || 1]));

    const ordersByTxId = new Map();
    for (const ord of orderRows || []) {
      const ordStatus = String(ord.status || '').trim().toLowerCase();
      if (['cancelled', 'canceled', 'removed'].includes(ordStatus)) continue;
      if (!ord.transaction_id) continue;
      const tid = Number(ord.transaction_id);
      if (!ordersByTxId.has(tid)) ordersByTxId.set(tid, []);
      ordersByTxId.get(tid).push(ord);
    }

    const menuCategories = (catRows || [])
      .map((c) => String(c.category_type || '').trim())
      .filter(Boolean);
    const categories = ['Unli 199', 'Overtime Penalties', ...menuCategories];

    const todayStr = getManilaTodayStr();
    const weekStartStr = shiftManilaDate(todayStr, -6);
    const monthStartStr = shiftManilaDate(todayStr, -29);
    const currentYear = todayStr.slice(0, 4);

    // Helper: compute the sales amount of a transaction for the chosen category filter
    const getTxCategoryAmount = (tx) => {
      const fullTotal = pickTxTotal(tx);
      if (category === 'all') return fullTotal;

      if (category === 'Unli 199') {
        const base = Number(tx.base_total) || 0;
        if (base > 0) return base;
        // Fallback for older transactions before breakdown columns existed
        const addons = Number(tx.addons_total) || 0;
        const penalty = Number(tx.penalty_total) || 0;
        return Math.max(0, fullTotal - addons - penalty);
      }

      if (category === 'Overtime Penalties') {
        return Number(tx.penalty_total) || 0;
      }

      const linkedOrders = ordersByTxId.get(Number(tx.transaction_id)) || [];
      let sum = 0;
      for (const ord of linkedOrders) {
        for (const item of ord.tbl_OrderItem || []) {
          const catName = String(item.tbl_MenuItem?.tbl_MenuCategory?.category_type || '').trim();
          if (catName.toLowerCase() === category.toLowerCase()) {
            sum += (Number(item.price_at_order) || 0) * (Number(item.quantity) || 0);
          }
        }
      }
      return sum;
    };

    let todaySales = 0;
    let todayCount = 0;
    let weekSales = 0;
    let weekCount = 0;
    let monthSales = 0;
    let monthCount = 0;
    let periodCustomers = 0;
    let periodTxCount = 0;

    // Trend buckets setup
    let buckets = [];
    const bucketMap = new Map();

    if (period === 'today') {
      const hourSlots = [
        { key: '12', label: '12pm' },
        { key: '14', label: '2pm' },
        { key: '16', label: '4pm' },
        { key: '18', label: '6pm' },
        { key: '20', label: '8pm' },
        { key: '22', label: '10pm' },
        { key: '0', label: '12am' },
      ];
      for (const slot of hourSlots) {
        const b = { key: slot.key, label: slot.label, value: 0 };
        buckets.push(b);
        bucketMap.set(slot.key, b);
      }
    } else if (period === 'month') {
      // 6 five-day buckets over the last 30 days
      for (let i = 0; i < 6; i++) {
        const start = shiftManilaDate(monthStartStr, i * 5);
        const end = shiftManilaDate(monthStartStr, i * 5 + 4);
        const label = `${formatShortDay(start)}–${formatShortDay(end)}`;
        const key = String(i);
        const b = { key, label, value: 0 };
        buckets.push(b);
        bucketMap.set(key, b);
      }
    } else if (period === 'year') {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let m = 1; m <= 12; m++) {
        const ym = `${currentYear}-${String(m).padStart(2, '0')}`;
        const b = { key: ym, label: monthNames[m - 1], value: 0 };
        buckets.push(b);
        bucketMap.set(ym, b);
      }
    } else {
      // Default: 'week' (last 7 days)
      for (let i = 0; i < 7; i++) {
        const dStr = shiftManilaDate(weekStartStr, i);
        const b = { key: dStr, label: formatShortDay(dStr), value: 0 };
        buckets.push(b);
        bucketMap.set(dStr, b);
      }
    }

    // Peak blocks (3 time-of-day windows starting at 12 PM)
    const peakBlocks = [
      { id: 'lunch', name: 'Lunch Rush', time: '12:00 PM – 2:59 PM', icon: '#icon-utensils', sales: 0, count: 0, pax: 0 },
      { id: 'afternoon', name: 'Afternoon', time: '3:00 PM – 5:59 PM', icon: '#icon-clock', sales: 0, count: 0, pax: 0 },
      { id: 'dinner', name: 'Dinner Peak', time: '6:00 PM – 12:00 AM', icon: '#icon-pulse', sales: 0, count: 0, pax: 0 },
    ];

    const topMap = new Map();
    const addTopItem = (name, qty, revenue) => {
      if (revenue <= 0 && qty <= 0) return;
      const existing = topMap.get(name);
      if (existing) {
        existing.quantity += qty;
        existing.revenue += revenue;
      } else {
        topMap.set(name, { name, quantity: qty, revenue });
      }
    };

    const isTxInSelectedPeriod = (parts) => {
      if (period === 'today') return parts.dateStr === todayStr;
      if (period === 'month') return parts.dateStr >= monthStartStr && parts.dateStr <= todayStr;
      if (period === 'year') return parts.year === currentYear;
      return parts.dateStr >= weekStartStr && parts.dateStr <= todayStr;
    };

    for (const tx of txRows || []) {
      if (isIgnoredTransactionStatus(tx.status)) continue;

      const dt = pickTxDate(tx);
      if (!dt) continue;
      const parts = getManilaParts(dt);
      const amount = getTxCategoryAmount(tx);

      if (parts.dateStr === todayStr) {
        todaySales += amount;
        if (category === 'all' || amount > 0) todayCount += 1;
      }
      if (parts.dateStr >= weekStartStr && parts.dateStr <= todayStr) {
        weekSales += amount;
        if (category === 'all' || amount > 0) weekCount += 1;
      }
      if (parts.dateStr >= monthStartStr && parts.dateStr <= todayStr) {
        monthSales += amount;
        if (category === 'all' || amount > 0) monthCount += 1;
      }

      if (!isTxInSelectedPeriod(parts)) continue;

      if (category === 'all' || amount > 0) {
        periodTxCount += 1;
        const pax = tx.queue_id ? paxByQueueId.get(Number(tx.queue_id)) || 1 : 1;
        periodCustomers += pax;
      }

      // Add to trend bucket
      if (period === 'today') {
        const slotKey =
          parts.hour >= 12
            ? String(Math.floor(parts.hour / 2) * 2)
            : parts.hour < 2
              ? '0'
              : null;
        const b = slotKey ? bucketMap.get(slotKey) : null;
        if (b) b.value += amount;
      } else if (period === 'month') {
        const diffDays = Math.floor(
          (new Date(`${parts.dateStr}T00:00:00+08:00`).getTime() -
            new Date(`${monthStartStr}T00:00:00+08:00`).getTime()) /
            86400000
        );
        const idx = Math.min(5, Math.max(0, Math.floor(diffDays / 5)));
        const b = bucketMap.get(String(idx));
        if (b) b.value += amount;
      } else if (period === 'year') {
        const b = bucketMap.get(parts.yearMonth);
        if (b) b.value += amount;
      } else {
        const b = bucketMap.get(parts.dateStr);
        if (b) b.value += amount;
      }

      // Add to peak block (ranked by number of 199 orders)
      if (amount > 0 || category === 'all') {
        let blockIdx = 2; // dinner/late
        if (parts.hour >= 12 && parts.hour < 15) blockIdx = 0;
        else if (parts.hour >= 15 && parts.hour < 18) blockIdx = 1;
        const baseAmt =
          Number(tx.base_total) > 0
            ? Number(tx.base_total)
            : Math.max(
                0,
                pickTxTotal(tx) -
                  (Number(tx.addons_total) || 0) -
                  (Number(tx.penalty_total) || 0)
              );
        const unli199Orders = Math.max(0, Math.round(baseAmt / basePaxPrice));
        peakBlocks[blockIdx].sales += amount;
        peakBlocks[blockIdx].count += 1;
        peakBlocks[blockIdx].pax += unli199Orders;
      }

      // Add to Top Selling breakdown
      if (category === 'all' || category === 'Unli 199') {
        const baseAmt =
          Number(tx.base_total) > 0
            ? Number(tx.base_total)
            : category === 'Unli 199'
              ? amount
              : 0;
        const pax = tx.queue_id ? paxByQueueId.get(Number(tx.queue_id)) || 1 : 1;
        if (baseAmt > 0) {
          addTopItem('Unli 199 Base', pax, baseAmt);
        }
      }
      if (category === 'all' || category === 'Overtime Penalties') {
        const penAmt = Number(tx.penalty_total) || 0;
        if (penAmt > 0) {
          addTopItem('Overtime Penalties', 1, penAmt);
        }
      }
      if (category !== 'Unli 199' && category !== 'Overtime Penalties') {
        const linkedOrders = ordersByTxId.get(Number(tx.transaction_id)) || [];
        for (const ord of linkedOrders) {
          for (const item of ord.tbl_OrderItem || []) {
            const catName = String(item.tbl_MenuItem?.tbl_MenuCategory?.category_type || '').trim();
            if (category !== 'all' && catName.toLowerCase() !== category.toLowerCase()) continue;
            const qty = Number(item.quantity) || 0;
            const rev = (Number(item.price_at_order) || 0) * qty;
            const itemName = item.tbl_MenuItem?.item_name || `Item #${item.menu_item_id}`;
            addTopItem(itemName, qty, rev);
          }
        }
      }
    }

    const topSelling = [...topMap.values()]
      .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity)
      .slice(0, 6);

    const maxPeakPax = Math.max(...peakBlocks.map((b) => b.pax), 0);
    const enrichedPeakBlocks = peakBlocks.map((b) => ({
      ...b,
      isPeak: maxPeakPax > 0 && b.pax === maxPeakPax,
    }));
    const peakWinner = enrichedPeakBlocks.find((b) => b.isPeak)?.name || 'No data';

    const periodTotal = buckets.reduce((sum, b) => sum + b.value, 0);

    return NextResponse.json({
      categories,
      kpis: {
        todaySales,
        todayCount,
        weekSales,
        weekCount,
        monthSales,
        monthCount,
        totalCustomers: periodCustomers,
        totalTransactions: periodTxCount,
      },
      trend: {
        total: periodTotal,
        points: buckets,
      },
      topSelling,
      peak: {
        peakName: peakWinner,
        blocks: enrichedPeakBlocks,
      },
    });
  } catch (err) {
    console.error('Error in GET /api/owner/sales-analytics:', err);
    return NextResponse.json(
      { message: err.message || 'Failed to load sales analytics.' },
      { status: 500 }
    );
  }
}

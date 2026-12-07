'use client';

import { supabase } from '../lib/supabase/client';
import { useState, useMemo, useEffect, useRef } from 'react';
import {
  calculateOvertimePenalty,
  DEFAULT_BILLING_CONFIG,
} from '../lib/overtimePenalty';
import './order.css';
import './order-responsive.css';

const DEFAULT_CATEGORIES = [
  { id: 'All', label: 'All', icon: '#icon-grid' },
  { id: 'Sides', label: 'Sides', icon: '#icon-sides' },
  { id: 'Drinks', label: 'Drinks', icon: '#icon-drink' },
  { id: 'Desserts', label: 'Desserts', icon: '#icon-dessert' },
];

const ASSISTANCE_REASONS = [
  'Gas / Burner Refill',
  'Other',
];

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getItemEmoji(item) {
  const cat = String(item.category_name || '').toLowerCase();
  const name = String(item.item_name || '').toLowerCase();
  if (cat.includes('meat') || name.includes('beef') || name.includes('pork')) return '🥩';
  if (cat.includes('drink') || name.includes('tea') || name.includes('soju') || name.includes('lemonade')) return '🥤';
  if (cat.includes('dessert') || name.includes('ice cream')) return '🍨';
  if (name.includes('rice')) return '🍚';
  if (name.includes('cheese')) return '🧀';
  if (name.includes('kimchi')) return '🥬';
  return '🍲';
}

export default function TablesideOrderView({
  tableNumber = 1,
  paxCount = 5,
  remainingTime = '2:00:00',
  timerState = 'normal',
  warningMinutes: _warningMinutes = 10,
  table = null,
  billingConfig = null,
  effectiveNow = null,
  isClosed = false,
  billingOutRequested = false,
  menu = [],
  orders = [],
  cart = [],
  onAddToCart,
  onUpdateCartQuantity,
  onRemoveFromCart,
  onPlaceOrder,
  onRequestBillOut,
  onRequestAssistance = null,
  onRefreshData = null,
}) {
  const [activeNav, setActiveNav] = useState('menu'); // 'menu' | 'orders' | 'bill'
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash'); // 'cash' | 'gcash'
  const [discountType, setDiscountType] = useState(''); // '' | 'Senior' | 'PWD' | 'Both'
  const [seniorRequested,
    setSeniorRequested] =
    useState(false);

  const [pwdRequested,
    setPwdRequested] =
    useState(false);
  const [paymentProof, setPaymentProof] = useState(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'time-warning' | 'time-up' | 'assist-ask' | 'assist-done' | 'assist-completed' | 'pay-confirm' | 'thanks' | 'gcash-upload'
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submittingBillOut, setSubmittingBillOut] = useState(false);
  const [assistReason, setAssistReason] = useState(ASSISTANCE_REASONS[0]);
  const [assistCustomReason, setAssistCustomReason] = useState('');
  const [assistError, setAssistError] = useState('');
  const [submittingAssist, setSubmittingAssist] = useState(false);
  const [acknowledgedCancelledIds, setAcknowledgedCancelledIds] = useState(() => {
    if (typeof window === 'undefined' || !table?.table_id) return [];
    const key = `tableflow_seen_cancelled_${table.table_id}_${table?.current_session_id || 'default'}`;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed.map(Number) : [];
    } catch {
      return [];
    }
  });
  const pendingAssistanceIdsRef = useRef(new Set());
  const shownWarningRef = useRef(false);
  const shownOvertimeRef = useRef(false);

  // Trigger 10-minute warning and overtime penalty pop-ups once per threshold
  useEffect(() => {
    if (billingOutRequested) return;
    if (timerState === 'normal') {
      shownWarningRef.current = false;
      shownOvertimeRef.current = false;
      return;
    }
    if (timerState === 'warning' && !shownWarningRef.current) {
      shownWarningRef.current = true;
      setActiveModal('time-warning');
    } else if (timerState === 'over' && !shownOvertimeRef.current) {
      shownWarningRef.current = true;
      shownOvertimeRef.current = true;
      setActiveModal('time-up');
    }
  }, [timerState, billingOutRequested]);

  // Active menu items strictly from DB (no fake placeholder menu)
  const activeMenu = useMemo(() => {
    return Array.isArray(menu) ? menu : [];
  }, [menu]);

  // Filtered menu items by category and search query
  const filteredMenuItems = useMemo(() => {
    return activeMenu.filter((item) => {
      const matchCat =
        selectedCategory === 'All' ||
        String(item.category_name || '').toLowerCase() === selectedCategory.toLowerCase();
      const matchQuery =
        !searchQuery ||
        String(item.item_name || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [activeMenu, selectedCategory, searchQuery]);

  // Quick-add item to cart (increments if already present) and open right-side order drawer
  const handleQuickAddItem = (item) => {
    if (isClosed) return;
    if (onAddToCart) {
      onAddToCart(item, 1);
    }
    setCartDrawerOpen(true);
  };

  // Flatten all submitted order items
  const submittedItems = useMemo(() => {
    const list = [];
    orders.forEach((order) => {
      (order.items || []).forEach((item) => {
        list.push({
          ...item,
          order_status: order.status,
          order_id: order.order_id,
        });
      });
    });
    return list;
  }, [orders]);

  // Completed submitted items only (used for Bill Out computation)
  const completedItems = useMemo(() => {
    return submittedItems.filter(
      (item) => String(item.order_status || '').trim().toLowerCase() === 'completed'
    );
  }, [submittedItems]);

  // Calculate totals
  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  }, [cart]);

  const cartItemCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }, [cart]);

  const ordersTotal = useMemo(() => {
    return submittedItems
      .filter((item) => String(item.order_status || '').trim().toLowerCase() !== 'cancelled')
      .reduce(
        (sum, item) => sum + (Number(item.price_at_order || item.price) || 0) * (Number(item.quantity) || 1),
        0
      );
  }, [submittedItems]);

  const activeBillingConfig = billingConfig || DEFAULT_BILLING_CONFIG;
  const basePaxPrice = Number(activeBillingConfig.base_pax_price) || DEFAULT_BILLING_CONFIG.base_pax_price;
  const initialOrderTotal = (Number(paxCount) || 0) * basePaxPrice;

  const completedOrdersTotal = useMemo(() => {
    return completedItems.reduce(
      (sum, item) => sum + (Number(item.price_at_order || item.price) || 0) * (Number(item.quantity) || 1),
      0
    );
  }, [completedItems]);

  const overtimePenalty = useMemo(() => {
    return calculateOvertimePenalty({
      startTime: table?.start_time,
      endTime: effectiveNow ?? table?.billing_out_at ?? undefined,
      limitMinutes:
        Number(table?.dining_time_limit) > 0
          ? Number(table.dining_time_limit)
          : activeBillingConfig.dining_limit_minutes,
      pax: Number(paxCount) || 0,
      basePenalty: activeBillingConfig.overtime_penalty,
      intervalPenalty: activeBillingConfig.overtime_interval_penalty,
      intervalMinutes: activeBillingConfig.overtime_interval_minutes,
    });
  }, [table, activeBillingConfig, effectiveNow, paxCount]);

  const billOutGrandTotal = initialOrderTotal + completedOrdersTotal + overtimePenalty.totalPenalty;

  // Handle Place Order
  const handleSendOrder = async () => {
    if (cart.length === 0) return;
    if (isClosed) {
      alert('This table is currently closed for ordering.');
      return;
    }

    setSubmittingOrder(true);
    try {
      if (onPlaceOrder) {
        const ok = await onPlaceOrder();
        if (ok !== false) {
          setCartDrawerOpen(false);
        }
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleRequestAssistance = async () => {
    if (submittingAssist) return;

    const finalReason =
      assistReason === 'Other' ? assistCustomReason.trim() : assistReason;

    if (!finalReason) {
      setAssistError('Please enter your reason for requesting assistance.');
      return;
    }

    setAssistError('');
    setSubmittingAssist(true);
    try {
      if (onRequestAssistance) {
        const result = await onRequestAssistance(finalReason);
        if (!result) {
          setActiveModal(null);
          return;
        }
        if (result?.request_id !== undefined && result?.request_id !== null) {
          pendingAssistanceIdsRef.current.add(result.request_id);
        }
      } else {
        if (!table?.table_id) {
          alert('Table information not found.');
          return;
        }

        const { data: insertedRequest, error } = await supabase
          .from('tbl_AssistanceRequest')
          .insert({
            table_id: table.table_id,
            request_type: finalReason,
            status: 'Pending',
          })
          .select('request_id')
          .single();

        if (error) {
          console.error(error);
          alert(error.message || 'Unable to send assistance request.');
          return;
        }

        if (insertedRequest?.request_id !== undefined && insertedRequest?.request_id !== null) {
          pendingAssistanceIdsRef.current.add(insertedRequest.request_id);
        }
      }

      setAssistReason(ASSISTANCE_REASONS[0]);
      setAssistCustomReason('');
      setActiveModal('assist-done');
    } catch (err) {
      console.error(err);
      alert('Network error while requesting assistance.');
    } finally {
      setSubmittingAssist(false);
    }
  };

  const tableId = table?.table_id ?? null;

  useEffect(() => {
    if (!tableId || isClosed) return;

    let cancelled = false;

    const syncPendingAssistance = async () => {
      try {
        const { data, error } = await supabase
          .from('tbl_AssistanceRequest')
          .select('request_id, status')
          .eq('table_id', tableId);

        if (cancelled || error) return;

        const rows = Array.isArray(data) ? data : [];
        const activePendingIds = new Set(
          rows
            .filter((r) => String(r.status || 'Pending').toLowerCase() === 'pending')
            .map((r) => r.request_id)
        );

        const completedViaStatus = rows.some(
          (r) =>
            pendingAssistanceIdsRef.current.has(r.request_id) &&
            String(r.status || '').toLowerCase() === 'completed'
        );

        const resolvedViaDelete = Array.from(pendingAssistanceIdsRef.current).some(
          (id) => !rows.some((r) => r.request_id === id)
        );

        pendingAssistanceIdsRef.current = activePendingIds;

        if (completedViaStatus || resolvedViaDelete) {
          setActiveModal('assist-completed');
        }
      } catch {
        // Ignore transient polling errors
      }
    };

    syncPendingAssistance();

    const channel = supabase
      .channel(`tableside-assistance-${tableId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tbl_AssistanceRequest',
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new?.table_id === tableId) {
            if (String(payload.new?.status || 'Pending').toLowerCase() === 'pending') {
              pendingAssistanceIdsRef.current.add(payload.new.request_id);
            }
          } else if (payload.eventType === 'UPDATE' && payload.new?.table_id === tableId) {
            if (String(payload.new?.status || '').toLowerCase() === 'completed') {
              pendingAssistanceIdsRef.current.delete(payload.new.request_id);
              setActiveModal('assist-completed');
            }
          } else if (payload.eventType === 'DELETE') {
            const deletedId = payload.old?.request_id;
            if (
              (deletedId && pendingAssistanceIdsRef.current.has(deletedId)) ||
              payload.old?.table_id === tableId
            ) {
              if (deletedId) pendingAssistanceIdsRef.current.delete(deletedId);
              setActiveModal('assist-completed');
            }
          }
        }
      )
      .subscribe();

    const poll = setInterval(syncPendingAssistance, 3000);

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [tableId, isClosed]);

  // Listen for order status updates (e.g. Waiter cancelling an out-of-stock order/item)
  useEffect(() => {
    if (!tableId) return;
    const channel = supabase
      .channel(`tableside-orders-${tableId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tbl_Order',
          filter: `table_id=eq.${tableId}`,
        },
        () => {
          if (onRefreshData) onRefreshData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tableId, onRefreshData]);

  // Derive unacknowledged cancelled orders so the popup shows automatically without extra effect state
  const cancelledNotice = useMemo(() => {
    if (!tableId || !Array.isArray(orders) || orders.length === 0) return null;

    const storageKey = `tableflow_seen_cancelled_${tableId}_${table?.current_session_id || 'default'}`;
    let storedIds = [];
    if (typeof window !== 'undefined') {
      try {
        const parsed = JSON.parse(localStorage.getItem(storageKey) || '[]');
        if (Array.isArray(parsed)) storedIds = parsed.map(Number);
      } catch {
        storedIds = [];
      }
    }
    const seenSet = new Set([...storedIds, ...acknowledgedCancelledIds]);

    const unacknowledged = orders.filter(
      (o) =>
        String(o.status || '').trim().toLowerCase() === 'cancelled' &&
        !seenSet.has(Number(o.order_id))
    );
    if (unacknowledged.length === 0) return null;

    const itemNames = [];
    const orderIds = [];
    for (const ord of unacknowledged) {
      orderIds.push(Number(ord.order_id));
      for (const it of ord.items || []) {
        const name = String(it.name || it.item_name || '').trim();
        if (name && !itemNames.includes(name)) {
          itemNames.push(name);
        }
      }
    }

    return {
      orderIds,
      itemsText: itemNames.length > 0 ? itemNames.join(', ') : 'your items',
    };
  }, [orders, tableId, table?.current_session_id, acknowledgedCancelledIds]);

  const acknowledgeCancelledOrder = () => {
    if (cancelledNotice?.orderIds?.length && tableId) {
      const storageKey = `tableflow_seen_cancelled_${tableId}_${table?.current_session_id || 'default'}`;
      const merged = Array.from(new Set([...acknowledgedCancelledIds, ...cancelledNotice.orderIds]));
      setAcknowledgedCancelledIds(merged);
      try {
        localStorage.setItem(storageKey, JSON.stringify(merged));
      } catch {
        // Ignore storage quota errors
      }
    }
  };
  async function uploadPaymentProof() {

    if (!paymentProof) return null;

    const fileName =
      `${Date.now()}-${paymentProof.name}`;

    const { error } = await supabase.storage
      .from('payment-proofs')
      .upload(fileName, paymentProof);

    if (error) {
      throw error;
    }

    const { data } = supabase.storage
      .from('payment-proofs')
      .getPublicUrl(fileName);

    return data.publicUrl;
  }
  async function handleReceiptUpload() {

    try {

      if (!paymentProof) {

        alert(
          'Please select a receipt.'
        );

        return;
      }

      setUploadingProof(true);

      const proofUrl =
        await uploadPaymentProof();

      const ok =
        await onRequestBillOut?.(
          'gcash',
          proofUrl,
          discountType
        );

      if (ok !== false) {

        setActiveModal('thanks');
      }

    } catch (error) {

      console.error(error);

      alert(
        'Upload failed.'
      );

    } finally {

      setUploadingProof(false);
    }
  }
  return (
    <div>
      {/* ICON LIBRARY */}
      <svg className="icon-sprite" aria-hidden="true">
        <symbol id="icon-flame" viewBox="6.5 1 11 16">
          <path
            fill="currentColor"
            stroke="none"
            d="M12 1.5c.6 3.2 4.5 5.4 4.5 10a4.5 4.5 0 0 1-9 0c0-1.7.7-3 1.8-4 .1 1.2.6 2 1.4 2.4C10.5 7.5 10.8 4.2 12 1.5z"
          />
        </symbol>
        <symbol id="icon-home" viewBox="0 0 24 24">
          <path d="M3 11.5 12 3l9 8.5M5.5 10v10.5h4.5v-6h4v6h4.5V10" />
        </symbol>
        <symbol id="icon-cart" viewBox="0 0 24 24">
          <path d="M3 4h2.3l2.4 11.5h10.6l2-8.5H6.2" />
          <circle cx="9.5" cy="19.5" r="1.4" />
          <circle cx="17" cy="19.5" r="1.4" />
        </symbol>
        <symbol id="icon-bell" viewBox="0 0 24 24">
          <path d="M3.5 18.5h17M5 18.5a7 7 0 0 1 14 0M12 8.5v-2M10 6.5h4" />
        </symbol>
        <symbol id="icon-table" viewBox="0 0 24 24">
          <path d="M3 9h18M5 9v9.5M19 9v9.5M7 9V6h10v3" />
        </symbol>
        <symbol id="icon-people" viewBox="0 0 24 24">
          <circle cx="9" cy="8" r="3" />
          <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16.5 11a2.5 2.5 0 1 0 0-5M17 14c2.5.2 4 2.2 4 5.5" />
        </symbol>
        <symbol id="icon-clock" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 6.5V12l3.5 2" />
        </symbol>
        <symbol id="icon-grid" viewBox="0 0 24 24">
          <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
        </symbol>
        <symbol id="icon-drink" viewBox="0 0 24 24">
          <path d="M6.5 8h11l-1.4 12.5H7.9zM6.8 12h10.4M13 8l2-5.5" />
        </symbol>
        <symbol id="icon-dessert" viewBox="0 0 24 24">
          <path d="M7.5 10.5a4.5 4.5 0 0 1 9 0zM7 10.5h10L12 21.5z" />
        </symbol>
        <symbol id="icon-sides" viewBox="0 0 24 24">
          <path d="M3 12h18a9 9 0 0 1-18 0zM8 8c0-1.6 1.2-1.6 1.2-3.2M13 8c0-1.6 1.2-1.6 1.2-3.2" />
        </symbol>
        <symbol id="icon-search" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 5 5" />
        </symbol>
        <symbol id="icon-plus" viewBox="0 0 24 24">
          <path d="M12 5v14M5 12h14" />
        </symbol>
        <symbol id="icon-minus" viewBox="0 0 24 24">
          <path d="M5 12h14" />
        </symbol>
        <symbol id="icon-receipt" viewBox="0 0 24 24">
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
        </symbol>
        <symbol id="icon-card" viewBox="0 0 24 24">
          <rect x="3" y="5.5" width="18" height="13" rx="2" />
          <path d="M3 10h18M6.5 15h3.5" />
        </symbol>
        <symbol id="icon-cash" viewBox="0 0 24 24">
          <rect x="3" y="6.5" width="18" height="11" rx="1.5" />
          <circle cx="12" cy="12" r="2.6" />
        </symbol>
        <symbol id="icon-gcash" viewBox="0 0 24 24">
          <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M9 9h2v2H9zM13 9h2v2h-2zM9 13h2v2H9zM13 13h2v2h-2z" />
        </symbol>
        <symbol id="icon-info" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5.5M12 7.8h.01" />
        </symbol>
        <symbol id="icon-check-circle" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="11" fill="currentColor" stroke="none" />
          <path d="m7 12.5 3.2 3.2L17 8.8" stroke="#ffffff" strokeWidth="2.4" />
        </symbol>
        <symbol id="icon-trash" viewBox="0 0 24 24">
          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
        </symbol>
      </svg>

      <div className={`app ${cartDrawerOpen ? 'app--drawer-open' : ''}`}>
        {/* TOP BAR */}
        <header className="topbar">
          <div className="brand">
            <svg className="icon brand-flame">
              <use href="#icon-flame" />
            </svg>
            <div className="brand-text">
              <div className="brand-name">
                UNLTD <span>199</span>
              </div>
              <div className="brand-sub">Samgyupsal Korean Grill House</div>
            </div>
          </div>

          <div className="topbar-info">
            <span className="info-item">
              <svg className="icon">
                <use href="#icon-table" />
              </svg>
              Table no. <span id="table-number">{tableNumber}</span>
              {table?.customer_name ? (
                <span style={{ opacity: 0.9, fontWeight: 600 }}> · {table.customer_name}</span>
              ) : null}
            </span>
            <span className="info-item">
              <svg className="icon">
                <use href="#icon-people" />
              </svg>
              <span id="pax-count">{paxCount}</span> pax
            </span>
            <span className="info-divider" />
            <span
              className={`info-item info-item--timer ${
                timerState === 'over'
                  ? 'timer--over'
                  : timerState === 'warning'
                    ? 'timer--warning'
                    : ''
              }`.trim()}
            >
              <svg className="icon icon--large">
                <use href="#icon-clock" />
              </svg>
              <span className="timer-text">
                <strong id="time-remaining">{remainingTime}</strong>
                <small>Remaining Time</small>
              </span>
            </span>
          </div>
        </header>

        <div className="app-body">
          {/* SIDE MENU */}
          <nav className="sidebar" aria-label="Main menu">
            <button
              type="button"
              className={`nav-button ${activeNav === 'menu' ? 'nav-button--active' : ''}`}
              data-nav="menu"
              onClick={() => setActiveNav('menu')}
            >
              <svg className="icon">
                <use href="#icon-home" />
              </svg>
              <span>Menu</span>
            </button>

            <button
              type="button"
              className={`nav-button ${activeNav === 'orders' ? 'nav-button--active' : ''}`}
              data-nav="orders"
              onClick={() => setActiveNav('orders')}
            >
              <svg className="icon">
                <use href="#icon-cart" />
              </svg>
              <span>My Orders</span>
            </button>

            <button
              type="button"
              className={`nav-button ${activeNav === 'assistance' ? 'nav-button--active' : ''}`}
              data-nav="assistance"
              onClick={() => setActiveModal('assist-ask')}
            >
              <svg className="icon">
                <use href="#icon-bell" />
              </svg>
              <span>Assistance</span>
            </button>

            <button
              type="button"
              className={`nav-button ${activeNav === 'bill' ? 'nav-button--active' : ''}`}
              data-nav="bill"
              onClick={() => setActiveNav('bill')}
            >
              <svg className="icon">
                <use href="#icon-receipt" />
              </svg>
              <span>Bill Out</span>
            </button>
          </nav>

          <main className="content">
            {/* VIEW 1: MENU */}
            <section className="view" id="view-menu" hidden={activeNav !== 'menu'}>
              <div className="menu-toolbar">
                <div className="category-tabs" id="category-tabs">
                  {DEFAULT_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`category-tab ${selectedCategory === cat.id ? 'category-tab--active' : ''}`}
                      data-category={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                    >
                      <svg className="icon">
                        <use href={cat.icon} />
                      </svg>{' '}
                      {cat.label}
                    </button>
                  ))}
                </div>

                <label className="search-box">
                  <svg className="icon">
                    <use href="#icon-search" />
                  </svg>
                  <input
                    type="search"
                    id="search-input"
                    placeholder="Search menu item..."
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </label>
              </div>

              {/* Requirement 4: Closed Banner when table status is closed */}
              {isClosed && (
                <p className="closed-banner" id="closed-banner">
                  ⚠️ Ordering for Table {tableNumber} is currently closed. Please contact staff for assistance.
                </p>
              )}

              <div className={`menu-grid ${isClosed ? 'menu-grid--closed' : ''}`} id="menu-grid">
                {filteredMenuItems.map((item) => (
                  <div
                    key={item.menu_item_id}
                    className="menu-card"
                    onClick={() => handleQuickAddItem(item)}
                  >
                    <div className="item-image item-image--card">
                      {item.image ? (
                        <img src={item.image} alt={item.item_name} />
                      ) : (
                        <span className="item-emoji">{getItemEmoji(item)}</span>
                      )}
                    </div>
                    <div className="menu-card-footer">
                      <div>
                        <div className="menu-card-name">{item.item_name}</div>
                        <div className="menu-card-price">{formatPeso(item.price)}</div>
                      </div>
                      <button
                        type="button"
                        className="add-button"
                        aria-label={`Add ${item.item_name} to order`}
                        disabled={isClosed}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickAddItem(item);
                        }}
                      >
                        <svg className="icon">
                          <use href="#icon-plus" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {filteredMenuItems.length === 0 && (
                <p className="empty-message" id="menu-empty">
                  No menu items found.
                </p>
              )}
            </section>

            {/* VIEW 2: MY ORDERS */}
            <section className="view" id="view-orders" hidden={activeNav !== 'orders'}>
              <div className="panel">
                <h2 className="panel-title">
                  <svg className="icon icon--large">
                    <use href="#icon-cart" />
                  </svg>
                  My Orders
                </h2>

                <h3 style={{ fontSize: '1.1rem', color: '#2a1a14', fontWeight: 700, marginBottom: '10px' }}>
                  📋 Orders Placed
                </h3>

                <div className="orders-row orders-row--head">
                  <span>Item</span>
                  <span className="cell-center">Qty</span>
                  <span>Status</span>
                  <span>Price</span>
                  <span>Total</span>
                </div>

                <div id="orders-list">
                  {submittedItems.map((item, idx) => (
                    <div key={idx} className="orders-row orders-row--item">
                      <div className="item-cell">
                        <div className="item-cell-name">{item.name}</div>
                      </div>
                      <span className="cell-center">{item.quantity}</span>
                      <div>
                        <span className="status-label">{item.order_status || 'Pending'}</span>
                      </div>
                      <div>{formatPeso(item.price_at_order || item.price)}</div>
                      <div>{formatPeso((item.price_at_order || item.price) * item.quantity)}</div>
                    </div>
                  ))}
                </div>

                {submittedItems.length === 0 && (
                  <p className="empty-message" id="orders-empty">
                    You have not ordered anything yet.
                  </p>
                )}

                <div className="total-box">
                  <span>Grand Total</span>
                  <span id="orders-total">{formatPeso(ordersTotal)}</span>
                </div>
              </div>
            </section>

            {/* VIEW 3: BILL OUT */}
            <section className="view" id="view-bill" hidden={activeNav !== 'bill'}>
              <div className="panel">
                <div className="bill-heading">
                  <svg className="icon icon--large">
                    <use href="#icon-receipt" />
                  </svg>
                  <div>
                    <h2 className="panel-title panel-title--small" id="bill-title">
                      Confirm Billing Out
                    </h2>
                    <p className="panel-subtitle" id="bill-subtitle">
                      Please review the details before proceeding.
                    </p>
                  </div>
                </div>

                <div className="bill-layout">
                  <div className="bill-box">
                    <h3 className="box-title">Order Summary</h3>

                    <div className="orders-row orders-row--head orders-row--bill">
                      <span>Item</span>
                      <span className="cell-center">Qty</span>
                      <span>Price</span>
                      <span>Total</span>
                    </div>
                    <div id="bill-list">
                      <div className="orders-row orders-row--item orders-row--bill">
                        <div className="item-cell">
                          <div className="item-cell-name">Unlimited {basePaxPrice} Samgyupsal</div>
                        </div>
                        <span className="cell-center">{paxCount}</span>
                        <div>{formatPeso(basePaxPrice)}</div>
                        <div><strong>{formatPeso(initialOrderTotal)}</strong></div>
                      </div>
                      {completedItems.map((item, idx) => {
                        const unitPrice = Number(item.price_at_order || item.price) || 0;
                        const itemQty = Number(item.quantity) || 1;
                        return (
                          <div key={idx} className="orders-row orders-row--item orders-row--bill">
                            <div className="item-cell">
                              <div className="item-cell-name">{item.name}</div>
                            </div>
                            <span className="cell-center">{itemQty}</span>
                            <div>{formatPeso(unitPrice)}</div>
                            <div><strong>{formatPeso(unitPrice * itemQty)}</strong></div>
                          </div>
                        );
                      })}
                      {overtimePenalty.lineItems.map((penalty) => (
                        <div key={penalty.key} className="orders-row orders-row--item orders-row--bill">
                          <div className="item-cell">
                            <div className="item-cell-name">{penalty.name}</div>
                          </div>
                          <span className="cell-center">{penalty.quantity}</span>
                          <div>{formatPeso(penalty.unitPrice)}</div>
                          <div><strong>{formatPeso(penalty.subtotal)}</strong></div>
                        </div>
                      ))}
                    </div>

                    <div className="total-box">
                      <span>Grand Total</span>
                      <span id="bill-total">{formatPeso(billOutGrandTotal)}</span>
                    </div>
                  </div>

                  <div className="bill-box">
                    <h3 className="box-title">
                      <svg className="icon">
                        <use href="#icon-card" />
                      </svg>
                      Payment Method
                    </h3>

                    <div id="payment-choose">
                      <div className="payment-options">
                        <button
                          type="button"
                          className={`payment-option payment-option--cash ${paymentMethod === 'cash' ? 'payment-option--selected' : ''}`}
                          data-payment="cash"
                          aria-pressed={paymentMethod === 'cash'}
                          onClick={() => setPaymentMethod('cash')}
                        >
                          <svg className="icon">
                            <use href="#icon-cash" />
                          </svg>{' '}
                          Cash
                        </button>
                        <button
                          type="button"
                          className={`payment-option payment-option--gcash ${paymentMethod === 'gcash' ? 'payment-option--selected' : ''}`}
                          data-payment="gcash"
                          aria-pressed={paymentMethod === 'gcash'}
                          onClick={() => setPaymentMethod('gcash')}
                        >
                          <svg className="icon">
                            <use href="#icon-gcash" />
                          </svg>{' '}
                          GCash
                        </button>
                      </div>
                      <div
                        style={{
                          marginTop: '15px',
                        }}
                      >

                        <strong>
                          Discount
                        </strong>

                        <div
                          style={{
                            marginTop: '10px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                          }}
                        >

                          <label>
                            <input
                              type="radio"
                              name="discount"
                              value=""
                              checked={discountType === ''}
                              onChange={() =>
                                setDiscountType('')
                              }
                            />

                            {' '}
                            None
                          </label>

                          <label>
                            <input
                              type="radio"
                              name="discount"
                              value="Senior"
                              checked={discountType === 'Senior'}
                              onChange={() =>
                                setDiscountType(
                                  'Senior'
                                )
                              }
                            />

                            {' '}
                            Senior Citizen
                          </label>

                          <label>
                            <input
                              type="radio"
                              name="discount"
                              value="PWD"
                              checked={discountType === 'PWD'}
                              onChange={() =>
                                setDiscountType(
                                  'PWD'
                                )
                              }
                            />

                            {' '}
                            PWD
                          </label>

                          <label>
                            <input
                              type="radio"
                              name="discount"
                              value="Both"
                              checked={discountType === 'Both'}
                              onChange={() => setDiscountType('Both')}
                            />

                            {' '}
                            Both PWD and Senior Citizen
                          </label>

                        </div>

                        {discountType && (

                          <p
                            style={{
                              marginTop: '10px',
                              color: '#b45309',
                              fontSize: '0.9rem',
                            }}
                          >
                            Please present your
                            {' '}
                            {discountType === 'Both' ? 'PWD and Senior Citizen' : discountType}
                            {' '}
                            ID to the cashier
                            for verification.
                          </p>

                        )}

                      </div>
                    </div>

                    <div className="request-status" id="payment-status">
                      <div className="request-status-row">
                        <span>Method:</span>
                        <strong id="status-method">
                          {paymentMethod === 'gcash' ? 'GCash' : 'Cash'}
                        </strong>
                      </div>
                    </div>

                    <div className="payment-note">
                      <svg className="icon">
                        <use href="#icon-info" />
                      </svg>
                      <p id="payment-note-text">
                        {paymentMethod === 'gcash'
                          ? discountType
                            ? 'After billing out, the cashier will manually verify your discount ID(s) and update your bill. Once updated, the cashier will show the printed GCash QR code and you can upload your GCash invoice screenshot.'
                            : 'Please have your GCash app ready. The cashier will present the printed QR code upon bill-out so you can pay and upload your GCash invoice screenshot.'
                          : 'Please prepare the exact cash amount if possible. Staff will collect payment at your table.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="button button--primary button--full"
                      id="proceed-button"
                      disabled={billingOutRequested}
                      onClick={() => setActiveModal('pay-confirm')}
                    >
                      {billingOutRequested ? 'Bill Out Ping Sent' : 'Request Bill Out'}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* RIGHT-SIDE ORDER DRAWER */}
      <aside
        className={`order-drawer ${cartDrawerOpen ? 'order-drawer--open' : ''}`}
        id="order-drawer"
        aria-label="Current Order"
        aria-hidden={!cartDrawerOpen}
      >
        <div className="order-drawer-head">
          <div>
            <h2 className="order-drawer-title">Your Order</h2>
            <p className="order-drawer-sub">
              {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            className="order-drawer-close"
            aria-label="Close order drawer"
            onClick={() => setCartDrawerOpen(false)}
          >
            ✕
          </button>
        </div>

        <div className="order-drawer-body">
          {cart.length === 0 ? (
            <p className="empty-message" style={{ marginTop: '24px' }}>
              Tap any menu item to add it to your order.
            </p>
          ) : (
            cart.map((item) => (
              <div key={item.menu_item_id} className="order-drawer-item">
                <div className="order-drawer-item-info">
                  <div className="order-drawer-item-name">{item.item_name}</div>
                  <div className="order-drawer-item-price">
                    {formatPeso(item.price)} each
                  </div>
                </div>
                <div className="order-drawer-item-controls">
                  <div className="order-drawer-stepper">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.item_name} quantity`}
                      onClick={() =>
                        onUpdateCartQuantity?.(item.menu_item_id, item.quantity - 1)
                      }
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Increase ${item.item_name} quantity`}
                      onClick={() =>
                        onUpdateCartQuantity?.(item.menu_item_id, item.quantity + 1)
                      }
                    >
                      +
                    </button>
                  </div>
                  <div className="order-drawer-item-total">
                    {formatPeso(item.price * item.quantity)}
                  </div>
                  <button
                    type="button"
                    className="order-drawer-remove"
                    aria-label={`Remove ${item.item_name}`}
                    onClick={() => onRemoveFromCart?.(item.menu_item_id)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="order-drawer-foot">
          <div className="order-drawer-total">
            <span>Total</span>
            <strong>{formatPeso(cartTotal)}</strong>
          </div>
          <button
            type="button"
            className="button button--primary order-drawer-send"
            disabled={submittingOrder || cart.length === 0 || isClosed}
            onClick={handleSendOrder}
          >
            {submittingOrder ? 'Sending...' : 'Send Order'}
          </button>
        </div>
      </aside>

      {/* FLOATING RE-OPEN DRAWER BUTTON */}
      {!cartDrawerOpen && cart.length > 0 && (
        <button
          type="button"
          className="order-drawer-fab"
          id="order-drawer-fab"
          aria-label={`Open your order (${cartItemCount} ${cartItemCount === 1 ? 'item' : 'items'})`}
          onClick={() => setCartDrawerOpen(true)}
        >
          <svg className="icon">
            <use href="#icon-cart" />
          </svg>
          <span className="order-drawer-fab-badge">{cartItemCount}</span>
        </button>
      )}

      {/* POP-UPS */}
      <div className="modal-overlay" id="modal-overlay" hidden={!activeModal && !cancelledNotice}>
        {/* TIME WARNING MODAL */}
        <section
          className="modal"
          id="modal-time-warning"
          role="dialog"
          aria-modal="true"
          aria-labelledby="time-warning-title"
          hidden={activeModal !== 'time-warning'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge icon--alert">
              <use href="#icon-clock" />
            </svg>
            <h2 className="modal-title" id="time-warning-title">
              10 minutes remaining
            </h2>
            <p className="modal-text">
              To avoid penalties, please bill out before the timer reaches 0
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--primary"
                id="time-warning-ok-button"
                onClick={() => setActiveModal(null)}
              >
                OK
              </button>
            </div>
          </div>
        </section>

        {/* TIME UP MODAL */}
        <section
          className="modal"
          id="modal-time-up"
          role="dialog"
          aria-modal="true"
          aria-labelledby="time-up-title"
          hidden={activeModal !== 'time-up'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge icon--alert icon--alert-over">
              <use href="#icon-clock" />
            </svg>
            <h2 className="modal-title" id="time-up-title">
              Overtime Penalties Applied
            </h2>
            <p className="modal-text">
              Further penalties will be applied for every 30 minutes past the limit
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="time-up-ok-button"
                onClick={() => setActiveModal(null)}
              >
                OK
              </button>
              <button
                type="button"
                className="button button--primary"
                id="time-up-bill-button"
                onClick={() => {
                  setActiveModal(null);
                  setActiveNav('bill');
                }}
              >
                Bill Out
              </button>
            </div>
          </div>
        </section>

        {/* ORDER CANCELLED MODAL */}
        <section
          className="modal"
          id="modal-order-cancelled"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-cancelled-title"
          hidden={!cancelledNotice || Boolean(activeModal)}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge icon--alert icon--alert-over">
              <use href="#icon-clock" />
            </svg>
            <h2 className="modal-title" id="order-cancelled-title">
              Order Cancelled
            </h2>
            <p className="modal-text">
              Your order for <strong>{cancelledNotice?.itemsText || 'your items'}</strong> has been cancelled. Item has ran out of stock. Sorry for the inconvenience and thank you for understanding
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--primary"
                id="order-cancelled-ok-button"
                onClick={acknowledgeCancelledOrder}
              >
                OK
              </button>
            </div>
          </div>
        </section>

        {/* ASSISTANCE ASK MODAL */}
        <section
          className="modal"
          id="modal-assist-ask"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assist-ask-title"
          hidden={activeModal !== 'assist-ask'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge">
              <use href="#icon-bell" />
            </svg>
            <h2 className="modal-title" id="assist-ask-title">
              Request Assistance
            </h2>
            <p className="modal-text">
              How can our staff help you at Table {tableNumber}?
            </p>

            <div className="assist-reasons" role="radiogroup" aria-label="Assistance reason">
              {ASSISTANCE_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  role="radio"
                  aria-checked={assistReason === reason}
                  className={`assist-reason-btn ${
                    assistReason === reason ? 'assist-reason-btn--active' : ''
                  }`}
                  onClick={() => {
                    setAssistReason(reason);
                    setAssistError('');
                  }}
                >
                  {reason}
                </button>
              ))}
            </div>

            {assistReason === 'Other' && (
              <input
                type="text"
                className="assist-custom-input"
                maxLength={120}
                placeholder="Tell us what you need..."
                value={assistCustomReason}
                onChange={(e) => {
                  setAssistCustomReason(e.target.value);
                  if (assistError) setAssistError('');
                }}
              />
            )}

            {assistError && (
              <p className="assist-error" role="alert">
                {assistError}
              </p>
            )}

            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="assist-no-button"
                disabled={submittingAssist}
                onClick={() => {
                  setAssistError('');
                  setActiveModal(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="assist-yes-button"
                disabled={submittingAssist}
                onClick={handleRequestAssistance}
              >
                {submittingAssist ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </div>
        </section>

        {/* ASSISTANCE CONFIRMATION MODAL */}
        <section
          className="modal"
          id="modal-assist-done"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assist-done-title"
          hidden={activeModal !== 'assist-done'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge">
              <use href="#icon-bell" />
            </svg>
            <h2 className="modal-title" id="assist-done-title">
              Request Assistance
            </h2>
            <p className="modal-text">
              We&apos;ve notified our staff. A server will be at Table {tableNumber} shortly.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--primary"
                id="assist-ok-button"
                onClick={() => setActiveModal(null)}
              >
                OK
              </button>
            </div>
          </div>
        </section>

        {/* ASSISTANCE COMPLETED MODAL */}
        <section
          className="modal"
          id="modal-assist-completed"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assist-completed-title"
          hidden={activeModal !== 'assist-completed'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge">
              <use href="#icon-check-circle" />
            </svg>
            <h2 className="modal-title" id="assist-completed-title">
              Assistance Completed
            </h2>
            <p className="modal-text">
              Your request for assistance has been completed! Thank you for being patient
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--primary"
                id="assist-completed-ok-button"
                onClick={() => setActiveModal(null)}
              >
                OK
              </button>
            </div>
          </div>
        </section>

        {/* PAYMENT CONFIRMATION MODAL */}
        <section
          className="modal"
          id="modal-pay-confirm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-confirm-title"
          hidden={activeModal !== 'pay-confirm'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge">
              <use href="#icon-check-circle" />
            </svg>
            <h2 className="modal-title" id="pay-confirm-title">
              Confirm Payment Method?
            </h2>
            <p className="modal-text">
              Are you sure you want to use{' '}
              <strong id="pay-confirm-method">
                {paymentMethod === 'gcash' ? 'GCash' : 'Cash'}
              </strong>{' '}
              as your payment method for <strong>{formatPeso(billOutGrandTotal)}</strong>?
              {discountType ? (
                <>
                  <br />
                  <span style={{ display: 'inline-block', marginTop: '8px', color: '#9b3d28', fontWeight: 600 }}>
                    Discount applied:{' '}
                    {discountType === 'Both' ? 'PWD & Senior Citizen' : discountType}. Your bill
                    total will be updated after the cashier verifies your ID(s).
                  </span>
                </>
              ) : null}
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="pay-cancel-button"
                disabled={submittingBillOut}
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="pay-confirm-button"
                disabled={submittingBillOut}
                onClick={async () => {
                  if (submittingBillOut) return;
                  setSubmittingBillOut(true);
                  try {
                    if (paymentMethod === 'gcash') {
                      const ok = await onRequestBillOut?.('gcash', null, discountType);
                      if (ok !== false) {
                        setActiveModal(null);
                      }
                      return;
                    }

                    const ok = await onRequestBillOut?.('cash', null, discountType);
                    if (ok !== false) {
                      setActiveModal('thanks');
                    }
                  } finally {
                    setSubmittingBillOut(false);
                  }
                }}
              >
                {submittingBillOut ? 'Sending…' : 'Confirm'}
              </button>
            </div>
          </div>
        </section>
        {/* GCASH UPLOAD MODAL */}

        <section
          className="modal"
          id="modal-gcash-upload"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'gcash-upload'}
        >
          <div className="modal-bar" />

          <div className="modal-body modal-body--center">

            <svg className="icon icon--huge">
              <use href="#icon-gcash" />
            </svg>

            <h2 className="modal-title">
              Upload GCash Receipt
            </h2>

            <p className="modal-text">
              After paying through GCash,
              upload a screenshot of your receipt.
            </p>

            <input
              type="file"
              accept="image/png,image/jpeg,image/jpg"
              onChange={(e) =>
                setPaymentProof(
                  e.target.files?.[0] || null
                )
              }
            />

            {paymentProof && (
              <p
                style={{
                  marginTop: '12px',
                  color: '#228B22',
                  fontWeight: 600
                }}
              >
                Selected: {paymentProof.name}
              </p>
            )}

            <div className="modal-buttons">

              <button
                type="button"
                className="button button--outline"
                onClick={() => {

                  alert(
                    'Please upload your GCash receipt before continuing.'
                  );

                }}
              >
                Upload Later
              </button>

              <button
                type="button"
                className="button button--primary"
                disabled={
                  !paymentProof ||
                  uploadingProof
                }
                onClick={handleReceiptUpload}
              >
                {uploadingProof
                  ? 'Uploading...'
                  : 'Upload Receipt'}
              </button>
            </div>

          </div>
        </section>       
        {/* THANKS MODAL */}
        <section
          className="modal"
          id="modal-thanks"
          role="dialog"
          aria-modal="true"
          aria-labelledby="thanks-title"
          hidden={activeModal !== 'thanks'}
        >
          <div className="modal-bar" />
          <div className="modal-body modal-body--center">
            <svg className="icon icon--huge">
              <use href="#icon-receipt" />
            </svg>
            <h2 className="modal-title" id="thanks-title">
              Bill Out Requested
            </h2>
            <p className="modal-text">
              We&apos;ve sent your bill out request to the cashier for Table {tableNumber}. Total:{' '}
              <strong id="bill-requested-total">{formatPeso(billOutGrandTotal)}</strong> via{' '}
              <strong id="bill-requested-method">
                {paymentMethod === 'gcash' ? 'GCash' : 'Cash'}
              </strong>
              . Please stay at your table. The cashier or server will be with you shortly.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--primary"
                id="bill-requested-ok-button"
                onClick={() => setActiveModal(null)}
              >
                OK
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Toast message container */}
      <div className="toast" id="toast" />
    </div>
  );
}
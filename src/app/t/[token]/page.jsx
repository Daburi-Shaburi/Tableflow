'use client';

import { use, useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '../../../lib/supabase/client';
import TablesideOrderView from '../../../TablesideOrder/TablesideOrderView';
import TableSession from '../../../lib/tableside/models/TableSession';
import BillSentScreen from './BillSentScreen';

const WARNING_MINUTES = 15;
const DEFAULT_LIMIT_MINUTES = 120;

// What the order screen sends -> what we store for the cashier
const DISCOUNT_VALUES = { Senior: 'senior', PWD: 'pwd', Both: 'both' };

function formatRemaining(ms) {
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${ms < 0 ? '-' : ''}${h}:${m}:${s}`;
}

export default function CustomerTablesidePage({ params }) {
  const resolvedParams = use(params);
  const token = resolvedParams?.token;

  const [loading, setLoading] = useState(true);
  const [invalidToken, setInvalidToken] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [tableData, setTableData] = useState(null);
  const [session, setSession] = useState(null);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [toastText, setToastText] = useState('');
  const [transactionEnded, setTransactionEnded] = useState(() => {
    if (typeof window === 'undefined' || !token) return false;
    try {
      return window.sessionStorage.getItem(`tf_tx_ended_${token}`) === '1';
    } catch {
      return false;
    }
  });
  const [endedTableNumber, setEndedTableNumber] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const activeSessionIdRef = useRef(null);
  const wasBillingOutRef = useRef(false);
  const wasOccupiedRef = useRef(false);
  const lastTableNumberRef = useRef(null);

  const markTransactionEnded = useCallback(
    (tableNum = null) => {
      setTransactionEnded(true);
      if (tableNum !== null && tableNum !== undefined) {
        setEndedTableNumber(tableNum);
      } else if (lastTableNumberRef.current !== null) {
        setEndedTableNumber(lastTableNumberRef.current);
      }
      if (typeof window !== 'undefined' && token) {
        try {
          window.sessionStorage.setItem(`tf_tx_ended_${token}`, '1');
        } catch {
          // Ignore storage errors
        }
      }
    },
    [token]
  );

  const clearTransactionEnded = useCallback(() => {
    setTransactionEnded(false);
    if (typeof window !== 'undefined' && token) {
      try {
        window.sessionStorage.removeItem(`tf_tx_ended_${token}`);
      } catch {
        // Ignore storage errors
      }
    }
  }, [token]);

  const showToast = useCallback((msg) => {
    setToastText(msg);
    setTimeout(() => {
      setToastText('');
    }, 3000);
  }, []);

  // Synchronizes browser state & localStorage with authoritative server table/session state
  const applyServerPayload = useCallback(
    (data) => {
      setTableData(data);
      setInvalidToken(false);
      if (data.table?.table_number !== undefined && data.table?.table_number !== null) {
        lastTableNumberRef.current = data.table.table_number;
      }

      // AVAILABLE: table is closed / on standby -> clear any old browser session/cart
      if (!data.isOccupied || !data.sessionId) {
        if (wasBillingOutRef.current || wasOccupiedRef.current) {
          wasBillingOutRef.current = false;
          wasOccupiedRef.current = false;
          markTransactionEnded(data.table?.table_number ?? null);
        }
        TableSession.syncWithServer(token, null);
        activeSessionIdRef.current = null;
        setSession(null);
        setCart([]);
        setOrders([]);
        return;
      }

      // OCCUPIED: synchronize browser session with server's current sessionId
      wasOccupiedRef.current = true;
      wasBillingOutRef.current = Boolean(data.table?.billing_out_ping);
      clearTransactionEnded();
      setOrders(data.orders || []);

      if (activeSessionIdRef.current !== data.sessionId) {
        const synced = TableSession.syncWithServer(token, data.sessionId, data.table.id);
        activeSessionIdRef.current = data.sessionId;
        setSession(synced);
        setCart(synced ? synced.getCart() : []);
      }
    },
    [token, markTransactionEnded, clearTransactionEnded]
  );

  const loadData = useCallback(async () => {
    if (!token) {
      setInvalidToken(true);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/tableside/${token}`, { cache: 'no-store' });
      const data = await res.json();

      if (!res.ok || !data.valid) {
        TableSession.clearStorage(token);
        activeSessionIdRef.current = null;
        if (wasBillingOutRef.current || wasOccupiedRef.current) {
          wasBillingOutRef.current = false;
          wasOccupiedRef.current = false;
          markTransactionEnded(lastTableNumberRef.current);
          return;
        }
        setInvalidToken(true);
        setErrorMessage(data.message || 'Invalid table link.');
        return;
      }

      applyServerPayload(data);
    } catch (err) {
      console.error('Error loading tableside data:', err);
      setInvalidToken(true);
      setErrorMessage('Unable to load table information. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [token, applyServerPayload, markTransactionEnded]);

  useEffect(() => {
    let ignore = false;

    async function init() {
      if (!token) {
        setInvalidToken(true);
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(`/api/tableside/${token}`, { cache: 'no-store' });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok || !data.valid) {
          TableSession.clearStorage(token);
          activeSessionIdRef.current = null;
          setInvalidToken(true);
          setErrorMessage(data.message || 'Invalid table link.');
          return;
        }

        applyServerPayload(data);
      } catch (err) {
        if (!ignore) {
          console.error('Error loading tableside data:', err);
          setInvalidToken(true);
          setErrorMessage('Unable to load table information. Please try again.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    init();

    // Keep table status, timer start_time, and session synchronized
    const poll = setInterval(() => {
      if (!ignore) {
        loadData();
      }
    }, 6000);

    // 1-second live countdown tick matching Front Desk
    const tick = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      ignore = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [token, applyServerPayload, loadData]);

  // Listen in real time for Cashier payment completion while waiting for bill-out
  const waitingTableId = tableData?.isOccupied && tableData?.table?.billing_out_ping
    ? tableData.table.id
    : null;

  useEffect(() => {
    if (!waitingTableId) return;

    const channel = supabase
      .channel(`tableside-bill-status-${waitingTableId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tbl_Table',
          filter: `table_id=eq.${waitingTableId}`,
        },
        () => {
          loadData();
        }
      )
      .subscribe();

    const fastPoll = setInterval(loadData, 2500);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(fastPoll);
    };
  }, [waitingTableId, loadData]);

  // Cart operations (persisted per active sessionId in localStorage)
  const handleAddToCart = (menuItem, quantity) => {
    if (!session || !tableData?.isOccupied) return;
    const updatedCart = session.addItem(menuItem, quantity);
    session.saveToStorage();
    setCart([...updatedCart]);
    showToast(`Added ${quantity}x ${menuItem.item_name} to cart.`);
  };

  const handleUpdateCartQuantity = (menuItemId, quantity) => {
    if (!session || !tableData?.isOccupied) return;
    const updatedCart = session.updateQuantity(menuItemId, quantity);
    session.saveToStorage();
    setCart([...updatedCart]);
  };

  const handleRemoveFromCart = (menuItemId) => {
    if (!session || !tableData?.isOccupied) return;
    const updatedCart = session.removeItem(menuItemId);
    session.saveToStorage();
    setCart([...updatedCart]);
  };

  // Submit order (server enforces OCCUPIED status and matching active sessionId)
  const handlePlaceOrder = async () => {
    if (!session || !tableData?.isOccupied) {
      await loadData();
      return false;
    }

    if (cart.length === 0) {
      alert('Your cart is empty.');
      return false;
    }

    try {
      const res = await fetch(`/api/tableside/${token}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart,
          sessionId: session.getSessionId(),
        }),
      });

      const result = await res.json();

      if (!res.ok || !result.success) {
        alert(result.message || 'Failed to place order.');
        if (result.notOccupied || result.sessionExpired) {
          await loadData();
        }
        return false;
      }

      session.clearCart();
      session.saveToStorage();
      setCart([]);

      await loadData();
      showToast('Order placed successfully! Kitchen has been notified.');
      return true;
    } catch (err) {
      console.error('Order submission error:', err);
      alert('Network error while placing order. Please try again.');
      return false;
    }
  };

  // Send Bill Out ping to Front Desk / Cashier without changing database table_status
  const handleRequestBillOut = async (paymentMethod, proofUrl = null, discountType) => {
    if (!session || !tableData?.isOccupied) {
      await loadData();
      return false;
    }

    try {
      // Tell the cashier which discount the guests are applying for (they verify the IDs).
      if (discountType !== undefined) {
        const discountRes = await fetch(`/api/tableside/${token}/discount`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ request: DISCOUNT_VALUES[discountType] || 'none' }),
        });
        if (!discountRes.ok) {
          const discountResult = await discountRes.json().catch(() => ({}));
          alert(discountResult.message || 'Could not send your discount request. Please try again.');
          return false;
        }
      }

      const res = await fetch(`/api/tableside/${token}/bill-out`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.getSessionId(),
          paymentMethod,
          discountRequested: Boolean(discountType),
        }),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        alert(result.message || 'Unable to send bill out request.');
        if (result.notOccupied || result.sessionExpired) {
          await loadData();
        }
        return false;
      }

      await loadData();
      return true;
    } catch (err) {
      console.error('Bill out ping error:', err);
      alert('Network error while requesting bill out. Please try again.');
      return false;
    }
  };

  // Send server-validated, rate-limited assistance request
  const handleRequestAssistance = async () => {
    if (!session || !tableData?.isOccupied) {
      await loadData();
      return false;
    }

    try {
      const res = await fetch(`/api/tableside/${token}/assistance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.getSessionId() }),
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(result.message || 'Unable to send assistance request.');
        if (result.notOccupied || result.sessionExpired) {
          await loadData();
        }
        return false;
      }

      return true;
    } catch (err) {
      console.error('Assistance request error:', err);
      showToast('Network error while requesting assistance.');
      return false;
    }
  };

  // 1. Loading State
  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fdf4e4',
          color: '#6b2116',
          fontFamily: 'Inter, sans-serif',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700 }}>Connecting to Table...</h2>
        <p style={{ color: '#8a7468', marginTop: '8px' }}>
          Checking table status.
        </p>
      </div>
    );
  }

  // 2. Transaction Completed / Table Closed screen (after payment or table close)
  if (transactionEnded) {
    const displayTableNum = endedTableNumber ?? tableData?.table?.table_number;
    return (
      <div
        id="table-transaction-ended-screen"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fdf4e4',
          color: '#2a1a14',
          fontFamily: 'Inter, sans-serif',
          padding: '16px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            maxWidth: '440px',
            width: '100%',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '32px 24px',
            boxShadow: '0 8px 26px rgba(90, 40, 20, 0.14)',
            border: '1px solid #ebd9c3',
            borderTop: '6px solid #2e8b57',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: '56px',
              height: '56px',
              margin: '0 auto 14px',
              borderRadius: '50%',
              backgroundColor: '#e8f5ec',
              color: '#2e8b57',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.75rem',
              fontWeight: 800,
            }}
          >
            ✓
          </div>
          {displayTableNum !== null && displayTableNum !== undefined && (
            <p
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: '#9b4733',
                margin: '0 0 8px',
              }}
            >
              Table {displayTableNum}
            </p>
          )}
          <h1
            style={{
              fontSize: '1.35rem',
              fontWeight: 800,
              color: '#2e8b57',
              lineHeight: 1.35,
              margin: '0 0 10px',
            }}
          >
            Transaction Ended
          </h1>
          <p
            style={{
              fontSize: '0.96rem',
              color: '#4a372f',
              lineHeight: 1.6,
              margin: '0 0 14px',
            }}
          >
            Your transaction has ended and this table is now closed. Please wait for the Receipt.
            Thank you for dining with us.
            at <strong>UNLTD 199</strong>! 
          </p>
          <p
            style={{
              fontSize: '0.84rem',
              color: '#8a7468',
              margin: 0,
            }}
          >
            You may now close this page.
          </p>
        </div>
      </div>
    );
  }

  // 2b. Invalid Table Link
  if (invalidToken || !tableData) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fdf4e4',
          color: '#2a1a14',
          fontFamily: 'Inter, sans-serif',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            maxWidth: '460px',
            width: '100%',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '40px 32px',
            boxShadow: '0 4px 20px rgba(90, 40, 20, 0.15)',
            border: '1px solid #ebd9c3',
          }}
        >
          <h1
            style={{
              fontSize: '1.6rem',
              fontWeight: 800,
              color: '#6b2116',
              marginBottom: '12px',
            }}
          >
            Invalid table link
          </h1>
          <p
            style={{
              fontSize: '0.98rem',
              color: '#8a7468',
              lineHeight: 1.6,
              marginBottom: '24px',
            }}
          >
            {errorMessage || 'Please ask staff for assistance.'}
          </p>
        </div>
      </div>
    );
  }

  // 3. Table is AVAILABLE (Standby): show ONLY the standby message — no menu, no ordering
  if (!tableData.isOccupied) {
    return (
      <div
        id="table-standby-screen"
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#fdf4e4',
          color: '#2a1a14',
          fontFamily: 'Inter, sans-serif',
          padding: '24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            maxWidth: '460px',
            width: '100%',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '40px 32px',
            boxShadow: '0 4px 20px rgba(90, 40, 20, 0.12)',
            border: '1px solid #ebd9c3',
          }}
        >
          <p
            style={{
              fontSize: '0.88rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: '#9b4733',
              margin: '0 0 10px',
            }}
          >
            Table {tableData.table.table_number}
          </p>
          <h1
            style={{
              fontSize: '1.35rem',
              fontWeight: 700,
              color: '#6b2116',
              lineHeight: 1.5,
              margin: 0,
            }}
          >
            Your table is not open yet. Please wait for staff.
          </h1>
        </div>
      </div>
    );
  }

  // 3b. Customer confirmed Bill Out: show waiting page until Cashier confirms payment
  if (tableData.table.billing_out_ping) {
    return (
      <BillSentScreen
        token={token}
        tableNumber={tableData.table.table_number}
        tableId={tableData.table.id}
        queueId={tableData.table.queue_id}
      />
    );
  }

  // 4. Table is OCCUPIED: compute live remaining dining time from tbl_Table.start_time
  const limitMin =
    tableData.table.dining_time_limit > 0
      ? tableData.table.dining_time_limit
      : DEFAULT_LIMIT_MINUTES;
  const remainingMs = tableData.table.start_time
    ? new Date(tableData.table.start_time).getTime() + limitMin * 60000 - now
    : limitMin * 60000;
  const remainingTime = formatRemaining(remainingMs);
  const timerState =
    remainingMs <= 0
      ? 'over'
      : remainingMs <= WARNING_MINUTES * 60000
        ? 'warning'
        : 'normal';
  const warningMinutes = Math.max(1, Math.ceil(remainingMs / 60000));

  return (
    <>
      <TablesideOrderView
        tableNumber={tableData.table.table_number}
        paxCount={tableData.paxCount || tableData.table.capacity}
        remainingTime={remainingTime}
        timerState={timerState}
        warningMinutes={warningMinutes}
        table={tableData.table}
        isClosed={false}
        billingOutRequested={Boolean(tableData.table.billing_out_ping)}
        menu={tableData.menu || []}
        orders={orders}
        cart={cart}
        onAddToCart={handleAddToCart}
        onUpdateCartQuantity={handleUpdateCartQuantity}
        onRemoveFromCart={handleRemoveFromCart}
        onPlaceOrder={handlePlaceOrder}
        onRequestBillOut={handleRequestBillOut}
        onRequestAssistance={handleRequestAssistance}
        onRefreshData={loadData}
      />

      {toastText && (
        <div
          className="toast toast--show tableside-toast"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: 'rgba(42, 26, 20, 0.92)',
            color: '#fff',
            padding: '12px 24px',
            borderRadius: '999px',
            fontSize: '0.95rem',
            fontWeight: 500,
            zIndex: 9999,
            opacity: 1,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
          }}
        >
          {toastText}
        </div>
      )}
    </>
  );
}
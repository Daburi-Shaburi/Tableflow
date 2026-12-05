'use client';

import { use, useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '../../../lib/supabase/client';
import TablesideOrderView from '../../../TablesideOrder/TablesideOrderView';
import TableSession from '../../../lib/tableside/models/TableSession';
import { parseUtcTimestamp } from '../../../lib/manilaDate';

const WARNING_MINUTES = 10;
const DEFAULT_LIMIT_MINUTES = 120;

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
  const [paymentCompletedOpen, setPaymentCompletedOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [paymentProof, setPaymentProof] =
    useState(null);
  
  const [uploadingProof, setUploadingProof] =
    useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState(null);
  const [receiptUploaded, setReceiptUploaded] =
    useState(false);

  const activeSessionIdRef = useRef(null);

  useEffect(() => {
    const tableNum = tableData?.table?.table_number;
    document.title = tableNum ? `Table ${tableNum} | UNLTD199` : 'Tableside | UNLTD199';
  }, [tableData?.table?.table_number]);
  const wasBillingOutRef = useRef(false);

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

      // AVAILABLE: table is on standby -> clear any old browser session/cart; no menu, no ordering
      if (!data.isOccupied || !data.sessionId) {
        if (wasBillingOutRef.current) {
          wasBillingOutRef.current = false;
          setPaymentCompletedOpen(true);
        }
        TableSession.syncWithServer(token, null);
        activeSessionIdRef.current = null;
        setSession(null);
        setCart([]);
        setOrders([]);
        return;
      }

      // OCCUPIED: synchronize browser session with server's current sessionId
      wasBillingOutRef.current = Boolean(data.table?.billing_out_ping);
      setOrders(data.orders || []);

      if (activeSessionIdRef.current !== data.sessionId) {
        const synced = TableSession.syncWithServer(token, data.sessionId, data.table.id);
        activeSessionIdRef.current = data.sessionId;
        setSession(synced);
        setCart(synced ? synced.getCart() : []);
      }
    },
    [token]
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
        if (wasBillingOutRef.current) {
          wasBillingOutRef.current = false;
          setPaymentCompletedOpen(true);
        }
        setInvalidToken(true);
        setErrorMessage(
          data.message ||
            'This table session link has expired or is no longer valid. Please ask staff for a new QR code.'
        );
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
  }, [token, applyServerPayload]);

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

  // Auto-hide the payment completed popup after 10 seconds
  useEffect(() => {
    if (!paymentCompletedOpen) return;
    const timer = setTimeout(() => {
      setPaymentCompletedOpen(false);
    }, 10000);
    return () => clearTimeout(timer);
  }, [paymentCompletedOpen]);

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
          setSelectedPaymentMethod(paymentMethod);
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
  const handleRequestBillOut = async (
    paymentMethod,
    proofUrl = null
  ) => {
    if (!session || !tableData?.isOccupied) {
      await loadData();
      return false;
    }

    try {
      const res = await fetch(`/api/tableside/${token}/bill-out`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.getSessionId(),
          paymentMethod,
          proofUrl,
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

  // Send server-validated, rate-limited assistance request with customer's reason
  const handleRequestAssistance = async (reason = '') => {
    if (!session || !tableData?.isOccupied) {
      await loadData();
      return false;
    }

    try {
      const res = await fetch(`/api/tableside/${token}/assistance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.getSessionId(),
          reason: String(reason || '').trim(),
        }),
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(result.message || 'Unable to send assistance request.');
        if (result.notOccupied || result.sessionExpired) {
          await loadData();
        }
        return false;
      }

      return result.request || true;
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

  // 2. Invalid Table Link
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
              color: paymentCompletedOpen ? '#2e8b57' : '#6b2116',
              marginBottom: '12px',
            }}
          >
            {paymentCompletedOpen ? 'Payment Completed' : 'Session Link Expired'}
          </h1>
          <p
            style={{
              fontSize: '0.98rem',
              color: '#8a7468',
              lineHeight: 1.6,
              marginBottom: '24px',
            }}
          >
            {paymentCompletedOpen
              ? 'Your payment has been completed! Thank you for dining with us.'
              : errorMessage ||
                'This table session link has expired or is no longer active. Please ask Front Desk staff for a new QR code.'}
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

        {paymentCompletedOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-completed-title"
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(42, 26, 20, 0.55)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
              zIndex: 9999,
            }}
          >
            <div
              style={{
                maxWidth: '420px',
                width: '100%',
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                padding: '32px 28px',
                boxShadow: '0 12px 32px rgba(42, 26, 20, 0.25)',
                border: '1px solid #ebd9c3',
                borderTop: '6px solid #2e8b57',
                textAlign: 'center',
              }}
            >
              <h2
                id="payment-completed-title"
                style={{
                  fontSize: '1.4rem',
                  fontWeight: 800,
                  color: '#2e8b57',
                  margin: '0 0 10px',
                }}
              >
                Payment Completed
              </h2>
              <p
                style={{
                  fontSize: '0.98rem',
                  color: '#4a372f',
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                Your payment has been completed! Thank you for dining with us.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3b. Customer confirmed Bill Out: show waiting page until Cashier confirms payment
  if (tableData.table.billing_out_ping) {
    if (receiptUploaded) {

      return (

        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            background: '#fdf4e4',
            padding: '24px',
          }}
        >

          <div
            style={{
              maxWidth: '500px',
              width: '100%',
              background: '#fff',
              borderRadius: '16px',
              padding: '40px',
              textAlign: 'center',
              boxShadow:
                '0 6px 24px rgba(0,0,0,.08)',
            }}
          >

            <div
              style={{
                fontSize: '3rem',
                marginBottom: '12px',
              }}
            >
              ✅
            </div>

            <h1
              style={{
                color: '#166534',
                marginBottom: '12px',
              }}
            >
              Receipt Uploaded Successfully
            </h1>

            <p
              style={{
                color: '#666',
                lineHeight: 1.6,
              }}
            >
              Your GCash payment receipt has
              been submitted.

              <br />
              <br />

              Please wait while the cashier
              verifies your payment.

              You will automatically be notified
              once verification is complete.
            </p>

          </div>

        </div>

      );
    }
    return (
      <div
        id="table-bill-sent-screen"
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
            maxWidth: '480px',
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
              fontSize: '1.45rem',
              fontWeight: 800,
              color: '#6b2116',
              lineHeight: 1.4,
              margin: '0 0 12px',
            }}
          >
            Payment Request Sent!
          </h1>
          {
            true && (
            <div
              style={{
                marginTop: '24px',
                padding: '24px',
                border: '2px dashed #d97706',
                borderRadius: '16px',
                background: '#fffaf3',
                textAlign: 'center',
              }}
            >

              <div
                style={{
                  fontSize: '2rem',
                  marginBottom: '10px',
                }}
              >
                📱
              </div>

              <h3
                style={{
                  margin: '0 0 8px',
                  color: '#6b2116',
                  fontSize: '1.15rem',
                }}
              >
                Upload GCash Receipt
              </h3>

              <p
                style={{
                  color: '#666',
                  marginBottom: '18px',
                  lineHeight: 1.5,
                }}
              >
                Once the cashier arrives and you complete your GCash payment,
                upload a screenshot of your payment receipt below.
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

                <div
                  style={{
                    marginTop: '12px',
                    padding: '10px',
                    background: '#ecfdf5',
                    borderRadius: '8px',
                    color: '#166534',
                    fontWeight: 600,
                  }}
                >
                  ✅ {paymentProof.name}
                </div>

              )}

              <button
                disabled={!paymentProof || uploadingProof}
                onClick={handleReceiptUpload}
                style={{
                  marginTop: '16px',
                  width: '100%',
                  maxWidth: '280px',
                  padding: '12px',
                  border: 'none',
                  borderRadius: '10px',
                  background: !paymentProof
                    ? '#ccc'
                    : '#f97316',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: !paymentProof
                    ? 'not-allowed'
                    : 'pointer',
                }}
              >
                {uploadingProof
                  ? 'Uploading...'
                  : 'Upload Receipt'}
              </button>

            </div>

          )}
          <p
            style={{
              fontSize: '0.98rem',
              color: '#8a7468',
              lineHeight: 1.6,
              margin: 0,
            }}
          >
            The cashier has been notified and will proceed to your table shortly.

            If you selected GCash, please complete your payment once the cashier arrives and upload your receipt below.
          </p>
        </div>
      </div>
    );
  }

  // 4. Table is OCCUPIED: compute live remaining dining time from tbl_Table.start_time
  //    (paused at billing_out_at once Billing Out has been requested)
  const limitMin =
    tableData.table.dining_time_limit > 0
      ? tableData.table.dining_time_limit
      : tableData.billingConfig?.dining_limit_minutes || DEFAULT_LIMIT_MINUTES;
  const startDate = parseUtcTimestamp(tableData.table.start_time);
  const pausedDate = tableData.table.billing_out_ping
    ? parseUtcTimestamp(tableData.table.billing_out_at)
    : null;
  const effectiveNow = pausedDate ? pausedDate.getTime() : now;
  const remainingMs = startDate
    ? startDate.getTime() + limitMin * 60000 - effectiveNow
    : limitMin * 60000;
  const remainingTime = formatRemaining(remainingMs);
  const timerState =
    remainingMs <= 0
      ? 'over'
      : remainingMs <= WARNING_MINUTES * 60000
        ? 'warning'
        : 'normal';
  const warningMinutes = Math.max(1, Math.ceil(remainingMs / 60000));

  async function handleReceiptUpload() {

    if (!paymentProof) {

      alert(
        'Please select a receipt.'
      );

      return;
    }

    try {

      setUploadingProof(true);

      const fileName =
        `${Date.now()}-${paymentProof.name}`;

      const { error } =
        await supabase.storage
          .from('payment-proofs')
          .upload(
            fileName,
            paymentProof
          );

      if (error) throw error;

      const { data } =
        supabase.storage
          .from('payment-proofs')
          .getPublicUrl(
            fileName
          );

      await supabase
        .from('tbl_queue')
        .update({
          payment_proof_url:
            data.publicUrl,
        })
        .eq(
          'queue_id',
          tableData.table.queue_id
        );

      setReceiptUploaded(true);

    } catch (err) {

      console.error(err);

      alert(
        'Upload failed.'
      );

    } finally {

      setUploadingProof(false);

    }
  }
  return (
    <>
      <TablesideOrderView
        tableNumber={tableData.table.table_number}
        paxCount={tableData.paxCount || tableData.table.capacity}
        remainingTime={remainingTime}
        timerState={timerState}
        warningMinutes={warningMinutes}
        table={tableData.table}
        billingConfig={tableData.billingConfig}
        effectiveNow={effectiveNow}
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
          className="toast toast--show"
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
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
          }}
        >
          {toastText}
        </div>
      )}
    </>
  );
}

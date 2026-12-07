import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabase/client';
import '../../style/frontdesk.css';
import '../../style/waiter.css';
import '../../style/waiter-responsive.css';
import { useStaffHeader } from '../Shared/useStaffHeader';
import { formatManilaTime } from '../../lib/manilaDate';

const ORDER_SELECT =
  '*, tbl_Table ( table_number ), tbl_OrderItem ( order_item_id, quantity, tbl_MenuItem ( item_name ) )';

export default function WaiterDashboard({ user, onLogout }) {
  const { currentTime, firstName, roleLabel } = useStaffHeader(user, 'Waiter');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'view-orders' | 'confirm-done' | 'remove-item' | 'confirm-logout' | 'confirm-assistance'
  const [addonOrders, setAddonOrders] = useState([]);
  const [assistanceRequests, setAssistanceRequests] = useState([]);
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null);
  const [cancelSelectedItemIds, setCancelSelectedItemIds] = useState([]);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const openCancelOrderModal = (order) => {
    const items = order?.tbl_OrderItem || [];
    setCancelTargetOrder(order);
    setCancelSelectedItemIds(items.length === 1 ? [Number(items[0].order_item_id)] : []);
    setCancelError('');
    setActiveModal('cancel-order');
  };

  const toggleCancelItem = (itemId) => {
    const numId = Number(itemId);
    setCancelSelectedItemIds((prev) =>
      prev.includes(numId) ? prev.filter((id) => id !== numId) : [...prev, numId]
    );
    if (cancelError) setCancelError('');
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancelTargetOrder || cancellingOrder) return;
    const items = cancelTargetOrder.tbl_OrderItem || [];
    if (items.length > 0 && cancelSelectedItemIds.length === 0) {
      setCancelError('Please select at least one unavailable item to cancel.');
      return;
    }

    setCancellingOrder(true);
    setCancelError('');
    try {
      const cancelledByUserId = user?.id ?? user?.user_id ?? null;
      const res = await fetch(`/api/waiter/orders/${cancelTargetOrder.order_id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderItemIds: cancelSelectedItemIds,
          staffId: cancelledByUserId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCancelError(data.message || 'Failed to cancel order.');
        return;
      }

      setActiveModal(null);
      setCancelTargetOrder(null);
      setCancelSelectedItemIds([]);
      await loadWaiterData();
    } catch (err) {
      console.error('Cancel order error:', err);
      setCancelError('Network error while cancelling order.');
    } finally {
      setCancellingOrder(false);
    }
  };

  const loadWaiterData = useCallback(async () => {
    try {
      const [{ data: orders, error: orderError }, assistRes] = await Promise.all([
        supabase
          .from('tbl_Order')
          .select(ORDER_SELECT)
          .in('order_type', ['Initial', 'Add-on'])
          .eq('status', 'Pending')
          .order('created_on', { ascending: true }),
        fetch('/api/waiter/assistance', { cache: 'no-store' }),
      ]);

      if (orderError) console.error('Waiter orders load error:', orderError);
      const assistJson = assistRes.ok ? await assistRes.json().catch(() => ({})) : {};

      setAddonOrders(orders || []);
      setAssistanceRequests(Array.isArray(assistJson.requests) ? assistJson.requests : []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const [{ data: orders }, assistRes] = await Promise.all([
          supabase
            .from('tbl_Order')
            .select(ORDER_SELECT)
            .in('order_type', ['Initial', 'Add-on'])
            .eq('status', 'Pending')
            .order('created_on', { ascending: true }),
          fetch('/api/waiter/assistance', { cache: 'no-store' }),
        ]);
        const assistJson = assistRes.ok ? await assistRes.json().catch(() => ({})) : {};
        if (!ignore) {
          setAddonOrders(orders || []);
          setAssistanceRequests(Array.isArray(assistJson.requests) ? assistJson.requests : []);
        }
      } catch (err) {
        if (!ignore) console.error(err);
      }
    }
    init();

    const orderChannel = supabase
      .channel('waiter-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_Order' }, () => {
        if (!ignore) loadWaiterData();
      })
      .subscribe();

    const assistanceChannel = supabase
      .channel('waiter-assistance')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tbl_AssistanceRequest' },
        () => {
          if (!ignore) loadWaiterData();
        }
      )
      .subscribe();

    const poll = setInterval(() => {
      if (!ignore) loadWaiterData();
    }, 3000);

    return () => {
      ignore = true;
      supabase.removeChannel(orderChannel);
      supabase.removeChannel(assistanceChannel);
      clearInterval(poll);
    };
  }, [loadWaiterData]);

  return (
    <div className="fd-page">
      <svg className="icon-sprite" aria-hidden="true">
        <symbol id="icon-menu" viewBox="0 0 24 24">
          <path d="M3 6h18M3 12h18M3 18h18" />
        </symbol>
        <symbol id="icon-close" viewBox="0 0 24 24">
          <path d="M5 5l14 14M19 5L5 19" />
        </symbol>
        <symbol id="icon-check" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M7.8 12.3l3 3 5.5-6" />
        </symbol>
        <symbol id="icon-trash" viewBox="0 0 24 24">
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
        </symbol>
        <symbol id="icon-user" viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
        </symbol>
        <symbol id="icon-logout" viewBox="0 0 24 24">
          <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
        </symbol>
        <symbol id="icon-bell" viewBox="0 0 24 24">
          <path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4" />
        </symbol>
        <symbol id="icon-utensils" viewBox="0 0 24 24">
          <path d="M18 2v6a3 3 0 0 1-3 3v9M15 2v9M6 2v6a3 3 0 0 0 3 3v9M9 2v9M6 14h6" />
        </symbol>
        <symbol id="icon-clock" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </symbol>
      </svg>

      {/* TOP BAR */}
      <header className="topbar">
        <button
          type="button"
          className="icon-button"
          id="menu-button"
          aria-label="Open menu"
          onClick={() => setDrawerOpen(true)}
        >
          <svg className="icon">
            <use href="#icon-menu" />
          </svg>
        </button>
        <div className="topbar-title">
          <h1>UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="topbar-clock">
            <svg className="icon">
              <use href="#icon-clock" />
            </svg>
            <span id="topbar-clock">{currentTime}</span>
          </div>
          <div className="topbar-user">
            <svg className="icon">
              <use href="#icon-user" />
            </svg>
            <div className="topbar-user-info">
              <span className="topbar-user-name">Hi, {firstName}!</span>
              <span className="topbar-user-role">{roleLabel}</span>
            </div>
          </div>
        </div>
      </header>

      {/* SIDEBAR */}
      <div
        className="drawer-overlay"
        id="drawer-overlay"
        hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <nav
        className={`drawer ${drawerOpen ? 'drawer--open' : ''}`}
        id="drawer"
        aria-label="Waiter menu"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">Waiter Portal</p>
          </div>
          <button
            type="button"
            className="icon-button"
            id="drawer-close-button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          >
            <svg className="icon">
              <use href="#icon-close" />
            </svg>
          </button>
        </div>
        <ul className="drawer-list">
          <li>
            <button
              type="button"
              className="drawer-item drawer-item--active"
              id="orders-nav-button"
              onClick={() => setDrawerOpen(false)}
            >
              <svg className="icon">
                <use href="#icon-utensils" />
              </svg>
              Orders and Assistance
            </button>
          </li>
        </ul>
        <ul className="drawer-list drawer-list--bottom">
          <li>
            <button
              type="button"
              className="drawer-item"
              id="logout-button"
              onClick={() => {
                setDrawerOpen(false);
                setActiveModal('confirm-logout');
              }}
            >
              <svg className="icon">
                <use href="#icon-logout" />
              </svg>
              Log out
            </button>
          </li>
        </ul>
      </nav>

      <main className="content">
        <div className="page-head">
          <div className="page-icon">
            <svg className="icon">
              <use href="#icon-utensils" />
            </svg>
          </div>
          <div>
            <h2>Orders and Assistance</h2>
            <p>Serve add-on orders and respond to tables that need help.</p>
          </div>
        </div>

        <div className="two-column two-column--wide-left">
          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <svg className="icon">
                  <use href="#icon-utensils" />
                </svg>
                Add-ons Orders
              </div>
              <span className="pill" id="addons-count">
                {addonOrders.length} orders
              </span>
            </div>
            <p className="panel-hint">
              Here are the customer&apos;s requested additional items.
            </p>
            <div id="addons-list">
              {addonOrders.length === 0 ? (
                <p>No pending add-on orders.</p>
              ) : (
                addonOrders.map((order) => (
                  <div
                    key={order.order_id}
                    className="card"
                    style={{
                      border: '1px solid #ddd',
                      borderRadius: '10px',
                      padding: '12px',
                      marginBottom: '10px',
                      background: '#fff',
                    }}
                  >
                    <h4>Table {order.tbl_Table?.table_number ?? order.table_id}</h4>

                    <p>
                      <strong>Order ID:</strong> {order.order_id}
                    </p>

                    <p>
                      <strong>Type:</strong> {order.order_type}
                    </p>

                    <p>
                      <strong>Status:</strong> {order.status}
                    </p>

                    <div style={{ margin: '8px 0' }}>
                      <strong>Items:</strong>
                      {(order.tbl_OrderItem || []).length === 0 ? (
                        <p style={{ margin: '4px 0' }}>No items found.</p>
                      ) : (
                        <ul style={{ margin: '4px 0', paddingLeft: '20px' }}>
                          {order.tbl_OrderItem.map((item) => (
                            <li key={item.order_item_id}>
                              {item.quantity}× {item.tbl_MenuItem?.item_name ?? 'Unknown item'}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                      <button
                        type="button"
                        className="button button--primary"
                        onClick={async () => {
                          const completedByUserId = user?.id ?? user?.user_id ?? null;
                          const res = await fetch(
                            `/api/waiter/orders/${order.order_id}/complete`,
                            {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ staffId: completedByUserId }),
                            }
                          );

                          if (!res.ok) {
                            const data = await res.json().catch(() => ({}));
                            alert(data.message || 'Failed to mark order as completed.');
                            return;
                          }

                          setAddonOrders((prev) =>
                            prev.filter((o) => o.order_id !== order.order_id)
                          );
                          loadWaiterData();
                        }}
                      >
                        Complete Order
                      </button>
                      <button
                        type="button"
                        className="button button--outline"
                        style={{ color: '#b91c1c', borderColor: '#fca5a5' }}
                        onClick={() => openCancelOrderModal(order)}
                      >
                        Cancel Order
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div className="panel-title">
                <svg className="icon">
                  <use href="#icon-bell" />
                </svg>
                Tables Needing Assistance
              </div>
              <span className="pill" id="assistance-count">
                {assistanceRequests.length} {assistanceRequests.length === 1 ? 'request' : 'requests'}
              </span>
            </div>
            <p className="panel-hint">
              Staff assistance is requested for these tables.
            </p>
            <div id="assistance-list">
              {assistanceRequests.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">
                    <svg className="icon">
                      <use href="#icon-bell" />
                    </svg>
                  </span>
                  <p>No assistance requests right now.</p>
                </div>
              ) : (
                assistanceRequests.map((request) => (
                  <div
                    key={request.request_id}
                    className="row-item row-item--warning assist-row"
                  >
                    <span className="row-icon">
                      <svg className="icon">
                        <use href="#icon-bell" />
                      </svg>
                    </span>

                    <div className="row-sub">
                      <div className="assist-row-head">
                        <span className="row-name">
                          Table {request.tbl_Table?.table_number ?? request.table_id}
                        </span>
                        <span className="assist-reason-tag">
                          {request.reason || request.request_type || 'General Assistance'}
                        </span>
                      </div>
                      <p className="row-meta">
                        Requested at {formatManilaTime(request.created_at)}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="button button--primary button--small"
                      onClick={async () => {
                        const attendedByUserId = user?.id ?? user?.user_id ?? null;
                        const { error } = await supabase
                          .from('tbl_AssistanceRequest')
                          .update({
                            status: 'Completed',
                            attended_by_staff_id: attendedByUserId,
                          })
                          .eq('request_id', request.request_id);

                        if (error) {
                          alert(error.message);
                          return;
                        }

                        setAssistanceRequests((prev) =>
                          prev.filter((r) => r.request_id !== request.request_id)
                        );
                        loadWaiterData();
                      }}
                    >
                      <svg className="icon">
                        <use href="#icon-check" />
                      </svg>
                      Resolve
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>

      {/* POPUPS */}
      <div className="modal-overlay" id="modal-overlay" hidden={!activeModal}>
        <section
          className="modal modal--wide"
          id="modal-view-orders"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'view-orders'}
        >
          <div className="modal-bar modal-bar--fd">
            <svg className="icon">
              <use href="#icon-utensils" />
            </svg>
            <span id="modal-table-title">Table 1 (4 pax)</span>
            <button
              type="button"
              className="modal-x"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <svg className="icon">
                <use href="#icon-close" />
              </svg>
            </button>
          </div>
          <div className="modal-body modal-body--left">
            <h3 className="modal-title modal-title--left">Order Details</h3>
            <div className="order-items" id="modal-order-items-list" />
            <div className="summary-bar">
              <div className="summary-info">
                <div className="summary-icon">
                  <svg className="icon">
                    <use href="#icon-utensils" />
                  </svg>
                </div>
                <div>
                  <p className="summary-label">Total Items</p>
                  <p className="summary-value" id="modal-total-items">
                    2
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="button button--primary button--small"
                id="modal-mark-done-btn"
                onClick={() => setActiveModal('confirm-done')}
              >
                <svg className="icon">
                  <use href="#icon-check" />
                </svg>
                Mark as Done
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-confirm-done"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'confirm-done'}
        >
          <div className="modal-bar modal-bar--fd">
            <svg className="icon">
              <use href="#icon-check" />
            </svg>
            <span>Mark Order as Done</span>
            <button
              type="button"
              className="modal-x"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <svg className="icon">
                <use href="#icon-close" />
              </svg>
            </button>
          </div>
          <div className="modal-body">
            <div className="modal-badge">
              <svg className="icon">
                <use href="#icon-check" />
              </svg>
            </div>
            <h2 className="modal-title">Mark this table&apos;s order as done?</h2>
            <p className="modal-text">
              This will close the current order and remove it from the list.
            </p>
            <div className="preview-box" id="confirm-done-preview" />
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="confirm-done-back"
                onClick={() => setActiveModal('view-orders')}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="confirm-done-yes"
                onClick={() => setActiveModal(null)}
              >
                Confirm
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-remove-item"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'remove-item'}
        >
          <div className="modal-bar modal-bar--fd modal-bar--danger">
            <svg className="icon">
              <use href="#icon-trash" />
            </svg>
            <span>Remove Item</span>
            <button
              type="button"
              className="modal-x"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <svg className="icon">
                <use href="#icon-close" />
              </svg>
            </button>
          </div>
          <div className="modal-body modal-body--left">
            <p className="modal-text modal-text--left">
              Are you sure you want to remove this item from the order?
            </p>
            <div className="preview-box" id="remove-item-preview" />

            <p className="field-label">Reason for Removal</p>
            <div className="choice-list">
              <label className="choice">
                <input
                  type="radio"
                  name="removal-reason"
                  value="Sold Out"
                  defaultChecked
                />{' '}
                Sold Out
              </label>
              <label className="choice">
                <input
                  type="radio"
                  name="removal-reason"
                  value="Not Available"
                />{' '}
                Not Available
              </label>
            </div>

            <p className="field-label">Additional Note (optional)</p>
            <textarea
              className="textarea"
              id="removal-note"
              placeholder="e.g., Out of stock, supplier issue, etc."
            />

            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--danger"
                id="confirm-remove-item-btn"
                onClick={() => setActiveModal(null)}
              >
                Remove
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-confirm-logout"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'confirm-logout'}
        >
          <div className="modal-bar modal-bar--fd modal-bar--danger">
            <svg className="icon">
              <use href="#icon-logout" />
            </svg>
            <span>Confirmation</span>
            <button
              type="button"
              className="modal-x"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <svg className="icon">
                <use href="#icon-close" />
              </svg>
            </button>
          </div>
          <div className="modal-body">
            <div className="modal-badge modal-badge--danger">
              <svg className="icon">
                <use href="#icon-logout" />
              </svg>
            </div>
            <h2 className="modal-title">Log out?</h2>
            <p className="modal-text">Are you sure you want to sign out?</p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--danger"
                id="confirm-logout-yes"
                onClick={() => {
                  setActiveModal(null);
                  if (onLogout) onLogout();
                }}
              >
                Log out
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-cancel-order"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'cancel-order'}
        >
          <div className="modal-bar modal-bar--fd modal-bar--danger">
            <svg className="icon">
              <use href="#icon-trash" />
            </svg>
            <span>Cancel Order</span>
            <button
              type="button"
              className="modal-x"
              aria-label="Close"
              disabled={cancellingOrder}
              onClick={() => setActiveModal(null)}
            >
              <svg className="icon">
                <use href="#icon-close" />
              </svg>
            </button>
          </div>
          <div className="modal-body modal-body--left">
            <h2 className="modal-title" style={{ marginBottom: '6px' }}>
              {cancelTargetOrder
                ? `Table ${cancelTargetOrder.tbl_Table?.table_number ?? cancelTargetOrder.table_id} · Order #${cancelTargetOrder.order_id}`
                : 'Cancel Order'}
            </h2>
            <p className="modal-text modal-text--left">
              {(cancelTargetOrder?.tbl_OrderItem || []).length > 1
                ? 'Select which items are no longer available (out of stock):'
                : 'Confirm cancelling this order because the item is out of stock?'}
            </p>

            {(cancelTargetOrder?.tbl_OrderItem || []).length > 0 && (
              <div className="choice-list" style={{ marginTop: '10px' }}>
                {cancelTargetOrder.tbl_OrderItem.map((item) => {
                  const itemId = Number(item.order_item_id);
                  const checked = cancelSelectedItemIds.includes(itemId);
                  return (
                    <label key={itemId} className="choice">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={cancellingOrder}
                        onChange={() => toggleCancelItem(itemId)}
                      />
                      <span>
                        {item.quantity}× {item.tbl_MenuItem?.item_name ?? 'Unknown item'}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {cancelError && (
              <p style={{ color: '#b91c1c', fontSize: '0.88rem', marginTop: '10px', fontWeight: 600 }}>
                {cancelError}
              </p>
            )}

            <div className="modal-buttons" style={{ marginTop: '16px' }}>
              <button
                type="button"
                className="button button--outline"
                disabled={cancellingOrder}
                onClick={() => setActiveModal(null)}
              >
                Back
              </button>
              <button
                type="button"
                className="button button--primary"
                style={{ background: '#b91c1c', borderColor: '#b91c1c' }}
                disabled={
                  cancellingOrder ||
                  ((cancelTargetOrder?.tbl_OrderItem || []).length > 0 &&
                    cancelSelectedItemIds.length === 0)
                }
                onClick={handleConfirmCancelOrder}
              >
                {cancellingOrder ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-confirm-assistance"
          role="dialog"
          aria-modal="true"
          hidden={activeModal !== 'confirm-assistance'}
        >
          <div className="modal-bar modal-bar--fd">
            <svg className="icon">
              <use href="#icon-bell" />
            </svg>
            <span>Resolve Assistance</span>
            <button
              type="button"
              className="modal-x"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <svg className="icon">
                <use href="#icon-close" />
              </svg>
            </button>
          </div>
          <div className="modal-body">
            <div className="modal-badge">
              <svg className="icon">
                <use href="#icon-bell" />
              </svg>
            </div>
            <h2 className="modal-title">Mark assistance as done?</h2>
            <p className="modal-text">
              This will clear the assistance request alert for this table.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="confirm-assistance-yes"
                onClick={() => setActiveModal(null)}
              >
                Confirm
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}
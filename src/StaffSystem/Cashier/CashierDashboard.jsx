import { useState } from 'react';
import '../../style/cashier.css';
import '../../style/cashier-responsive.css';
import { useStaffHeader } from '../Shared/useStaffHeader';
import useBillRequests, {
  PAYMENT_METHODS,
  PRICE_PER_PAX,
  formatDuration,
  formatPeso,
} from './hooks/useBillRequests';

function CashierIcon({ name }) {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'menu' && <path d="M3 6h18M3 12h18M3 18h18" />}
      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {name === 'user' && (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
        </>
      )}
      {name === 'x' && <path d="M5 5l14 14M19 5L5 19" />}
      {name === 'receipt' && (
        <>
          <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </>
      )}
      {name === 'logout' && (
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      )}
      {name === 'check' && <path d="M5 12.5l4.5 4.5L19 7" />}
      {name === 'printer' && (
        <>
          <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
          <rect x="6" y="14" width="12" height="8" />
        </>
      )}
    </svg>
  );
}

function tableLabel(bill) {
  const names = bill.tables.map((t) => t.table_number).join(', ');
  return `${bill.tables.length > 1 ? 'Tables' : 'Table'} ${names}`;
}

function paxLabel(pax) {
  return `${pax} ${pax === 1 ? 'person' : 'people'}`;
}

function ReceiptContent({ receipt }) {
  if (!receipt) return null;
  return (
    <div className="receipt-sheet">
      <h4>UNLTD 199 Samgyupsal Korean Grill House</h4>
      <p className="receipt-sheet__sub">
        Official Receipt{receipt.transactionId ? ` · #${receipt.transactionId}` : ''}
      </p>
      <div className="pay-row"><span>{tableLabel(receipt)}</span><span>{receipt.queueNumber || '-'}</span></div>
      <div className="pay-row"><span>Group size</span><span>{paxLabel(receipt.pax)}</span></div>
      <div className="pay-row">
        <span>{receipt.pax} × {formatPeso(PRICE_PER_PAX)}</span>
        <span>{formatPeso(receipt.baseTotal ?? receipt.pax * PRICE_PER_PAX)}</span>
      </div>
      {(receipt.addonItems || []).map((item) => (
        <div key={item.key} className="pay-row">
          <span>{item.quantity} × {item.name}</span>
          <span>{formatPeso(item.subtotal)}</span>
        </div>
      ))}
      {(!receipt.addonItems || receipt.addonItems.length === 0) && Number(receipt.addonsTotal) > 0 && (
        <div className="pay-row">
          <span>Orders &amp; Add-ons</span>
          <span>{formatPeso(receipt.addonsTotal)}</span>
        </div>
      )}
      <div className="pay-row"><span>Payment method</span><span>{receipt.paymentMethod}</span></div>
      <div className="pay-row pay-row--total"><span>Total paid</span><span>{formatPeso(receipt.total)}</span></div>
      <p className="receipt-sheet__sub">
        {new Date(receipt.paidAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
      </p>
      <p className="receipt-sheet__sub">Thank you for dining with us!</p>
    </div>
  );
}

export default function CashierDashboard({ user, onLogout, staffId = null }) {
  const { currentTime, firstName } = useStaffHeader(user, 'Cashier');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'pay' | 'receipt' | 'confirm'
  const [selectedBill, setSelectedBill] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [isPaying, setIsPaying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Cash');

  const { bills, loading, error, now, completeBilling } = useBillRequests();

  function openBill(bill) {
    setSelectedBill(bill);
    setActiveModal('pay');
  }

  function closeAll() {
    setActiveModal(null);
    setSelectedBill(null);
    setReceipt(null);
    setPaymentMethod('Cash');
  }

  async function handleConfirmPayment() {
    if (!selectedBill || isPaying) return;
    setIsPaying(true);
    const resolvedStaffId = staffId ?? user?.id ?? user?.user_id ?? null;
    const transactionId = await completeBilling(selectedBill, {
      paymentMethod,
      staffId: resolvedStaffId,
    });
    setIsPaying(false);
    if (transactionId === null || transactionId === undefined) return;

    setReceipt({ ...selectedBill, transactionId, paymentMethod, paidAt: Date.now() });
    setActiveModal('receipt');
  }

  return (
    <div>
      {/* Top bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="icon-btn on-dark"
            id="menuBtn"
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
          >
            <CashierIcon name="menu" />
          </button>
          <h1>UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="clock-pill">
            <CashierIcon name="clock" />
            <span id="clock">{currentTime}</span>
          </div>
          <div className="user-chip">
            <CashierIcon name="user" />
            <span id="userName">Hi, {firstName}!</span>
          </div>
        </div>
      </header>

      {/* Sidebar drawer */}
      <div
        className="drawer-overlay"
        id="drawerScrim"
        hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <nav
        className={`drawer ${drawerOpen ? 'drawer--open' : ''}`}
        id="drawer"
        aria-label="Menu"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer-header">
          <div>
            <div className="drawer-name">UNLTD 199</div>
            <div className="drawer-role">Cashier Portal</div>
          </div>
          <button
            className="icon-btn on-dark"
            id="drawerClose"
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          >
            <CashierIcon name="x" />
          </button>
        </div>
        <ul className="drawer-list">
          <li>
            <button
              className="drawer-item drawer-item--active"
              type="button"
              onClick={() => setDrawerOpen(false)}
            >
              <CashierIcon name="receipt" />
              Bill requests
            </button>
          </li>
        </ul>
        <ul className="drawer-list drawer-list--bottom">
          <li>
            <button
              className="drawer-item"
              id="drawerLogout"
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                if (onLogout) onLogout();
              }}
            >
              <CashierIcon name="logout" />
              Log out
            </button>
          </li>
        </ul>
      </nav>

      <main className="page">
        <div className="page-title">
          <div className="title-badge">
            <CashierIcon name="receipt" />
          </div>
          <div>
            <h2>Bills and Payments</h2>
            <p>Tap a table to review the bill and collect payment.</p>
          </div>
        </div>

        <section className="card" id="queueSection">
          <div className="card-head">
            <div className="card-title">
              <CashierIcon name="receipt" />
              <h3>Bill requests</h3>
            </div>
            <span className="count-pill" id="queueCount">
              {bills.length} waiting
            </span>
          </div>

          {error && <p style={{ color: 'crimson', padding: '0 16px' }}>Error: {error}</p>}
          {loading && <p style={{ padding: '0 16px' }}>Loading…</p>}
          {!loading && !error && bills.length === 0 && (
            <p style={{ padding: '0 16px 16px' }}>No bill requests right now.</p>
          )}

          <div className="bill-grid" id="billGrid">
            {bills.map((bill) => (
              <button
                key={bill.key}
                type="button"
                className="bill-req"
                onClick={() => openBill(bill)}
              >
                <span className="bill-req__table">{tableLabel(bill)}</span>
                <span className="bill-req__meta">
                  {bill.queueNumber ? `${bill.queueNumber} · ` : ''}
                  {paxLabel(bill.pax)}
                </span>
                <span className="bill-req__total">{formatPeso(bill.total)}</span>
                <span className="bill-req__meta">
                  Dined {formatDuration(bill.seatedAt, now)}
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Payment modal */}
      <div className="overlay" id="payOverlay" hidden={activeModal !== 'pay'}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="payTitle">
          <div className="modal-head">
            <div>
              <h3 id="payTitle">{selectedBill ? tableLabel(selectedBill) : 'Table'}</h3>
              <p id="paySub">
                {selectedBill
                  ? `${selectedBill.queueNumber ? `${selectedBill.queueNumber} · ` : ''}${paxLabel(selectedBill.pax)}`
                  : ''}
              </p>
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Close"
              onClick={closeAll}
            >
              <CashierIcon name="x" />
            </button>
          </div>
          <div className="modal-body" id="payBody">
            {selectedBill && (
              <>
                <div className="pay-row">
                  <span>Seated at</span>
                  <span>
                    {selectedBill.seatedAt
                      ? new Date(selectedBill.seatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '-'}
                  </span>
                </div>
                <div className="pay-row">
                  <span>Dining time</span>
                  <span>{formatDuration(selectedBill.seatedAt, now)}</span>
                </div>
                <div className="pay-row">
                  <span>{selectedBill.pax} × {formatPeso(PRICE_PER_PAX)}</span>
                  <span>{formatPeso(selectedBill.baseTotal ?? selectedBill.pax * PRICE_PER_PAX)}</span>
                </div>
                {(selectedBill.addonItems || []).map((item) => (
                  <div key={item.key} className="pay-row">
                    <span>{item.quantity} × {item.name}</span>
                    <span>{formatPeso(item.subtotal)}</span>
                  </div>
                ))}
                <div className="pay-row">
                  <span>Payment method</span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={isPaying}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
          <div className="modal-foot">
            <div className="foot-total">
              <span>Total due</span>
              <strong id="payTotal">{formatPeso(selectedBill?.total)}</strong>
            </div>
            <button
              className="btn primary"
              id="confirmPayBtn"
              type="button"
              disabled={!selectedBill || isPaying}
              onClick={handleConfirmPayment}
            >
              <CashierIcon name="check" />
              {isPaying ? 'Processing…' : 'Confirm payment'}
            </button>
          </div>
        </div>
      </div>

      {/* Receipt modal */}
      <div className="overlay" id="receiptOverlay" hidden={activeModal !== 'receipt'}>
        <div className="modal narrow" role="dialog" aria-modal="true" aria-labelledby="receiptTitle">
          <div className="modal-head">
            <div>
              <h3 id="receiptTitle">Digital receipt</h3>
              <p id="receiptSub">{receipt ? tableLabel(receipt) : ''}</p>
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Close"
              onClick={closeAll}
            >
              <CashierIcon name="x" />
            </button>
          </div>
          <div className="modal-body receipt-wrap" id="receiptBody">
            <ReceiptContent receipt={receipt} />
          </div>
          <div className="modal-foot">
            <button
              className="btn secondary"
              id="printBtn"
              type="button"
              onClick={() => window.print()}
            >
              <CashierIcon name="printer" />
              Print receipt
            </button>
            <button
              className="btn primary"
              id="doneBtn"
              type="button"
              onClick={closeAll}
            >
              <CashierIcon name="check" />
              Done
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation dialog */}
      <div className="overlay overlay-top" id="confirmOverlay" hidden={activeModal !== 'confirm'}>
        <div
          className="modal dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirmTitle"
          aria-describedby="confirmMsg"
        >
          <div className="dialog-ic" id="confirmIcon" />
          <h3 id="confirmTitle">Are you sure?</h3>
          <p id="confirmMsg" />
          <div className="dialog-actions">
            <button
              className="btn secondary"
              id="confirmCancel"
              type="button"
              onClick={() => setActiveModal(null)}
            >
              Cancel
            </button>
            <button
              className="btn primary"
              id="confirmOk"
              type="button"
              onClick={() => setActiveModal(null)}
            >
              Confirm
            </button>
          </div>
        </div>
      </div>

      <div className="toasts" id="toasts" aria-live="polite" />
      {/* Hidden copy of the receipt that is used when printing */}
      <div id="printArea" aria-hidden="true">
        <ReceiptContent receipt={receipt} />
      </div>
    </div>
  );
}
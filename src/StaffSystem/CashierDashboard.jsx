import { useState } from 'react';
import './cashier.css';
import './cashier-responsive.css';

export default function CashierDashboard({ onLogout }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'pay' | 'receipt' | 'confirm'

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
            <i data-icon="menu" />
          </button>
          <h1>UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="clock-pill">
            <i data-icon="clock" />
            <span id="clock">--:--:-- --</span>
          </div>
          <div className="user-chip">
            <i data-icon="user" />
            <span id="userName">Hi, Pierce!</span>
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
      aria-hidden={!drawerOpen}>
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
            <i data-icon="x" />
          </button>
        </div>
        <ul className="drawer-list">
          <li>
            <button
              className="drawer-item drawer-item--active"
              type="button"
              onClick={() => setDrawerOpen(false)}
            >
              <i data-icon="receipt" />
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
              <i data-icon="logout" />
              Log out
            </button>
          </li>
        </ul>
      </nav>

      <main className="page">
        <div className="page-title">
          <div className="title-badge">
            <i data-icon="receipt" />
          </div>
          <div>
            <h2>Bills and Payments</h2>
            <p>Tap a table to review the bill and collect payment.</p>
          </div>
        </div>

        <section className="card" id="queueSection">
          <div className="card-head">
            <div className="card-title">
              <i data-icon="receipt" />
              <h3>Bill requests</h3>
            </div>
            <span className="count-pill" id="queueCount">
              0 waiting
            </span>
          </div>
          <div className="bill-grid" id="billGrid" />
        </section>
      </main>

      {/* Payment modal */}
      <div className="overlay" id="payOverlay" hidden={activeModal !== 'pay'}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="payTitle">
          <div className="modal-head">
            <div>
              <h3 id="payTitle">Table</h3>
              <p id="paySub" />
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <i data-icon="x" />
            </button>
          </div>
          <div className="modal-body" id="payBody" />
          <div className="modal-foot">
            <div className="foot-total">
              <span>Total due</span>
              <strong id="payTotal">₱0.00</strong>
            </div>
            <button
              className="btn primary"
              id="confirmPayBtn"
              type="button"
              onClick={() => setActiveModal('receipt')}
            >
              <i data-icon="check" />
              Confirm payment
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
              <p id="receiptSub" />
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Close"
              onClick={() => setActiveModal(null)}
            >
              <i data-icon="x" />
            </button>
          </div>
          <div className="modal-body receipt-wrap" id="receiptBody" />
          <div className="modal-foot">
            <button className="btn secondary" id="printBtn" type="button">
              <i data-icon="printer" />
              Print receipt
            </button>
            <button
              className="btn primary"
              id="doneBtn"
              type="button"
              onClick={() => setActiveModal(null)}
            >
              <i data-icon="check" />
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
      <div id="printArea" aria-hidden="true" />
    </div>
  );
}
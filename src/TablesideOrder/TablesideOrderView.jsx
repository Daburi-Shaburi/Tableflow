import { useState } from 'react';
import './order.css';
import './order-responsive.css';

const CATEGORIES = [
  { id: 'All', label: 'All', icon: '#icon-grid' },
  { id: 'Drinks', label: 'Drinks', icon: '#icon-drink' },
  { id: 'Desserts', label: 'Desserts', icon: '#icon-dessert' },
  { id: 'Sides', label: 'Sides', icon: '#icon-sides' },
];

export default function TablesideOrderView({
  tableNumber = 1,
  paxCount = 5,
  remainingTime = '2:00:00',
}) {
  const [activeNav, setActiveNav] = useState('menu'); // 'menu' | 'orders' | 'bill'
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash'); // 'cash' | 'gcash'
  const [activeModal, setActiveModal] = useState(null); // null | 'item' | 'time-warning' | 'time-up' | 'assist-ask' | 'assist-done' | 'pay-confirm' | 'thanks'
  const [quantity, setQuantity] = useState(1);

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
      </svg>

      <div className="app">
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
            </span>
            <span className="info-item">
              <svg className="icon">
                <use href="#icon-people" />
              </svg>
              <span id="pax-count">{paxCount}</span> pax
            </span>
            <span className="info-divider" />
            <span className="info-item info-item--timer">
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
          </nav>

          <main className="content">
            {/* VIEW 1: MENU */}
            <section className="view" id="view-menu" hidden={activeNav !== 'menu'}>
              <div className="menu-toolbar">
                <div className="category-tabs" id="category-tabs">
                  {CATEGORIES.map((cat) => (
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

              <p className="closed-banner" id="closed-banner" hidden />

              <div className="menu-grid" id="menu-grid" />
              <p className="empty-message" id="menu-empty" hidden>
                No menu items found.
              </p>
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

                <div className="orders-row orders-row--head">
                  <span>Item</span>
                  <span className="cell-center">Qty</span>
                  <span>Status</span>
                  <span>Price</span>
                  <span>Total</span>
                </div>

                <div id="orders-list" />
                <p className="empty-message" id="orders-empty" hidden>
                  You have not ordered anything yet.
                </p>

                <div className="total-box">
                  <span>Total</span>
                  <span id="orders-total">₱0</span>
                </div>

                <div className="panel-actions">
                  <button
                    type="button"
                    className="button button--primary"
                    id="bill-out-button"
                    onClick={() => setActiveNav('bill')}
                  >
                    Bill Out
                  </button>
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

                    <div className="bill-row bill-row--head">
                      <span>Item</span>
                      <span className="cell-center">Qty</span>
                      <span>Price</span>
                    </div>
                    <div id="bill-list" />

                    <div className="total-box total-box--plain">
                      <span>Total</span>
                      <span id="bill-total">₱0</span>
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
                    </div>

                    <div className="request-status" id="payment-status" hidden>
                      <div className="request-status-row">
                        <span>Method</span>
                        <strong id="status-method">
                          {paymentMethod === 'gcash' ? 'GCash' : 'Cash'}
                        </strong>
                      </div>
                    </div>

                    <div className="payment-note">
                      <svg className="icon">
                        <use href="#icon-info" />
                      </svg>
                      <p id="payment-note-text" />
                    </div>

                    <button
                      type="button"
                      className="button button--primary button--full"
                      id="proceed-button"
                      onClick={() => setActiveModal('pay-confirm')}
                    >
                      Request Bill Out
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* POP-UPS */}
      <div className="modal-overlay" id="modal-overlay" hidden={!activeModal}>
        <section
          className="modal modal--item"
          id="modal-item"
          role="dialog"
          aria-modal="true"
          aria-labelledby="item-modal-name"
          hidden={activeModal !== 'item'}
        >
          <div className="modal-body">
            <div className="item-preview">
              <div id="item-modal-image" />
              <p className="item-preview-name" id="item-modal-name" />
              <p className="item-preview-price" id="item-modal-price" />
            </div>

            <div className="quantity-row">
              <span>Quantity:</span>
              <div className="stepper">
                <button
                  type="button"
                  id="quantity-minus"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                >
                  <svg className="icon">
                    <use href="#icon-minus" />
                  </svg>
                </button>
                <input
                  type="number"
                  id="quantity-input"
                  value={quantity}
                  min={1}
                  inputMode="numeric"
                  aria-label="Quantity"
                  onChange={(e) =>
                    setQuantity(Math.max(1, Number(e.target.value) || 1))
                  }
                />
                <button
                  type="button"
                  id="quantity-plus"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((prev) => prev + 1)}
                >
                  <svg className="icon">
                    <use href="#icon-plus" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="item-cancel-button"
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="item-confirm-button"
                onClick={() => setActiveModal(null)}
              >
                Confirm
              </button>
            </div>
          </div>
        </section>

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
              Your time is almost up
            </h2>
            <p className="modal-text">
              You only have about{' '}
              <strong id="time-warning-minutes">10 minutes</strong> left. Please
              place your last orders now. After that, ordering will be closed.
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
              Time&apos;s up!
            </h2>
            <p className="modal-text">
              Your dining time has ended, so you can no longer place orders.
              Please bill out or ask our staff for help.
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
            <p className="modal-text">Do you need assistance?</p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="assist-no-button"
                onClick={() => setActiveModal(null)}
              >
                No, I&apos;m Good
              </button>
              <button
                type="button"
                className="button button--primary"
                id="assist-yes-button"
                onClick={() => setActiveModal('assist-done')}
              >
                Yes, Request Assistance
              </button>
            </div>
          </div>
        </section>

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
              We&apos;ve notified our staff. Someone will be with you shortly.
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
              as your payment method?
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="pay-cancel-button"
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="pay-confirm-button"
                onClick={() => setActiveModal('thanks')}
              >
                Confirm
              </button>
            </div>
          </div>
        </section>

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
              We&apos;ve sent your bill out request to the cashier. Total:{' '}
              <strong id="bill-requested-total">₱0</strong> via{' '}
              <strong id="bill-requested-method">
                {paymentMethod === 'gcash' ? 'GCash' : 'Cash'}
              </strong>
              . Please stay at your table. The cashier will be with you shortly.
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

      {/* Toast message */}
      <div className="toast" id="toast" />
    </div>
  );
}
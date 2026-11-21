import { useState } from 'react';
import './frontdesk.css';
import './frontdesk-responsive.css';

export default function FrontDeskDashboard({ onLogout }) {
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'queues' | 'timers'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'queue-info' | 'assign' | 'confirm-assign' | 'confirm' | 'remove'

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
        <symbol id="icon-users" viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="3" />
          <circle cx="5.5" cy="10" r="2.2" />
          <circle cx="18.5" cy="10" r="2.2" />
          <path d="M6.5 19c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M1.5 17c0-2.2 1.6-3.8 4-3.8M22.5 17c0-2.2-1.6-3.8-4-3.8" />
        </symbol>
        <symbol id="icon-logout" viewBox="0 0 24 24">
          <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
        </symbol>
        <symbol id="icon-dashboard" viewBox="0 0 24 24">
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </symbol>
        <symbol id="icon-table" viewBox="0 0 24 24">
          <path d="M4 9h16M7 9L5 19M17 9l2 10M6.5 14h11M9 5h6" />
        </symbol>
        <symbol id="icon-clock" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </symbol>
        <symbol id="icon-alert" viewBox="0 0 24 24">
          <path d="M12 3l10 18H2L12 3z" />
          <path d="M12 10v5M12 18h.01" />
        </symbol>
        <symbol id="icon-info" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </symbol>
        <symbol id="icon-hourglass" viewBox="0 0 24 24">
          <path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />
        </symbol>
        <symbol id="icon-list" viewBox="0 0 24 24">
          <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
        </symbol>
        <symbol id="icon-arrow" viewBox="0 0 24 24">
          <path d="M5 12h14M13 6l6 6-6 6" />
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
          <h1 id="page-title">UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="topbar-clock">
            <svg className="icon">
              <use href="#icon-clock" />
            </svg>
            <span id="topbar-clock">00:00:00</span>
          </div>
          <div className="topbar-user">
            <svg className="icon">
              <use href="#icon-user" />
            </svg>
            <span>Hi, Kaiya!</span>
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
        aria-label="Front desk menu"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">Front Desk Portal</p>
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
              className={`drawer-item ${activeView === 'dashboard' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('dashboard');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon">
                <use href="#icon-dashboard" />
              </svg>
              Dashboard
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`drawer-item ${activeView === 'queues' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('queues');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon">
                <use href="#icon-table" />
              </svg>
              Queue and Tables
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`drawer-item ${activeView === 'timers' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('timers');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon">
                <use href="#icon-clock" />
              </svg>
              Time Table Status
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
                if (onLogout) onLogout();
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
        {/* DASHBOARD VIEW */}
        <div id="view-dashboard" hidden={activeView !== 'dashboard'}>
          <div className="page-head">
            <span className="page-icon">
              <svg className="icon">
                <use href="#icon-dashboard" />
              </svg>
            </span>
            <div>
              <h2>Dashboard</h2>
              <p>Overview of the queue and table status.</p>
            </div>
          </div>

          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-icon">
                <svg className="icon">
                  <use href="#icon-users" />
                </svg>
              </span>
              <div>
                <p className="stat-label">Waiting Groups</p>
                <p className="stat-number" id="stat-waiting">
                  0
                </p>
              </div>
            </div>
            <div className="stat-card">
              <span className="stat-icon stat-icon--available">
                <svg className="icon">
                  <use href="#icon-check" />
                </svg>
              </span>
              <div>
                <p className="stat-label">Available Tables</p>
                <p className="stat-number" id="stat-available">
                  0
                </p>
              </div>
            </div>
            <div className="stat-card">
              <span className="stat-icon stat-icon--occupied">
                <svg className="icon">
                  <use href="#icon-table" />
                </svg>
              </span>
              <div>
                <p className="stat-label">Occupied Tables</p>
                <p className="stat-number" id="stat-occupied">
                  0
                </p>
              </div>
            </div>
            <div className="stat-card stat-card--warning">
              <span className="stat-icon stat-icon--warning">
                <svg className="icon">
                  <use href="#icon-hourglass" />
                </svg>
              </span>
              <div>
                <p className="stat-label">Almost Out of Time</p>
                <p className="stat-number" id="stat-warning">
                  0
                </p>
              </div>
            </div>
            <div className="stat-card stat-card--danger">
              <span className="stat-icon stat-icon--danger">
                <svg className="icon">
                  <use href="#icon-alert" />
                </svg>
              </span>
              <div>
                <p className="stat-label">Time is Up</p>
                <p className="stat-number" id="stat-expired">
                  0
                </p>
              </div>
            </div>
          </div>

          <div className="two-column">
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">
                  <svg className="icon">
                    <use href="#icon-users" />
                  </svg>
                  Next in queue
                </h2>
                <button
                  type="button"
                  className="button button--outline button--small"
                  onClick={() => setActiveView('queues')}
                >
                  See all
                  <svg className="icon">
                    <use href="#icon-arrow" />
                  </svg>
                </button>
              </div>
              <div id="dashboard-queue" />
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">
                  <svg className="icon">
                    <use href="#icon-alert" />
                  </svg>
                  Tables needing attention
                </h2>
                <button
                  type="button"
                  className="button button--outline button--small"
                  onClick={() => setActiveView('timers')}
                >
                  See all
                  <svg className="icon">
                    <use href="#icon-arrow" />
                  </svg>
                </button>
              </div>
              <div id="dashboard-attention" />
            </section>
          </div>
        </div>

        {/* QUEUE AND TABLES VIEW */}
        <div id="view-queues" hidden={activeView !== 'queues'}>
          <div className="page-head">
            <span className="page-icon">
              <svg className="icon">
                <use href="#icon-table" />
              </svg>
            </span>
            <div>
              <h2>Queue and Tables</h2>
              <p>Tap a queue number to view details and assign table(s).</p>
            </div>
          </div>

          <div className="two-column">
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">
                  <svg className="icon">
                    <use href="#icon-users" />
                  </svg>
                  Waiting queue
                </h2>
                <span className="pill" id="queue-count-pill">
                  0 waiting
                </span>
              </div>
              <div className="queue-grid" id="queue-grid" />
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">
                  <svg className="icon">
                    <use href="#icon-table" />
                  </svg>
                  Table status
                </h2>
                <span className="pill" id="table-count-pill">
                  0 available
                </span>
              </div>
              <div className="legend">
                <span className="legend-item">
                  <i className="dot dot--available" />
                  Available
                </span>
                <span className="legend-item">
                  <i className="dot dot--occupied" />
                  Occupied
                </span>
                <span className="legend-item">
                  <i className="dot dot--billing" />
                  Billing out
                </span>
              </div>
              <div className="table-grid" id="table-grid" />
            </section>
          </div>
        </div>

        {/* TIME TABLE STATUS VIEW */}
        <div id="view-timers" hidden={activeView !== 'timers'}>
          <div className="page-head">
            <span className="page-icon">
              <svg className="icon">
                <use href="#icon-clock" />
              </svg>
            </span>
            <div>
              <h2>Time Table Status</h2>
              <p>Monitor table status and dining time.</p>
            </div>
          </div>
          <div className="legend legend--bar">
            <span className="legend-item">
              <i className="dot dot--available" />
              Available
            </span>
            <span className="legend-item">
              <i className="dot dot--occupied" />
              Occupied
            </span>
            <span className="legend-item">
              <i className="dot dot--billing" />
              Billing out
            </span>
            <span className="legend-item">
              <i className="dot dot--warning" />
              Almost out of time
            </span>
            <span className="legend-item">
              <i className="dot dot--expired" />
              Time is up
            </span>
          </div>
          <div className="timer-grid" id="timer-grid" />
        </div>
      </main>

      {/* POPUPS */}
      <div className="modal-overlay" id="modal-overlay" hidden={!activeModal}>
        <section
          className="modal"
          id="modal-queue-info"
          hidden={activeModal !== 'queue-info'}
        >
          <div className="modal-bar">
            <svg className="icon">
              <use href="#icon-user" />
            </svg>
            <span>Queue Information</span>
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
                <use href="#icon-users" />
              </svg>
            </div>
            <p className="modal-kicker">Queue number</p>
            <h2 className="modal-title big-number" id="queue-info-title">
              001
            </h2>
            <dl className="info-list">
              <div>
                <dt>
                  <svg className="icon">
                    <use href="#icon-users" />
                  </svg>
                  Group size
                </dt>
                <dd id="queue-info-pax">2 people</dd>
              </div>
              <div>
                <dt>
                  <svg className="icon">
                    <use href="#icon-clock" />
                  </svg>
                  Joined at
                </dt>
                <dd id="queue-info-joined">-</dd>
              </div>
              <div>
                <dt>
                  <svg className="icon">
                    <use href="#icon-hourglass" />
                  </svg>
                  Waiting time
                </dt>
                <dd id="queue-info-waiting">-</dd>
              </div>
              <div>
                <dt>
                  <svg className="icon">
                    <use href="#icon-list" />
                  </svg>
                  Position in line
                </dt>
                <dd id="queue-info-position">-</dd>
              </div>
            </dl>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline button--outline-danger"
                id="queue-info-remove"
                onClick={() => setActiveModal('remove')}
              >
                <svg className="icon">
                  <use href="#icon-trash" />
                </svg>
                Remove
              </button>
              <button
                type="button"
                className="button button--primary"
                id="queue-info-assign"
                onClick={() => setActiveModal('assign')}
              >
                <svg className="icon">
                  <use href="#icon-table" />
                </svg>
                Assign table
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal modal--wide"
          id="modal-assign"
          hidden={activeModal !== 'assign'}
        >
          <div className="modal-bar">
            <svg className="icon">
              <use href="#icon-table" />
            </svg>
            <span>Assign Table</span>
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
            <h2 className="modal-title" id="assign-title">
              Select Table
            </h2>
            <p className="modal-text" id="assign-text">
              Pick a free table
            </p>
            <div className="legend legend--center">
              <span className="legend-item">
                <i className="dot dot--available" />
                Available
              </span>
              <span className="legend-item">
                <i className="dot dot--occupied" />
                Occupied
              </span>
              <span className="legend-item">
                <i className="dot dot--billing" />
                Billing out
              </span>
            </div>
            <div className="table-grid" id="assign-grid" />
            <div className="assign-summary" id="assign-summary" />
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
                id="assign-continue"
                disabled
                onClick={() => setActiveModal('confirm-assign')}
              >
                Continue
                <svg className="icon">
                  <use href="#icon-arrow" />
                </svg>
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-confirm-assign"
          hidden={activeModal !== 'confirm-assign'}
        >
          <div className="modal-bar">
            <svg className="icon">
              <use href="#icon-table" />
            </svg>
            <span>Confirm Table Assignment</span>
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
                <use href="#icon-table" />
              </svg>
            </div>
            <h2 className="modal-title" id="confirm-assign-title">
              Confirm?
            </h2>
            <p className="modal-text" id="confirm-assign-text">
              Details
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                id="confirm-assign-back"
                onClick={() => setActiveModal('assign')}
              >
                Back
              </button>
              <button
                type="button"
                className="button button--primary"
                id="confirm-assign-yes"
                onClick={() => setActiveModal(null)}
              >
                <svg className="icon">
                  <use href="#icon-check" />
                </svg>
                Confirm
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-confirm"
          hidden={activeModal !== 'confirm'}
        >
          <div className="modal-bar" id="confirm-bar">
            <svg className="icon">
              <use id="confirm-bar-icon" href="#icon-info" />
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
            <div className="modal-badge" id="confirm-badge">
              <svg className="icon">
                <use id="confirm-icon" href="#icon-alert" />
              </svg>
            </div>
            <h2 className="modal-title" id="confirm-title">
              Are you sure?
            </h2>
            <p className="modal-text" id="confirm-text">
              Action summary.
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
                id="confirm-yes"
                onClick={() => setActiveModal(null)}
              >
                Confirm
              </button>
            </div>
          </div>
        </section>

        <section
          className="modal"
          id="modal-remove"
          hidden={activeModal !== 'remove'}
        >
          <div className="modal-bar modal-bar--danger">
            <svg className="icon">
              <use href="#icon-trash" />
            </svg>
            <span>Remove Queue</span>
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
                <use href="#icon-trash" />
              </svg>
            </div>
            <h2 className="modal-title" id="remove-title">
              Remove guest?
            </h2>
            <p className="modal-text">
              This guest will be removed from the active queue.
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
                className="button button--danger"
                id="remove-yes"
                onClick={() => setActiveModal(null)}
              >
                <svg className="icon">
                  <use href="#icon-trash" />
                </svg>
                Remove
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}
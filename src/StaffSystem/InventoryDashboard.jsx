import { useState } from 'react';
import './frontdesk.css';
import './inventory.css';
import './inventory-responsive.css';

export default function InventoryDashboard({ onLogout }) {
  const [activeView, setActiveView] = useState('inventory'); // 'inventory' | 'add' | 'history'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  return (
    <div className="fd-page inventory-page">
      <svg className="icon-sprite" aria-hidden="true">
        <symbol id="icon-menu" viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18" /></symbol>
        <symbol id="icon-close" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" /></symbol>
        <symbol id="icon-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" /><path d="M7.8 12.3l3 3 5.5-6" /></symbol>
        <symbol id="icon-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></symbol>
        <symbol id="icon-x-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" /><path d="M9 9l6 6M15 9l-6 6" /></symbol>
        <symbol id="icon-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 4-6 8-6s8 2 8 6" /></symbol>
        <symbol id="icon-logout" viewBox="0 0 24 24"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" /></symbol>
        <symbol id="icon-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></symbol>
        <symbol id="icon-alert" viewBox="0 0 24 24"><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v5M12 18h.01" /></symbol>
        <symbol id="icon-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></symbol>
        <symbol id="icon-box" viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4V7z" /><path d="M3 7l9 4 9-4M12 11v10" /></symbol>
        <symbol id="icon-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></symbol>
        <symbol id="icon-plus-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></symbol>
        <symbol id="icon-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></symbol>
        <symbol id="icon-history" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" /></symbol>
        <symbol id="icon-tag" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8L3 12z" /><path d="M7.5 8h.01" /></symbol>
        <symbol id="icon-ruler" viewBox="0 0 24 24"><rect x="2" y="8" width="20" height="8" rx="1.5" /><path d="M6 8v4M10 8v3M14 8v4M18 8v3" /></symbol>
        <symbol id="icon-hash" viewBox="0 0 24 24"><path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16" /></symbol>
        <symbol id="icon-layers" viewBox="0 0 24 24"><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></symbol>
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
          <svg className="icon"><use href="#icon-menu" /></svg>
        </button>
        <div className="topbar-title">
          <h1 id="page-title">UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="topbar-clock">
            <svg className="icon"><use href="#icon-clock" /></svg>
            <span id="topbar-clock">0:00:00 AM</span>
          </div>
          <div className="topbar-user">
            <svg className="icon"><use href="#icon-user" /></svg>
            <span>Hi, Pierce!</span>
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
      aria-label="Inventory menu" 
      aria-hidden={!drawerOpen}>
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">Inventory Staff Portal</p>
          </div>
          <button
            type="button"
            className="icon-button"
            id="drawer-close-button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          >
            <svg className="icon"><use href="#icon-close" /></svg>
          </button>
        </div>
        <ul className="drawer-list">
          <li>
            <button
              type="button"
              className={`drawer-item ${activeView === 'inventory' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('inventory');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon"><use href="#icon-box" /></svg>
              Inventory Levels
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`drawer-item ${activeView === 'add' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('add');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon"><use href="#icon-plus-circle" /></svg>
              Add Item
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`drawer-item ${activeView === 'history' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('history');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon"><use href="#icon-history" /></svg>
              Stock History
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
                setLogoutModalOpen(true);
              }}
            >
              <svg className="icon"><use href="#icon-logout" /></svg>
              Log out
            </button>
          </li>
        </ul>
      </nav>

      <main className="content">
        {/* INVENTORY LEVELS VIEW */}
        <div id="view-inventory" hidden={activeView !== 'inventory'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-box" /></svg></span>
            <div>
              <h2>Inventory Levels</h2>
              <p>Monitor available supplies and low-stock items.</p>
            </div>
            <div className="page-head-actions">
              <button
                type="button"
                className="button button--primary"
                id="go-add"
                onClick={() => setActiveView('add')}
              >
                <svg className="icon"><use href="#icon-plus" /></svg>
                Add item
              </button>
            </div>
          </div>

          <div className="stat-grid stat-grid--4">
            <div className="stat-card stat-card--filter" data-filter="all" role="button" tabIndex={0} aria-label="Show all items">
              <span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span>
              <div><p className="stat-label">Total Items</p><p className="stat-number" id="stat-total">0</p></div>
            </div>
            <div className="stat-card stat-card--filter" data-filter="in" role="button" tabIndex={0} aria-label="Show items in stock">
              <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-check" /></svg></span>
              <div><p className="stat-label">In Stock</p><p className="stat-number" id="stat-in">0</p></div>
            </div>
            <div className="stat-card stat-card--warning stat-card--filter" data-filter="low" role="button" tabIndex={0} aria-label="Show low stock items">
              <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-alert" /></svg></span>
              <div><p className="stat-label">Low Stock</p><p className="stat-number" id="stat-low">0</p></div>
            </div>
            <div className="stat-card stat-card--danger stat-card--filter" data-filter="out" role="button" tabIndex={0} aria-label="Show out of stock items">
              <span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-x-circle" /></svg></span>
              <div><p className="stat-label">Out of Stock</p><p className="stat-number" id="stat-out">0</p></div>
            </div>
          </div>

          <section className="panel panel--flush">
            <div className="toolbar">
              <div className="search">
                <svg className="icon"><use href="#icon-search" /></svg>
                <input className="input" type="search" id="inv-search" placeholder="Search item or category" autoComplete="off" aria-label="Search inventory" />
              </div>
              <select className="select" id="inv-category" aria-label="Filter by category" defaultValue="all">
                <option value="all">All Categories</option>
                <option>Meat</option>
                <option>Seafood</option>
                <option>Vegetables</option>
                <option>Side Dishes</option>
                <option>Sauces &amp; Condiments</option>
                <option>Rice &amp; Noodles</option>
                <option>Beverages</option>
                <option>Supplies</option>
              </select>
              <select className="select" id="inv-status" aria-label="Filter by status" defaultValue="all">
                <option value="all">All Status</option>
                <option value="in">In Stock</option>
                <option value="low">Low Stock</option>
                <option value="out">Out of Stock</option>
                <option value="restock">Needs Restock (Low + Out)</option>
              </select>
            </div>

            <div className="table-wrap">
              <table className="inv-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Current Stock</th>
                    <th>Expiry Date</th>
                    <th>Status</th>
                    <th>Last Updated</th>
                    <th className="col-actions">Actions</th>
                  </tr>
                </thead>
                <tbody id="inv-body" />
              </table>
            </div>
            <div className="table-foot">
              <span className="pill" id="inv-count-pill">0 items</span>
              <span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Low stock means 25% or less of the full stock level is left.</span>
            </div>
          </section>
        </div>

        {/* ADD ITEM VIEW */}
        <div id="view-add" hidden={activeView !== 'add'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-plus-circle" /></svg></span>
            <div>
              <h2>New Inventory Item</h2>
              <p>Add a menu item or ingredient to the inventory list.</p>
            </div>
          </div>

          <section className="panel">
            <p className="info-note" id="add-menu-note">
              <svg className="icon"><use href="#icon-info" /></svg>
              <span>You can only add items that already exist on the menu. New products must be added to the menu by the Owner first.</span>
            </p>
            <form id="add-form" noValidate autoComplete="off" onSubmit={(e) => e.preventDefault()}>
              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-box" /></svg>Item Details</h3>
                <div className="form-grid">
                  <div className="field field--third" data-field="name">
                    <label htmlFor="add-name">Item Name</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-box" /></svg>
                      <select className="select has-icon" id="add-name" />
                    </div>
                    <p className="field-error" />
                  </div>
                  <div className="field field--third" data-field="category">
                    <label htmlFor="add-category">Category</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-tag" /></svg>
                      <input className="input has-icon" type="text" id="add-category" readOnly tabIndex={-1} placeholder="Auto-filled" autoComplete="off" />
                    </div>
                    <p className="field-error" />
                  </div>
                  <div className="field field--third" data-field="unit">
                    <label htmlFor="add-unit">Unit</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-ruler" /></svg>
                      <input className="input has-icon" type="text" id="add-unit" readOnly tabIndex={-1} placeholder="Auto-filled" autoComplete="off" />
                    </div>
                    <p className="field-error" />
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-layers" /></svg>Stock Levels</h3>
                <div className="form-grid">
                  <div className="field field--half" data-field="qty">
                    <label htmlFor="add-qty">Initial Stock</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-hash" /></svg>
                      <input className="input has-icon" type="text" id="add-qty" inputMode="decimal" maxLength={9} placeholder="0" />
                    </div>
                    <p className="field-hint">This is the full stock level. A low-stock alert shows when 25% or less is left.</p>
                    <p className="field-error" />
                  </div>
                  <div className="field field--half" data-field="expiry">
                    <label htmlFor="add-expiry">Expiry Date</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
                      <input className="input has-icon" type="date" id="add-expiry" />
                    </div>
                    <p className="field-error" />
                  </div>
                </div>
              </section>

              <div className="form-actions">
                <button
                  type="button"
                  className="button button--outline"
                  id="add-cancel"
                  onClick={() => setActiveView('inventory')}
                >
                  Cancel
                </button>
                <button type="submit" className="button button--primary">
                  <svg className="icon"><use href="#icon-plus-circle" /></svg>
                  Add Item
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* STOCK HISTORY VIEW */}
        <div id="view-history" hidden={activeView !== 'history'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-history" /></svg></span>
            <div>
              <h2>Stock History</h2>
              <p>Every stock change, with the reason it was recorded.</p>
            </div>
          </div>

          <section className="panel panel--flush">
            <div className="table-wrap">
              <table className="inv-table inv-table--history">
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Item</th>
                    <th>Change</th>
                    <th>New Stock</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody id="history-body" />
              </table>
            </div>
            <div className="table-foot">
              <span className="pill" id="history-count-pill">0 records</span>
              <span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Showing the latest 200 changes.</span>
            </div>
          </section>
        </div>
      </main>

      {/* LOGOUT MODAL */}
      <div className="modal-overlay" id="modal-overlay" hidden={!logoutModalOpen}>
        <section className="modal" id="modal-logout" hidden={!logoutModalOpen}>
          <div className="modal-bar modal-bar--danger">
            <svg className="icon"><use href="#icon-logout" /></svg>
            <span>Confirmation</span>
            <button type="button" className="modal-x" aria-label="Close" onClick={() => setLogoutModalOpen(false)}>
              <svg className="icon"><use href="#icon-close" /></svg>
            </button>
          </div>
          <div className="modal-body">
            <div className="modal-badge modal-badge--danger"><svg className="icon"><use href="#icon-logout" /></svg></div>
            <h2 className="modal-title">Log out?</h2>
            <p className="modal-text">Are you sure you want to sign out?</p>
            <div className="modal-buttons">
              <button type="button" className="button button--outline" onClick={() => setLogoutModalOpen(false)}>Cancel</button>
              <button
                type="button"
                className="button button--danger"
                id="logout-yes"
                onClick={() => {
                  setLogoutModalOpen(false);
                  if (onLogout) onLogout();
                }}
              >
                Log out
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}
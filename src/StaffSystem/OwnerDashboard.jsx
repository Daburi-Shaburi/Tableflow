import { useState } from 'react';
import './frontdesk.css';
import './owner.css';
import './owner-responsive.css';

export default function OwnerDashboard({ onLogout }) {
  const [activeView, setActiveView] = useState('sales'); // 'sales' | 'peak' | 'items' | 'report' | 'transactions' | 'menu' | 'tables' | 'backup'
  const [menuTab, setMenuTab] = useState('menu'); // 'menu' | 'ing'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const navItems = [
    { id: 'sales', label: 'Sales and Trends', icon: '#icon-chart-line' },
    { id: 'peak', label: 'Peak Analytics', icon: '#icon-pulse' },
    { id: 'items', label: 'Most Ordered Items', icon: '#icon-trophy' },
    { id: 'report', label: 'Sales Report', icon: '#icon-report' },
    { id: 'transactions', label: 'Transactions', icon: '#icon-receipt' },
    { id: 'menu', label: 'Menu Management', icon: '#icon-utensils' },
    { id: 'tables', label: 'Table Configuration', icon: '#icon-table' },
    { id: 'backup', label: 'Backup and Restore', icon: '#icon-database' },
  ];

  return (
    <div className="fd-page owner-page">
      <svg className="icon-sprite" aria-hidden="true">
        <symbol id="icon-menu" viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18" /></symbol>
        <symbol id="icon-close" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" /></symbol>
        <symbol id="icon-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" /><path d="M7.8 12.3l3 3 5.5-6" /></symbol>
        <symbol id="icon-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 4-6 8-6s8 2 8 6" /></symbol>
        <symbol id="icon-users" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3" /><circle cx="5.5" cy="10" r="2.2" /><circle cx="18.5" cy="10" r="2.2" /><path d="M6.5 19c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M1.5 17c0-2.2 1.6-3.8 4-3.8M22.5 17c0-2.2-1.6-3.8-4-3.8" /></symbol>
        <symbol id="icon-logout" viewBox="0 0 24 24"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" /></symbol>
        <symbol id="icon-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></symbol>
        <symbol id="icon-alert" viewBox="0 0 24 24"><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v5M12 18h.01" /></symbol>
        <symbol id="icon-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></symbol>
        <symbol id="icon-chart-line" viewBox="0 0 24 24"><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></symbol>
        <symbol id="icon-pulse" viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4" /></symbol>
        <symbol id="icon-trophy" viewBox="0 0 24 24"><path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 13v4M8 21h8M10 17h4" /></symbol>
        <symbol id="icon-report" viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5V3z" /><path d="M14 3v5h5M8 17v-3M12 17v-6M16 17v-4" /></symbol>
        <symbol id="icon-receipt" viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6" /></symbol>
        <symbol id="icon-table" viewBox="0 0 24 24"><path d="M4 9h16M7 9L5 19M17 9l2 10M6.5 14h11M9 5h6" /></symbol>
        <symbol id="icon-database" viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></symbol>
        <symbol id="icon-restore" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" /></symbol>
        <symbol id="icon-save" viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5V3zM8 3v5h7M8 21v-7h8v7" /></symbol>
        <symbol id="icon-shield-check" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></symbol>
        <symbol id="icon-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></symbol>
        <symbol id="icon-download" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M4 20h16" /></symbol>
        <symbol id="icon-upload" viewBox="0 0 24 24"><path d="M12 16V5M7 9l5-5 5 5M4 20h16" /></symbol>
        <symbol id="icon-print" viewBox="0 0 24 24"><path d="M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7v-7z" /></symbol>
        <symbol id="icon-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></symbol>
        <symbol id="icon-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></symbol>
        <symbol id="icon-tag" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8L3 12z" /><path d="M7.5 8h.01" /></symbol>
        <symbol id="icon-peso" viewBox="0 0 24 24"><path d="M7 4v16M7 4h5a4 4 0 0 1 0 8H7M4 8h11M4 11h11" /></symbol>
        <symbol id="icon-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2" /></symbol>
        <symbol id="icon-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" /></symbol>
        <symbol id="icon-utensils" viewBox="0 0 24 24"><path d="M18 2v6a3 3 0 0 1-3 3v9M15 2v9M6 2v6a3 3 0 0 0 3 3v9M9 2v9M6 14h6" /></symbol>
        <symbol id="icon-list" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></symbol>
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
            <span>Hi, Cyrus!</span>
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
      aria-label="Owner menu" 
      aria-hidden={!drawerOpen}
      >
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">Owner Portal</p>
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
          {navItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`drawer-item ${activeView === item.id ? 'drawer-item--active' : ''}`}
                onClick={() => {
                  setActiveView(item.id);
                  setDrawerOpen(false);
                }}
              >
                <svg className="icon"><use href={item.icon} /></svg>
                {item.label}
              </button>
            </li>
          ))}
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
        {/* SALES & TRENDS */}
        <div id="view-sales" hidden={activeView !== 'sales'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-chart-line" /></svg></span>
            <div>
              <h2>Sales &amp; Trends</h2>
              <p>Track sales performance, trends, and peak hours.</p>
            </div>
          </div>
          <section className="panel filter-panel">
            <div className="filter-grid">
              <div className="field">
                <label htmlFor="sales-category">Category</label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-tag" /></svg>
                  <select className="select has-icon" id="sales-category" defaultValue="all">
                    <option value="all">All Categories</option>
                    <option>Unli 199</option>
                    <option>Drinks</option>
                    <option>Meat</option>
                    <option>Sauces</option>
                    <option>Sides</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="sales-period">Time Period</label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
                  <select className="select has-icon" id="sales-period" defaultValue="week">
                    <option value="today">24 Hours</option>
                    <option value="week">Weekly</option>
                    <option value="month">Monthly</option>
                    <option value="year">Yearly</option>
                  </select>
                </div>
              </div>
            </div>
          </section>
          <div className="stat-grid stat-grid--4">
            <div className="stat-card">
              <span className="stat-icon"><svg className="icon"><use href="#icon-peso" /></svg></span>
              <div><p className="stat-label">Today&apos;s Sales</p><p className="stat-number stat-number--money" id="kpi-today">-</p><p className="stat-sub" id="kpi-today-sub">-</p></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-calendar" /></svg></span>
              <div><p className="stat-label">Weekly Sales</p><p className="stat-number stat-number--money" id="kpi-week">-</p><p className="stat-sub" id="kpi-week-sub">-</p></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-chart-line" /></svg></span>
              <div><p className="stat-label">Monthly Sales</p><p className="stat-number stat-number--money" id="kpi-month">-</p><p className="stat-sub" id="kpi-month-sub">-</p></div>
            </div>
            <div className="stat-card">
              <span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-users" /></svg></span>
              <div><p className="stat-label">Total Customers</p><p className="stat-number" id="kpi-customers">-</p><p className="stat-sub" id="kpi-customers-sub">-</p></div>
            </div>
          </div>
          <div className="two-column">
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title"><svg className="icon"><use href="#icon-chart-line" /></svg>Sales Trend</h2>
                <span className="pill" id="trend-pill">-</span>
              </div>
              <div className="chart-box" id="trend-chart" />
            </section>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title"><svg className="icon"><use href="#icon-trophy" /></svg><span id="top-title">Top Selling</span></h2>
                <span className="pill" id="top-pill">-</span>
              </div>
              <div className="chart-box" id="top-chart" />
              <p className="chart-note" id="top-note" />
            </section>
          </div>
          <section className="panel panel--spaced">
            <div className="panel-head">
              <h2 className="panel-title"><svg className="icon"><use href="#icon-clock" /></svg>Peak Hours Analysis</h2>
              <span className="pill" id="peak-pill">-</span>
            </div>
            <div className="peak-grid" id="peak-blocks" />
          </section>
        </div>

        {/* PEAK ANALYTICS */}
        <div id="view-peak" hidden={activeView !== 'peak'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-pulse" /></svg></span>
            <div><h2>Peak Analytics</h2><p>See when the restaurant is busiest by hour, day, or season.</p></div>
          </div>
          <section className="panel filter-panel">
            <div className="peak-controls">
              <div className="field">
                <label>View</label>
                <div className="segmented" id="peak-mode" role="group" aria-label="Chart type">
                  <button type="button" className="segmented-btn is-active" data-mode="hourly"><svg className="icon"><use href="#icon-clock" /></svg>Hourly</button>
                  <button type="button" className="segmented-btn" data-mode="daily"><svg className="icon"><use href="#icon-calendar" /></svg>Daily</button>
                  <button type="button" className="segmented-btn" data-mode="seasonal"><svg className="icon"><use href="#icon-sun" /></svg>Seasonal</button>
                </div>
              </div>
              <div className="field">
                <label>Measure</label>
                <div className="segmented segmented--2" id="peak-metric" role="group" aria-label="Measure">
                  <button type="button" className="segmented-btn is-active" data-metric="sales"><svg className="icon"><use href="#icon-peso" /></svg>Sales</button>
                  <button type="button" className="segmented-btn" data-metric="orders"><svg className="icon"><use href="#icon-bag" /></svg>Orders</button>
                </div>
              </div>
            </div>
            <div className="filter-grid filter-grid--3">
              <div className="field">
                <label htmlFor="peak-quick">Date Range</label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
                  <select className="select has-icon" id="peak-quick" defaultValue="30">
                    <option value="7">Last 7 Days</option>
                    <option value="30">Last 30 Days</option>
                    <option value="90">Last 90 Days</option>
                    <option value="365">Last 12 Months</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
              </div>
              <div className="field"><label htmlFor="peak-from">From</label><input className="input" type="date" id="peak-from" /></div>
              <div className="field"><label htmlFor="peak-to">To</label><input className="input" type="date" id="peak-to" /></div>
            </div>
            <p className="field-error" id="peak-error" />
          </section>
          <div className="stat-grid stat-grid--3">
            <div className="stat-card"><span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-pulse" /></svg></span><div><p className="stat-label" id="pk-1-label">Busiest</p><p className="stat-number stat-number--md" id="pk-1">-</p><p className="stat-sub" id="pk-1-sub">-</p></div></div>
            <div className="stat-card"><span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-clock" /></svg></span><div><p className="stat-label" id="pk-2-label">Slowest</p><p className="stat-number stat-number--md" id="pk-2">-</p><p className="stat-sub" id="pk-2-sub">-</p></div></div>
            <div className="stat-card"><span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span><div><p className="stat-label" id="pk-3-label">Average</p><p className="stat-number stat-number--md" id="pk-3">-</p><p className="stat-sub" id="pk-3-sub">-</p></div></div>
          </div>
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title"><svg className="icon"><use href="#icon-pulse" /></svg><span id="peak-chart-title">Peak Hours</span></h2>
              <span className="pill" id="peak-range-pill">-</span>
            </div>
            <div className="chart-box chart-box--tall" id="peak-chart" />
            <p className="insight" id="peak-insight" />
          </section>
        </div>

        {/* MOST ORDERED ITEMS */}
        <div id="view-items" hidden={activeView !== 'items'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-trophy" /></svg></span>
            <div><h2>Most Ordered Items</h2><p>Ranked report of the best-selling menu items.</p></div>
          </div>
          <section className="panel filter-panel">
            <div className="filter-grid filter-grid--3">
              <div className="field">
                <label htmlFor="items-category">Category</label>
                <div className="input-wrap"><svg className="icon input-icon"><use href="#icon-tag" /></svg><select className="select has-icon" id="items-category" defaultValue="all"><option value="all">All Categories</option><option>Unli 199</option><option>Drinks</option><option>Meat</option><option>Sauces</option><option>Sides</option></select></div>
              </div>
              <div className="field">
                <label htmlFor="items-period">Time Period</label>
                <div className="input-wrap"><svg className="icon input-icon"><use href="#icon-calendar" /></svg><select className="select has-icon" id="items-period" defaultValue="month"><option value="today">Today</option><option value="week">This Week</option><option value="month">This Month</option><option value="90">Last 90 Days</option><option value="year">Last 12 Months</option></select></div>
              </div>
              <div className="field">
                <label htmlFor="items-limit">Show</label>
                <div className="input-wrap"><svg className="icon input-icon"><use href="#icon-list" /></svg><select className="select has-icon" id="items-limit" defaultValue="10"><option value="5">Top 5</option><option value="10">Top 10</option><option value="0">All items</option></select></div>
              </div>
            </div>
          </section>
          <section className="panel panel--flush">
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th className="col-rank">Rank</th><th>Item</th><th>Category</th><th className="num">Qty Ordered</th><th className="num">Sales</th><th>Share of Orders</th></tr></thead>
                <tbody id="items-body" />
              </table>
            </div>
            <div className="table-foot"><span className="pill" id="items-pill">0 items</span><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg><span id="items-note" /></span></div>
          </section>
        </div>

        {/* SALES REPORT */}
        <div id="view-report" hidden={activeView !== 'report'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-report" /></svg></span>
            <div><h2>Sales Report</h2><p>Generate a report for financial auditing.</p></div>
          </div>
          <section className="panel filter-panel">
            <div className="filter-grid filter-grid--4">
              <div className="field"><label htmlFor="rep-quick">Date Range</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-calendar" /></svg><select className="select has-icon" id="rep-quick" defaultValue="7"><option value="today">Today</option><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="month">This Month</option><option value="lastmonth">Last Month</option><option value="custom">Custom</option></select></div></div>
              <div className="field"><label htmlFor="rep-from">From</label><input className="input" type="date" id="rep-from" /></div>
              <div className="field"><label htmlFor="rep-to">To</label><input className="input" type="date" id="rep-to" /></div>
              <div className="field field--action"><button type="button" className="button button--primary" id="rep-generate"><svg className="icon"><use href="#icon-report" /></svg>Generate Report</button></div>
            </div>
            <p className="field-error" id="rep-error" />
          </section>
          <div id="rep-results">
            <div className="report-head">
              <div><h3 className="report-title" id="rep-title">Sales Report</h3><p className="report-meta" id="rep-meta">-</p></div>
              <div className="report-actions">
                <button type="button" className="button button--outline button--small" id="rep-csv"><svg className="icon"><use href="#icon-download" /></svg>Download CSV</button>
                <button type="button" className="button button--outline button--small" id="rep-print"><svg className="icon"><use href="#icon-print" /></svg>Print</button>
              </div>
            </div>
            <div className="stat-grid stat-grid--4">
              <div className="stat-card"><span className="stat-icon"><svg className="icon"><use href="#icon-peso" /></svg></span><div><p className="stat-label">Total Revenue</p><p className="stat-number stat-number--money" id="rep-revenue">-</p></div></div>
              <div className="stat-card"><span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-bag" /></svg></span><div><p className="stat-label">Number of Orders</p><p className="stat-number" id="rep-orders">-</p></div></div>
              <div className="stat-card"><span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-receipt" /></svg></span><div><p className="stat-label">Avg. Order Value</p><p className="stat-number stat-number--money" id="rep-aov">-</p></div></div>
              <div className="stat-card"><span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-utensils" /></svg></span><div><p className="stat-label">Items Sold</p><p className="stat-number" id="rep-items">-</p></div></div>
            </div>
            <section className="panel panel--flush">
              <div className="panel-head panel-head--pad"><h2 className="panel-title"><svg className="icon"><use href="#icon-calendar" /></svg><span id="rep-breakdown-title">Sales Breakdown</span></h2></div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th id="rep-col-date">Date</th><th className="num">Orders</th><th className="num">Items Sold</th><th className="num">Revenue</th><th>Share of Revenue</th></tr></thead>
                  <tbody id="rep-body" />
                  <tfoot id="rep-foot" />
                </table>
              </div>
              <div className="table-foot"><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg><span id="rep-note" /></span></div>
            </section>
          </div>
        </div>

        {/* TRANSACTIONS */}
        <div id="view-transactions" hidden={activeView !== 'transactions'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-receipt" /></svg></span>
            <div><h2>Transactions</h2><p>Review completed sales records for auditing.</p></div>
          </div>
          <section className="panel panel--flush">
            <div className="toolbar toolbar--grid">
              <div className="field"><label htmlFor="tx-quick">Date Range</label><select className="select" id="tx-quick" defaultValue="7"><option value="today">Today</option><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="month">This Month</option><option value="custom">Custom</option></select></div>
              <div className="field"><label htmlFor="tx-from">From</label><input className="input" type="date" id="tx-from" /></div>
              <div className="field"><label htmlFor="tx-to">To</label><input className="input" type="date" id="tx-to" /></div>
              <div className="field"><label htmlFor="tx-status">Status</label><select className="select" id="tx-status" defaultValue="all"><option value="all">All Status</option><option>Completed</option><option>Refunded</option><option>Voided</option></select></div>
              <div className="field field--search"><label htmlFor="tx-search">Search</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-search" /></svg><input className="input has-icon" type="search" id="tx-search" placeholder="Transaction ID or table" autoComplete="off" /></div></div>
            </div>
            <p className="field-error field-error--pad" id="tx-error" />
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Transaction ID</th><th>Date</th><th>Time</th><th>Table</th><th className="num">Items</th><th className="num">Amount</th><th>Status</th><th className="col-actions">Details</th></tr></thead>
                <tbody id="tx-body" />
              </table>
            </div>
            <div className="table-foot"><span className="pill" id="tx-pill">0 transactions</span><button type="button" className="button button--outline button--small" id="tx-more" hidden>Show more</button></div>
          </section>
        </div>

        {/* MENU MANAGEMENT */}
        <div id="view-menu" hidden={activeView !== 'menu'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-utensils" /></svg></span>
            <div><h2>Menu Management</h2><p>Add, change, or remove menu items. Every change needs your confirmation.</p></div>
            <div className="page-head-actions">
              <button type="button" className="button button--primary" id="menu-add-btn" hidden={menuTab !== 'menu'}><svg className="icon"><use href="#icon-plus" /></svg>Add Menu Item</button>
              <button type="button" className="button button--primary" id="ing-add-btn" hidden={menuTab !== 'ing'}><svg className="icon"><use href="#icon-plus" /></svg>Add New Ingredient</button>
            </div>
          </div>
          <div className="segmented segmented--2 segmented--tabs" id="menu-tabs" role="group" aria-label="Menu management sections">
            <button type="button" className={`segmented-btn ${menuTab === 'menu' ? 'is-active' : ''}`} onClick={() => setMenuTab('menu')}><svg className="icon"><use href="#icon-utensils" /></svg>Menu Items</button>
            <button type="button" className={`segmented-btn ${menuTab === 'ing' ? 'is-active' : ''}`} onClick={() => setMenuTab('ing')}><svg className="icon"><use href="#icon-layers" /></svg>Ingredients</button>
          </div>
          <div id="menu-pane" hidden={menuTab !== 'menu'}>
            <div className="summary-strip">
              <div className="summary-item"><span className="stat-icon"><svg className="icon"><use href="#icon-utensils" /></svg></span><div><p className="stat-label">Total Items</p><p className="stat-number" id="menu-total">0</p></div></div>
              <div className="summary-item"><span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-check" /></svg></span><div><p className="stat-label">Available</p><p className="stat-number" id="menu-avail">0</p></div></div>
              <div className="summary-item"><span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-alert" /></svg></span><div><p className="stat-label">Unavailable</p><p className="stat-number" id="menu-unavail">0</p></div></div>
            </div>
            <section className="panel panel--flush">
              <div className="toolbar toolbar--menu">
                <div className="field field--search"><label htmlFor="menu-search">Search</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-search" /></svg><input className="input has-icon" type="search" id="menu-search" placeholder="Search menu item" autoComplete="off" /></div></div>
                <div className="field"><label htmlFor="menu-category">Category</label><select className="select" id="menu-category" defaultValue="all"><option value="all">All Categories</option><option>Unli 199</option><option>Drinks</option><option>Meat</option><option>Sauces</option><option>Sides</option></select></div>
                <div className="field"><label htmlFor="menu-status">Status</label><select className="select" id="menu-status" defaultValue="all"><option value="all">All Status</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Item Name</th><th>Category</th><th>Unit</th><th className="num">Price</th><th>Status</th><th className="col-actions col-actions--wide">Actions</th></tr></thead>
                  <tbody id="menu-body" />
                </table>
              </div>
              <div className="table-foot"><span className="pill" id="menu-pill">0 items</span><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Changes apply to the menu only. Past transactions are not changed.</span></div>
            </section>
          </div>
          <div id="ing-pane" hidden={menuTab !== 'ing'}>
            <div className="summary-strip">
              <div className="summary-item"><span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span><div><p className="stat-label">Total Ingredients</p><p className="stat-number" id="ing-total">0</p></div></div>
            </div>
            <section className="panel panel--flush">
              <div className="toolbar toolbar--ing">
                <div className="field field--search"><label htmlFor="ing-search">Search</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-search" /></svg><input className="input has-icon" type="search" id="ing-search" placeholder="Search ingredient" autoComplete="off" /></div></div>
                <div className="field"><label htmlFor="ing-category">Category</label><select className="select" id="ing-category" defaultValue="all"><option value="all">All Categories</option><option>Meat</option><option>Seafood</option><option>Vegetables</option><option>Side Dishes</option><option>Sauces &amp; Condiments</option><option>Rice &amp; Noodles</option><option>Beverages</option><option>Supplies</option></select></div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Ingredient Name</th><th>Category</th><th>Unit of Measurement</th><th className="col-actions col-actions--wide">Actions</th></tr></thead>
                  <tbody id="ing-body" />
                </table>
              </div>
              <div className="table-foot"><span className="pill" id="ing-pill">0 ingredients</span><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>The Inventory Staff can only add items that are on the menu or in this ingredient list.</span></div>
            </section>
          </div>
        </div>

        {/* TABLE CONFIGURATION */}
        <div id="view-tables" hidden={activeView !== 'tables'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-table" /></svg></span>
            <div><h2>Table Configuration</h2><p>Manage restaurant tables and seating capacity.</p></div>
            <div className="page-head-actions"><button type="button" className="button button--primary" id="go-add-table"><svg className="icon"><use href="#icon-plus" /></svg>Add Table</button></div>
          </div>
          <div className="summary-strip">
            <div className="summary-item"><span className="stat-icon"><svg className="icon"><use href="#icon-table" /></svg></span><div><p className="stat-label">Total Tables</p><p className="stat-number" id="tbl-total">0</p></div></div>
            <div className="summary-item"><span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-users" /></svg></span><div><p className="stat-label">Seating Capacity</p><p className="stat-number" id="tbl-seats-total">0</p></div></div>
          </div>
          <div className="table-cards" id="table-grid" />
        </div>

        {/* BACKUP & RESTORE */}
        <div id="view-backup" hidden={activeView !== 'backup'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-database" /></svg></span>
            <div><h2>Backup &amp; Restore</h2><p>Keep a safe copy of your data and recover it when needed.</p></div>
            <div className="page-head-actions"><button type="button" className="button button--primary" id="bk-now"><svg className="icon"><use href="#icon-save" /></svg>Back up now</button></div>
          </div>
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title"><svg className="icon"><use href="#icon-clock" /></svg>Automatic Backup</h2>
              <span className="status-badge status-badge--available" id="bk-status-pill">On</span>
            </div>
            <div className="backup-settings">
              <label className="switch" htmlFor="bk-enabled">
                <input type="checkbox" id="bk-enabled" defaultChecked />
                <span className="switch-track"><span className="switch-thumb" /></span>
                <span className="switch-text">Back up automatically</span>
              </label>
              <div className="filter-grid filter-grid--3">
                <div className="field"><label htmlFor="bk-frequency">Frequency</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-calendar" /></svg><select className="select has-icon" id="bk-frequency" defaultValue="daily"><option value="daily">Every day</option><option value="weekly">Every week</option></select></div></div>
                <div className="field" id="bk-day-field" hidden><label htmlFor="bk-day">Day of the week</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-calendar" /></svg><select className="select has-icon" id="bk-day" defaultValue="0"><option value="1">Monday</option><option value="2">Tuesday</option><option value="3">Wednesday</option><option value="4">Thursday</option><option value="5">Friday</option><option value="6">Saturday</option><option value="0">Sunday</option></select></div></div>
                <div className="field"><label htmlFor="bk-time">Time</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-clock" /></svg><input className="input has-icon" type="time" id="bk-time" defaultValue="02:00" /></div></div>
              </div>
              <div className="info-list info-list--plain">
                <div><dt><svg className="icon"><use href="#icon-clock" /></svg>Next scheduled backup</dt><dd id="bk-next">-</dd></div>
                <div><dt><svg className="icon"><use href="#icon-shield-check" /></svg>Last backup</dt><dd id="bk-last">-</dd></div>
              </div>
              <p className="chart-note">Each backup saves a copy of all transactions, menu, and order data, plus the table configuration. Backups run while the system is open. Tip: set the time a minute ahead to watch it run.</p>
            </div>
          </section>
          <section className="panel panel--flush panel--spaced">
            <div className="panel-head panel-head--pad">
              <h2 className="panel-title"><svg className="icon"><use href="#icon-restore" /></svg>Backup Files</h2>
              <div className="panel-head-right">
                <span className="pill" id="bk-count-pill">0 backups</span>
                <button type="button" className="button button--outline button--small" id="bk-import-btn"><svg className="icon"><use href="#icon-upload" /></svg>Import file</button>
                <input type="file" id="bk-import" accept=".json,application/json" hidden />
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>File</th><th>Type</th><th>Created</th><th className="num">Size</th><th>Contents</th><th className="col-actions col-actions--wide">Actions</th></tr></thead>
                <tbody id="bk-body" />
              </table>
            </div>
            <div className="table-foot"><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Restoring replaces your current data with the selected backup. A safety backup is created first.</span></div>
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
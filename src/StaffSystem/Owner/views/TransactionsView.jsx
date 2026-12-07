'use client';

import { useEffect, useState } from 'react';
import { getManilaTodayStr } from '../../../lib/manilaDate';
import { shiftManilaDate } from '../../../lib/ownerAnalytics';

const PAGE_SIZE = 20;

const DISCOUNT_LABELS = {
  pwd: 'PWD',
  senior: 'Senior Citizen',
  both: 'PWD & Senior Citizen',
};

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getPresetRange(preset) {
  const todayStr = getManilaTodayStr();
  if (preset === 'today') {
    return { from: todayStr, to: todayStr };
  }
  if (preset === '30') {
    return { from: shiftManilaDate(todayStr, -29), to: todayStr };
  }
  if (preset === 'month') {
    return { from: `${todayStr.slice(0, 7)}-01`, to: todayStr };
  }
  if (preset === 'all') {
    return { from: '2020-01-01', to: todayStr };
  }
  return { from: shiftManilaDate(todayStr, -6), to: todayStr };
}

function getStatusBadgeClass(status) {
  const s = String(status || '').trim().toLowerCase();
  if (['refunded', 'voided', 'cancelled', 'canceled'].includes(s)) {
    return 'status-badge status-badge--danger';
  }
  return 'status-badge status-badge--available';
}

export default function TransactionsView({ isVisible }) {
  const initialRange = getPresetRange('7');
  const [quickRange, setQuickRange] = useState('7');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [sortBy, setSortBy] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);
  const [addonsExpanded, setAddonsExpanded] = useState(false);

  useEffect(() => {
    if (!isVisible) return;
    if (!fromDate || !toDate || fromDate > toDate) return;

    let ignore = false;
    async function loadTransactions() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          from: fromDate,
          to: toDate,
          sortBy,
          search: searchQuery.trim(),
          page: String(page),
          limit: String(PAGE_SIZE),
        });
        if (quickRange === 'all') {
          params.set('range', 'all');
        }
        const res = await fetch(`/api/owner/transactions?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (ignore) return;
        if (!res.ok) {
          setError(json.message || 'Failed to load transactions.');
          setLoading(false);
          return;
        }
        setRows(Array.isArray(json.transactions) ? json.transactions : []);
        setTotalCount(Number(json.totalCount) || 0);
        setTotalPages(Math.max(1, Number(json.totalPages) || 1));
        setLoading(false);
      } catch (err) {
        if (ignore) return;
        console.error('TransactionsView fetch error:', err);
        setError('Network error while loading transactions.');
        setLoading(false);
      }
    }

    loadTransactions();
    return () => {
      ignore = true;
    };
  }, [isVisible, quickRange, fromDate, toDate, sortBy, searchQuery, page]);

  const handleQuickChange = (nextPreset) => {
    setQuickRange(nextPreset);
    setError('');
    setPage(1);
    if (nextPreset === 'custom') return;
    const range = getPresetRange(nextPreset);
    setFromDate(range.from);
    setToDate(range.to);
  };

  return (
    <div id="view-transactions" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-receipt" /></svg></span>
        <div><h2>Transactions</h2><p>Review completed sales records for auditing.</p></div>
      </div>

      <section className="panel panel--flush">
        <div className="toolbar toolbar--grid">
          <div className="field">
            <label htmlFor="tx-quick">Date Range</label>
            <select
              className="select"
              id="tx-quick"
              value={quickRange}
              onChange={(e) => handleQuickChange(e.target.value)}
            >
              <option value="today">Today</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="month">This Month</option>
              <option value="all">All Time</option>
              <option value="custom">Custom</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="tx-from">From</label>
            <input
              className="input"
              type="date"
              id="tx-from"
              max={toDate || undefined}
              value={fromDate}
              onChange={(e) => {
                const nextFrom = e.target.value;
                setFromDate(toDate && nextFrom > toDate ? toDate : nextFrom);
                setQuickRange('custom');
                setPage(1);
                if (error) setError('');
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="tx-to">To</label>
            <input
              className="input"
              type="date"
              id="tx-to"
              min={fromDate || undefined}
              value={toDate}
              onChange={(e) => {
                const nextTo = e.target.value;
                setToDate(nextTo);
                if (fromDate && nextTo && fromDate > nextTo) {
                  setFromDate(nextTo);
                }
                setQuickRange('custom');
                setPage(1);
                if (error) setError('');
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="tx-sort">Sort by</label>
            <select
              className="select"
              id="tx-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All</option>
              <option value="gcash">GCash</option>
              <option value="cash">Cash</option>
              <option value="with-addons">With Add-ons</option>
              <option value="without-addons">Without Add-ons</option>
            </select>
          </div>

          <div className="field field--search">
            <label htmlFor="tx-search">Search</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-search" /></svg>
              <input
                className="input has-icon"
                type="search"
                id="tx-search"
                placeholder="Transaction ID or table"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="field-error field-error--pad" id="tx-error" role="alert">
            {error}
          </p>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Date</th>
                <th>Time</th>
                <th>Table</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Status</th>
                <th className="col-actions">Details</th>
              </tr>
            </thead>
            <tbody id="tx-body">
              {loading && rows.length === 0 ? (
                <tr className="table-empty">
                  <td colSpan={8}>
                    <div className="empty-state">Loading transactions…</div>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr className="table-empty">
                  <td colSpan={8}>
                    <div className="empty-state">No transactions found for the selected filters.</div>
                  </td>
                </tr>
              ) : (
                rows.map((tx) => (
                  <tr key={tx.transaction_id}>
                    <td className="cell-name" data-label="Transaction ID">
                      #{tx.transaction_id}
                    </td>
                    <td data-label="Date">
                      <span className="cell-date">{tx.dateLabel}</span>
                    </td>
                    <td data-label="Time">{tx.timeLabel}</td>
                    <td data-label="Table">{tx.tableLabel}</td>
                    <td data-label="Items">{tx.itemsCount}</td>
                    <td data-label="Amount">{formatPeso(tx.amount)}</td>
                    <td data-label="Status">
                      <span className={getStatusBadgeClass(tx.status)}>{tx.status}</span>
                    </td>
                    <td className="col-actions" data-label="Details">
                      <button
                        type="button"
                        className="button button--outline button--small"
                        onClick={() => {
                          setAddonsExpanded(false);
                          setSelectedTx(tx);
                        }}
                      >
                        <svg className="icon"><use href="#icon-eye" /></svg>
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-foot">
          <span className="pill" id="tx-pill">
            {totalCount} {totalCount === 1 ? 'transaction' : 'transactions'}
          </span>

          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
              <button
                type="button"
                className="button button--outline button--small"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--brand-dark)' }}>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="button button--outline button--small"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </section>

      {selectedTx && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedTx(null);
          }}
        >
          <section className="modal tx-detail-modal" role="dialog" aria-modal="true" aria-labelledby="tx-detail-title">
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-receipt" /></svg>
              <span id="tx-detail-title">Transaction #{selectedTx.transaction_id}</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => setSelectedTx(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>
            <div className="modal-body tx-detail-body">
              <div className="tx-detail-meta">
                <div>
                  <p className="tx-detail-table">{selectedTx.tableLabel}</p>
                  <p className="tx-detail-datetime">
                    {selectedTx.dateLabel} · {selectedTx.timeLabel}
                  </p>
                  <p className="tx-detail-session">
                    Session: {selectedTx.sessionStartLabel || '—'} – {selectedTx.sessionEndLabel || '—'}
                  </p>
                  {selectedTx.customerName && (
                    <p className="tx-detail-customer">Guest: {selectedTx.customerName}</p>
                  )}
                </div>
                <div className="tx-detail-badges">
                  <span className={getStatusBadgeClass(selectedTx.status)}>{selectedTx.status}</span>
                  <span className="tx-detail-method">{selectedTx.paymentMethod}</span>
                </div>
              </div>

              <div className="tx-detail-card">
                <div className="tx-detail-row">
                  <span className="tx-detail-label">Unli 199 Base ({selectedTx.pax} pax)</span>
                  <span className="tx-detail-value">{formatPeso(selectedTx.baseTotal)}</span>
                </div>

                {selectedTx.items?.length > 0 ? (
                  <>
                    <button
                      type="button"
                      className="tx-detail-row tx-detail-row--toggle"
                      aria-expanded={addonsExpanded}
                      onClick={() => setAddonsExpanded((prev) => !prev)}
                    >
                      <span className="tx-detail-label tx-detail-label--toggle">
                        <span>Add-ons Total</span>
                        <span className="tx-detail-count">
                          ({selectedTx.items.length} {selectedTx.items.length === 1 ? 'item' : 'items'})
                        </span>
                        <svg
                          className={`tx-detail-chevron${addonsExpanded ? ' is-open' : ''}`}
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            fillRule="evenodd"
                            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </span>
                      <span className="tx-detail-value">{formatPeso(selectedTx.addonsTotal)}</span>
                    </button>

                    {addonsExpanded && (
                      <div className="tx-detail-addons">
                        {selectedTx.items.map((it, idx) => (
                          <div key={idx} className="tx-detail-addon-row">
                            <span className="tx-detail-label">
                              <span className="tx-detail-qty">{it.quantity}×</span>
                              {it.name}
                            </span>
                            <span className="tx-detail-value">{formatPeso(it.subtotal)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="tx-detail-row">
                    <span className="tx-detail-label">Add-ons Total</span>
                    <span className="tx-detail-value">{formatPeso(selectedTx.addonsTotal)}</span>
                  </div>
                )}

                <div
                  className={`tx-detail-row${Number(selectedTx.penaltyTotal) === 0 ? ' tx-detail-row--muted' : ''}`}
                >
                  <span className="tx-detail-label">Overtime Penalties</span>
                  <span className="tx-detail-value">{formatPeso(selectedTx.penaltyTotal)}</span>
                </div>
                {Number(selectedTx.discountAmount) > 0 && (
                  <div className="tx-detail-row tx-detail-row--discount">
                    <span className="tx-detail-label">
                      {DISCOUNT_LABELS[selectedTx.discountType] || 'PWD / Senior'} Discount
                      {selectedTx.discountPax > 0 ? ` (${selectedTx.discountPax} × 20%)` : ''}
                    </span>
                    <span className="tx-detail-value">−{formatPeso(selectedTx.discountAmount)}</span>
                  </div>
                )}
                <div className="tx-detail-row tx-detail-row--total">
                  <span className="tx-detail-label">Total Amount</span>
                  <span className="tx-detail-value">{formatPeso(selectedTx.amount)}</span>
                </div>
              </div>

              {String(selectedTx.paymentMethod || '').toLowerCase() === 'gcash' && (
                <div>
                  <p className="tx-detail-section-title">Proof of Payment</p>
                  {selectedTx.paymentProofUrl ? (
                    <div className="tx-detail-proof">
                      <a
                        href={selectedTx.paymentProofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="tx-detail-proof-link"
                      >
                        <img
                          src={selectedTx.paymentProofUrl}
                          alt={`GCash proof of payment for Transaction #${selectedTx.transaction_id}`}
                          className="tx-detail-proof-img"
                        />
                      </a>
                      <a
                        href={selectedTx.paymentProofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="tx-detail-proof-open"
                      >
                        Open Full Image
                      </a>
                    </div>
                  ) : (
                    <div className="tx-detail-proof tx-detail-proof--empty">
                      No proof of payment uploaded.
                    </div>
                  )}
                </div>
              )}

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => setSelectedTx(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

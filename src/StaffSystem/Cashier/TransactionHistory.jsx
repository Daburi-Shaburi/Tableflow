import { useState } from 'react';
import '../../style/cashier-history.css';
import useTransactionHistory, { PAGE_SIZE } from './hooks/useTransactionHistory';
import { formatPeso } from './hooks/useBillRequests';

const METHODS = ['All', 'Cash', 'GCash'];

// The amount column may be named differently (total, total_amount, ...), so look it up.
function pickTotal(row) {
  const preferred = ['total', 'total_amount', 'grand_total', 'amount', 'total_price', 'amount_paid'];
  for (const k of preferred) {
    if (row[k] !== undefined && row[k] !== null) return Number(row[k]) || 0;
  }
  const keys = Object.keys(row);
  const loose = keys.find((k) => /total|amount/i.test(k) && !/sub/i.test(k));
  if (loose) return Number(row[loose]) || 0;
  const sub = keys.find((k) => /subtotal/i.test(k));
  return sub ? Number(row[sub]) || 0 : 0;
}

function pickDiscount(row) {
  return Number(row.discount_amount) || 0;
}

function pickDate(row) {
  const raw =
    row.created_at ?? row.created_on ?? row.transaction_date ?? row.paid_at ?? row.date ?? null;
  if (!raw) return '-';
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? '-'
    : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// 1 … 4 5 [6] 7 8 … 20
function pageList(page, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap-' + p);
    out.push(p);
  });
  return out;
}

export default function TransactionHistory() {
  const [page, setPage] = useState(1);
  const [method, setMethod] = useState('All');
  const { rows, totalCount, error, loading, refresh } = useTransactionHistory(page, method);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const first = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, totalCount);
  const pageTotal = rows.reduce((sum, r) => sum + pickTotal(r), 0);

  function changeMethod(m) {
    setMethod(m);
    setPage(1);
  }

  return (
    <main className="page">
      <div className="page-title">
        <div>
          <h2>Transaction history</h2>
          <p>All completed payments, newest first. {PAGE_SIZE} per page.</p>
        </div>
      </div>

      <section className="card">
        <div className="card-head th-head">
          <div className="th-filters" role="group" aria-label="Payment method filter">
            {METHODS.map((m) => (
              <button
                key={m}
                type="button"
                className={`th-chip ${method === m ? 'is-active' : ''}`}
                onClick={() => changeMethod(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <button type="button" className="th-chip" onClick={refresh} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>

        {error && <p className="th-msg th-msg--error">Error: {error}</p>}

        <div className="th-table-wrap">
          <table className="th-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Date &amp; time</th>
                <th>Payment</th>
                <th>Status</th>
                <th className="th-num">Discount</th>
                <th className="th-num">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.transaction_id}>
                  <td>{r.transaction_id}</td>
                  <td>{pickDate(r)}</td>
                  <td>{r.payment_method || '-'}</td>
                  <td>{r.status || '-'}</td>
                  <td className="th-num">
                    {pickDiscount(r) > 0 ? `−${formatPeso(pickDiscount(r))}` : '-'}
                  </td>
                  <td className="th-num">{formatPeso(pickTotal(r))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && !error && rows.length === 0 && (
          <p className="th-msg">
            {totalCount > 0 && page > 1
              ? 'No transactions on this page.'
              : 'No transactions found.'}
          </p>
        )}

        <div className="th-footer">
          <span className="th-count">
            {totalCount === 0
              ? '0 transactions'
              : `Showing ${first}–${last} of ${totalCount}`}
            {rows.length > 0 && ` · Page total ${formatPeso(pageTotal)}`}
          </span>

          <nav className="th-pager" aria-label="Pagination">
            <button
              type="button"
              className="th-page"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
            >
              ‹ Prev
            </button>
            {pageList(page, totalPages).map((p) =>
              typeof p === 'string' ? (
                <span key={p} className="th-gap">…</span>
              ) : (
                <button
                  key={p}
                  type="button"
                  className={`th-page ${p === page ? 'is-active' : ''}`}
                  onClick={() => setPage(p)}
                  disabled={loading}
                  aria-current={p === page ? 'page' : undefined}
                >
                  {p}
                </button>
              )
            )}
            <button
              type="button"
              className="th-page"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
            >
              Next ›
            </button>
          </nav>
        </div>
      </section>
    </main>
  );
}
'use client';

import { useEffect, useState } from 'react';
import { getManilaTodayStr } from '../../../lib/manilaDate';
import { formatFullDay, shiftManilaDate } from '../../../lib/ownerAnalytics';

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
  if (preset === 'lastmonth') {
    const firstOfThisMonth = `${todayStr.slice(0, 7)}-01`;
    const lastOfPrevMonth = shiftManilaDate(firstOfThisMonth, -1);
    return { from: `${lastOfPrevMonth.slice(0, 7)}-01`, to: lastOfPrevMonth };
  }
  // Default: '7' (Last 7 Days)
  return { from: shiftManilaDate(todayStr, -6), to: todayStr };
}

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function SalesReportView({ isVisible }) {
  const initialRange = getPresetRange('7');
  const [quickRange, setQuickRange] = useState('7');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function fetchReport(from, to, isCancelled = () => false) {
    if (!from || !to) {
      setError('Please select both From and To dates.');
      return;
    }
    if (from > to) {
      setError('From date cannot be later than To date.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/owner/sales-report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { cache: 'no-store' }
      );
      const json = await res.json().catch(() => ({}));
      if (isCancelled()) return;
      if (!res.ok) {
        setError(json.message || 'Failed to generate sales report.');
        setLoading(false);
        return;
      }
      setReport(json);
      setLoading(false);
    } catch (err) {
      if (isCancelled()) return;
      console.error('SalesReportView fetch error:', err);
      setError('Network error while generating sales report.');
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isVisible) return;
    let ignore = false;
    fetchReport(fromDate, toDate, () => ignore);
    return () => {
      ignore = true;
    };
    // Only auto-load when view becomes visible; explicit changes use Generate Report or preset change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisible]);

  const handleQuickChange = (nextPreset) => {
    setQuickRange(nextPreset);
    setError('');
    if (nextPreset === 'custom') return;
    const range = getPresetRange(nextPreset);
    setFromDate(range.from);
    setToDate(range.to);
    fetchReport(range.from, range.to);
  };

  const handleGenerate = () => {
    fetchReport(fromDate, toDate);
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const { summary, breakdown } = report;
    const lines = [
      ['Date', 'Orders', 'Items Sold', 'Revenue', 'Share of Revenue (%)'].map(csvCell).join(','),
      ...(breakdown || []).map((r) =>
        [
          r.date,
          r.orders,
          r.itemsSold,
          Number(r.revenue || 0).toFixed(2),
          Number(r.sharePct || 0).toFixed(2),
        ]
          .map(csvCell)
          .join(',')
      ),
      [
        'TOTAL',
        summary?.totalOrders ?? 0,
        summary?.totalItemsSold ?? 0,
        Number(summary?.totalRevenue || 0).toFixed(2),
        summary?.totalRevenue > 0 ? '100.00' : '0.00',
      ]
        .map(csvCell)
        .join(','),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sales-report-${report.from}-to-${report.to}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const summary = report?.summary;
  const breakdown = report?.breakdown || [];
  const metaLabel = report
    ? `${formatFullDay(report.from)} – ${formatFullDay(report.to)}`
    : '-';

  return (
    <div id="view-report" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-report" /></svg></span>
        <div><h2>Sales Report</h2><p>Generate a report for financial auditing.</p></div>
      </div>

      <section className="panel filter-panel">
        <div className="filter-grid filter-grid--4">
          <div className="field">
            <label htmlFor="rep-quick">Date Range</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select
                className="select has-icon"
                id="rep-quick"
                value={quickRange}
                onChange={(e) => handleQuickChange(e.target.value)}
              >
                <option value="today">Today</option>
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="month">This Month</option>
                <option value="lastmonth">Last Month</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="rep-from">From</label>
            <input
              className="input"
              type="date"
              id="rep-from"
              max={toDate || undefined}
              value={fromDate}
              onChange={(e) => {
                const nextFrom = e.target.value;
                setFromDate(toDate && nextFrom > toDate ? toDate : nextFrom);
                setQuickRange('custom');
                if (error) setError('');
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="rep-to">To</label>
            <input
              className="input"
              type="date"
              id="rep-to"
              min={fromDate || undefined}
              value={toDate}
              onChange={(e) => {
                const nextTo = e.target.value;
                setToDate(nextTo);
                if (fromDate && nextTo && fromDate > nextTo) {
                  setFromDate(nextTo);
                }
                setQuickRange('custom');
                if (error) setError('');
              }}
            />
          </div>
          <div className="field field--action">
            <button
              type="button"
              className="button button--primary"
              id="rep-generate"
              disabled={loading}
              onClick={handleGenerate}
            >
              <svg className="icon"><use href="#icon-report" /></svg>
              {loading ? 'Generating…' : 'Generate Report'}
            </button>
          </div>
        </div>
        {error && <p className="field-error" id="rep-error" role="alert">{error}</p>}
      </section>

      <div id="rep-results">
        <div className="report-head">
          <div>
            <h3 className="report-title" id="rep-title">Sales Report</h3>
            <p className="report-meta" id="rep-meta">{metaLabel}</p>
          </div>
          <div className="report-actions">
            <button
              type="button"
              className="button button--outline button--small"
              id="rep-csv"
              disabled={!report || loading}
              onClick={handleDownloadCsv}
            >
              <svg className="icon"><use href="#icon-download" /></svg>Download CSV
            </button>
            <button
              type="button"
              className="button button--outline button--small"
              id="rep-print"
              disabled={!report || loading}
              onClick={handlePrint}
            >
              <svg className="icon"><use href="#icon-print" /></svg>Print
            </button>
          </div>
        </div>

        <div className="stat-grid stat-grid--4">
          <div className="stat-card">
            <span className="stat-icon"><svg className="icon"><use href="#icon-peso" /></svg></span>
            <div>
              <p className="stat-label">Total Revenue</p>
              <p className="stat-number stat-number--money" id="rep-revenue">
                {loading && !summary ? '…' : summary ? formatPeso(summary.totalRevenue) : '-'}
              </p>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-bag" /></svg></span>
            <div>
              <p className="stat-label">Number of Orders</p>
              <p className="stat-number" id="rep-orders">
                {loading && !summary ? '…' : summary ? summary.totalOrders.toLocaleString() : '-'}
              </p>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-receipt" /></svg></span>
            <div>
              <p className="stat-label">Avg. Order Value</p>
              <p className="stat-number stat-number--money" id="rep-aov">
                {loading && !summary ? '…' : summary ? formatPeso(summary.avgOrderValue) : '-'}
              </p>
            </div>
          </div>
          <div className="stat-card">
            <span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-utensils" /></svg></span>
            <div>
              <p className="stat-label">Items Sold</p>
              <p className="stat-number" id="rep-items">
                {loading && !summary ? '…' : summary ? summary.totalItemsSold.toLocaleString() : '-'}
              </p>
            </div>
          </div>
        </div>

        <section className="panel panel--flush">
          <div className="panel-head panel-head--pad">
            <h2 className="panel-title">
              <svg className="icon"><use href="#icon-calendar" /></svg>
              <span id="rep-breakdown-title">Sales Breakdown</span>
            </h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th id="rep-col-date">Date</th>
                  <th className="num">Orders</th>
                  <th className="num">Items Sold</th>
                  <th className="num">Revenue</th>
                  <th>Share of Revenue</th>
                </tr>
              </thead>
              <tbody id="rep-body">
                {breakdown.length === 0 ? (
                  <tr className="table-empty">
                    <td colSpan={5}>
                      <div className="empty-state">
                        <p>{loading ? 'Generating report…' : 'No sales data for this date range.'}</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  breakdown.map((row) => (
                    <tr key={row.date}>
                      <td>
                        <span className="cell-date">{row.dateLabel}</span>
                      </td>
                      <td className="num">{row.orders.toLocaleString()}</td>
                      <td className="num">{row.itemsSold.toLocaleString()}</td>
                      <td className="num">{formatPeso(row.revenue)}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div className="hbar-track" style={{ flex: 1, minWidth: '80px' }}>
                            <span style={{ width: `${Math.min(100, Math.max(0, row.sharePct))}%` }} />
                          </div>
                          <span style={{ minWidth: '48px', textAlign: 'right', fontWeight: 600 }}>
                            {row.sharePct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {summary && breakdown.length > 0 && (
                <tfoot id="rep-foot">
                  <tr>
                    <td>Total</td>
                    <td className="num">{summary.totalOrders.toLocaleString()}</td>
                    <td className="num">{summary.totalItemsSold.toLocaleString()}</td>
                    <td className="num">{formatPeso(summary.totalRevenue)}</td>
                    <td>{summary.totalRevenue > 0 ? '100.0%' : '0.0%'}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <div className="table-foot">
            <span className="table-note">
              <svg className="icon"><use href="#icon-info" /></svg>
              <span id="rep-note">
                {report
                  ? `Showing ${breakdown.length} ${breakdown.length === 1 ? 'day' : 'days'} (${metaLabel}). Items Sold includes Unli 199 pax and add-on items.`
                  : 'Select a date range and click Generate Report.'}
              </span>
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}

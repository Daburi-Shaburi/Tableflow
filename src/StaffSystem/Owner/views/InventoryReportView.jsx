'use client';

import { useEffect, useMemo, useState } from 'react';
import { getManilaTodayStr } from '../../../lib/manilaDate';
import { shiftManilaDate } from '../../../lib/ownerAnalytics';

function formatQty(val, unit = '') {
  const num = Number(val) || 0;
  const formatted = Number.isInteger(num)
    ? num.toLocaleString('en-PH')
    : num.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return unit ? `${formatted} ${unit}` : formatted;
}

function getPresetRange(preset) {
  const todayStr = getManilaTodayStr();
  if (preset === 'today') return { from: todayStr, to: todayStr };
  if (preset === '7') return { from: shiftManilaDate(todayStr, -6), to: todayStr };
  if (preset === '90') return { from: shiftManilaDate(todayStr, -89), to: todayStr };
  return { from: shiftManilaDate(todayStr, -29), to: todayStr };
}

export default function InventoryReportView({ isVisible }) {
  const initialRange = getPresetRange('30');
  const [quickRange, setQuickRange] = useState('30');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [avgBasis, setAvgBasis] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [sortBy, setSortBy] = useState('usage'); // 'usage' | 'waste-rate' | 'spoilage' | 'in-vs-out'
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isVisible) return;
    if (!fromDate || !toDate || fromDate > toDate) return;

    let ignore = false;
    async function loadReport() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          from: fromDate,
          to: toDate,
          search: searchQuery.trim(),
        });
        const res = await fetch(`/api/owner/inventory-report?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.message || 'Failed to load inventory report.');
        }
        if (!ignore) setData(json);
      } catch (err) {
        if (!ignore) setError(err.message || 'Failed to load inventory report.');
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadReport();
    return () => {
      ignore = true;
    };
  }, [isVisible, fromDate, toDate, searchQuery]);

  const handleQuickChange = (val) => {
    setQuickRange(val);
    setError('');
    if (val === 'custom') return;
    const range = getPresetRange(val);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const summary = data?.summary;
  const items = useMemo(() => {
    const list = [...(data?.items || [])];
    list.sort((a, b) => {
      if (sortBy === 'waste-rate') {
        return (
          b.wasteRatePct - a.wasteRatePct ||
          b.wastedQty - a.wastedQty ||
          a.item_name.localeCompare(b.item_name)
        );
      }
      if (sortBy === 'spoilage') {
        return (
          b.spoiledQty - a.spoiledQty ||
          b.spoilageRatePct - a.spoilageRatePct ||
          a.item_name.localeCompare(b.item_name)
        );
      }
      if (sortBy === 'in-vs-out') {
        return (
          b.stockIn + b.stockOut - (a.stockIn + a.stockOut) ||
          b.stockOut - a.stockOut ||
          a.item_name.localeCompare(b.item_name)
        );
      }
      return (
        b.usedQty - a.usedQty ||
        b.wastedQty - a.wastedQty ||
        b.spoiledQty - a.spoiledQty ||
        a.item_name.localeCompare(b.item_name)
      );
    });
    return list;
  }, [data?.items, sortBy]);

  const avgHeaderLabel =
    avgBasis === 'weekly' ? 'Avg / Week' : avgBasis === 'monthly' ? 'Avg / Month' : 'Avg / Day';
  const summaryAvg =
    avgBasis === 'weekly'
      ? summary?.avgWeeklyUsed
      : avgBasis === 'monthly'
        ? summary?.avgMonthlyUsed
        : summary?.avgDailyUsed;

  const getItemAvg = (item) => {
    if (avgBasis === 'weekly') return item.avgWeekly;
    if (avgBasis === 'monthly') return item.avgMonthly;
    return item.avgDaily;
  };

  return (
    <div id="view-inventory-report" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-layers" /></svg></span>
        <div>
          <h2>Inventory Report</h2>
          <p>Track ingredient usage, waste, spoilage, and stock movement (excluding menu items).</p>
        </div>
      </div>

      <section className="panel filter-panel">
        <div className="toolbar toolbar--grid inv-rep-toolbar" style={{ padding: 0, borderBottom: 'none' }}>
          <div className="field">
            <label htmlFor="inv-rep-quick">Date Range</label>
            <select
              className="select"
              id="inv-rep-quick"
              value={quickRange}
              onChange={(e) => handleQuickChange(e.target.value)}
            >
              <option value="today">Today</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="custom">Custom</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="inv-rep-from">From</label>
            <input
              className="input"
              type="date"
              id="inv-rep-from"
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
            <label htmlFor="inv-rep-to">To</label>
            <input
              className="input"
              type="date"
              id="inv-rep-to"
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

          <div className="field">
            <label htmlFor="inv-rep-avg">Avg Usage</label>
            <select
              className="select"
              id="inv-rep-avg"
              value={avgBasis}
              onChange={(e) => setAvgBasis(e.target.value)}
            >
              <option value="daily">Per Day</option>
              <option value="weekly">Per Week</option>
              <option value="monthly">Per Month</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="inv-rep-sort">Sort by</label>
            <select
              className="select"
              id="inv-rep-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="usage">Usage</option>
              <option value="waste-rate">Waste Rate</option>
              <option value="spoilage">Spoilage</option>
              <option value="in-vs-out">In vs. Out</option>
            </select>
          </div>

          <div className="field field--search">
            <label htmlFor="inv-rep-search">Search</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-search" /></svg>
              <input
                className="input has-icon"
                type="search"
                id="inv-rep-search"
                placeholder="Search ingredient..."
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <div className="stat-grid stat-grid--4">
        <button
          type="button"
          className={`stat-card stat-card--interactive${sortBy === 'usage' ? ' is-active' : ''}`}
          aria-pressed={sortBy === 'usage'}
          onClick={() => setSortBy('usage')}
        >
          <span className="stat-icon">
            <svg className="icon"><use href="#icon-utensils" /></svg>
          </span>
          <div>
            <p className="stat-label">Kitchen Usage</p>
            <p className="stat-number stat-number--md">
              {loading && !data ? '…' : formatQty(summary?.totalUsed ?? 0)}
            </p>
            <p className="stat-sub">
              {avgHeaderLabel}: {formatQty(summaryAvg ?? 0)}
            </p>
          </div>
        </button>

        <button
          type="button"
          className={`stat-card stat-card--interactive${sortBy === 'waste-rate' ? ' is-active' : ''}`}
          aria-pressed={sortBy === 'waste-rate'}
          onClick={() => setSortBy('waste-rate')}
        >
          <span className="stat-icon stat-icon--danger">
            <svg className="icon"><use href="#icon-trash" /></svg>
          </span>
          <div>
            <p className="stat-label">Waste</p>
            <p className="stat-number stat-number--md">
              {loading && !data ? '…' : formatQty(summary?.totalWasted ?? 0)}
            </p>
            <p className="stat-sub">
              Waste rate: {(summary?.overallWasteRatePct ?? 0).toFixed(1)}%
            </p>
          </div>
        </button>

        <button
          type="button"
          className={`stat-card stat-card--interactive${sortBy === 'spoilage' ? ' is-active' : ''}`}
          aria-pressed={sortBy === 'spoilage'}
          onClick={() => setSortBy('spoilage')}
        >
          <span className="stat-icon stat-icon--danger">
            <svg className="icon"><use href="#icon-alert" /></svg>
          </span>
          <div>
            <p className="stat-label">Spoilage (Expired)</p>
            <p className="stat-number stat-number--md">
              {loading && !data ? '…' : formatQty(summary?.totalSpoiled ?? 0)}
            </p>
            <p className="stat-sub">
              Spoilage rate: {(summary?.overallSpoilageRatePct ?? 0).toFixed(1)}%
            </p>
          </div>
        </button>

        <button
          type="button"
          className={`stat-card stat-card--interactive${sortBy === 'in-vs-out' ? ' is-active' : ''}`}
          aria-pressed={sortBy === 'in-vs-out'}
          onClick={() => setSortBy('in-vs-out')}
        >
          <span className="stat-icon stat-icon--available">
            <svg className="icon"><use href="#icon-layers" /></svg>
          </span>
          <div>
            <p className="stat-label">In vs. Out</p>
            <p className="stat-number stat-number--md">
              {loading && !data
                ? '…'
                : `+${formatQty(summary?.totalIn ?? 0)} / −${formatQty(summary?.totalOut ?? 0)}`}
            </p>
            <p className="stat-sub">
              Net: {(summary?.netFlow ?? 0) >= 0 ? '+' : ''}
              {formatQty(summary?.netFlow ?? 0)}
            </p>
          </div>
        </button>
      </div>

      <section className="panel panel--flush">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ingredient</th>
                <th>Used in Kitchen</th>
                <th>{avgHeaderLabel}</th>
                <th>Waste</th>
                <th>Spoilage</th>
                <th>In vs. Out</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr className="table-empty">
                  <td colSpan={6}>
                    <div className="empty-state">Loading inventory report…</div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr className="table-empty">
                  <td colSpan={6}>
                    <div className="empty-state">No ingredients found for the selected filters.</div>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.inventory_id}>
                    <td className="cell-name" data-label="Ingredient">
                      {item.item_name}
                      <span className="inv-rep-unit">({item.unit})</span>
                    </td>
                    <td data-label="Used in Kitchen">{formatQty(item.usedQty, item.unit)}</td>
                    <td data-label={avgHeaderLabel}>{formatQty(getItemAvg(item), item.unit)}</td>
                    <td data-label="Waste">
                      <span>{formatQty(item.wastedQty, item.unit)}</span>
                      <span className="inv-rep-rate"> ({item.wasteRatePct.toFixed(1)}%)</span>
                    </td>
                    <td data-label="Spoilage">
                      <span>{formatQty(item.spoiledQty, item.unit)}</span>
                      <span className="inv-rep-rate"> ({item.spoilageRatePct.toFixed(1)}%)</span>
                    </td>
                    <td data-label="In vs. Out">
                      <span className="inv-rep-in">+{formatQty(item.stockIn)}</span>
                      {' / '}
                      <span className="inv-rep-out">−{formatQty(item.stockOut)}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-foot">
          <span className="pill">
            {items.length} {items.length === 1 ? 'ingredient' : 'ingredients'}
          </span>
          <span className="table-note">
            <svg className="icon"><use href="#icon-info" /></svg>
            <span>
              {data?.rangeLabel || `${fromDate} – ${toDate}`} · Excludes menu items
            </span>
          </span>
        </div>
      </section>
    </div>
  );
}

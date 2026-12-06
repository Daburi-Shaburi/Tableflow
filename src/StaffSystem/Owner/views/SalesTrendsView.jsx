'use client';

import { useEffect, useState } from 'react';

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactPeso(amount) {
  const n = Number(amount) || 0;
  if (n >= 1000000) return `₱${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `₱${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `₱${Math.round(n)}`;
}

const PERIOD_LABELS = {
  today: 'Today',
  '7d': 'Last 7 Days',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

const PREV_PERIOD_LABELS = {
  today: 'vs. yesterday',
  '7d': 'vs. prior 7d',
  weekly: 'vs. prior 8w',
  monthly: 'vs. prior 12m',
  yearly: 'vs. prior 5y',
};

function renderDelta(deltaPct, label) {
  if (deltaPct === null || deltaPct === undefined) return null;
  const isPos = deltaPct > 0;
  const isNeg = deltaPct < 0;
  const color = isPos ? '#2e7d32' : isNeg ? '#c0392b' : 'inherit';
  const arrow = isPos ? '▲ ' : isNeg ? '▼ ' : '';
  const sign = isPos ? '+' : '';
  return (
    <span style={{ color, fontWeight: 700, marginLeft: '6px' }}>
      {arrow}
      {sign}
      {deltaPct.toFixed(1)}% {label}
    </span>
  );
}

function SalesTrendChart({ points = [] }) {
  if (!points.length || points.every((p) => p.value === 0)) {
    return <p className="ch-empty">No sales recorded for this period yet.</p>;
  }

  const width = 620;
  const height = 220;
  const padLeft = 48;
  const padRight = 22;
  const padTop = 26;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = Math.max(...points.map((p) => p.value), 1);
  const stepX = points.length > 1 ? innerW / (points.length - 1) : 0;

  const coords = points.map((p, idx) => {
    const x = points.length > 1 ? padLeft + idx * stepX : padLeft + innerW / 2;
    const y = padTop + innerH - (p.value / maxVal) * innerH;
    return { ...p, x, y };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const gridRatios = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Sales Trend">
      {gridRatios.map((r) => {
        const y = padTop + innerH * (1 - r);
        return (
          <g key={r}>
            <line className="ch-grid" x1={padLeft} y1={y} x2={width - padRight} y2={y} />
            <text className="ch-axis" x={padLeft - 8} y={y + 4} textAnchor="end">
              {formatCompactPeso(maxVal * r)}
            </text>
          </g>
        );
      })}

      <path className="ch-line" d={linePath} />

      {coords.map((c, idx) => (
        <g key={`${c.label}-${idx}`}>
          <circle className="ch-dot" cx={c.x} cy={c.y} r={4.5} />
          {c.value > 0 && (
            <text className="ch-val" x={c.x} y={c.y - 10} textAnchor="middle">
              {formatCompactPeso(c.value)}
            </text>
          )}
          <text className="ch-axis" x={c.x} y={height - 10} textAnchor="middle">
            {c.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function SalesTrendsView({ isVisible }) {
  const [category, setCategory] = useState('all');
  const [period, setPeriod] = useState('7d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isVisible) return;
    let ignore = false;

    async function fetchAnalytics() {
      try {
        const res = await fetch(
          `/api/owner/sales-analytics?period=${encodeURIComponent(period)}&category=${encodeURIComponent(category)}`,
          { cache: 'no-store' }
        );
        const json = await res.json().catch(() => ({}));
        if (ignore) return;
        if (!res.ok) {
          setError(json.message || 'Failed to load sales analytics.');
          setLoading(false);
          return;
        }
        setError('');
        setData(json);
        setLoading(false);
      } catch (err) {
        if (ignore) return;
        console.error('SalesTrendsView fetch error:', err);
        setError('Network error while loading sales analytics.');
        setLoading(false);
      }
    }

    fetchAnalytics();
    return () => {
      ignore = true;
    };
  }, [isVisible, period, category]);

  const categories = data?.categories || ['Unli 199', 'Overtime Penalties'];
  const kpis = data?.kpis;
  const trendPoints = data?.trend?.points || [];
  const topSelling = data?.topSelling || [];
  const maxTopRev = Math.max(...topSelling.map((i) => i.revenue), 1);
  const peakBlocks = data?.peak?.blocks || [];

  return (
    <div id="view-sales" hidden={!isVisible}>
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
              <select
                className="select has-icon"
                id="sales-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="sales-period">Time Period</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select
                className="select has-icon"
                id="sales-period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <p className="field-error" role="alert" style={{ marginBottom: '12px' }}>
          {error}
        </p>
      )}

      <div className="stat-grid stat-grid--4">
        <div className="stat-card">
          <span className="stat-icon"><svg className="icon"><use href="#icon-peso" /></svg></span>
          <div>
            <p className="stat-label">Today&apos;s Sales</p>
            <p className="stat-number stat-number--money" id="kpi-today">
              {loading && !kpis ? '…' : formatPeso(kpis?.todaySales)}
            </p>
            <p className="stat-sub" id="kpi-today-sub">
              {kpis ? (
                <>
                  {kpis.todayCount} {kpis.todayCount === 1 ? 'tx' : 'txs'}
                  {renderDelta(kpis.todayDeltaPct, 'vs. yesterday')}
                </>
              ) : (
                '-'
              )}
            </p>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-calendar" /></svg></span>
          <div>
            <p className="stat-label">Weekly Sales</p>
            <p className="stat-number stat-number--money" id="kpi-week">
              {loading && !kpis ? '…' : formatPeso(kpis?.weekSales)}
            </p>
            <p className="stat-sub" id="kpi-week-sub">
              {kpis ? (
                <>
                  {kpis.weekCount} {kpis.weekCount === 1 ? 'tx' : 'txs'}
                  {renderDelta(kpis.weekDeltaPct, 'vs. prior 7d')}
                </>
              ) : (
                '-'
              )}
            </p>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-chart-line" /></svg></span>
          <div>
            <p className="stat-label">Monthly Sales</p>
            <p className="stat-number stat-number--money" id="kpi-month">
              {loading && !kpis ? '…' : formatPeso(kpis?.monthSales)}
            </p>
            <p className="stat-sub" id="kpi-month-sub">
              {kpis ? (
                <>
                  {kpis.monthCount} {kpis.monthCount === 1 ? 'tx' : 'txs'}
                  {renderDelta(kpis.monthDeltaPct, 'vs. prior 30d')}
                </>
              ) : (
                '-'
              )}
            </p>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-users" /></svg></span>
          <div>
            <p className="stat-label">Total Customers</p>
            <p className="stat-number" id="kpi-customers">
              {loading && !kpis ? '…' : (kpis?.totalCustomers ?? 0).toLocaleString()}
            </p>
            <p className="stat-sub" id="kpi-customers-sub">
              {kpis ? (
                <>
                  {kpis.totalTransactions} {kpis.totalTransactions === 1 ? 'bill' : 'bills'}
                  {renderDelta(kpis.customersDeltaPct, PREV_PERIOD_LABELS[period])}
                </>
              ) : (
                '-'
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="two-column">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><svg className="icon"><use href="#icon-chart-line" /></svg>Sales Trend</h2>
            <span className="pill" id="trend-pill">
              {data ? formatPeso(data.trend?.total) : '-'}
            </span>
          </div>
          <div className="chart-box" id="trend-chart">
            {loading && !data ? (
              <p className="ch-empty">Loading sales trend…</p>
            ) : (
              <SalesTrendChart points={trendPoints} />
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><svg className="icon"><use href="#icon-trophy" /></svg><span id="top-title">Top Sales Contributors</span></h2>
            <span className="pill" id="top-pill">
              {topSelling.length > 0 ? `Top ${topSelling.length}` : '-'}
            </span>
          </div>
          <div className="chart-box" id="top-chart">
            {loading && !data ? (
              <p className="ch-empty">Loading top sales contributors…</p>
            ) : topSelling.length === 0 ? (
              <p className="ch-empty">No item sales recorded for this filter.</p>
            ) : (
              <div className="hbar-list">
                {topSelling.map((item) => {
                  const pct = Math.max(4, Math.round((item.revenue / maxTopRev) * 100));
                  return (
                    <div className="hbar-row" key={item.name}>
                      <div className="hbar-top">
                        <span className="hbar-name">{item.name}</span>
                        <span className="hbar-val">
                          {formatPeso(item.revenue)} ({item.quantity})
                        </span>
                      </div>
                      <div className="hbar-track">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <p className="chart-note" id="top-note">
            {topSelling.length > 0
              ? `Showing top revenue contributors for ${PERIOD_LABELS[period].toLowerCase()}.`
              : ''}
          </p>
        </section>
      </div>

      <section className="panel panel--spaced">
        <div className="panel-head">
          <h2 className="panel-title"><svg className="icon"><use href="#icon-clock" /></svg>Peak Hours Analysis</h2>
          <span className="pill" id="peak-pill">
            {data?.peak?.peakName || '-'}
          </span>
        </div>
        <div
          className={`peak-grid ${peakBlocks.length === 3 ? 'peak-grid--3' : ''}`.trim()}
          id="peak-blocks"
        >
          {peakBlocks.map((block) => (
            <div
              key={block.id}
              className={`peak-block ${block.isPeak ? 'is-peak' : ''}`.trim()}
            >
              <svg className="icon"><use href={block.icon} /></svg>
              <span className="peak-name">{block.name}</span>
              <span className="peak-time">{block.time}</span>
              <span className="peak-val">{(block.pax ?? 0).toLocaleString()} pax</span>
              <span className="peak-tag">
                {block.isPeak
                  ? `Peak · ${formatPeso(block.sales)}`
                  : formatPeso(block.sales)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

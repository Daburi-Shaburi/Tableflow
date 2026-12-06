'use client';

import { useEffect, useState } from 'react';
import { getManilaTodayStr } from '../../../lib/manilaDate';
import { shiftManilaDate } from '../../../lib/ownerAnalytics';

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactValue(val, metric) {
  const n = Number(val) || 0;
  if (metric === 'orders') {
    return `${Math.round(n).toLocaleString('en-PH')}`;
  }
  if (n >= 1000000) return `₱${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `₱${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `₱${Math.round(n)}`;
}

function formatMetricValue(val, metric) {
  if (metric === 'orders') {
    const n = Number(val) || 0;
    const formatted = Number.isInteger(n) ? n.toLocaleString('en-PH') : n.toFixed(1);
    return `${formatted} ${n === 1 ? 'order' : 'orders'}`;
  }
  return formatPeso(val);
}

function getPresetRange(days) {
  const todayStr = getManilaTodayStr();
  const num = Number(days) || 30;
  return {
    from: shiftManilaDate(todayStr, -(num - 1)),
    to: todayStr,
  };
}

const CHART_TITLES = {
  hourly: 'Peak Hours',
  daily: 'Peak Days of the Week',
  seasonal: 'Seasonal Trends (By Month)',
};

function PeakBarChart({ buckets = [], metric = 'sales' }) {
  if (!buckets.length || buckets.every((b) => b.value === 0)) {
    return <p className="ch-empty">No transactions recorded for this date range.</p>;
  }

  const width = 660;
  const height = 250;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = Math.max(...buckets.map((b) => b.value), 1);
  const slotW = innerW / buckets.length;
  const barW = Math.min(34, Math.max(12, slotW * 0.62));
  const gridRatios = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Peak Analytics Chart">
      {gridRatios.map((r) => {
        const y = padTop + innerH * (1 - r);
        return (
          <g key={r}>
            <line className="ch-grid" x1={padLeft} y1={y} x2={width - padRight} y2={y} />
            <text className="ch-axis" x={padLeft - 8} y={y + 4} textAnchor="end">
              {formatCompactValue(maxVal * r, metric)}
            </text>
          </g>
        );
      })}

      {buckets.map((b, idx) => {
        const xCenter = padLeft + idx * slotW + slotW / 2;
        const barH = b.value > 0 ? Math.max(4, (b.value / maxVal) * innerH) : 0;
        const y = padTop + innerH - barH;
        const barClass = b.isPeak
          ? 'ch-bar ch-bar--peak'
          : b.isLow
            ? 'ch-bar ch-bar--low'
            : 'ch-bar';

        return (
          <g key={b.label}>
            <title>{`${b.fullLabel}: ${formatMetricValue(b.value, metric)}`}</title>
            {barH > 0 && (
              <rect
                className={barClass}
                x={xCenter - barW / 2}
                y={y}
                width={barW}
                height={barH}
                rx={4}
              />
            )}
            {b.value > 0 && (
              <text className="ch-val" x={xCenter} y={y - 6} textAnchor="middle">
                {formatCompactValue(b.value, metric)}
              </text>
            )}
            <text className="ch-axis" x={xCenter} y={height - 10} textAnchor="middle">
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function PeakAnalyticsView({ isVisible }) {
  const initialRange = getPresetRange(30);
  const [mode, setMode] = useState('hourly');
  const [metric, setMetric] = useState('sales');
  const [quickRange, setQuickRange] = useState('30');
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isVisible) return;
    if (mode !== 'seasonal' && (!fromDate || !toDate || fromDate > toDate)) return;

    let ignore = false;
    async function loadPeakAnalytics() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ mode, metric });
        if (mode !== 'seasonal') {
          params.set('from', fromDate);
          params.set('to', toDate);
        }
        const res = await fetch(`/api/owner/peak-analytics?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.message || 'Failed to load peak analytics.');
        }
        if (!ignore) {
          setData(json);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Failed to load peak analytics.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadPeakAnalytics();
    return () => {
      ignore = true;
    };
  }, [isVisible, mode, metric, fromDate, toDate]);

  const handleQuickChange = (val) => {
    setQuickRange(val);
    setError('');
    if (val === 'custom') return;
    const range = getPresetRange(val);
    setFromDate(range.from);
    setToDate(range.to);
  };

  const busiest = data?.summary?.busiest || null;
  const slowest = data?.summary?.slowest || null;
  const average = data?.summary?.average ?? 0;
  const total = data?.summary?.total ?? 0;

  let insightText = '';
  if (busiest && slowest && busiest.fullLabel !== slowest.fullLabel) {
    insightText = `Peak activity is at ${busiest.fullLabel} (${formatMetricValue(
      busiest.value,
      metric
    )}), while ${slowest.fullLabel} is the slowest (${formatMetricValue(slowest.value, metric)}).`;
  } else if (busiest) {
    insightText = `All recorded activity in this range occurred at ${busiest.fullLabel} (${formatMetricValue(
      busiest.value,
      metric
    )}).`;
  }

  return (
    <div id="view-peak" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-pulse" /></svg></span>
        <div>
          <h2>Peak Analytics</h2>
          <p>See when the restaurant is busiest by hour, day, or season.</p>
        </div>
      </div>

      <section className="panel filter-panel">
        <div className="peak-controls" style={mode === 'seasonal' ? { marginBottom: 0 } : undefined}>
          <div className="field">
            <label>View</label>
            <div className="segmented" id="peak-mode" role="group" aria-label="Chart type">
              {[
                { id: 'hourly', label: 'Hourly', icon: '#icon-clock' },
                { id: 'daily', label: 'Daily', icon: '#icon-calendar' },
                { id: 'seasonal', label: 'Seasonal', icon: '#icon-sun' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segmented-btn${mode === item.id ? ' is-active' : ''}`}
                  onClick={() => setMode(item.id)}
                >
                  <svg className="icon"><use href={item.icon} /></svg>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Measure</label>
            <div className="segmented segmented--2" id="peak-metric" role="group" aria-label="Measure">
              {[
                { id: 'sales', label: 'Sales', icon: '#icon-peso' },
                { id: 'orders', label: 'Orders', icon: '#icon-bag' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`segmented-btn${metric === item.id ? ' is-active' : ''}`}
                  onClick={() => setMetric(item.id)}
                >
                  <svg className="icon"><use href={item.icon} /></svg>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {mode !== 'seasonal' && (
          <div className="filter-grid filter-grid--3">
            <div className="field">
              <label htmlFor="peak-quick">Date Range</label>
              <div className="input-wrap">
                <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
                <select
                  className="select has-icon"
                  id="peak-quick"
                  value={quickRange}
                  onChange={(e) => handleQuickChange(e.target.value)}
                >
                  <option value="7">Last 7 Days</option>
                  <option value="30">Last 30 Days</option>
                  <option value="90">Last 90 Days</option>
                  <option value="365">Last 12 Months</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="peak-from">From</label>
              <input
                className="input"
                type="date"
                id="peak-from"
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
              <label htmlFor="peak-to">To</label>
              <input
                className="input"
                type="date"
                id="peak-to"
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
          </div>
        )}

        {error && (
          <p className="field-error" id="peak-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <div className="stat-grid stat-grid--3">
        <div className="stat-card">
          <span className="stat-icon stat-icon--danger">
            <svg className="icon"><use href="#icon-pulse" /></svg>
          </span>
          <div>
            <p className="stat-label" id="pk-1-label">Busiest</p>
            <p className="stat-number stat-number--md" id="pk-1">
              {loading && !data ? '…' : busiest ? busiest.fullLabel : '—'}
            </p>
            <p className="stat-sub" id="pk-1-sub">
              {busiest ? formatMetricValue(busiest.value, metric) : 'No data'}
            </p>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon stat-icon--available">
            <svg className="icon"><use href="#icon-clock" /></svg>
          </span>
          <div>
            <p className="stat-label" id="pk-2-label">Slowest</p>
            <p className="stat-number stat-number--md" id="pk-2">
              {loading && !data ? '…' : slowest ? slowest.fullLabel : '—'}
            </p>
            <p className="stat-sub" id="pk-2-sub">
              {slowest ? formatMetricValue(slowest.value, metric) : 'No data'}
            </p>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon">
            <svg className="icon"><use href="#icon-layers" /></svg>
          </span>
          <div>
            <p className="stat-label" id="pk-3-label">Average</p>
            <p className="stat-number stat-number--md" id="pk-3">
              {loading && !data ? '…' : formatMetricValue(average, metric)}
            </p>
            <p className="stat-sub" id="pk-3-sub">
              Total: {formatMetricValue(total, metric)}
            </p>
          </div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">
            <svg className="icon"><use href="#icon-pulse" /></svg>
            <span id="peak-chart-title">{CHART_TITLES[mode] || 'Peak Hours'}</span>
          </h2>
          <span className="pill" id="peak-range-pill">
            {data?.rangeLabel || `${fromDate} – ${toDate}`}
          </span>
        </div>
        <div className="chart-box chart-box--tall" id="peak-chart">
          {loading && !data ? (
            <p className="ch-empty">Loading peak analytics…</p>
          ) : (
            <PeakBarChart buckets={data?.buckets || []} metric={metric} />
          )}
        </div>
        <p className="insight" id="peak-insight">{insightText}</p>
      </section>
    </div>
  );
}

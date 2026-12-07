'use client';

import { useEffect, useState } from 'react';

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function MostOrderedItemsView({ isVisible }) {
  const [category, setCategory] = useState('all');
  const [period, setPeriod] = useState('month');
  const [showMode, setShowMode] = useState('top10');
  const [searchQuery, setSearchQuery] = useState('');

  const [categories, setCategories] = useState(['Drinks', 'Meat', 'Sauces', 'Sides']);
  const [items, setItems] = useState([]);
  const [totalItemsCount, setTotalItemsCount] = useState(0);
  const [totalOrderedQty, setTotalOrderedQty] = useState(0);
  const [isBottom, setIsBottom] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isVisible) return;

    let ignore = false;
    async function loadItems() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          category,
          period,
          show: showMode,
          search: searchQuery.trim(),
        });
        const res = await fetch(`/api/owner/most-ordered-items?${params.toString()}`, {
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.message || 'Failed to load most ordered items.');
        }
        if (ignore) return;

        if (Array.isArray(json.categories) && json.categories.length > 0) {
          setCategories(json.categories);
        }
        setItems(Array.isArray(json.items) ? json.items : []);
        setTotalItemsCount(Number(json.totalItemsCount) || 0);
        setTotalOrderedQty(Number(json.totalOrderedQty) || 0);
        setIsBottom(Boolean(json.isBottom));
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Failed to load most ordered items.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadItems();
    return () => {
      ignore = true;
    };
  }, [isVisible, category, period, showMode, searchQuery]);

  const getRankClass = (rank) => {
    if (isBottom) return 'rank';
    if (rank === 1) return 'rank rank--1';
    if (rank === 2) return 'rank rank--2';
    if (rank === 3) return 'rank rank--3';
    return 'rank';
  };

  return (
    <div id="view-items" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-trophy" /></svg></span>
        <div>
          <h2>Most Ordered Items</h2>
          <p>Ranked report of add-on menu items, including items with no orders yet.</p>
        </div>
      </div>

      <section className="panel filter-panel">
        <div className="filter-grid filter-grid--4">
          <div className="field">
            <label htmlFor="items-category">Category</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-tag" /></svg>
              <select
                className="select has-icon"
                id="items-category"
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
            <label htmlFor="items-period">Time Period</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select
                className="select has-icon"
                id="items-period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="90">Last 90 Days</option>
                <option value="year">Last 12 Months</option>
                <option value="all">All Time</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="items-limit">Show</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-list" /></svg>
              <select
                className="select has-icon"
                id="items-limit"
                value={showMode}
                onChange={(e) => setShowMode(e.target.value)}
              >
                <option value="top5">Top 5</option>
                <option value="top10">Top 10</option>
                <option value="bottom5">Bottom 5</option>
                <option value="bottom10">Bottom 10</option>
                <option value="all">All items</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="items-search">Search Item</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-search" /></svg>
              <input
                className="input has-icon"
                type="search"
                id="items-search"
                placeholder="Search item name..."
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="field-error field-error--pad" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="panel panel--flush">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-rank">Rank</th>
                <th>Item</th>
                <th>Category</th>
                <th className="num">Qty Ordered</th>
                <th className="num">Sales</th>
                <th>Share of Orders</th>
              </tr>
            </thead>
            <tbody id="items-body">
              {loading && items.length === 0 ? (
                <tr className="table-empty">
                  <td colSpan={6}>
                    <div className="empty-state">Loading menu rankings…</div>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr className="table-empty">
                  <td colSpan={6}>
                    <div className="empty-state">No menu items found for the selected filters.</div>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.key}>
                    <td className="col-rank" data-label="Rank">
                      <span className={getRankClass(item.rank)}>{item.rank}</span>
                    </td>
                    <td className="cell-name" data-label="Item">
                      {item.name}
                    </td>
                    <td data-label="Category">{item.category}</td>
                    <td className="num" data-label="Qty Ordered">
                      {Number(item.qty || 0).toLocaleString('en-PH')}
                    </td>
                    <td className="num" data-label="Sales">
                      {formatPeso(item.sales)}
                    </td>
                    <td data-label="Share of Orders">
                      <div className="share">
                        <div className="share-bar" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, Math.max(0, item.sharePct))}%` }} />
                        </div>
                        <span className="share-pct">{item.sharePct.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-foot">
          <span className="pill" id="items-pill">
            {items.length} {items.length === 1 ? 'item' : 'items'}
            {totalItemsCount > items.length ? ` of ${totalItemsCount}` : ''}
          </span>
          <span className="table-note">
            <svg className="icon"><use href="#icon-info" /></svg>
            <span id="items-note">
              {isBottom ? 'Ranked lowest to highest' : 'Ranked highest to lowest'} ·{' '}
              {totalOrderedQty.toLocaleString('en-PH')} total ordered in period
            </span>
          </span>
        </div>
      </section>
    </div>
  );
}

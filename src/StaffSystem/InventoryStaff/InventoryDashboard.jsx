import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../../lib/supabase/client';
import '../../style/frontdesk.css';
import '../../style/inventory.css';
import '../../style/inventory-responsive.css';
import { useStaffHeader } from '../Shared/useStaffHeader';

// ---- Config -------------------------------------------------------------
// Change this if tbl_InventoryTransaction has a CHECK constraint on adjustment_type.
const INITIAL_STOCK_REASON = 'Initial Stock';
const LOW_STOCK_RATIO = 0.25; // low stock = 25% or less of the full stock level
const HISTORY_LIMIT = 200;

function getStatus(qty, threshold) {
  const q = Number(qty);
  if (q <= 0) return 'Out of Stock';
  if (q <= Number(threshold)) return 'Low Stock';
  return 'In Stock';
}

const UNIT_OPTIONS = ['pcs', 'kg', 'g', 'L', 'mL', 'pack', 'bottle', 'serving'];
const EMPTY_FORM = { menuItemId: '', unit: 'pcs', qty: '', expiry: '' };

export default function InventoryDashboard({ user, onLogout }) {
  const { currentTime, firstName } = useStaffHeader(user, 'Inventory');
  const [todayStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [activeView, setActiveView] = useState('inventory'); // 'inventory' | 'add' | 'history'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [inventory, setInventory] = useState([]);
  const [history, setHistory] = useState([]);
  const [menuItems, setMenuItems] = useState([]);

  // Add Item form
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const showToast = useCallback((message, type = 'success') => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  // ---- Loaders ------------------------------------------------------------
  const loadInventory = useCallback(async () => {
    const { data, error } = await supabase
      .from('tbl_Inventory')
      .select('*')
      .order('item_name');

    if (error) {
      console.error(error);
      return;
    }
    setInventory(data || []);
  }, []);

  const loadHistory = useCallback(async () => {
    const { data, error } = await supabase
      .from('tbl_InventoryTransaction')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT);

    if (error) {
      console.error(error);
      return;
    }
    setHistory(data || []);
  }, []);

  const loadMenuItems = useCallback(async () => {
    const selectWithCategory = `
      *,
      tbl_MenuCategory (
        category_id,
        category_type
      )
    `;

    let { data, error } = await supabase
      .from('tbl_MenuItem')
      .select(selectWithCategory)
      .is('deleted_at', null)
      .order('item_name');

    if (error && (error.code === '42703' || String(error.message || '').includes('deleted_at'))) {
      const retry = await supabase
        .from('tbl_MenuItem')
        .select(selectWithCategory)
        .order('item_name');
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      let fallback = await supabase
        .from('tbl_MenuItem')
        .select('*')
        .is('deleted_at', null)
        .order('item_name');

      if (fallback.error) {
        fallback = await supabase
          .from('tbl_MenuItem')
          .select('*')
          .order('item_name');
      }
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error(error);
      return;
    }
    setMenuItems(data || []);
  }, []);

  useEffect(() => {
    loadInventory();
    loadHistory();
    loadMenuItems();

    const poll = setInterval(() => {
      loadInventory();
      loadHistory();
    }, 3000);

    return () => clearInterval(poll);
  }, [loadInventory, loadHistory, loadMenuItems]);

  // ---- Derived data -------------------------------------------------------
  // Menu items that are not yet tracked in inventory
  const availableMenuItems = useMemo(
    () => menuItems.filter((m) => !m.inventory_id),
    [menuItems]
  );

  const selectedMenuItem = useMemo(
    () => menuItems.find((m) => String(m.menu_item_id) === String(form.menuItemId)) || null,
    [menuItems, form.menuItemId]
  );

  const menuByInventoryId = useMemo(() => {
    const map = new Map();
    menuItems.forEach((m) => {
      if (m.inventory_id) map.set(m.inventory_id, m);
    });
    return map;
  }, [menuItems]);

  const getCategory = (m) =>
    m?.tbl_MenuCategory?.category_type ?? m?.category ?? m?.category_name ?? '';
  const getUnit = (m) => m?.unit ?? 'pcs';

  // History rows with item name and the stock level AFTER each change.
  // Works backwards from the current quantity, so no extra DB column is needed
  // (as long as every stock change is logged in tbl_InventoryTransaction).
  const historyRows = useMemo(() => {
    const inventoryById = new Map(inventory.map((i) => [i.inventory_id, i]));
    const running = new Map(inventory.map((i) => [i.inventory_id, Number(i.quantity)]));

    return history.map((record) => {
      const item = inventoryById.get(record.inventory_id);
      const change = Number(record.quantity_change);
      let after = null;

      if (running.has(record.inventory_id)) {
        after = running.get(record.inventory_id);
        running.set(record.inventory_id, after - change);
      }

      return {
        ...record,
        itemName: item?.item_name || `Item #${record.inventory_id}`,
        unit: item?.unit || '',
        newStock: after,
      };
    });
  }, [history, inventory]);

  // ---- Actions ------------------------------------------------------------
  const handleAddStock = async (item, amount) => {
    const newQty = Number(item.quantity) + amount;
    const status = getStatus(newQty, item.low_stock_threshold);

    const { error } = await supabase
      .from('tbl_Inventory')
      .update({
        quantity: newQty,
        status,
        last_updated_at: new Date().toISOString(),
      })
      .eq('inventory_id', item.inventory_id);

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    const { error: txError } = await supabase.from('tbl_InventoryTransaction').insert({
      inventory_id: item.inventory_id,
      adjustment_type: 'Restock',
      quantity_change: amount,
    });

    if (txError) {
      console.error('History insert failed:', txError.message, txError.code, txError.details, txError.hint);
      showToast(`History not recorded: ${txError.message}`, 'error');
    }

    loadInventory();
    loadHistory();
  };

  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'menuItemId') {
        const matched = menuItems.find((m) => String(m.menu_item_id) === String(value));
        next.unit = matched?.unit || prev.unit || 'pcs';
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleQtyChange = (e) => {
    // digits and a single decimal point only
    let v = e.target.value.replace(/[^0-9.]/g, '');
    const firstDot = v.indexOf('.');
    if (firstDot !== -1) {
      v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
    }
    updateField('qty', v);
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setErrors({});
  };

  const validateForm = () => {
    const next = {};
    if (!form.menuItemId) next.menuItemId = 'Select a menu item.';

    const qty = Number(form.qty);
    if (!form.qty) next.qty = 'Enter the initial stock.';
    else if (!Number.isFinite(qty) || qty <= 0) next.qty = 'Stock must be greater than 0.';

    if (form.expiry) {
      const today = new Date().toISOString().slice(0, 10);
      if (form.expiry < today) next.expiry = 'Expiry date cannot be in the past.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleAddItemSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validateForm()) return;

    setSubmitting(true);
    const qty = Number(form.qty);
    const threshold = qty * LOW_STOCK_RATIO;

    try {
      // 1. Create the inventory record
      const { data: created, error: invError } = await supabase
        .from('tbl_Inventory')
        .insert({
          item_name: selectedMenuItem.item_name,
          quantity: qty,
          unit: form.unit || getUnit(selectedMenuItem),
          expiration: form.expiry || null,
          low_stock_threshold: threshold,
          status: getStatus(qty, threshold),
          last_updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (invError || !created) throw new Error(invError?.message || 'Failed to add item.');

      // 2. Link the menu item to it (so orders deduct from this stock) and mark available
      const { error: linkError } = await supabase
        .from('tbl_MenuItem')
        .update({ inventory_id: created.inventory_id, is_available: true })
        .eq('menu_item_id', selectedMenuItem.menu_item_id);

      if (linkError) {
        // best-effort rollback so we don't leave an orphan inventory row
        await supabase.from('tbl_Inventory').delete().eq('inventory_id', created.inventory_id);
        throw new Error(linkError.message);
      }

      // 3. Record the opening stock in history
      const { error: txError } = await supabase.from('tbl_InventoryTransaction').insert({
        inventory_id: created.inventory_id,
        adjustment_type: INITIAL_STOCK_REASON,
        quantity_change: qty,
      });
      if (txError) console.error('History insert failed:', txError);

      showToast(`${selectedMenuItem.item_name} added to inventory.`);
      resetForm();
      await Promise.all([loadInventory(), loadHistory(), loadMenuItems()]);
      setActiveView('inventory');
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Something went wrong.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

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
            <span id="topbar-clock">{currentTime}</span>
          </div>
          <div className="topbar-user">
            <svg className="icon"><use href="#icon-user" /></svg>
            <span>Hi, {firstName}!</span>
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
        aria-hidden={!drawerOpen}
      >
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
              <div><p className="stat-label">Total Items</p><p className="stat-number" id="stat-total">{inventory.length}</p></div>
            </div>
            <div className="stat-card stat-card--filter" data-filter="in" role="button" tabIndex={0} aria-label="Show items in stock">
              <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-check" /></svg></span>
              <div><p className="stat-label">In Stock</p><p className="stat-number" id="stat-in">{inventory.filter((i) => i.status === 'In Stock').length}</p></div>
            </div>
            <div className="stat-card stat-card--warning stat-card--filter" data-filter="low" role="button" tabIndex={0} aria-label="Show low stock items">
              <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-alert" /></svg></span>
              <div><p className="stat-label">Low Stock</p><p className="stat-number" id="stat-low">{inventory.filter((i) => i.status === 'Low Stock').length}</p></div>
            </div>
            <div className="stat-card stat-card--danger stat-card--filter" data-filter="out" role="button" tabIndex={0} aria-label="Show out of stock items">
              <span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-x-circle" /></svg></span>
              <div><p className="stat-label">Out of Stock</p><p className="stat-number" id="stat-out">{inventory.filter((i) => i.status === 'Out of Stock').length}</p></div>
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
                <tbody id="inv-body">
                  {inventory.map((item) => (
                    <tr key={item.inventory_id}>
                      <td>{item.item_name}</td>
                      <td>{getCategory(menuByInventoryId.get(item.inventory_id)) || '-'}</td>
                      <td>
                        {item.quantity} {item.unit}
                      </td>
                      <td>{item.expiration || '-'}</td>
                      <td>{item.status}</td>
                      <td>
                        {item.last_updated_at
                          ? new Date(item.last_updated_at).toLocaleString()
                          : '-'}
                      </td>
                      <td>
                        <button
                          className="button button--primary"
                          onClick={() => handleAddStock(item, 10 /* temporary test amount */)}
                        >
                          Add Stock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="pill" id="inv-count-pill">{inventory.length} items</span>
              <span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Low stock means 25% or less of the full stock level is left.</span>
            </div>
          </section>
        </div>

        {/* ADD ITEM VIEW */}
        <div id="view-add" className="add-item-view" hidden={activeView !== 'add'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-plus-circle" /></svg></span>
            <div>
              <h2>New Inventory Item</h2>
              <p>Add a menu item or ingredient to the inventory list.</p>
            </div>
          </div>

          <section className="panel panel--add-item">
            <p className="info-note" id="add-menu-note">
              <svg className="icon"><use href="#icon-info" /></svg>
              <span>You can only add items that already exist on the menu. New products must be added to the menu by the Owner first.</span>
            </p>
            <form id="add-form" noValidate autoComplete="off" onSubmit={handleAddItemSubmit}>
              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-box" /></svg>Item Details</h3>
                <div className="form-grid">
                  <div className={`field field--third ${errors.menuItemId ? 'field--invalid' : ''}`.trim()} data-field="name">
                    <label htmlFor="add-name">Item Name</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-box" /></svg>
                      <select
                        className="select has-icon"
                        id="add-name"
                        aria-invalid={Boolean(errors.menuItemId)}
                        value={form.menuItemId}
                        onChange={(e) => updateField('menuItemId', e.target.value)}
                      >
                        <option value="">
                          {availableMenuItems.length === 0
                            ? 'All menu items are already in inventory'
                            : 'Select a menu item'}
                        </option>
                        {availableMenuItems.map((m) => (
                          <option key={m.menu_item_id} value={m.menu_item_id}>
                            {m.item_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {errors.menuItemId && <p className="field-error" role="alert">{errors.menuItemId}</p>}
                  </div>
                  <div className="field field--third" data-field="category">
                    <label htmlFor="add-category">Category <span className="label-hint">(auto)</span></label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-tag" /></svg>
                      <input
                        className="input has-icon input--readonly"
                        type="text"
                        id="add-category"
                        readOnly
                        tabIndex={-1}
                        placeholder="Select an item first"
                        autoComplete="off"
                        value={selectedMenuItem ? getCategory(selectedMenuItem) || 'Uncategorized' : ''}
                      />
                    </div>
                  </div>
                  <div className="field field--third" data-field="unit">
                    <label htmlFor="add-unit">Unit</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-ruler" /></svg>
                      <select
                        className="select has-icon"
                        id="add-unit"
                        value={form.unit}
                        onChange={(e) => updateField('unit', e.target.value)}
                      >
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-layers" /></svg>Stock Levels</h3>
                <div className="form-grid">
                  <div className={`field field--half ${errors.qty ? 'field--invalid' : ''}`.trim()} data-field="qty">
                    <label htmlFor="add-qty">Initial Stock</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-hash" /></svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="add-qty"
                        inputMode="decimal"
                        maxLength={9}
                        placeholder="e.g. 50"
                        aria-invalid={Boolean(errors.qty)}
                        value={form.qty}
                        onChange={handleQtyChange}
                      />
                    </div>
                    <p className="field-hint">Full stock level. Low-stock alert triggers at 25% or less.</p>
                    {errors.qty && <p className="field-error" role="alert">{errors.qty}</p>}
                  </div>
                  <div className={`field field--half ${errors.expiry ? 'field--invalid' : ''}`.trim()} data-field="expiry">
                    <label htmlFor="add-expiry">Expiry Date <span className="label-hint">(optional)</span></label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
                      <input
                        className="input has-icon"
                        type="date"
                        id="add-expiry"
                        min={todayStr}
                        aria-invalid={Boolean(errors.expiry)}
                        value={form.expiry}
                        onChange={(e) => updateField('expiry', e.target.value)}
                      />
                    </div>
                    <p className="field-hint">Leave blank for non-perishable supplies.</p>
                    {errors.expiry && <p className="field-error" role="alert">{errors.expiry}</p>}
                  </div>
                </div>
              </section>

              <div className="form-actions">
                <button
                  type="button"
                  className="button button--outline"
                  id="add-cancel"
                  onClick={() => {
                    resetForm();
                    setActiveView('inventory');
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="button button--primary" disabled={submitting}>
                  <svg className="icon"><use href="#icon-plus-circle" /></svg>
                  {submitting ? 'Adding...' : 'Add Item'}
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
                <tbody id="history-body">
                  {historyRows.length === 0 && (
                    <tr>
                      <td colSpan={5}>No stock changes recorded yet.</td>
                    </tr>
                  )}
                  {historyRows.map((record) => (
                    <tr key={record.inv_transaction_id}>
                      <td>
                        {record.created_at
                          ? new Date(record.created_at).toLocaleString()
                          : '-'}
                      </td>
                      <td>{record.itemName}</td>
                      <td>
                        <strong>
                          {Number(record.quantity_change) > 0
                            ? `+${record.quantity_change}`
                            : record.quantity_change}
                        </strong>
                      </td>
                      <td>
                        {record.newStock !== null
                          ? `${record.newStock} ${record.unit}`.trim()
                          : '-'}
                      </td>
                      <td>{record.adjustment_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="pill" id="history-count-pill">{history.length} records</span>
              <span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Showing the latest {HISTORY_LIMIT} changes.</span>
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

      <div className="toast-stack" id="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.type}`} role="status">
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}

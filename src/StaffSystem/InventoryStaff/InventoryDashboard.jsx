import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import '../../style/frontdesk.css';
import '../../style/inventory.css';
import '../../style/inventory-responsive.css';
import { useStaffHeader } from '../Shared/useStaffHeader';
import { getManilaTodayStr, parseUtcTimestamp } from '../../lib/manilaDate';

// ---- Config -------------------------------------------------------------
const LOW_STOCK_RATIO = 0.25; // low stock = 25% or less of the full stock level
const HISTORY_LIMIT = 200;
const INV_PER_PAGE = 10;
const HISTORY_PER_PAGE = 10;
const UNIT_OPTIONS = ['Serving', 'bottle', 'pcs', 'kg', 'g', 'L', 'mL'];
const DEFAULT_CATEGORIES = [
  'Meat',
  'Seafood',
  'Vegetables',
  'Side Dishes',
  'Sauces & Condiments',
  'Rice & Noodles',
  'Beverages',
  'Drinks',
  'Sides',
  'Desserts',
  'Supplies',
];

const REASON_OPTIONS = {
  in: ['Returned to Stock', 'Other'],
  out: ['Used in kitchen', 'Spoiled / expired', 'Damaged / wasted', 'Other'],
  set: ['Stock Correction', 'Other'],
};

const DEFAULT_REASON_BY_MODE = {
  out: 'Used in kitchen',
  in: 'Returned to Stock',
  set: 'Stock Correction',
};

const EMPTY_BATCH_FORM = { inventoryId: '', unit: '', inputUnit: '', qty: '', expiry: '' };
const EMPTY_NEW_ITEM_FORM = { itemName: '', category: '', unit: '', qty: '', expiry: '' };
const EMPTY_UPDATE = {
  mode: 'out',
  qty: '',
  unit: '',
  reason: DEFAULT_REASON_BY_MODE.out,
  note: '',
};

const UNIT_CONVERSIONS = {
  kg: [
    { unit: 'kg', factor: 1 },
    { unit: 'g', factor: 0.001 },
  ],
  g: [
    { unit: 'g', factor: 1 },
    { unit: 'kg', factor: 1000 },
  ],
  L: [
    { unit: 'L', factor: 1 },
    { unit: 'mL', factor: 0.001 },
  ],
  Liter: [
    { unit: 'Liter', factor: 1 },
    { unit: 'mL', factor: 0.001 },
  ],
  mL: [
    { unit: 'mL', factor: 1 },
    { unit: 'L', factor: 1000 },
  ],
};

function getConvertibleUnits(baseUnit) {
  const key = String(baseUnit || '').trim();
  return UNIT_CONVERSIONS[key] || [{ unit: key || 'pcs', factor: 1 }];
}

function convertToBaseUnit(amount, inputUnit, baseUnit) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return NaN;
  const options = getConvertibleUnits(baseUnit);
  const match = options.find((opt) => opt.unit === inputUnit) || options[0];
  return Number((n * match.factor).toFixed(4));
}

function convertFromBaseUnit(baseAmount, targetUnit, baseUnit) {
  const n = Number(baseAmount);
  if (!Number.isFinite(n)) return NaN;
  const options = getConvertibleUnits(baseUnit);
  const match = options.find((opt) => opt.unit === targetUnit) || options[0];
  return Number((n / match.factor).toFixed(4));
}

function getStatus(qty, threshold) {
  const q = Number(qty);
  if (q <= 0) return 'Out of Stock';
  if (q <= Number(threshold)) return 'Low Stock';
  return 'In Stock';
}

function getStatusKey(status) {
  if (status === 'Out of Stock') return 'out';
  if (status === 'Low Stock') return 'low';
  return 'in';
}

function formatNum(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
}

function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const d = parseUtcTimestamp(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTimeShort(dateStr) {
  if (!dateStr) return '';
  const d = parseUtcTimestamp(dateStr);
  if (!d) return '';
  return d.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function getExpiryBadge(expiration, todayStr) {
  if (!expiration) return null;
  const expDate = new Date(`${String(expiration).slice(0, 10)}T00:00:00`);
  const todayDate = new Date(`${todayStr}T00:00:00`);
  if (Number.isNaN(expDate.getTime()) || Number.isNaN(todayDate.getTime())) return null;

  const days = Math.round((expDate.getTime() - todayDate.getTime()) / 86400000);
  if (days < 0) return { label: 'Expired', tone: 'danger' };
  if (days === 0) return { label: 'Expires today', tone: 'danger' };
  if (days <= 7) {
    return {
      label: `Expires in ${days} ${days === 1 ? 'day' : 'days'}`,
      tone: 'warning',
    };
  }
  return null;
}

function sanitizeDecimalInput(raw) {
  let v = String(raw || '').replace(/[^0-9.]/g, '');
  const firstDot = v.indexOf('.');
  if (firstDot !== -1) {
    v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
  }
  return v;
}

export default function InventoryDashboard({ user, onLogout }) {
  const { currentTime, firstName, roleLabel } = useStaffHeader(user, 'Inventory Staff');
  const [todayStr] = useState(() => getManilaTodayStr());
  const [activeView, setActiveView] = useState('inventory'); // 'inventory' | 'add' | 'history'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const [inventory, setInventory] = useState([]);
  const [history, setHistory] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);

  // Inventory Levels filters & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'in' | 'low' | 'out' | 'restock'
  const [invPage, setInvPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  // Add Batch & Add New Item forms
  const [form, setForm] = useState(EMPTY_BATCH_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const [newItemForm, setNewItemForm] = useState(EMPTY_NEW_ITEM_FORM);
  const [newItemErrors, setNewItemErrors] = useState({});
  const [submittingNewItem, setSubmittingNewItem] = useState(false);

  // View Batches & Update Stock modals
  const [batchesTarget, setBatchesTarget] = useState(null);
  const [updateTarget, setUpdateTarget] = useState(null);
  const [updateBatch, setUpdateBatch] = useState(null);
  const [updateForm, setUpdateForm] = useState(EMPTY_UPDATE);
  const [updateError, setUpdateError] = useState('');
  const [updatingStock, setUpdatingStock] = useState(false);

  // Delete Item modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingItem, setDeletingItem] = useState(false);

  // Log Leftovers (EOD Waste) modal
  const [wasteModalOpen, setWasteModalOpen] = useState(false);
  const [wasteLoading, setWasteLoading] = useState(false);
  const [wasteSubmitting, setWasteSubmitting] = useState(false);
  const [wasteError, setWasteError] = useState('');
  const [wasteTakenOut, setWasteTakenOut] = useState({});
  const [wasteLogsToday, setWasteLogsToday] = useState([]);
  const [wasteForm, setWasteForm] = useState({ inventoryId: '', qty: '', unit: '', notes: '' });

  // Toasts
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  const authToken = user?.authToken;
  const staffHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    return headers;
  }, [authToken]);

  const showToast = useCallback((message, type = 'success') => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  // ---- Loader -------------------------------------------------------------
  const loadInventoryData = useCallback(async () => {
    try {
      const res = await fetch('/api/inventory', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        console.error('Inventory load error:', data.message);
        return;
      }
      setInventory(Array.isArray(data.inventory) ? data.inventory : []);
      setHistory(Array.isArray(data.history) ? data.history : []);
      setMenuItems(Array.isArray(data.menuItems) ? data.menuItems : []);
      setBatches(Array.isArray(data.batches) ? data.batches : []);
    } catch (err) {
      console.error('Inventory fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const res = await fetch('/api/inventory', { cache: 'no-store' });
        const data = await res.json();
        if (!ignore && res.ok) {
          setInventory(Array.isArray(data.inventory) ? data.inventory : []);
          setHistory(Array.isArray(data.history) ? data.history : []);
          setMenuItems(Array.isArray(data.menuItems) ? data.menuItems : []);
          setBatches(Array.isArray(data.batches) ? data.batches : []);
        }
      } catch (err) {
        if (!ignore) console.error('Inventory fetch error:', err);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    init();

    const poll = setInterval(() => {
      if (!ignore) loadInventoryData();
    }, 5000);

    return () => {
      ignore = true;
      clearInterval(poll);
    };
  }, [loadInventoryData]);

  // Escape key closes active pop-up modals
  useEffect(() => {
    if (!updateTarget && !batchesTarget && !deleteTarget && !logoutModalOpen) return;
    function handleKeyDown(e) {
      if (e.key !== 'Escape') return;
      if (updateTarget && !updatingStock) {
        setUpdateTarget(null);
        setUpdateBatch(null);
      } else if (batchesTarget) {
        setBatchesTarget(null);
      }
      if (deleteTarget && !deletingItem) setDeleteTarget(null);
      if (logoutModalOpen) setLogoutModalOpen(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [updateTarget, updatingStock, batchesTarget, deleteTarget, deletingItem, logoutModalOpen]);

  // ---- Derived data -------------------------------------------------------
  const unlinkedMenuItems = useMemo(() => {
    const invNames = new Set(
      inventory.map((item) => String(item.item_name || '').trim().toLowerCase()).filter(Boolean)
    );
    return menuItems.filter(
      (m) => !m.inventory_id && !invNames.has(String(m.item_name || '').trim().toLowerCase())
    );
  }, [menuItems, inventory]);

  const selectedBatchItem = useMemo(() => {
    const val = String(form.inventoryId || '');
    if (val.startsWith('menu:')) {
      const menuId = val.slice(5);
      const m = menuItems.find((item) => String(item.menu_item_id) === menuId);
      if (!m) return null;
      return {
        menu_item_id: m.menu_item_id,
        item_name: m.item_name,
        unit: m.unit || 'pcs',
        category: m?.tbl_MenuCategory?.category_type ?? m?.category ?? m?.category_name ?? 'Uncategorized',
        isUnlinkedMenuItem: true,
      };
    }
    return inventory.find((item) => String(item.inventory_id) === val) || null;
  }, [inventory, menuItems, form.inventoryId]);

  const menuByInventoryId = useMemo(() => {
    const map = new Map();
    menuItems.forEach((m) => {
      if (m.inventory_id) map.set(m.inventory_id, m);
    });
    return map;
  }, [menuItems]);

  const batchesByInventoryId = useMemo(() => {
    const map = new Map();
    batches.forEach((b) => {
      const key = Number(b.inventory_id);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(b);
    });
    map.forEach((list) => {
      list.sort((a, b) => {
        const aExp = a.expiration_date ? String(a.expiration_date).slice(0, 10) : '';
        const bExp = b.expiration_date ? String(b.expiration_date).slice(0, 10) : '';
        if (aExp && bExp && aExp !== bExp) return aExp.localeCompare(bExp);
        if (aExp && !bExp) return -1;
        if (!aExp && bExp) return 1;
        const aRec = a.received_at ? new Date(a.received_at).getTime() : 0;
        const bRec = b.received_at ? new Date(b.received_at).getTime() : 0;
        if (aRec !== bRec) return aRec - bRec;
        return (Number(a.batch_id) || 0) - (Number(b.batch_id) || 0);
      });
    });
    return map;
  }, [batches]);

  const getCategory = useCallback(
    (m) => m?.tbl_MenuCategory?.category_type ?? m?.category ?? m?.category_name ?? '',
    []
  );

  const getItemCategory = useCallback(
    (invItem) => {
      const explicitCat = invItem?.category || invItem?.category_name;
      if (explicitCat) return explicitCat;
      const linked = menuByInventoryId.get(invItem?.inventory_id);
      return getCategory(linked) || 'Uncategorized';
    },
    [menuByInventoryId, getCategory]
  );

  const newItemCategoryOptions = useMemo(() => {
    const set = new Set(DEFAULT_CATEGORIES);
    menuItems.forEach((m) => {
      const cat = getCategory(m);
      if (cat) set.add(cat);
    });
    inventory.forEach((item) => {
      const cat = item?.category || item?.category_name;
      if (cat) set.add(cat);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [menuItems, inventory, getCategory]);

  const categoryOptions = useMemo(() => {
    const set = new Set();
    inventory.forEach((item) => {
      const cat = getItemCategory(item);
      if (cat) set.add(cat);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [inventory, getItemCategory]);

  const stats = useMemo(() => {
    let inCount = 0;
    let lowCount = 0;
    let outCount = 0;
    inventory.forEach((item) => {
      const st = getStatus(item.quantity, item.low_stock_threshold);
      if (st === 'Out of Stock') outCount += 1;
      else if (st === 'Low Stock') lowCount += 1;
      else inCount += 1;
    });
    return { total: inventory.length, inCount, lowCount, outCount };
  }, [inventory]);

  const getEffectiveExpiration = useCallback(
    (item) => {
      const itemBatches = batchesByInventoryId.get(Number(item?.inventory_id)) || [];
      if (itemBatches.length > 0) {
        const earliestActiveBatch = itemBatches.find(
          (b) => Number(b.remaining_quantity) > 0 && b.expiration_date
        );
        return earliestActiveBatch?.expiration_date || null;
      }
      return item?.expiration || null;
    },
    [batchesByInventoryId]
  );

  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = inventory.filter((item) => {
      const cat = getItemCategory(item);
      const st = getStatus(item.quantity, item.low_stock_threshold);
      const stKey = getStatusKey(st);

      if (q) {
        const matchName = String(item.item_name || '').toLowerCase().includes(q);
        const matchCat = String(cat || '').toLowerCase().includes(q);
        if (!matchName && !matchCat) return false;
      }

      if (categoryFilter !== 'all' && cat.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }

      if (statusFilter === 'in' && stKey !== 'in') return false;
      if (statusFilter === 'low' && stKey !== 'low') return false;
      if (statusFilter === 'out' && stKey !== 'out') return false;
      if (statusFilter === 'restock' && stKey !== 'low' && stKey !== 'out') return false;

      return true;
    });

    return [...list].sort((a, b) => {
      const aRawExp = getEffectiveExpiration(a);
      const bRawExp = getEffectiveExpiration(b);
      const aExp = aRawExp ? String(aRawExp).slice(0, 10) : '';
      const bExp = bRawExp ? String(bRawExp).slice(0, 10) : '';

      if (aExp && bExp && aExp !== bExp) return aExp.localeCompare(bExp);
      if (aExp && !bExp) return -1;
      if (!aExp && bExp) return 1;

      const aQty = Number(a.quantity) || 0;
      const bQty = Number(b.quantity) || 0;
      if (aQty !== bQty) return aQty - bQty;

      return String(a.item_name || '').localeCompare(String(b.item_name || ''));
    });
  }, [inventory, searchQuery, categoryFilter, statusFilter, getItemCategory, getEffectiveExpiration]);

  const totalInvPages = Math.max(1, Math.ceil(filteredInventory.length / INV_PER_PAGE));
  const safeInvPage = Math.min(invPage, totalInvPages);
  const invStartIndex = (safeInvPage - 1) * INV_PER_PAGE;
  const paginatedInventory = useMemo(
    () => filteredInventory.slice(invStartIndex, invStartIndex + INV_PER_PAGE),
    [filteredInventory, invStartIndex]
  );

  // Stock History rows with running stock level after each transaction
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

  const totalHistoryPages = Math.max(1, Math.ceil(historyRows.length / HISTORY_PER_PAGE));
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
  const historyStartIndex = (safeHistoryPage - 1) * HISTORY_PER_PAGE;
  const paginatedHistory = useMemo(
    () => historyRows.slice(historyStartIndex, historyStartIndex + HISTORY_PER_PAGE),
    [historyRows, historyStartIndex]
  );

  // ---- View Batches & Update Stock Modal Calculations ---------------------
  const openViewBatchesModal = (item) => {
    setBatchesTarget(item);
  };

  const openUpdateModal = (item, batch = null) => {
    setUpdateTarget(item);
    setUpdateBatch(batch);
    setUpdateForm({
      ...EMPTY_UPDATE,
      mode: 'out',
      reason: DEFAULT_REASON_BY_MODE.out,
      unit: item?.unit || 'pcs',
    });
    setUpdateError('');
  };

  const handleUpdateModeChange = (mode) => {
    setUpdateForm((prev) => ({
      ...prev,
      mode,
      reason: DEFAULT_REASON_BY_MODE[mode] || '',
      note: '',
    }));
    setUpdateError('');
  };

  const updatePreview = useMemo(() => {
    if (!updateTarget) return { valid: false, value: null, baseAmount: null, invalidMessage: '' };
    if (updateForm.qty === '') return { valid: false, value: null, baseAmount: null, invalidMessage: '' };

    const baseUnit = updateTarget.unit || 'pcs';
    const inputUnit = updateForm.unit || baseUnit;
    const amount = convertToBaseUnit(updateForm.qty, inputUnit, baseUnit);
    if (!Number.isFinite(amount)) {
      return { valid: false, value: null, baseAmount: null, invalidMessage: 'Enter a valid number.' };
    }

    const current = updateBatch
      ? Number(updateBatch.remaining_quantity) || 0
      : Number(updateTarget.quantity) || 0;
    if (updateForm.mode === 'in') {
      if (amount <= 0) {
        return { valid: false, value: null, baseAmount: null, invalidMessage: 'Amount must be greater than 0.' };
      }
      return { valid: true, value: Number((current + amount).toFixed(4)), baseAmount: amount, invalidMessage: '' };
    }

    if (updateForm.mode === 'out') {
      if (current <= 0) {
        return {
          valid: false,
          value: null,
          baseAmount: null,
          invalidMessage: 'No stock remaining.',
        };
      }
      if (amount <= 0) {
        return { valid: false, value: null, baseAmount: null, invalidMessage: 'Amount must be greater than 0.' };
      }
      const clampedBase = Math.min(amount, current);
      const next = Number(Math.max(0, current - clampedBase).toFixed(4));
      return { valid: true, value: next, baseAmount: Number(clampedBase.toFixed(4)), invalidMessage: '' };
    }

    if (amount < 0) {
      return { valid: false, value: null, baseAmount: null, invalidMessage: 'Count cannot be negative.' };
    }
    return { valid: true, value: Number(amount.toFixed(4)), baseAmount: amount, invalidMessage: '' };
  }, [updateTarget, updateBatch, updateForm.qty, updateForm.unit, updateForm.mode]);

  const handleConfirmUpdateStock = async (e) => {
    e.preventDefault();
    if (!updateTarget || updatingStock) return;

    if (!updatePreview.valid) {
      setUpdateError(updatePreview.invalidMessage || 'Please enter a valid stock quantity.');
      return;
    }

    if (!updateForm.reason) {
      setUpdateError('Please select a reason.');
      return;
    }

    if (updateForm.reason === 'Other' && !updateForm.note.trim()) {
      setUpdateError('Please enter a note explaining the reason.');
      return;
    }

    setUpdatingStock(true);
    setUpdateError('');
    try {
      const res = await fetch(`/api/inventory/${updateTarget.inventory_id}`, {
        method: 'PATCH',
        headers: staffHeaders,
        body: JSON.stringify({
          mode: updateForm.mode,
          quantity: updatePreview.baseAmount ?? Number(updateForm.qty),
          reason: updateForm.reason,
          note: updateForm.note.trim(),
          batchId: updateBatch?.batch_id || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUpdateError(data.message || 'Unable to update stock.');
        return;
      }

      if (data.warning) {
        showToast(data.warning, 'warning');
      } else {
        showToast(
          `${updateTarget.item_name}${updateBatch ? ` (${updateBatch.batch_code})` : ''} updated to ${formatNum(data.item?.quantity)} ${updateTarget.unit || ''}.`.trim()
        );
      }

      setUpdateTarget(null);
      setUpdateBatch(null);
      setUpdateForm(EMPTY_UPDATE);
      await loadInventoryData();
    } catch (err) {
      console.error('Update stock error:', err);
      setUpdateError('Network error while updating stock.');
    } finally {
      setUpdatingStock(false);
    }
  };

  // ---- Delete Inventory Item ----------------------------------------------
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingItem) return;

    setDeletingItem(true);
    try {
      const res = await fetch(`/api/inventory/${deleteTarget.inventory_id}`, {
        method: 'DELETE',
        headers: staffHeaders,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Failed to delete inventory item.', 'danger');
        return;
      }

      showToast(data.message || `${deleteTarget.item_name} deleted from inventory.`);
      setDeleteTarget(null);
      await loadInventoryData();
    } catch (err) {
      console.error('Delete inventory error:', err);
      showToast('Network error while deleting item.', 'danger');
    } finally {
      setDeletingItem(false);
    }
  };

  // ---- Log Leftovers (EOD Waste) ------------------------------------------
  const loadWasteData = async () => {
    setWasteLoading(true);
    try {
      const res = await fetch('/api/inventory/waste', {
        headers: staffHeaders,
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWasteError(data.message || 'Failed to load leftover data.');
        return;
      }
      setWasteTakenOut(data.takenOutByInventory || {});
      setWasteLogsToday(Array.isArray(data.logs) ? data.logs : []);
      if (data.tableMissing) {
        setWasteError('tbl_WasteLog table is not created in Supabase yet.');
      }
    } catch (err) {
      console.error('Load waste data error:', err);
      setWasteError('Network error while loading leftover data.');
    } finally {
      setWasteLoading(false);
    }
  };

  const openWasteModal = () => {
    setWasteError('');
    setWasteForm({ inventoryId: '', qty: '', unit: '', notes: '' });
    setWasteModalOpen(true);
    loadWasteData();
  };

  const selectedWasteItem = useMemo(
    () => inventory.find((item) => String(item.inventory_id) === String(wasteForm.inventoryId)) || null,
    [inventory, wasteForm.inventoryId]
  );

  const wasteSelectableItems = useMemo(
    () => inventory.filter((it) => Number(wasteTakenOut[it.inventory_id]) > 0),
    [inventory, wasteTakenOut]
  );

  const selectedWasteMax = useMemo(() => {
    if (!selectedWasteItem) return 0;
    const id = Number(selectedWasteItem.inventory_id);
    const takenOut = Number(wasteTakenOut[id]) || 0;
    const alreadyWasted = wasteLogsToday
      .filter(
        (log) =>
          Number(log.inventory_id) === id &&
          !String(log.notes || '').startsWith('Damaged / wasted')
      )
      .reduce((sum, log) => sum + (Number(log.quantity_wasted) || 0), 0);
    return Math.max(0, Number((takenOut - alreadyWasted).toFixed(4)));
  }, [selectedWasteItem, wasteTakenOut, wasteLogsToday]);

  const handleWasteSubmit = async (e) => {
    e.preventDefault();
    if (wasteSubmitting) return;
    setWasteError('');

    if (!wasteForm.inventoryId || !selectedWasteItem) {
      setWasteError('Please select an item.');
      return;
    }

    if (selectedWasteMax <= 0) {
      setWasteError('All deducted stock for this item today has already been logged.');
      return;
    }

    const baseUnit = selectedWasteItem.unit || 'pcs';
    const inputUnit = wasteForm.unit || baseUnit;
    const convertedQty = convertToBaseUnit(wasteForm.qty, inputUnit, baseUnit);
    if (!wasteForm.qty || !Number.isFinite(convertedQty) || convertedQty <= 0) {
      setWasteError('Please enter a waste quantity greater than 0.');
      return;
    }

    if (convertedQty > selectedWasteMax + 0.0001) {
      setWasteError(
        `Waste quantity cannot exceed ${formatNum(selectedWasteMax)} ${baseUnit}.`
      );
      return;
    }

    setWasteSubmitting(true);
    try {
      const res = await fetch('/api/inventory/waste', {
        method: 'POST',
        headers: staffHeaders,
        body: JSON.stringify({
          inventoryId: Number(wasteForm.inventoryId),
          quantity: convertedQty,
          unit: baseUnit,
          notes: wasteForm.notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWasteError(data.message || 'Failed to log leftovers.');
        return;
      }

      showToast(
        `Logged ${formatNum(convertedQty)} ${baseUnit} leftover for ${selectedWasteItem.item_name}.`
      );
      setWasteForm({ inventoryId: '', qty: '', unit: '', notes: '' });
      await loadWasteData();
    } catch (err) {
      console.error('Submit waste error:', err);
      setWasteError('Network error while logging leftovers.');
    } finally {
      setWasteSubmitting(false);
    }
  };

  // ---- Add Batch Form Actions ---------------------------------------------
  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'inventoryId') {
        const val = String(value || '');
        const matched = val.startsWith('menu:')
          ? menuItems.find((item) => String(item.menu_item_id) === val.slice(5))
          : inventory.find((item) => String(item.inventory_id) === val);
        next.unit = matched?.unit || '';
        next.inputUnit = matched?.unit || '';
      }
      return next;
    });
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const resetForm = () => {
    setForm(EMPTY_BATCH_FORM);
    setErrors({});
  };

  const validateForm = () => {
    const next = {};
    if (!form.inventoryId) next.inventoryId = 'Select an existing inventory item.';

    const baseUnit = selectedBatchItem?.unit || form.unit || 'pcs';
    const qty = convertToBaseUnit(form.qty, form.inputUnit || baseUnit, baseUnit);
    if (!form.qty) next.qty = 'Enter the initial stock.';
    else if (!Number.isFinite(qty) || qty <= 0) next.qty = 'Stock must be greater than 0.';

    if (form.expiry && form.expiry < todayStr) {
      next.expiry = 'Expiry date cannot be in the past.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleAddBatchSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validateForm()) return;

    setSubmitting(true);
    try {
      const baseUnit = selectedBatchItem?.unit || form.unit || 'pcs';
      const convertedQty = convertToBaseUnit(form.qty, form.inputUnit || baseUnit, baseUnit);
      const payload = selectedBatchItem?.isUnlinkedMenuItem
        ? {
            action: 'add_batch',
            menuItemId: selectedBatchItem.menu_item_id,
            quantity: convertedQty,
            expiry: form.expiry || null,
          }
        : {
            action: 'add_batch',
            inventoryId: Number(form.inventoryId),
            quantity: convertedQty,
            expiry: form.expiry || null,
          };

      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: staffHeaders,
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Failed to add batch.', 'danger');
        return;
      }

      showToast(
        `Batch ${data.batch?.batch_code || ''} added for ${selectedBatchItem?.item_name || 'item'}.`.trim()
      );
      resetForm();
      await loadInventoryData();
      setActiveView('inventory');
    } catch (err) {
      console.error(err);
      showToast('Network error while adding batch.', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  // ---- Add New Item Form Actions ------------------------------------------
  const updateNewItemField = (field, value) => {
    setNewItemForm((prev) => ({ ...prev, [field]: value }));
    setNewItemErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const resetNewItemForm = () => {
    setNewItemForm(EMPTY_NEW_ITEM_FORM);
    setNewItemErrors({});
  };

  const validateNewItemForm = () => {
    const next = {};
    if (!newItemForm.itemName.trim()) next.itemName = 'Enter an item name.';
    if (!newItemForm.category) next.category = 'Select a category.';
    if (!newItemForm.unit) next.unit = 'Select a unit.';

    const qty = Number(newItemForm.qty);
    if (!newItemForm.qty) next.qty = 'Enter the initial stock.';
    else if (!Number.isFinite(qty) || qty <= 0) next.qty = 'Stock must be greater than 0.';

    if (newItemForm.expiry && newItemForm.expiry < todayStr) {
      next.expiry = 'Expiry date cannot be in the past.';
    }

    setNewItemErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleAddNewItemSubmit = async (e) => {
    e.preventDefault();
    if (submittingNewItem || !validateNewItemForm()) return;

    setSubmittingNewItem(true);
    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: staffHeaders,
        body: JSON.stringify({
          action: 'new_item',
          itemName: newItemForm.itemName.trim(),
          category: newItemForm.category,
          unit: newItemForm.unit,
          quantity: Number(newItemForm.qty),
          expiry: newItemForm.expiry || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Failed to add new item.', 'danger');
        return;
      }

      showToast(`${newItemForm.itemName.trim()} added to inventory.`);
      resetNewItemForm();
      await loadInventoryData();
      setActiveView('inventory');
    } catch (err) {
      console.error(err);
      showToast('Network error while adding new item.', 'danger');
    } finally {
      setSubmittingNewItem(false);
    }
  };

  const updateTargetCategory = updateTarget ? getItemCategory(updateTarget) : '';
  const updateTargetThreshold = updateTarget ? Number(updateTarget.low_stock_threshold) || 0 : 0;
  const updateTargetFullStock =
    updateTargetThreshold > 0
      ? Number((updateTargetThreshold / LOW_STOCK_RATIO).toFixed(2))
      : Number(updateTarget?.quantity) || 0;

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
        <symbol id="icon-edit" viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></symbol>
        <symbol id="icon-trash" viewBox="0 0 24 24"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" /></symbol>
        <symbol id="icon-arrow-down" viewBox="0 0 24 24"><path d="M12 5v14M7 14l5 5 5-5" /></symbol>
        <symbol id="icon-arrow-up" viewBox="0 0 24 24"><path d="M12 19V5M7 10l5-5 5 5" /></symbol>
        <symbol id="icon-arrows-swap" viewBox="0 0 24 24"><path d="M7 7h11M15 4l3 3-3 3M17 17H6M9 14l-3 3 3 3" /></symbol>
        <symbol id="icon-file" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6V3z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></symbol>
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
            <div className="topbar-user-info">
              <span className="topbar-user-name">Hi, {firstName}!</span>
              <span className="topbar-user-role">{roleLabel}</span>
            </div>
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
              className={`drawer-item ${activeView === 'add-new' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('add-new');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon"><use href="#icon-plus-circle" /></svg>
              Add New Item
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`drawer-item ${activeView === 'add-batch' ? 'drawer-item--active' : ''}`}
              onClick={() => {
                setActiveView('add-batch');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon"><use href="#icon-layers" /></svg>
              Add Batch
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
                className="button button--outline"
                id="go-log-waste"
                onClick={openWasteModal}
              >
                <svg className="icon"><use href="#icon-trash" /></svg>
                Log Waste
              </button>
              <button
                type="button"
                className="button button--outline"
                id="go-add-new"
                onClick={() => {
                  resetNewItemForm();
                  setActiveView('add-new');
                }}
              >
                <svg className="icon"><use href="#icon-plus-circle" /></svg>
                Add New Item
              </button>
              <button
                type="button"
                className="button button--primary"
                id="go-add"
                onClick={() => {
                  resetForm();
                  setActiveView('add-batch');
                }}
              >
                <svg className="icon"><use href="#icon-plus" /></svg>
                Add Batch
              </button>
            </div>
          </div>

          <div className="stat-grid stat-grid--4">
            <div
              className={`stat-card stat-card--filter ${statusFilter === 'all' ? 'is-active' : ''}`}
              data-filter="all"
              role="button"
              tabIndex={0}
              aria-pressed={statusFilter === 'all'}
              aria-label="Show all items"
              onClick={() => {
                setStatusFilter('all');
                setInvPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter('all');
                  setInvPage(1);
                }
              }}
            >
              <span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span>
              <div>
                <p className="stat-label">Total Items</p>
                <p className="stat-number" id="stat-total">{stats.total}</p>
              </div>
            </div>

            <div
              className={`stat-card stat-card--filter ${statusFilter === 'in' ? 'is-active' : ''}`}
              data-filter="in"
              role="button"
              tabIndex={0}
              aria-pressed={statusFilter === 'in'}
              aria-label="Show items in stock"
              onClick={() => {
                setStatusFilter('in');
                setInvPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter('in');
                  setInvPage(1);
                }
              }}
            >
              <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-check" /></svg></span>
              <div>
                <p className="stat-label">In Stock</p>
                <p className="stat-number" id="stat-in">{stats.inCount}</p>
              </div>
            </div>

            <div
              className={`stat-card stat-card--warning stat-card--filter ${statusFilter === 'low' ? 'is-active' : ''}`}
              data-filter="low"
              role="button"
              tabIndex={0}
              aria-pressed={statusFilter === 'low'}
              aria-label="Show low stock items"
              onClick={() => {
                setStatusFilter('low');
                setInvPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter('low');
                  setInvPage(1);
                }
              }}
            >
              <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-alert" /></svg></span>
              <div>
                <p className="stat-label">Low Stock</p>
                <p className="stat-number" id="stat-low">{stats.lowCount}</p>
              </div>
            </div>

            <div
              className={`stat-card stat-card--danger stat-card--filter ${statusFilter === 'out' ? 'is-active' : ''}`}
              data-filter="out"
              role="button"
              tabIndex={0}
              aria-pressed={statusFilter === 'out'}
              aria-label="Show out of stock items"
              onClick={() => {
                setStatusFilter('out');
                setInvPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter('out');
                  setInvPage(1);
                }
              }}
            >
              <span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-x-circle" /></svg></span>
              <div>
                <p className="stat-label">Out of Stock</p>
                <p className="stat-number" id="stat-out">{stats.outCount}</p>
              </div>
            </div>
          </div>

          <section className="panel panel--flush">
            <div className="toolbar">
              <div className="search">
                <svg className="icon"><use href="#icon-search" /></svg>
                <input
                  className="input"
                  type="search"
                  id="inv-search"
                  placeholder="Search item or category"
                  autoComplete="off"
                  aria-label="Search inventory"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setInvPage(1);
                  }}
                />
              </div>
              <select
                className="select"
                id="inv-category"
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setInvPage(1);
                }}
              >
                <option value="all">All Categories</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <select
                className="select"
                id="inv-status"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setInvPage(1);
                }}
              >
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
                  {loading && inventory.length === 0 ? (
                    <tr className="table-empty">
                      <td colSpan={7}>
                        <div className="empty-state">Loading inventory...</div>
                      </td>
                    </tr>
                  ) : filteredInventory.length === 0 ? (
                    <tr className="table-empty">
                      <td colSpan={7}>
                        <div className="empty-state">
                          No inventory items match the current filter.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedInventory.map((item) => {
                      const category = getItemCategory(item);
                      const qty = Number(item.quantity) || 0;
                      const threshold = Number(item.low_stock_threshold) || 0;
                      const fullStock =
                        threshold > 0
                          ? Number((threshold / LOW_STOCK_RATIO).toFixed(2))
                          : Math.max(qty, 1);
                      const pct = Math.max(0, Math.min(100, (qty / fullStock) * 100));
                      const status = getStatus(qty, threshold);
                      const statusKey = getStatusKey(status);
                      const effectiveExpiration = getEffectiveExpiration(item);
                      const expiryBadge = getExpiryBadge(effectiveExpiration, todayStr);
                      const unit = item.unit || 'pcs';

                      const isExpired = expiryBadge?.tone === 'danger';

                      return (
                        <tr
                          key={item.inventory_id}
                          className={isExpired ? 'inv-row--expired' : undefined}
                        >
                          <td className="cell-name" data-label="Item">
                            {item.item_name}
                          </td>
                          <td data-label="Category">
                            <span className="chip">{category}</span>
                          </td>
                          <td data-label="Current Stock">
                            <div className="stock-cell">
                              <span className="stock-qty">
                                {formatNum(qty)} <small>{unit}</small>
                              </span>
                              <div className={`stock-bar stock-bar--${statusKey}`}>
                                <span style={{ width: `${pct}%` }} />
                              </div>
                              <span className="cell-note">
                                Low at {formatNum(threshold)} {unit} (25% of {formatNum(fullStock)})
                              </span>
                            </div>
                          </td>
                          <td data-label="Expiry Date">
                            {effectiveExpiration ? (
                              <div className="expiry-cell">
                                <span className="cell-date">{formatDateShort(effectiveExpiration)}</span>
                                {expiryBadge && (
                                  <span
                                    className={`status-badge expiry-tag ${
                                      expiryBadge.tone === 'danger'
                                        ? 'status-badge--expired'
                                        : 'status-badge--warning'
                                    }`}
                                  >
                                    {expiryBadge.label}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="cell-muted">No expiry</span>
                            )}
                          </td>
                          <td data-label="Status">
                            <span
                              className={`status-badge ${
                                statusKey === 'out'
                                  ? 'status-badge--expired'
                                  : statusKey === 'low'
                                    ? 'status-badge--warning'
                                    : 'status-badge--available'
                              }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td data-label="Last Updated">
                            {item.last_updated_at ? (
                              <>
                                <span className="cell-date">{formatDateShort(item.last_updated_at)}</span>
                                <span className="cell-time">{formatTimeShort(item.last_updated_at)}</span>
                              </>
                            ) : (
                              <span className="cell-muted">—</span>
                            )}
                          </td>
                          <td className="cell-actions" data-label="Actions">
                            <div className="action-group">
                              <button
                                type="button"
                                className="button button--outline button--small"
                                onClick={() => openViewBatchesModal(item)}
                              >
                                <svg className="icon"><use href="#icon-layers" /></svg>
                                Batches
                              </button>
                              <button
                                type="button"
                                className="button button--primary button--small"
                                onClick={() => openUpdateModal(item)}
                              >
                                <svg className="icon"><use href="#icon-edit" /></svg>
                                Update Stock
                              </button>
                              <button
                                type="button"
                                className="button button--danger button--small"
                                onClick={() => setDeleteTarget(item)}
                              >
                                <svg className="icon"><use href="#icon-trash" /></svg>
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <div className="table-foot-left">
                <span className="pill" id="inv-count-pill">
                  {filteredInventory.length === 0
                    ? '0 items'
                    : `Showing ${invStartIndex + 1}–${Math.min(invStartIndex + INV_PER_PAGE, filteredInventory.length)} of ${filteredInventory.length} ${filteredInventory.length === 1 ? 'item' : 'items'}`}
                </span>
                <span className="table-note">
                  <svg className="icon"><use href="#icon-info" /></svg>
                  Low stock means 25% or less of the full stock level is left.
                </span>
              </div>

              {totalInvPages > 1 && (
                <nav className="pagination" aria-label="Inventory pages">
                  <button
                    type="button"
                    className="page-btn"
                    disabled={safeInvPage <= 1}
                    onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </button>
                  {Array.from({ length: totalInvPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      type="button"
                      className={`page-btn ${page === safeInvPage ? 'is-active' : ''}`}
                      aria-current={page === safeInvPage ? 'page' : undefined}
                      onClick={() => setInvPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="page-btn"
                    disabled={safeInvPage >= totalInvPages}
                    onClick={() => setInvPage((p) => Math.min(totalInvPages, p + 1))}
                  >
                    Next
                  </button>
                </nav>
              )}
            </div>
          </section>
        </div>

        {/* ADD BATCH VIEW */}
        <div id="view-add" className="add-item-view" hidden={activeView !== 'add-batch'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-layers" /></svg></span>
            <div>
              <h2>Add Batch</h2>
              <p>Record a new stock batch for an existing inventory item.</p>
            </div>
          </div>

          <section className="panel panel--add-item">
            <p className="info-note" id="add-menu-note">
              <svg className="icon"><use href="#icon-info" /></svg>
              <span>Select an existing item from inventory. Category and unit are filled automatically.</span>
            </p>
            <form id="add-form" noValidate autoComplete="off" onSubmit={handleAddBatchSubmit}>
              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-box" /></svg>Batch Item Details</h3>
                <div className="form-grid">
                  <div className={`field field--third ${errors.inventoryId ? 'field--invalid' : ''}`.trim()} data-field="name">
                    <label htmlFor="add-name">Item Name</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-box" /></svg>
                      <select
                        className="select has-icon"
                        id="add-name"
                        aria-invalid={Boolean(errors.inventoryId)}
                        value={form.inventoryId}
                        onChange={(e) => updateField('inventoryId', e.target.value)}
                      >
                        <option value="">
                          {inventory.length === 0 && unlinkedMenuItems.length === 0
                            ? 'No inventory or menu items yet'
                            : 'Select an inventory or menu item'}
                        </option>
                        {unlinkedMenuItems.length > 0 ? (
                          <>
                            {inventory.length > 0 && (
                              <optgroup label="Inventory Items">
                                {inventory.map((item) => (
                                  <option key={item.inventory_id} value={item.inventory_id}>
                                    {item.item_name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Menu Items (Not Yet in Inventory)">
                              {unlinkedMenuItems.map((m) => (
                                <option key={`menu-${m.menu_item_id}`} value={`menu:${m.menu_item_id}`}>
                                  {m.item_name}
                                </option>
                              ))}
                            </optgroup>
                          </>
                        ) : (
                          inventory.map((item) => (
                            <option key={item.inventory_id} value={item.inventory_id}>
                              {item.item_name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    {errors.inventoryId && <p className="field-error" role="alert">{errors.inventoryId}</p>}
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
                        value={selectedBatchItem ? getItemCategory(selectedBatchItem) : ''}
                      />
                    </div>
                  </div>
                  <div className="field field--third" data-field="unit">
                    <label htmlFor="add-unit">Unit <span className="label-hint">(auto)</span></label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-ruler" /></svg>
                      <input
                        className="input has-icon input--readonly"
                        type="text"
                        id="add-unit"
                        readOnly
                        tabIndex={-1}
                        placeholder="Select an item first"
                        autoComplete="off"
                        value={selectedBatchItem ? selectedBatchItem.unit || 'pcs' : ''}
                      />
                    </div>
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-layers" /></svg>Stock Levels</h3>
                <div className="form-grid">
                  <div className={`field field--half ${errors.qty ? 'field--invalid' : ''}`.trim()} data-field="qty">
                    <label htmlFor="add-qty">Initial Stock</label>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <div className="input-wrap" style={{ flex: 1 }}>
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
                          onChange={(e) => updateField('qty', sanitizeDecimalInput(e.target.value))}
                        />
                      </div>
                      {selectedBatchItem && getConvertibleUnits(selectedBatchItem.unit).length > 1 && (
                        <select
                          className="select"
                          aria-label="Input unit"
                          style={{ width: '96px', flex: 'none' }}
                          value={form.inputUnit || selectedBatchItem.unit || 'pcs'}
                          onChange={(e) => updateField('inputUnit', e.target.value)}
                        >
                          {getConvertibleUnits(selectedBatchItem.unit).map((opt) => (
                            <option key={opt.unit} value={opt.unit}>
                              {opt.unit}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <p className="field-hint">
                      {selectedBatchItem &&
                      form.qty &&
                      form.inputUnit &&
                      form.inputUnit !== selectedBatchItem.unit &&
                      Number.isFinite(Number(form.qty))
                        ? `= ${formatNum(convertToBaseUnit(form.qty, form.inputUnit, selectedBatchItem.unit))} ${selectedBatchItem.unit} (stored in ${selectedBatchItem.unit}).`
                        : 'Quantity received for this batch.'}
                    </p>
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
                  {submitting ? 'Adding...' : 'Add Batch'}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* ADD NEW ITEM VIEW */}
        <div id="view-add-new" className="add-item-view" hidden={activeView !== 'add-new'}>
          <div className="page-head">
            <span className="page-icon"><svg className="icon"><use href="#icon-plus-circle" /></svg></span>
            <div>
              <h2>Add New Item</h2>
              <p>Register a brand-new item and its initial stock batch in inventory.</p>
            </div>
          </div>

          <section className="panel panel--add-item">
            <form id="add-new-form" noValidate autoComplete="off" onSubmit={handleAddNewItemSubmit}>
              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-box" /></svg>Item Details</h3>
                <div className="form-grid">
                  <div className={`field field--third ${newItemErrors.itemName ? 'field--invalid' : ''}`.trim()} data-field="new-name">
                    <label htmlFor="new-item-name">Item Name</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-box" /></svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="new-item-name"
                        maxLength={100}
                        placeholder="e.g. Pork Belly"
                        aria-invalid={Boolean(newItemErrors.itemName)}
                        value={newItemForm.itemName}
                        onChange={(e) => updateNewItemField('itemName', e.target.value)}
                      />
                    </div>
                    {newItemErrors.itemName && <p className="field-error" role="alert">{newItemErrors.itemName}</p>}
                  </div>
                  <div className={`field field--third ${newItemErrors.category ? 'field--invalid' : ''}`.trim()} data-field="new-category">
                    <label htmlFor="new-item-category">Category</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-tag" /></svg>
                      <select
                        className="select has-icon"
                        id="new-item-category"
                        aria-invalid={Boolean(newItemErrors.category)}
                        value={newItemForm.category}
                        onChange={(e) => updateNewItemField('category', e.target.value)}
                      >
                        <option value="">Select category</option>
                        {newItemCategoryOptions.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                    {newItemErrors.category && <p className="field-error" role="alert">{newItemErrors.category}</p>}
                  </div>
                  <div className={`field field--third ${newItemErrors.unit ? 'field--invalid' : ''}`.trim()} data-field="new-unit">
                    <label htmlFor="new-item-unit">Unit</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-ruler" /></svg>
                      <select
                        className="select has-icon"
                        id="new-item-unit"
                        aria-invalid={Boolean(newItemErrors.unit)}
                        value={newItemForm.unit}
                        onChange={(e) => updateNewItemField('unit', e.target.value)}
                      >
                        <option value="">Select Unit</option>
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                    {newItemErrors.unit && <p className="field-error" role="alert">{newItemErrors.unit}</p>}
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3 className="form-section-title"><svg className="icon"><use href="#icon-layers" /></svg>Stock Levels</h3>
                <div className="form-grid">
                  <div className={`field field--half ${newItemErrors.qty ? 'field--invalid' : ''}`.trim()} data-field="new-qty">
                    <label htmlFor="new-item-qty">Initial Stock</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-hash" /></svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="new-item-qty"
                        inputMode="decimal"
                        maxLength={9}
                        placeholder="e.g. 50"
                        aria-invalid={Boolean(newItemErrors.qty)}
                        value={newItemForm.qty}
                        onChange={(e) => updateNewItemField('qty', sanitizeDecimalInput(e.target.value))}
                      />
                    </div>
                    <p className="field-hint">Full stock level. Low-stock alert triggers at 25% or less.</p>
                    {newItemErrors.qty && <p className="field-error" role="alert">{newItemErrors.qty}</p>}
                  </div>
                  <div className={`field field--half ${newItemErrors.expiry ? 'field--invalid' : ''}`.trim()} data-field="new-expiry">
                    <label htmlFor="new-item-expiry">Expiry Date <span className="label-hint">(optional)</span></label>
                    <div className="input-wrap">
                      <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
                      <input
                        className="input has-icon"
                        type="date"
                        id="new-item-expiry"
                        min={todayStr}
                        aria-invalid={Boolean(newItemErrors.expiry)}
                        value={newItemForm.expiry}
                        onChange={(e) => updateNewItemField('expiry', e.target.value)}
                      />
                    </div>
                    <p className="field-hint">Leave blank for non-perishable supplies.</p>
                    {newItemErrors.expiry && <p className="field-error" role="alert">{newItemErrors.expiry}</p>}
                  </div>
                </div>
              </section>

              <div className="form-actions">
                <button
                  type="button"
                  className="button button--outline"
                  id="add-new-cancel"
                  onClick={() => {
                    resetNewItemForm();
                    setActiveView('inventory');
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="button button--primary" disabled={submittingNewItem}>
                  <svg className="icon"><use href="#icon-plus-circle" /></svg>
                  {submittingNewItem ? 'Adding...' : 'Add New Item'}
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
                  {historyRows.length === 0 ? (
                    <tr className="table-empty">
                      <td colSpan={5}>
                        <div className="empty-state">No stock changes recorded yet.</div>
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((record) => {
                      const delta = Number(record.quantity_change);
                      return (
                        <tr key={record.inv_transaction_id}>
                          <td data-label="Date & Time">
                            {record.created_at ? (
                              <>
                                <span className="cell-date">{formatDateShort(record.created_at)}</span>
                                <span className="cell-time">{formatTimeShort(record.created_at)}</span>
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="cell-name" data-label="Item">{record.itemName}</td>
                          <td data-label="Change">
                            <span
                              className={`change ${
                                delta > 0 ? 'change--up' : delta < 0 ? 'change--down' : 'change--none'
                              }`}
                            >
                              {delta > 0 ? `+${formatNum(delta)}` : formatNum(delta)}
                            </span>
                          </td>
                          <td data-label="New Stock">
                            {record.newStock !== null
                              ? `${formatNum(record.newStock)} ${record.unit}`.trim()
                              : '-'}
                          </td>
                          <td data-label="Reason">
                            {record.reason || record.adjustment_type}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <div className="table-foot-left">
                <span className="pill" id="history-count-pill">
                  {historyRows.length === 0
                    ? '0 records'
                    : `Showing ${historyStartIndex + 1}–${Math.min(historyStartIndex + HISTORY_PER_PAGE, historyRows.length)} of ${historyRows.length} records`}
                </span>
                <span className="table-note">
                  <svg className="icon"><use href="#icon-info" /></svg>
                  Showing the latest {HISTORY_LIMIT} changes.
                </span>
              </div>

              {totalHistoryPages > 1 && (
                <nav className="pagination" aria-label="Stock history pages">
                  <button
                    type="button"
                    className="page-btn"
                    disabled={safeHistoryPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </button>
                  {Array.from({ length: totalHistoryPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      type="button"
                      className={`page-btn ${page === safeHistoryPage ? 'is-active' : ''}`}
                      aria-current={page === safeHistoryPage ? 'page' : undefined}
                      onClick={() => setHistoryPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="page-btn"
                    disabled={safeHistoryPage >= totalHistoryPages}
                    onClick={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}
                  >
                    Next
                  </button>
                </nav>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* VIEW BATCHES POP-UP MODAL */}
      {batchesTarget && (() => {
        const activeBatchesItem =
          inventory.find((i) => i.inventory_id === batchesTarget.inventory_id) || batchesTarget;
        const itemBatches = (
          batchesByInventoryId.get(Number(activeBatchesItem.inventory_id)) || []
        ).filter(
          (b) =>
            Number(b.remaining_quantity) > 0 &&
            String(b.status || '').toLowerCase() !== 'depleted'
        );
        return (
        <div
          className="modal-overlay"
          id="modal-overlay-batches"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setBatchesTarget(null);
            }
          }}
        >
          <section
            className="modal modal--batches"
            id="modal-view-batches"
            role="dialog"
            aria-modal="true"
            aria-labelledby="view-batches-title"
          >
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-layers" /></svg>
              <span id="view-batches-title">Batches — {activeBatchesItem.item_name}</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => setBatchesTarget(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>

            <div className="modal-body modal-body--form">
              <div className="item-summary">
                <span className="item-summary-icon">
                  <svg className="icon"><use href="#icon-box" /></svg>
                </span>
                <div className="item-summary-main">
                  <p className="item-summary-name">{activeBatchesItem.item_name}</p>
                  <p className="item-summary-sub">
                    {getItemCategory(activeBatchesItem)} · Total Stock:{' '}
                    {formatNum(activeBatchesItem.quantity)} {activeBatchesItem.unit || 'pcs'}
                  </p>
                </div>
              </div>

              {itemBatches.length === 0 ? (
                <div className="empty-state">
                  No active batches for this item.
                </div>
              ) : (
                <div className="batch-list">
                  {itemBatches.map((batch) => {
                    const batchExpiryBadge = getExpiryBadge(batch.expiration_date, todayStr);
                    const batchRem = Number(batch.remaining_quantity) || 0;
                    return (
                      <div key={batch.batch_id} className="batch-card">
                        <div className="batch-card-head">
                          <span className="batch-code">
                            {batch.batch_code || `Batch #${batch.batch_id}`}
                          </span>
                          <span className="status-badge status-badge--available">
                            {batch.status || 'active'}
                          </span>
                        </div>

                        <div className="batch-meta">
                          <div>
                            <span className="batch-meta-label">Remaining Stock</span>
                            <span className="batch-meta-value">
                              {formatNum(batchRem)} {activeBatchesItem.unit || 'pcs'}
                            </span>
                          </div>
                          <div>
                            <span className="batch-meta-label">Expiry Date</span>
                            <span className="batch-meta-value">
                              {batch.expiration_date
                                ? formatDateShort(batch.expiration_date)
                                : 'No expiry'}
                            </span>
                            {batchExpiryBadge && (
                              <span
                                className={`status-badge expiry-tag ${
                                  batchExpiryBadge.tone === 'danger'
                                    ? 'status-badge--expired'
                                    : 'status-badge--warning'
                                }`}
                              >
                                {batchExpiryBadge.label}
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="batch-meta-label">Received</span>
                            <span className="batch-meta-value">
                              {batch.received_at ? formatDateShort(batch.received_at) : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="batch-card-actions">
                          <button
                            type="button"
                            className="button button--primary button--small"
                            onClick={() => openUpdateModal(activeBatchesItem, batch)}
                          >
                            <svg className="icon"><use href="#icon-edit" /></svg>
                            Update Stock
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
        );
      })()}

      {/* UPDATE STOCK POP-UP MODAL (Stock in / Stock out / Set count) */}
      {updateTarget && (
        <div
          className="modal-overlay"
          id="modal-overlay-update"
          onClick={(e) => {
            if (e.target === e.currentTarget && !updatingStock) {
              setUpdateTarget(null);
              setUpdateBatch(null);
            }
          }}
        >
          <section
            className="modal modal--update-stock"
            id="modal-update-stock"
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-stock-title"
          >
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-box" /></svg>
              <span id="update-stock-title">
                {updateBatch ? `Update Stock — ${updateBatch.batch_code}` : 'Update Stock'}
              </span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                disabled={updatingStock}
                onClick={() => {
                  setUpdateTarget(null);
                  setUpdateBatch(null);
                }}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>

            <form className="modal-body modal-body--form" noValidate onSubmit={handleConfirmUpdateStock}>
              {/* Item Summary */}
              <div className="item-summary">
                <span className="item-summary-icon">
                  <svg className="icon"><use href="#icon-box" /></svg>
                </span>
                <div className="item-summary-main">
                  <p className="item-summary-name">
                    {updateTarget.item_name}
                    {updateBatch ? ` (${updateBatch.batch_code})` : ''}
                  </p>
                  <p className="item-summary-sub">
                    {updateBatch
                      ? `${updateTargetCategory} · Batch Expiry: ${
                          updateBatch.expiration_date
                            ? formatDateShort(updateBatch.expiration_date)
                            : 'No expiry'
                        }`
                      : `${updateTargetCategory} · Low-stock level ${formatNum(updateTargetThreshold)} ${
                          updateTarget.unit || 'pcs'
                        } (25% of ${formatNum(updateTargetFullStock)})`}
                  </p>
                </div>
                <div className="item-summary-stock">
                  <p className="item-summary-label">
                    {updateBatch ? 'Batch Stock' : 'Current Stock'}
                  </p>
                  <p className="item-summary-qty">
                    {formatNum(
                      updateBatch ? updateBatch.remaining_quantity : updateTarget.quantity
                    )}{' '}
                    {updateTarget.unit || 'pcs'}
                  </p>
                </div>
              </div>

              {/* 3-Option Segmented Mode Switcher */}
              <div className="segmented" role="tablist" aria-label="Stock adjustment type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={updateForm.mode === 'out'}
                  className={`segmented-btn ${updateForm.mode === 'out' ? 'is-active' : ''}`}
                  onClick={() => handleUpdateModeChange('out')}
                >
                  <svg className="icon"><use href="#icon-arrow-up" /></svg>
                  Stock out
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={updateForm.mode === 'in'}
                  className={`segmented-btn ${updateForm.mode === 'in' ? 'is-active' : ''}`}
                  onClick={() => handleUpdateModeChange('in')}
                >
                  <svg className="icon"><use href="#icon-arrow-down" /></svg>
                  Stock in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={updateForm.mode === 'set'}
                  className={`segmented-btn ${updateForm.mode === 'set' ? 'is-active' : ''}`}
                  onClick={() => handleUpdateModeChange('set')}
                >
                  <svg className="icon"><use href="#icon-arrows-swap" /></svg>
                  Set count
                </button>
              </div>

              {/* Quantity Input */}
              <div className="field">
                <label htmlFor="update-qty">
                  {updateForm.mode === 'in'
                    ? 'Quantity to Add'
                    : updateForm.mode === 'out'
                      ? 'Quantity to Remove'
                      : 'New Stock Count'}
                </label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <div className="input-wrap" style={{ flex: 1 }}>
                    <svg className="icon input-icon"><use href="#icon-hash" /></svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="update-qty"
                      inputMode="decimal"
                      maxLength={9}
                      placeholder="0"
                      autoFocus
                      disabled={updatingStock}
                      value={updateForm.qty}
                      onChange={(e) => {
                        let nextQty = sanitizeDecimalInput(e.target.value);
                        if (updateForm.mode === 'out' && nextQty !== '') {
                          const baseUnit = updateTarget.unit || 'pcs';
                          const inputUnit = updateForm.unit || baseUnit;
                          const maxBase = updateBatch
                            ? Number(updateBatch.remaining_quantity) || 0
                            : Number(updateTarget.quantity) || 0;
                          const converted = convertToBaseUnit(nextQty, inputUnit, baseUnit);
                          if (maxBase > 0 && Number.isFinite(converted) && converted > maxBase) {
                            nextQty = formatNum(convertFromBaseUnit(maxBase, inputUnit, baseUnit));
                          }
                        }
                        setUpdateForm((prev) => ({
                          ...prev,
                          qty: nextQty,
                        }));
                        if (updateError) setUpdateError('');
                      }}
                    />
                  </div>
                  {getConvertibleUnits(updateTarget.unit).length > 1 && (
                    <select
                      className="select"
                      aria-label="Quantity unit"
                      style={{ width: '96px', flex: 'none' }}
                      disabled={updatingStock}
                      value={updateForm.unit || updateTarget.unit || 'pcs'}
                      onChange={(e) => {
                        setUpdateForm((prev) => ({ ...prev, unit: e.target.value }));
                        if (updateError) setUpdateError('');
                      }}
                    >
                      {getConvertibleUnits(updateTarget.unit).map((opt) => (
                        <option key={opt.unit} value={opt.unit}>
                          {opt.unit}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {updatePreview.valid &&
                  updateForm.unit &&
                  updateForm.unit !== (updateTarget.unit || 'pcs') && (
                    <p className="field-hint">
                      = {formatNum(updatePreview.baseAmount)} {updateTarget.unit || 'pcs'} (New stock:{' '}
                      {formatNum(updatePreview.value)} {updateTarget.unit || 'pcs'})
                    </p>
                  )}
              </div>

              {/* Reason Select & Optional Note */}
              <div className="field">
                <label htmlFor="update-reason">Reason</label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-file" /></svg>
                  <select
                    className="select has-icon"
                    id="update-reason"
                    disabled={updatingStock}
                    value={updateForm.reason}
                    onChange={(e) => {
                      const nextReason = e.target.value;
                      setUpdateForm((prev) => ({
                        ...prev,
                        reason: nextReason,
                        note: nextReason === 'Other' ? prev.note : '',
                      }));
                      if (updateError) setUpdateError('');
                    }}
                  >
                    <option value="">Select Reason</option>
                    {REASON_OPTIONS[updateForm.mode].map((reason) => (
                      <option key={reason} value={reason}>
                        {reason === 'Other' ? 'Others' : reason}
                      </option>
                    ))}
                  </select>
                </div>

                {updateForm.reason === 'Other' && (
                  <div className="input-wrap" style={{ marginTop: '6px' }}>
                    <svg className="icon input-icon"><use href="#icon-edit" /></svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="update-note"
                      maxLength={120}
                      placeholder="Enter reason details (required)"
                      disabled={updatingStock}
                      value={updateForm.note}
                      onChange={(e) => {
                        setUpdateForm((prev) => ({ ...prev, note: e.target.value }));
                        if (updateError) setUpdateError('');
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Live New Stock Preview */}
              <div
                className={`adj-preview ${
                  updateForm.qty !== '' && !updatePreview.valid ? 'is-invalid' : ''
                }`}
              >
                <span className="adj-preview-label">
                  <svg className="icon"><use href="#icon-layers" /></svg>
                  New stock
                </span>
                <strong>
                  {updateForm.qty === ''
                    ? '-'
                    : updatePreview.valid
                      ? `${formatNum(updatePreview.value)} ${updateTarget.unit || 'pcs'}`
                      : updatePreview.invalidMessage || 'Invalid'}
                </strong>
              </div>

              {updateError && (
                <p className="field-error" role="alert" style={{ margin: 0 }}>
                  {updateError}
                </p>
              )}

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--outline"
                  disabled={updatingStock}
                  onClick={() => setUpdateTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={updatingStock || (updateForm.qty !== '' && !updatePreview.valid)}
                >
                  <svg className="icon"><use href="#icon-check" /></svg>
                  {updatingStock ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* DELETE INVENTORY ITEM CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="modal-overlay"
          id="modal-overlay-delete-inv"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingItem) {
              setDeleteTarget(null);
            }
          }}
        >
          <section
            className="modal"
            id="modal-delete-inv"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-inv-title"
          >
            <div className="modal-bar modal-bar--danger">
              <svg className="icon"><use href="#icon-trash" /></svg>
              <span>Delete Inventory Item</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                disabled={deletingItem}
                onClick={() => setDeleteTarget(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>
            <div className="modal-body">
              <div className="modal-badge modal-badge--danger">
                <svg className="icon"><use href="#icon-trash" /></svg>
              </div>
              <h2 className="modal-title" id="delete-inv-title">
                Delete {deleteTarget.item_name}?
              </h2>
              <p className="modal-text">
                This will remove <strong>{deleteTarget.item_name}</strong> from inventory tracking and mark its linked menu item as unavailable until added again.
              </p>
              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--outline"
                  disabled={deletingItem}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button button--danger"
                  disabled={deletingItem}
                  onClick={handleConfirmDelete}
                >
                  {deletingItem ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* LOG LEFTOVERS (EOD WASTE) MODAL */}
      {wasteModalOpen && (
        <div
          className="modal-overlay"
          id="modal-waste-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !wasteSubmitting) setWasteModalOpen(false);
          }}
        >
          <section
            className="modal modal--wide"
            id="modal-log-waste"
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-waste-title"
          >
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-trash" /></svg>
              <span id="log-waste-title">Log End-of-Day Waste</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                disabled={wasteSubmitting}
                onClick={() => setWasteModalOpen(false)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>

            <form className="modal-body modal-body--form" noValidate onSubmit={handleWasteSubmit}>
              <p className="field-hint" style={{ margin: 0 }}>
                Log cooked leftovers thrown away at closing.
              </p>

              {Object.keys(wasteTakenOut).length > 0 && (
                <div className="field">
                  <label>Quick Select</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {inventory
                      .filter((it) => wasteTakenOut[it.inventory_id] > 0)
                      .map((it) => (
                        <button
                          key={it.inventory_id}
                          type="button"
                          className={`button button--small ${
                            String(wasteForm.inventoryId) === String(it.inventory_id)
                              ? 'button--primary'
                              : 'button--outline'
                          }`}
                          onClick={() => {
                            setWasteForm((prev) => ({
                              ...prev,
                              inventoryId: String(it.inventory_id),
                              unit: it.unit || 'pcs',
                            }));
                            if (wasteError) setWasteError('');
                          }}
                        >
                          {it.item_name}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="field">
                <label htmlFor="waste-item">Item</label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-box" /></svg>
                  <select
                    className="select has-icon"
                    id="waste-item"
                    disabled={wasteSubmitting}
                    value={wasteForm.inventoryId}
                    onChange={(e) => {
                      const matched = inventory.find(
                        (it) => String(it.inventory_id) === String(e.target.value)
                      );
                      setWasteForm((prev) => ({
                        ...prev,
                        inventoryId: e.target.value,
                        unit: matched?.unit || 'pcs',
                      }));
                      if (wasteError) setWasteError('');
                    }}
                  >
                    <option value="">
                      {wasteSelectableItems.length === 0
                        ? 'No items available'
                        : 'Select item'}
                    </option>
                    {wasteSelectableItems.map((it) => (
                      <option key={it.inventory_id} value={it.inventory_id}>
                        {it.item_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="waste-qty">Waste Quantity</label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <div className="input-wrap" style={{ flex: 1 }}>
                    <svg className="icon input-icon"><use href="#icon-hash" /></svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="waste-qty"
                      inputMode="decimal"
                      maxLength={9}
                      placeholder="0"
                      disabled={wasteSubmitting}
                      value={wasteForm.qty}
                      onChange={(e) => {
                        let nextQty = sanitizeDecimalInput(e.target.value);
                        if (selectedWasteItem && nextQty !== '') {
                          const baseUnit = selectedWasteItem.unit || 'pcs';
                          const inputUnit = wasteForm.unit || baseUnit;
                          const converted = convertToBaseUnit(nextQty, inputUnit, baseUnit);
                          if (selectedWasteMax > 0 && Number.isFinite(converted) && converted > selectedWasteMax) {
                            nextQty = formatNum(convertFromBaseUnit(selectedWasteMax, inputUnit, baseUnit));
                          } else if (selectedWasteMax <= 0) {
                            nextQty = '';
                          }
                        }
                        setWasteForm((prev) => ({
                          ...prev,
                          qty: nextQty,
                        }));
                        if (wasteError) setWasteError('');
                      }}
                    />
                  </div>
                  <select
                    className="select"
                    aria-label="Leftover unit"
                    style={{ width: '96px', flex: 'none' }}
                    disabled={
                      wasteSubmitting ||
                      !selectedWasteItem ||
                      getConvertibleUnits(selectedWasteItem.unit).length <= 1
                    }
                    value={wasteForm.unit || selectedWasteItem?.unit || 'pcs'}
                    onChange={(e) => {
                      const nextUnit = e.target.value;
                      let nextQty = wasteForm.qty;
                      if (selectedWasteItem && nextQty !== '') {
                        const baseUnit = selectedWasteItem.unit || 'pcs';
                        const converted = convertToBaseUnit(nextQty, nextUnit, baseUnit);
                        if (selectedWasteMax > 0 && Number.isFinite(converted) && converted > selectedWasteMax) {
                          nextQty = formatNum(convertFromBaseUnit(selectedWasteMax, nextUnit, baseUnit));
                        }
                      }
                      setWasteForm((prev) => ({ ...prev, unit: nextUnit, qty: nextQty }));
                      if (wasteError) setWasteError('');
                    }}
                  >
                    {getConvertibleUnits(selectedWasteItem?.unit).map((opt) => (
                      <option key={opt.unit} value={opt.unit}>
                        {opt.unit}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedWasteItem && (
                  <p className="field-hint">
                    Max loggable: {formatNum(selectedWasteMax)} {selectedWasteItem.unit || 'pcs'}
                    {wasteForm.qty &&
                      wasteForm.unit &&
                      wasteForm.unit !== (selectedWasteItem.unit || 'pcs') &&
                      Number.isFinite(Number(wasteForm.qty)) &&
                      ` (= ${formatNum(convertToBaseUnit(wasteForm.qty, wasteForm.unit, selectedWasteItem.unit))} ${selectedWasteItem.unit || 'pcs'})`}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="waste-notes">Notes <span className="label-hint">(optional)</span></label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-edit" /></svg>
                  <input
                    className="input has-icon"
                    type="text"
                    id="waste-notes"
                    maxLength={200}
                    placeholder="e.g. Fried chicken wings leftover at closing"
                    disabled={wasteSubmitting}
                    value={wasteForm.notes}
                    onChange={(e) =>
                      setWasteForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                  />
                </div>
              </div>

              {wasteError && (
                <p className="field-error" role="alert" style={{ margin: 0 }}>
                  {wasteError}
                </p>
              )}

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--outline"
                  disabled={wasteSubmitting}
                  onClick={() => setWasteModalOpen(false)}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={wasteSubmitting}
                >
                  <svg className="icon"><use href="#icon-check" /></svg>
                  {wasteSubmitting ? 'Saving...' : 'Log Waste'}
                </button>
              </div>

              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px', marginTop: '4px' }}>
                <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: '0.9rem', color: 'var(--brand-dark)' }}>
                  Logged Today ({wasteLogsToday.length})
                </p>
                {wasteLoading ? (
                  <p className="field-hint" style={{ margin: 0 }}>Loading today&apos;s logs...</p>
                ) : wasteLogsToday.length === 0 ? (
                  <p className="field-hint" style={{ margin: 0 }}>No waste logged today yet.</p>
                ) : (
                  <div style={{ display: 'grid', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                    {wasteLogsToday.map((log) => (
                      <div
                        key={log.waste_id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: '#fcf6ef',
                          fontSize: '0.86rem',
                        }}
                      >
                        <div>
                          <strong>{log.tbl_Inventory?.item_name || `Item #${log.inventory_id}`}</strong>
                          {log.notes ? <span style={{ color: 'var(--muted)' }}> · {log.notes}</span> : null}
                        </div>
                        <span style={{ fontWeight: 700, whiteSpace: 'nowrap', marginLeft: '10px' }}>
                          {formatNum(log.quantity_wasted)} {log.unit || log.tbl_Inventory?.unit || 'pcs'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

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
            <span className="toast-text">{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

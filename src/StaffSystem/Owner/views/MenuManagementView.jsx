'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

const FORM_CATEGORIES = ['Sides', 'Drinks', 'Dessert'];
const INITIAL_FORM = {
  name: '',
  description: '',
  price: '',
  category: '',
};

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function toFormCategory(categoryName) {
  const normalized = String(categoryName || '').trim().toLowerCase();
  if (normalized === 'sides') return 'Sides';
  if (normalized === 'drinks') return 'Drinks';
  if (normalized === 'dessert' || normalized === 'desserts') return 'Dessert';
  return '';
}

function validateMenuForm(form) {
  const errors = {};
  const name = String(form.name || '').trim();
  const description = String(form.description || '').trim();
  const priceStr = String(form.price || '').trim();
  const priceNum = Number(priceStr);

  if (!name) {
    errors.name = 'Item name is required.';
  } else if (name.length > 100) {
    errors.name = 'Item name must be 100 characters or fewer.';
  }

  if (!description) {
    errors.description = 'Description is required.';
  } else if (description.length > 300) {
    errors.description = 'Description must be 300 characters or fewer.';
  }

  if (!priceStr) {
    errors.price = 'Price is required.';
  } else if (!Number.isFinite(priceNum) || priceNum <= 0) {
    errors.price = 'Enter a valid price greater than ₱0.00.';
  }

  if (!FORM_CATEGORIES.includes(form.category)) {
    errors.category = 'Please select a category (Sides, Drinks, or Dessert).';
  }

  return errors;
}

const MAX_IMAGE_WIDTH = 800;
const MAX_IMAGE_HEIGHT = 600;

async function compressMenuImage(file) {
  const mimeType = String(file.type || '').toLowerCase();
  if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
    throw new Error('Please choose a JPEG or PNG image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error('Unable to read the selected image.'));
      imageEl.src = objectUrl;
    });

    const scale = Math.min(
      1,
      MAX_IMAGE_WIDTH / (img.width || MAX_IMAGE_WIDTH),
      MAX_IMAGE_HEIGHT / (img.height || MAX_IMAGE_HEIGHT)
    );
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    // Skip re-encoding if already small and <= 400KB
    if (scale === 1 && file.size <= 400 * 1024) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outputType = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    const quality = outputType === 'image/jpeg' ? 0.82 : undefined;

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, outputType, quality)
    );
    if (!blob) return file;

    const ext = outputType === 'image/png' ? 'png' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'menu-item';
    return new File([blob], `${baseName}.${ext}`, { type: outputType });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function MenuManagementView({ user, isVisible }) {
  const [menuTab, setMenuTab] = useState('menu'); // 'menu' | 'ing'
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [menuError, setMenuError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Add / Edit Menu Item Modal (editingItem === null means Add mode)
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete Confirmation Modal
  const [itemToDelete, setItemToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState(null);

  const authToken = user?.authToken;
  const staffHeaders = useMemo(() => {
    const headers = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    return headers;
  }, [authToken]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchMenuData = useCallback(async () => {
    const res = await fetch('/api/menu', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Failed to load menu items.');
    }
    return data;
  }, []);

  const refreshMenu = useCallback(async () => {
    const data = await fetchMenuData();
    setMenuItems(Array.isArray(data.items) ? data.items : []);
    setCategories(Array.isArray(data.categories) ? data.categories : []);
    setMenuError('');
  }, [fetchMenuData]);

  useEffect(() => {
    if (!isVisible) return;
    let ignore = false;

    async function load() {
      try {
        const data = await fetchMenuData();
        if (!ignore) {
          setMenuItems(Array.isArray(data.items) ? data.items : []);
          setCategories(Array.isArray(data.categories) ? data.categories : []);
          setMenuError('');
        }
      } catch (err) {
        if (!ignore) {
          setMenuError(err.message || 'Unable to load menu items.');
        }
      } finally {
        if (!ignore) {
          setLoadingMenu(false);
        }
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [isVisible, fetchMenuData]);

  useEffect(() => {
    if (!isFormModalOpen && !itemToDelete) return;
    function handleKeyDown(e) {
      if (e.key !== 'Escape') return;
      if (isFormModalOpen && !submitting) {
        setIsFormModalOpen(false);
      } else if (itemToDelete && !deleting) {
        setItemToDelete(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFormModalOpen, submitting, itemToDelete, deleting]);

  const availableCount = useMemo(
    () => menuItems.filter((item) => item.is_available).length,
    [menuItems]
  );
  const unavailableCount = menuItems.length - availableCount;

  const filterCategoryOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c) => c.category_type).filter(Boolean);
    }
    return ['Sides', 'Drinks', 'Desserts'];
  }, [categories]);

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesQuery =
        !q ||
        String(item.item_name || '').toLowerCase().includes(q) ||
        String(item.description || '').toLowerCase().includes(q);

      const matchesCategory =
        categoryFilter === 'all' ||
        String(item.category_name || '').toLowerCase() === categoryFilter.toLowerCase();

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'available' && item.is_available) ||
        (statusFilter === 'unavailable' && !item.is_available);

      return matchesQuery && matchesCategory && matchesStatus;
    });
  }, [menuItems, searchQuery, categoryFilter, statusFilter]);

  function openAddModal() {
    setEditingItem(null);
    setForm(INITIAL_FORM);
    setImageFile(null);
    setImagePreview('');
    setFormErrors({});
    setSubmitError('');
    setIsFormModalOpen(true);
  }

  function openEditModal(item) {
    setEditingItem(item);
    setForm({
      name: item.item_name || '',
      description: item.description || '',
      price: item.price !== undefined && item.price !== null ? String(item.price) : '',
      category: toFormCategory(item.category_name),
    });
    setImageFile(null);
    setImagePreview(item.image || '');
    setFormErrors({});
    setSubmitError('');
    setIsFormModalOpen(true);
  }

  function closeFormModal() {
    if (submitting) return;
    setIsFormModalOpen(false);
    setEditingItem(null);
    setImageFile(null);
    setImagePreview('');
  }

  function openDeleteModal(item) {
    setDeleteError('');
    setItemToDelete(item);
  }

  function closeDeleteModal() {
    if (deleting) return;
    setItemToDelete(null);
    setDeleteError('');
  }

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFormErrors((prev) => ({ ...prev, [field]: '' }));
    setSubmitError('');
  }

  function handlePriceChange(e) {
    let raw = e.target.value.replace(/[^0-9.]/g, '');
    const firstDot = raw.indexOf('.');
    if (firstDot !== -1) {
      const intPart = raw.slice(0, firstDot);
      const decPart = raw.slice(firstDot + 1).replace(/\./g, '').slice(0, 2);
      raw = `${intPart}.${decPart}`;
    }
    updateField('price', raw);
  }

  async function handleImageChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormErrors((prev) => ({ ...prev, image: '' }));
    setSubmitError('');
    setCompressingImage(true);
    try {
      const compressed = await compressMenuImage(file);
      setImageFile(compressed);

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImagePreview(reader.result);
        }
      };
      reader.readAsDataURL(compressed);
    } catch (err) {
      setImageFile(null);
      setFormErrors((prev) => ({
        ...prev,
        image: err.message || 'Please select a valid JPEG or PNG image.',
      }));
    } finally {
      setCompressingImage(false);
    }
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    if (submitting || compressingImage) return;

    const validationErrors = validateMenuForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setFormErrors(validationErrors);
      return;
    }

    const isEditing = Boolean(editingItem);
    const endpoint = isEditing ? `/api/menu/${editingItem.menu_item_id}` : '/api/menu';
    const method = isEditing ? 'PATCH' : 'POST';

    setSubmitting(true);
    setSubmitError('');
    try {
      let fetchOptions;
      if (imageFile) {
        const formData = new FormData();
        formData.append('name', form.name.trim());
        formData.append('description', form.description.trim());
        formData.append('price', String(Number(form.price)));
        formData.append('category', form.category);
        formData.append('image', imageFile);
        fetchOptions = {
          method,
          headers: staffHeaders,
          body: formData,
        };
      } else {
        fetchOptions = {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...staffHeaders,
          },
          body: JSON.stringify({
            name: form.name.trim(),
            description: form.description.trim(),
            price: Number(form.price),
            category: form.category,
          }),
        };
      }

      const res = await fetch(endpoint, fetchOptions);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSubmitError(
          data.message || (isEditing ? 'Failed to update menu item.' : 'Failed to add menu item.')
        );
        return;
      }

      await refreshMenu().catch(() => {
        if (data.item) {
          setMenuItems((prev) =>
            isEditing
              ? prev.map((it) => (it.menu_item_id === data.item.menu_item_id ? data.item : it))
              : [...prev, data.item]
          );
        }
      });

      const savedName = data.item?.item_name || form.name.trim();
      setIsFormModalOpen(false);
      setEditingItem(null);
      setForm(INITIAL_FORM);
      setImageFile(null);
      setImagePreview('');
      showToast(isEditing ? `${savedName} updated.` : `${savedName} added to menu.`);
    } catch {
      setSubmitError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!itemToDelete || deleting) return;

    setDeleting(true);
    setDeleteError('');
    try {
      const res = await fetch(`/api/menu/${itemToDelete.menu_item_id}`, {
        method: 'DELETE',
        headers: staffHeaders,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data.message || 'Failed to delete menu item.');
        return;
      }

      const deletedName = itemToDelete.item_name;
      const deletedId = itemToDelete.menu_item_id;
      await refreshMenu().catch(() => {
        setMenuItems((prev) => prev.filter((it) => it.menu_item_id !== deletedId));
      });

      setItemToDelete(null);
      showToast(`${deletedName} removed from menu.`);
    } catch {
      setDeleteError('Unable to reach server. Please try again.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div id="view-menu" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-utensils" /></svg></span>
        <div><h2>Menu Management</h2><p>Add, change, or remove menu items. Every change needs your confirmation.</p></div>
        <div className="page-head-actions">
          <button
            type="button"
            className="button button--primary"
            id="menu-add-btn"
            hidden={menuTab !== 'menu'}
            onClick={openAddModal}
          >
            <svg className="icon"><use href="#icon-plus" /></svg>
            Add Menu Item
          </button>
          <button type="button" className="button button--primary" id="ing-add-btn" hidden={menuTab !== 'ing'}>
            <svg className="icon"><use href="#icon-plus" /></svg>
            Add New Ingredient
          </button>
        </div>
      </div>

      <div className="segmented segmented--2 segmented--tabs" id="menu-tabs" role="group" aria-label="Menu management sections">
        <button type="button" className={`segmented-btn ${menuTab === 'menu' ? 'is-active' : ''}`} onClick={() => setMenuTab('menu')}>
          <svg className="icon"><use href="#icon-utensils" /></svg>
          Menu Items
        </button>
        <button type="button" className={`segmented-btn ${menuTab === 'ing' ? 'is-active' : ''}`} onClick={() => setMenuTab('ing')}>
          <svg className="icon"><use href="#icon-layers" /></svg>
          Ingredients
        </button>
      </div>

      <div id="menu-pane" hidden={menuTab !== 'menu'}>
        <div className="summary-strip">
          <div className="summary-item">
            <span className="stat-icon"><svg className="icon"><use href="#icon-utensils" /></svg></span>
            <div>
              <p className="stat-label">Total Items</p>
              <p className="stat-number" id="menu-total">{loadingMenu ? '—' : menuItems.length}</p>
            </div>
          </div>
          <div className="summary-item">
            <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-check" /></svg></span>
            <div>
              <p className="stat-label">Available</p>
              <p className="stat-number" id="menu-avail">{loadingMenu ? '—' : availableCount}</p>
            </div>
          </div>
          <div className="summary-item">
            <span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-alert" /></svg></span>
            <div>
              <p className="stat-label">Unavailable</p>
              <p className="stat-number" id="menu-unavail">{loadingMenu ? '—' : unavailableCount}</p>
            </div>
          </div>
        </div>

        {menuError && (
          <div className="field-error field-error--pad" style={{ marginBottom: '12px' }}>
            {menuError}
          </div>
        )}

        <section className="panel panel--flush">
          <div className="toolbar toolbar--menu">
            <div className="field field--search">
              <label htmlFor="menu-search">Search</label>
              <div className="input-wrap">
                <svg className="icon input-icon"><use href="#icon-search" /></svg>
                <input
                  className="input has-icon"
                  type="search"
                  id="menu-search"
                  placeholder="Search menu item"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="menu-category">Category</label>
              <select
                className="select"
                id="menu-category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                {filterCategoryOptions.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="menu-status">Status</label>
              <select
                className="select"
                id="menu-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="available">Available</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table data-table--menu">
              <thead>
                <tr>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th>Unit</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody id="menu-body">
                {loadingMenu ? (
                  <tr className="table-empty">
                    <td colSpan={6}>Loading menu items...</td>
                  </tr>
                ) : filteredMenuItems.length === 0 ? (
                  <tr className="table-empty">
                    <td colSpan={6}>No menu items match the current filters.</td>
                  </tr>
                ) : (
                  filteredMenuItems.map((item) => (
                    <tr key={item.menu_item_id}>
                      <td data-label="Item Name">
                        <span className="cell-name">{item.item_name}</span>
                        {item.description && (
                          <span className="cell-time">{item.description}</span>
                        )}
                      </td>
                      <td data-label="Category">{item.category_name}</td>
                      <td data-label="Unit">{item.unit || '—'}</td>
                      <td data-label="Price">{formatPeso(item.price)}</td>
                      <td data-label="Status">
                        <span className={`chip ${item.is_available ? 'chip--ok' : 'chip--warn'}`}>
                          {item.is_available ? 'Available' : 'Unavailable'}
                        </span>
                      </td>
                      <td data-label="Actions" className="col-actions">
                        <div className="cell-actions">
                          <button
                            type="button"
                            className="button button--primary button--small"
                            title="Edit menu item"
                            aria-label={`Edit ${item.item_name}`}
                            onClick={() => openEditModal(item)}
                          >
                            <svg className="icon"><use href="#icon-edit" /></svg>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="button button--danger button--small"
                            title="Delete menu item"
                            aria-label={`Delete ${item.item_name}`}
                            onClick={() => openDeleteModal(item)}
                          >
                            <svg className="icon"><use href="#icon-trash" /></svg>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span className="pill" id="menu-pill">
              {filteredMenuItems.length} {filteredMenuItems.length === 1 ? 'item' : 'items'}
            </span>
            <span className="table-note">
              <svg className="icon"><use href="#icon-info" /></svg>
              Changes apply to the menu only. Past transactions are not changed.
            </span>
          </div>
        </section>
      </div>

      <div id="ing-pane" hidden={menuTab !== 'ing'}>
        <div className="summary-strip">
          <div className="summary-item">
            <span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span>
            <div><p className="stat-label">Total Ingredients</p><p className="stat-number" id="ing-total">0</p></div>
          </div>
        </div>
        <section className="panel panel--flush">
          <div className="toolbar toolbar--ing">
            <div className="field field--search">
              <label htmlFor="ing-search">Search</label>
              <div className="input-wrap">
                <svg className="icon input-icon"><use href="#icon-search" /></svg>
                <input className="input has-icon" type="search" id="ing-search" placeholder="Search ingredient" autoComplete="off" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="ing-category">Category</label>
              <select className="select" id="ing-category" defaultValue="all">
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
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Ingredient Name</th><th>Category</th><th>Unit of Measurement</th><th className="col-actions">Actions</th></tr></thead>
              <tbody id="ing-body" />
            </table>
          </div>
          <div className="table-foot">
            <span className="pill" id="ing-pill">0 ingredients</span>
            <span className="table-note">
              <svg className="icon"><use href="#icon-info" /></svg>
              The Inventory Staff can only add items that are on the menu or in this ingredient list.
            </span>
          </div>
        </section>
      </div>

      {/* ADD / EDIT MENU ITEM MODAL */}
      {isFormModalOpen && (
        <div
          className="modal-overlay"
          id="modal-overlay-add-menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeFormModal();
          }}
        >
          <section
            className="modal modal--wide"
            id="modal-add-menu"
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-form-modal-title"
          >
            <div className="modal-bar">
              <svg className="icon"><use href={editingItem ? '#icon-edit' : '#icon-utensils'} /></svg>
              <span id="menu-form-modal-title">{editingItem ? 'Edit Menu Item' : 'Add Menu Item'}</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={closeFormModal}
                disabled={submitting}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>

            <form className="modal-body modal-body--form" noValidate onSubmit={handleFormSubmit}>
              <div className={`field field--left ${formErrors.name ? 'field--invalid' : ''}`}>
                <label htmlFor="menu-item-name">Name</label>
                <div className="input-wrap">
                  <svg className="icon input-icon"><use href="#icon-utensils" /></svg>
                  <input
                    id="menu-item-name"
                    type="text"
                    className="input has-icon"
                    placeholder="Enter menu item name"
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    disabled={submitting}
                    autoFocus
                    required
                  />
                </div>
                <p className="field-error">{formErrors.name}</p>
              </div>

              <div className={`field field--left ${formErrors.description ? 'field--invalid' : ''}`}>
                <label htmlFor="menu-item-description">Description</label>
                <textarea
                  id="menu-item-description"
                  className="input"
                  rows={3}
                  style={{ minHeight: '88px', resize: 'vertical' }}
                  placeholder="Enter item description"
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  disabled={submitting}
                  required
                />
                <p className="field-error">{formErrors.description}</p>
              </div>

              <div className="filter-grid">
                <div className={`field field--left ${formErrors.price ? 'field--invalid' : ''}`}>
                  <label htmlFor="menu-item-price">Price (PHP)</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon"><use href="#icon-peso" /></svg>
                    <input
                      id="menu-item-price"
                      type="text"
                      inputMode="decimal"
                      className="input has-icon"
                      placeholder="0.00"
                      value={form.price}
                      onChange={handlePriceChange}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <p className="field-error">{formErrors.price}</p>
                </div>

                <div className={`field field--left ${formErrors.category ? 'field--invalid' : ''}`}>
                  <label htmlFor="menu-item-category">Category</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon"><use href="#icon-tag" /></svg>
                    <select
                      id="menu-item-category"
                      className="select has-icon"
                      value={form.category}
                      onChange={(e) => updateField('category', e.target.value)}
                      disabled={submitting}
                      required
                    >
                      <option value="">Select category</option>
                      {FORM_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <p className="field-error">{formErrors.category}</p>
                </div>
              </div>

              <div className={`field field--left ${formErrors.image ? 'field--invalid' : ''}`}>
                <label htmlFor="menu-item-image">
                  {editingItem ? 'Replace Image (JPEG or PNG)' : 'Image (JPEG or PNG)'}
                </label>
                <input
                  id="menu-item-image"
                  type="file"
                  accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                  className="input"
                  style={{ padding: '10px 14px', minHeight: 'auto' }}
                  onChange={handleImageChange}
                  disabled={submitting || compressingImage}
                />
                {imagePreview && (
                  <div
                    style={{
                      marginTop: '8px',
                      width: '100%',
                      maxWidth: '240px',
                      aspectRatio: '16 / 9',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      border: '1px solid #ebd6c8',
                      backgroundColor: '#fcf6ef',
                    }}
                  >
                    <img
                      src={imagePreview}
                      alt={form.name || 'Menu item preview'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </div>
                )}
                <p className="field-error">{formErrors.image}</p>
              </div>

              {submitError && (
                <p className="field-error" role="alert">{submitError}</p>
              )}

              <div className="modal-buttons" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="button button--outline"
                  style={{ flex: '0 0 auto' }}
                  onClick={closeFormModal}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  id="menu-item-submit"
                  style={{ flex: '0 0 auto' }}
                  disabled={submitting}
                >
                  {editingItem
                    ? (submitting ? 'Saving...' : 'Save Changes')
                    : (submitting ? 'Adding...' : 'Add Item')}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* DELETE MENU ITEM CONFIRMATION MODAL */}
      {itemToDelete && (
        <div
          className="modal-overlay"
          id="modal-overlay-delete-menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDeleteModal();
          }}
        >
          <section
            className="modal"
            id="modal-delete-menu"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-menu-modal-title"
          >
            <div className="modal-bar modal-bar--danger">
              <svg className="icon"><use href="#icon-alert" /></svg>
              <span>Delete Menu Item</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={closeDeleteModal}
                disabled={deleting}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>
            <div className="modal-body">
              <div className="modal-badge modal-badge--danger">
                <svg className="icon"><use href="#icon-trash" /></svg>
              </div>
              <h2 className="modal-title" id="delete-menu-modal-title">
                Delete {itemToDelete.item_name}?
              </h2>
              <p className="modal-text">
                This item will be removed from the menu list, while past sales and transaction records remain preserved.
              </p>

              {deleteError && (
                <p className="field-error" role="alert">{deleteError}</p>
              )}

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--outline"
                  onClick={closeDeleteModal}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button button--danger"
                  id="menu-delete-confirm"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {toast && (
        <div className="toast-stack" aria-live="polite">
          <div className={`toast toast--${toast.type}`}>
            <span className="toast-icon">
              <svg className="icon"><use href="#icon-check" /></svg>
            </span>
            <span className="toast-text">{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
            >
              <svg className="icon"><use href="#icon-close" /></svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

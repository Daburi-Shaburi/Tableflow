'use client';

import { useEffect, useState, useCallback } from 'react';

export default function TableConfigView({ isVisible }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCapacity, setNewCapacity] = useState('4');
  const [tableToDelete, setTableToDelete] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch all tables from the Supabase backend
  const fetchTables = useCallback(async () => {
    try {
      const res = await fetch('/api/tables');
      if (!res.ok) {
        throw new Error(`Failed to load tables (Status: ${res.status})`);
      }
      const data = await res.json();
      setTables(data.tables || []);
    } catch (err) {
      console.error('Error fetching tables:', err);
      setError(err.message || 'Failed to load tables.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isVisible) return;

    let ignore = false;
    async function load() {
      try {
        const res = await fetch('/api/tables');
        if (!res.ok) {
          throw new Error(`Failed to load tables (Status: ${res.status})`);
        }
        const data = await res.json();
        if (!ignore) {
          setTables(data.tables || []);
          setError(null);
        }
      } catch (err) {
        if (!ignore) {
          console.error('Error fetching tables:', err);
          setError(err.message || 'Failed to load tables.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [isVisible]);

  // Handle adding a table
  const handleAddTable = async (e) => {
    e?.preventDefault();
    const capacityNum = parseInt(newCapacity, 10);
    if (!capacityNum || capacityNum < 1) {
      alert('Please enter a valid seating capacity (at least 1 seat).');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ capacity: capacityNum }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Failed to add table.');
      }

      setIsAddModalOpen(false);
      setNewCapacity('4');
      await fetchTables();
    } catch (err) {
      console.error('Error adding table:', err);
      alert(err.message || 'Failed to add table.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle deleting a table
  const handleDeleteTable = async () => {
    if (!tableToDelete) return;

    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/tables/${tableToDelete.table_id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Failed to delete table.');
      }

      setTableToDelete(null);
      await fetchTables();
    } catch (err) {
      console.error('Error deleting table:', err);
      alert(err.message || 'Failed to delete table.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Calculations
  const totalTables = tables.length;
  const totalSeats = tables.reduce((acc, t) => acc + (Number(t.capacity) || 0), 0);

  return (
    <div id="view-tables" hidden={!isVisible}>
      {/* Page Header */}
      <div className="page-head">
        <span className="page-icon">
          <svg className="icon"><use href="#icon-table" /></svg>
        </span>
        <div>
          <h2>Table Configuration</h2>
          <p>Manage restaurant tables and seating capacity.</p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="button button--primary"
            id="go-add-table"
            onClick={() => {
              setNewCapacity('4');
              setIsAddModalOpen(true);
            }}
          >
            <svg className="icon"><use href="#icon-plus" /></svg>
            Add Table
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="summary-strip">
        <div className="summary-item">
          <span className="stat-icon">
            <svg className="icon"><use href="#icon-table" /></svg>
          </span>
          <div>
            <p className="stat-label">Total Tables</p>
            <p className="stat-number" id="tbl-total">
              {loading && tables.length === 0 ? '—' : totalTables}
            </p>
          </div>
        </div>
        <div className="summary-item">
          <span className="stat-icon stat-icon--occupied">
            <svg className="icon"><use href="#icon-users" /></svg>
          </span>
          <div>
            <p className="stat-label">Seating Capacity</p>
            <p className="stat-number" id="tbl-seats-total">
              {loading && tables.length === 0 ? '—' : totalSeats}
            </p>
          </div>
        </div>
      </div>

      {/* Error notification */}
      {error && (
        <div className="field-error field-error--pad" style={{ marginBottom: '16px' }}>
          {error}
        </div>
      )}

      {/* Loading state indicator */}
      {loading && tables.length === 0 && (
        <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)' }}>
          Loading table configuration...
        </div>
      )}

      {/* Grid of Tables */}
      <div className="table-cards" id="table-grid">
        {tables.map((table) => (
          <div key={table.table_id || table.table_number} className="table-card">
            <div className="table-card-icon">
              <svg className="icon"><use href="#icon-table" /></svg>
            </div>
            <div className="table-card-info">
              <span className="table-card-name">Table {table.table_number}</span>
              <span className="table-card-seats">
                <svg className="icon"><use href="#icon-user" /></svg>
                {table.capacity} Seats
              </span>
            </div>
            <button
              type="button"
              className="table-card-delete"
              title={`Delete Table ${table.table_number}`}
              aria-label={`Delete Table ${table.table_number}`}
              onClick={() => setTableToDelete(table)}
            >
              <svg className="icon"><use href="#icon-trash" /></svg>
            </button>
          </div>
        ))}
      </div>

      {/* ADD TABLE MODAL */}
      {isAddModalOpen && (
        <div className="modal-overlay" id="modal-overlay-add">
          <section className="modal" id="modal-add-table" style={{ maxWidth: '420px' }}>
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-table" /></svg>
              <span>Table Management</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => !isSubmitting && setIsAddModalOpen(false)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>
            <form onSubmit={handleAddTable} className="modal-body" style={{ padding: '30px 24px 24px' }}>
              <div
                className="modal-badge"
                style={{
                  width: '56px',
                  height: '56px',
                  margin: '0 auto 8px',
                  background: 'var(--brand-soft)',
                  color: 'var(--brand)',
                  borderRadius: '16px',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <svg className="icon" style={{ width: '32px', height: '32px' }}>
                  <use href="#icon-table" />
                </svg>
              </div>

              <h2 className="modal-title" style={{ fontSize: '1.25rem', letterSpacing: '0.04em' }}>
                ADD NEW TABLE
              </h2>

              <div className="field" style={{ width: '100%', marginTop: '6px' }}>
                <input
                  type="number"
                  min="1"
                  max="30"
                  className="input"
                  style={{ textAlign: 'center', fontSize: '1rem', height: '46px' }}
                  placeholder="Enter seating capacity"
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(e.target.value)}
                  disabled={isSubmitting}
                  autoFocus
                  required
                />
              </div>

              <div className="modal-buttons" style={{ marginTop: '14px' }}>
                <button
                  type="button"
                  className="button button--outline"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Adding...' : 'Add Table'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* DELETE TABLE CONFIRMATION MODAL */}
      {tableToDelete && (
        <div className="modal-overlay" id="modal-overlay-delete">
          <section className="modal" id="modal-delete-table" style={{ maxWidth: '420px' }}>
            <div className="modal-bar modal-bar--danger">
              <svg className="icon"><use href="#icon-alert" /></svg>
              <span>Delete Table Confirmation</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => !isSubmitting && setTableToDelete(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>
            <div className="modal-body" style={{ padding: '30px 24px 24px' }}>
              <div
                className="modal-badge modal-badge--danger"
                style={{
                  width: '56px',
                  height: '56px',
                  margin: '0 auto 8px',
                  borderRadius: '16px',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <svg className="icon" style={{ width: '32px', height: '32px' }}>
                  <use href="#icon-table" />
                </svg>
              </div>

              <h2 className="modal-title" style={{ fontSize: '1.25rem', letterSpacing: '0.04em' }}>
                DELETE TABLE {tableToDelete.table_number}?
              </h2>

              <div
                style={{
                  background: '#fcf6ef',
                  border: '1px solid #ebd6c8',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  fontSize: '0.88rem',
                  color: 'var(--muted)',
                  marginTop: '6px',
                }}
              >
                Are you sure you want to delete Table {tableToDelete.table_number}? This action cannot be undone.
              </div>

              <div className="modal-buttons" style={{ marginTop: '14px' }}>
                <button
                  type="button"
                  className="button button--outline"
                  onClick={() => setTableToDelete(null)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button button--danger"
                  onClick={handleDeleteTable}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

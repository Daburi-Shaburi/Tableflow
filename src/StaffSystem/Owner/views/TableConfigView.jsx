'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { supabase } from '../../../lib/supabase/client';
import { TABLE_STATUS } from '../../../lib/tableside/models/Table';
import { downloadTableQrPng, printTableQrCards } from '../../Shared/tableQrActions';

export default function TableConfigView({ user, isVisible }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Add / Edit Seats / Soft-Delete Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCapacity, setNewCapacity] = useState('4');
  const [tableToEdit, setTableToEdit] = useState(null);
  const [editCapacity, setEditCapacity] = useState('4');
  const [tableToDelete, setTableToDelete] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Table Link & QR Modal States
  const [linkModalTable, setLinkModalTable] = useState(null);
  const [linkData, setLinkData] = useState(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [regeneratingQr, setRegeneratingQr] = useState(false);
  const [qrNotice, setQrNotice] = useState('');
  const [copied, setCopied] = useState(false);

  const authToken = user?.authToken;
  const staffHeaders = useMemo(() => {
    const headers = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    return headers;
  }, [authToken]);

  // Fetch all tables via backend controller
  const fetchTables = useCallback(async () => {
    try {
      const res = await fetch('/api/tables', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Failed to load tables (Status: ${res.status})`);
      }
      const data = await res.json();
      setTables(data.tables || []);
      setError(null);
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
        const res = await fetch('/api/tables', { cache: 'no-store' });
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

    // Real-time updates whenever Front Desk opens, closes, or updates a table
    const channel = supabase
      .channel('owner-tbl-table-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_Table' }, () => {
        if (!ignore) load();
      })
      .subscribe();

    // Safety-net polling every 5 seconds in case realtime reconnects
    const poll = setInterval(() => {
      if (!ignore) load();
    }, 5000);

    return () => {
      ignore = true;
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [isVisible]);

  // Owner action: Add a new AVAILABLE table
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
        headers: {
          'Content-Type': 'application/json',
          ...staffHeaders,
        },
        body: JSON.stringify({ capacity: capacityNum }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to add table.');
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

  // Owner action: Edit seating capacity of an AVAILABLE table (cannot edit OCCUPIED tables)
  const handleEditCapacity = async (e) => {
    e?.preventDefault();
    if (!tableToEdit) return;

    const capacityNum = parseInt(editCapacity, 10);
    if (!capacityNum || capacityNum < 1 || capacityNum > 30) {
      alert('Please enter a valid seating capacity between 1 and 30.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/tables/${tableToEdit.table_id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...staffHeaders,
        },
        body: JSON.stringify({ capacity: capacityNum }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to update table seating capacity.');
      }

      setTableToEdit(null);
      await fetchTables();
    } catch (err) {
      console.error('Error updating table seats:', err);
      alert(err.message || 'Failed to update table seating capacity.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Owner action: Soft-delete an AVAILABLE table (preserves past sales & order history)
  const handleSoftDeleteTable = async () => {
    if (!tableToDelete) return;

    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/tables/${tableToDelete.table_id}`, {
        method: 'DELETE',
        headers: staffHeaders,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to remove table.');
      }

      setTableToDelete(null);
      await fetchTables();
    } catch (err) {
      console.error('Error removing table:', err);
      alert(err.message || 'Failed to remove table.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Table Link & QR modal
  const handleOpenLinkModal = async (table) => {
    setLinkModalTable(table);
    setLinkLoading(true);
    setLinkData(null);
    setQrNotice('');
    setCopied(false);

    try {
      const res = await fetch(`/api/tables/${table.table_id}/link`, {
        headers: staffHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to load table link.');
      }
      setLinkData(data);
    } catch (err) {
      console.error('Error loading table link:', err);
      alert(err.message || 'Unable to load link for this table.');
    } finally {
      setLinkLoading(false);
    }
  };

  // Generate a brand-new unique QR token for an AVAILABLE table (disabled while OCCUPIED)
  const handleRegenerateQr = async () => {
    if (!linkModalTable || regeneratingQr || linkData?.is_occupied) return;
    setRegeneratingQr(true);
    setQrNotice('');
    setCopied(false);

    try {
      const res = await fetch(`/api/tables/${linkModalTable.table_id}/link`, {
        method: 'POST',
        headers: staffHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to generate new QR code.');
      }
      setLinkData(data);
      setQrNotice('New unique QR generated — previous link is now disabled.');
      await fetchTables();
    } catch (err) {
      console.error('Error regenerating table QR:', err);
      alert(err.message || 'Unable to generate a new QR code.');
    } finally {
      setRegeneratingQr(false);
    }
  };

  const handleCopyLink = () => {
    if (!linkData?.url) return;
    navigator.clipboard.writeText(linkData.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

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
          <p>Add restaurant tables, edit seating capacity, and copy each table&apos;s ordering link.</p>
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
        {tables.map((table) => {
          const isOccupied =
            Boolean(table.is_occupied) ||
            String(table.table_status || '').toUpperCase() ===
              TABLE_STATUS.OCCUPIED.toUpperCase();

          return (
            <div key={table.table_id || table.table_number} className="table-card">
              <div className="table-card-top">
                <div className="table-card-icon">
                  <svg className="icon"><use href="#icon-table" /></svg>
                </div>
                <div className="table-card-info">
                  <div className="table-card-head">
                    <span className="table-card-name">Table {table.table_number}</span>
                    <span
                      className={`table-status-pill ${
                        isOccupied ? 'table-status-pill--occupied' : 'table-status-pill--available'
                      }`}
                    >
                      {isOccupied ? TABLE_STATUS.OCCUPIED : TABLE_STATUS.AVAILABLE}
                    </span>
                  </div>
                  <span className="table-card-seats">
                    <svg className="icon"><use href="#icon-user" /></svg>
                    {isOccupied && table.customer_name
                      ? `${table.customer_name} · ${table.capacity} ${Number(table.capacity) === 1 ? 'Seat' : 'Seats'}`
                      : `${table.capacity} ${Number(table.capacity) === 1 ? 'Seat' : 'Seats'}`}
                  </span>
                </div>
              </div>

              {/* Action buttons: Table Link, Edit Seats & Remove (disabled when OCCUPIED) */}
              <div className="table-card-actions">
                <button
                  type="button"
                  className="table-card-btn"
                  title={`Link for Table ${table.table_number}`}
                  aria-label={`Link for Table ${table.table_number}`}
                  onClick={() => handleOpenLinkModal(table)}
                >
                  <svg className="icon"><use href="#icon-link" /></svg>
                  <span>QR Link</span>
                </button>

                <button
                  type="button"
                  className="table-card-btn"
                  disabled={isOccupied}
                  title={
                    isOccupied
                      ? `Cannot edit Table ${table.table_number} seats while OCCUPIED`
                      : `Edit seats for Table ${table.table_number}`
                  }
                  aria-label={`Edit seats for Table ${table.table_number}`}
                  onClick={() => {
                    if (!isOccupied) {
                      setEditCapacity(String(table.capacity || 4));
                      setTableToEdit(table);
                    }
                  }}
                >
                  <svg className="icon"><use href="#icon-edit" /></svg>
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  className="table-card-delete"
                  disabled={isOccupied}
                  title={
                    isOccupied
                      ? `Cannot remove Table ${table.table_number} while OCCUPIED`
                      : `Remove Table ${table.table_number}`
                  }
                  aria-label={`Remove Table ${table.table_number}`}
                  onClick={() => {
                    if (!isOccupied) {
                      setTableToDelete(table);
                    }
                  }}
                >
                  <svg className="icon"><use href="#icon-trash" /></svg>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* TABLE LINK & QR MODAL */}
      {linkModalTable && (
        <div
          className="modal-overlay"
          id="modal-overlay-link"
          onClick={(e) => {
            if (e.target === e.currentTarget && !regeneratingQr) {
              setLinkModalTable(null);
            }
          }}
        >
          <section className="modal" id="modal-table-link" style={{ maxWidth: '460px' }}>
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-link" /></svg>
              <span>Table {linkModalTable.table_number} Link &amp; QR</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => !regeneratingQr && setLinkModalTable(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>

            <div className="modal-body" style={{ padding: '22px 20px', textAlign: 'center' }}>
              {linkLoading ? (
                <div style={{ padding: '32px', color: 'var(--muted)' }}>
                  Generating table QR code...
                </div>
              ) : linkData ? (
                <>
                  <div style={{ marginBottom: '12px' }}>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--brand-dark)', margin: 0 }}>
                      Table {linkData.table_number}
                      {linkData.is_occupied && linkData.customer_name
                        ? ` · ${linkData.customer_name}`
                        : ''}
                    </h3>
                    <p style={{ fontSize: '0.86rem', color: 'var(--muted)', margin: '4px 0 0' }}>
                      Seating Capacity: {linkData.capacity} Guests
                    </p>
                  </div>

                  {/* Read-Only Status Indicator */}
                  <div
                    style={{
                      padding: '10px 14px',
                      background: linkData.is_occupied ? '#fff5f5' : '#f0fdf4',
                      border: `1px solid ${linkData.is_occupied ? '#fecaca' : '#bbf7d0'}`,
                      borderRadius: '10px',
                      textAlign: 'left',
                    }}
                  >
                    <p
                      style={{
                        margin: 0,
                        fontWeight: 700,
                        fontSize: '0.9rem',
                        color: linkData.is_occupied ? '#991b1b' : '#166534',
                      }}
                    >
                      Status: {linkData.is_occupied ? TABLE_STATUS.OCCUPIED : TABLE_STATUS.AVAILABLE}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--muted)' }}>
                      {linkData.is_occupied
                        ? 'Active dining session — unique QR code enabled for current guests.'
                        : 'Standby — a fresh unique QR code is automatically generated when Front Desk seats a party.'}
                    </p>
                  </div>

                  {/* Scannable Session QR Code */}
                  {linkData.qr_data_url && (
                    <div
                      style={{
                        marginTop: '14px',
                        padding: '14px',
                        background: '#ffffff',
                        border: '1.5px solid #e8d5c4',
                        borderRadius: '14px',
                        display: 'inline-flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <img
                        src={linkData.qr_data_url}
                        alt={`Table ${linkData.table_number} Session QR Code`}
                        style={{
                          width: '196px',
                          height: '196px',
                          display: 'block',
                          borderRadius: '6px',
                        }}
                      />
                      <span style={{ fontSize: '0.76rem', color: 'var(--muted)', fontWeight: 600 }}>
                        {linkData.is_occupied ? 'Active Session QR Code' : 'Current Standby QR Code'}
                      </span>
                    </div>
                  )}

                  {qrNotice && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '8px 12px',
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                        borderRadius: '8px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: '#065f46',
                      }}
                    >
                      {qrNotice}
                    </div>
                  )}

                  {/* QR Generation & Export Actions */}
                  <div
                    style={{
                      marginTop: '12px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'center',
                      gap: '8px',
                    }}
                  >
                    <button
                      type="button"
                      className="button button--primary"
                      style={{ padding: '8px 14px', fontSize: '0.82rem', minHeight: '38px' }}
                      onClick={handleRegenerateQr}
                      disabled={regeneratingQr || Boolean(linkData.is_occupied)}
                      title={
                        linkData.is_occupied
                          ? `Cannot generate a new QR while Table ${linkData.table_number} is OCCUPIED`
                          : `Generate a new unique QR for Table ${linkData.table_number}`
                      }
                    >
                      <svg className="icon"><use href="#icon-restore" /></svg>
                      {regeneratingQr ? 'Generating...' : 'Generate New QR'}
                    </button>
                    <button
                      type="button"
                      className="button button--outline"
                      style={{ padding: '8px 12px', fontSize: '0.82rem', minHeight: '38px' }}
                      disabled={!linkData.qr_data_url || regeneratingQr}
                      onClick={() =>
                        downloadTableQrPng({
                          qrDataUrl: linkData.qr_data_url,
                          tableNumber: linkData.table_number,
                        })
                      }
                    >
                      <svg className="icon"><use href="#icon-download" /></svg>
                      Download
                    </button>
                    <button
                      type="button"
                      className="button button--outline"
                      style={{ padding: '8px 12px', fontSize: '0.82rem', minHeight: '38px' }}
                      disabled={!linkData.qr_data_url || regeneratingQr}
                      onClick={() => printTableQrCards([linkData])}
                    >
                      <svg className="icon"><use href="#icon-print" /></svg>
                      Print
                    </button>
                  </div>

                  {/* Public Customer URL */}
                  <div
                    style={{
                      marginTop: '12px',
                      padding: '10px 12px',
                      background: '#fcf8f3',
                      border: '1px dashed #dec2a8',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <input
                      type="text"
                      readOnly
                      value={linkData.url}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        background: 'transparent',
                        border: 'none',
                        fontSize: '0.82rem',
                        color: 'var(--brand-dark)',
                        fontFamily: 'monospace',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="button"
                      className="button button--outline"
                      style={{ padding: '4px 10px', fontSize: '0.78rem', minHeight: '32px' }}
                      onClick={handleCopyLink}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={linkData.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="button button--primary"
                      style={{ padding: '4px 12px', fontSize: '0.78rem', minHeight: '32px', textDecoration: 'none' }}
                      title="Open table customer page in new tab"
                    >
                      Open
                    </a>
                  </div>

                  <div className="modal-buttons" style={{ marginTop: '16px' }}>
                    <button
                      type="button"
                      className="button button--outline"
                      disabled={regeneratingQr}
                      onClick={() => setLinkModalTable(null)}
                    >
                      Close
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ color: 'var(--brand)' }}>
                  Failed to load table link.
                </div>
              )}
            </div>
          </section>
        </div>
      )}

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

      {/* EDIT TABLE SEATS MODAL */}
      {tableToEdit && (
        <div
          className="modal-overlay"
          id="modal-overlay-edit-table"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) {
              setTableToEdit(null);
            }
          }}
        >
          <section className="modal" id="modal-edit-table" style={{ maxWidth: '420px' }}>
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-edit" /></svg>
              <span>Edit Table {tableToEdit.table_number} Seats</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => !isSubmitting && setTableToEdit(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>
            <form onSubmit={handleEditCapacity} className="modal-body" style={{ padding: '30px 24px 24px' }}>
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
                EDIT TABLE {tableToEdit.table_number} SEATS
              </h2>

              <p className="modal-text" style={{ margin: '0 0 8px' }}>
                Update how many guests Table {tableToEdit.table_number} can occupy.
              </p>

              <div className="field" style={{ width: '100%', marginTop: '6px' }}>
                <input
                  type="number"
                  min="1"
                  max="30"
                  className="input"
                  style={{ textAlign: 'center', fontSize: '1rem', height: '46px' }}
                  placeholder="Enter seating capacity"
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(e.target.value)}
                  disabled={isSubmitting}
                  autoFocus
                  required
                />
              </div>

              <div className="modal-buttons" style={{ marginTop: '14px' }}>
                <button
                  type="button"
                  className="button button--outline"
                  onClick={() => setTableToEdit(null)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Saving...' : 'Save Seats'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* SOFT-DELETE TABLE CONFIRMATION MODAL */}
      {tableToDelete && (
        <div
          className="modal-overlay"
          id="modal-overlay-delete"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) {
              setTableToDelete(null);
            }
          }}
        >
          <section className="modal" id="modal-delete-table" style={{ maxWidth: '420px' }}>
            <div className="modal-bar modal-bar--danger">
              <svg className="icon"><use href="#icon-alert" /></svg>
              <span>Remove Table Confirmation</span>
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
                REMOVE TABLE {tableToDelete.table_number}?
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
                Table {tableToDelete.table_number} will be hidden from active service while preserving all past sales, orders, and queue history.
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
                  onClick={handleSoftDeleteTable}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Removing...' : 'Remove Table'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

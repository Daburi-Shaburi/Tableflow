'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { TABLE_STATUS } from '../../../lib/tableside/models/Table';

export default function TableConfigView({ user, isVisible }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Add / Delete Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCapacity, setNewCapacity] = useState('4');
  const [tableToDelete, setTableToDelete] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // QR Modal States (read-only status + printable standee)
  const [qrModalTable, setQrModalTable] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const userId = user?.id;
  const authToken = user?.authToken;
  const staffHeaders = useMemo(() => {
    const headers = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    if (userId) {
      headers['x-staff-user-id'] = String(userId);
    }
    return headers;
  }, [userId, authToken]);

  // Fetch all tables via backend controller
  const fetchTables = useCallback(async () => {
    try {
      const res = await fetch('/api/tables');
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

  // Owner action: Delete an AVAILABLE table (cannot delete OCCUPIED tables)
  const handleDeleteTable = async () => {
    if (!tableToDelete) return;

    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/tables/${tableToDelete.table_id}`, {
        method: 'DELETE',
        headers: staffHeaders,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to delete table.');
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

  // Staff QR standee modal (does NOT mutate table status)
  const handleOpenQrModal = async (table) => {
    setQrModalTable(table);
    setQrLoading(true);
    setQrData(null);
    setCopied(false);

    try {
      const res = await fetch(`/api/tables/${table.table_id}/qr`, {
        headers: staffHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to load QR code.');
      }
      setQrData(data);
    } catch (err) {
      console.error('Error loading QR code:', err);
      alert(err.message || 'Unable to load QR code for this table.');
    } finally {
      setQrLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!qrData?.url) return;
    navigator.clipboard.writeText(qrData.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrintQr = () => {
    if (!qrData) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to print the table QR code.');
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Table ${qrData.table_number} QR Code - UNLTD 199</title>
          <style>
            @page { size: auto; margin: 20mm; }
            body {
              font-family: 'Segoe UI', Arial, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              min-height: 80vh;
              text-align: center;
              color: #2b1712;
            }
            .card {
              border: 3px solid #6b2116;
              border-radius: 16px;
              padding: 32px 40px;
              width: 340px;
              box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            }
            .brand {
              font-size: 1.1rem;
              font-weight: 700;
              color: #8f3424;
              text-transform: uppercase;
              letter-spacing: 1px;
            }
            .title {
              font-size: 2rem;
              font-weight: 800;
              margin: 10px 0 4px;
              color: #431407;
            }
            .subtitle {
              font-size: 0.95rem;
              color: #78350f;
              margin-bottom: 20px;
            }
            img {
              width: 240px;
              height: 240px;
              border-radius: 8px;
            }
            .instruction {
              margin-top: 18px;
              font-size: 1rem;
              font-weight: 600;
              color: #1e293b;
            }
            .url {
              margin-top: 6px;
              font-size: 0.8rem;
              color: #64748b;
              word-break: break-all;
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="brand">UNLTD 199 Korean Grill House</div>
            <div class="title">TABLE ${qrData.table_number}</div>
            <div class="subtitle">Capacity: ${qrData.capacity} Seats</div>
            <img src="${qrData.qr_data_url}" alt="Table ${qrData.table_number} QR Code" />
            <div class="instruction">Scan with phone camera to order</div>
            <div class="url">${qrData.url}</div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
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
          <p>Add or remove restaurant tables and print table QR codes. Front Desk manages table status.</p>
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
              <div className="table-card-icon">
                <svg className="icon"><use href="#icon-table" /></svg>
              </div>
              <div className="table-card-info" style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="table-card-name">Table {table.table_number}</span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: isOccupied ? '#fee2e2' : '#dcfce7',
                      color: isOccupied ? '#b91c1c' : '#15803d',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {isOccupied ? TABLE_STATUS.OCCUPIED : TABLE_STATUS.AVAILABLE}
                  </span>
                </div>
                <span className="table-card-seats">
                  <svg className="icon"><use href="#icon-user" /></svg>
                  {table.capacity} Seats
                </span>
              </div>

              {/* Action buttons: QR code & Delete (disabled when OCCUPIED) */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  right: '12px',
                  display: 'flex',
                  gap: '6px',
                }}
              >
                <button
                  type="button"
                  title={`QR Code for Table ${table.table_number}`}
                  aria-label={`QR Code for Table ${table.table_number}`}
                  onClick={() => handleOpenQrModal(table)}
                  style={{
                    width: '30px',
                    height: '30px',
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '6px',
                    border: '1px solid #ebd9c3',
                    background: '#fff9f2',
                    color: 'var(--brand)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    padding: 0,
                  }}
                >
                  <svg className="icon" style={{ width: '16px', height: '16px' }}>
                    <use href="#icon-qrcode" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="table-card-delete"
                  disabled={isOccupied}
                  title={
                    isOccupied
                      ? `Cannot delete Table ${table.table_number} while OCCUPIED`
                      : `Delete Table ${table.table_number}`
                  }
                  aria-label={`Delete Table ${table.table_number}`}
                  onClick={() => {
                    if (!isOccupied) {
                      setTableToDelete(table);
                    }
                  }}
                  style={{
                    position: 'static',
                    opacity: isOccupied ? 0.4 : 1,
                    cursor: isOccupied ? 'not-allowed' : 'pointer',
                  }}
                >
                  <svg className="icon"><use href="#icon-trash" /></svg>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* QR CODE MODAL (Read-only status — Owner cannot change table status) */}
      {qrModalTable && (
        <div className="modal-overlay" id="modal-overlay-qr">
          <section className="modal" id="modal-qr" style={{ maxWidth: '440px' }}>
            <div className="modal-bar">
              <svg className="icon"><use href="#icon-qrcode" /></svg>
              <span>Table {qrModalTable.table_number} QR Code</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close"
                onClick={() => setQrModalTable(null)}
              >
                <svg className="icon"><use href="#icon-close" /></svg>
              </button>
            </div>

            <div className="modal-body" style={{ padding: '24px 20px', textAlign: 'center' }}>
              {qrLoading ? (
                <div style={{ padding: '40px', color: 'var(--muted)' }}>
                  Generating QR code...
                </div>
              ) : qrData ? (
                <>
                  <div style={{ marginBottom: '14px' }}>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--brand-dark)', margin: 0 }}>
                      Table {qrData.table_number}
                    </h3>
                    <p style={{ fontSize: '0.88rem', color: 'var(--muted)', margin: '4px 0 0' }}>
                      Seating Capacity: {qrData.capacity} Guests
                    </p>
                  </div>

                  {/* QR Image Box */}
                  <div
                    style={{
                      background: '#ffffff',
                      border: '2px solid #ebd9c3',
                      borderRadius: '12px',
                      padding: '16px',
                      display: 'inline-block',
                      boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                    }}
                  >
                    <img
                      src={qrData.qr_data_url}
                      alt={`QR Code for Table ${qrData.table_number}`}
                      style={{
                        width: '210px',
                        height: '210px',
                        display: 'block',
                        borderRadius: '6px',
                      }}
                    />
                  </div>

                  {/* Read-Only Status Indicator */}
                  <div
                    style={{
                      marginTop: '18px',
                      padding: '12px 16px',
                      background: qrData.is_occupied ? '#fff5f5' : '#f0fdf4',
                      border: `1px solid ${qrData.is_occupied ? '#fecaca' : '#bbf7d0'}`,
                      borderRadius: '10px',
                      textAlign: 'left',
                    }}
                  >
                    <p
                      style={{
                        margin: 0,
                        fontWeight: 700,
                        fontSize: '0.92rem',
                        color: qrData.is_occupied ? '#991b1b' : '#166534',
                      }}
                    >
                      Status: {qrData.is_occupied ? TABLE_STATUS.OCCUPIED : TABLE_STATUS.AVAILABLE}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--muted)' }}>
                      {qrData.is_occupied
                        ? 'Assigned to customers by Front Desk (ordering enabled).'
                        : 'Standby — Front Desk opens and closes tables for customers.'}
                    </p>
                  </div>

                  {/* Public Customer URL */}
                  <div
                    style={{
                      marginTop: '14px',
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
                      value={qrData.url}
                      style={{
                        flex: 1,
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
                      style={{ padding: '4px 10px', fontSize: '0.78rem', height: 'auto' }}
                      onClick={handleCopyLink}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={qrData.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="button button--outline"
                      style={{ padding: '4px 10px', fontSize: '0.78rem', height: 'auto', textDecoration: 'none' }}
                      title="Open table customer page in new tab"
                    >
                      Open
                    </a>
                  </div>

                  <div className="modal-buttons" style={{ marginTop: '20px' }}>
                    <button
                      type="button"
                      className="button button--outline"
                      onClick={() => setQrModalTable(null)}
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      className="button button--primary"
                      onClick={handlePrintQr}
                    >
                      <svg className="icon"><use href="#icon-print" /></svg>
                      Print Standee
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ color: 'var(--brand)' }}>
                  Failed to load QR code data.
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

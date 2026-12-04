import { useEffect, useMemo, useState } from 'react';
import PageHead from '../components/PageHead';
import Icon from '../components/Icon';
import ModalShell from '../components/ModalShell';
import { downloadTableQrPng, printTableQrCards } from '../../Shared/tableQrActions';

function getStatusBadge(table) {
  switch (table.state) {
    case 'billing':
      return { label: 'Billing out', className: 'status-badge status-badge--billing' };
    case 'expired':
      return { label: 'Time is up', className: 'status-badge status-badge--expired' };
    case 'warning':
      return { label: 'Almost out of time', className: 'status-badge status-badge--warning' };
    case 'occupied':
      return { label: 'Occupied', className: 'status-badge status-badge--ok' };
    default:
      return { label: 'Available', className: 'status-badge status-badge--available' };
  }
}

export default function TableLinksView({ hidden, user, tables = [], onTablesChanged }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'occupied' | 'available'
  const [activeTable, setActiveTable] = useState(null);
  const [linkData, setLinkData] = useState(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [notice, setNotice] = useState('');
  const [copiedModal, setCopiedModal] = useState(false);
  const [copiedTableId, setCopiedTableId] = useState(null);

  const authToken = user?.authToken;
  const staffHeaders = useMemo(() => {
    const headers = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    return headers;
  }, [authToken]);

  const occupiedCount = tables.filter((t) => t.state !== 'available').length;
  const availableCount = tables.length - occupiedCount;

  const filteredTables = useMemo(() => {
    if (filter === 'occupied') return tables.filter((t) => t.state !== 'available');
    if (filter === 'available') return tables.filter((t) => t.state === 'available');
    return tables;
  }, [tables, filter]);

  useEffect(() => {
    if (!activeTable) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !regenerating) {
        setActiveTable(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTable, regenerating]);

  const handleOpenQrModal = async (table) => {
    setActiveTable(table);
    setLinkLoading(true);
    setLinkData(null);
    setNotice('');
    setCopiedModal(false);

    try {
      const res = await fetch(`/api/tables/${table.table_id}/link`, {
        headers: staffHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to load table QR link.');
      }
      setLinkData(data);
    } catch (err) {
      console.error('Error loading table QR:', err);
      alert(err.message || 'Unable to load QR link for this table.');
      setActiveTable(null);
    } finally {
      setLinkLoading(false);
    }
  };

  const handleRegenerateQr = async () => {
    if (!activeTable || regenerating || linkData?.is_occupied) return;
    setRegenerating(true);
    setNotice('');
    setCopiedModal(false);

    try {
      const res = await fetch(`/api/tables/${activeTable.table_id}/link`, {
        method: 'POST',
        headers: staffHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to generate new QR code.');
      }
      setLinkData(data);
      setNotice('New unique QR generated — previous customers can no longer use the old link.');
      if (onTablesChanged) onTablesChanged();
    } catch (err) {
      console.error('Error regenerating QR:', err);
      alert(err.message || 'Unable to generate a new QR code.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleQuickCopy = async (table) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const directUrl = table.token ? `${origin}/t/${table.token}` : null;

    if (directUrl) {
      try {
        await navigator.clipboard.writeText(directUrl);
        setCopiedTableId(table.table_id);
        setTimeout(() => setCopiedTableId(null), 2000);
        return;
      } catch {
        // Fallback to fetching from API below
      }
    }

    try {
      const res = await fetch(`/api/tables/${table.table_id}/link`, {
        headers: staffHeaders,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        await navigator.clipboard.writeText(data.url);
        setCopiedTableId(table.table_id);
        setTimeout(() => setCopiedTableId(null), 2000);
      }
    } catch (err) {
      console.error('Quick copy failed:', err);
    }
  };

  const handleCopyModalLink = async () => {
    if (!linkData?.url) return;
    try {
      await navigator.clipboard.writeText(linkData.url);
      setCopiedModal(true);
      setTimeout(() => setCopiedModal(false), 2000);
    } catch {
      alert('Unable to copy link automatically. Please copy it from the box.');
    }
  };

  return (
    <div id="view-table-links" hidden={hidden}>
      <PageHead
        icon="qr"
        title="Table Links & QR"
        description="View, share, print, or regenerate unique session QR codes and ordering links."
      />

      <div className="fd-qr-toolbar">
        <div className="fd-qr-filters" role="tablist" aria-label="Filter tables">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`fd-qr-filter ${filter === 'all' ? 'fd-qr-filter--active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Tables <span>{tables.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'occupied'}
            className={`fd-qr-filter ${filter === 'occupied' ? 'fd-qr-filter--active' : ''}`}
            onClick={() => setFilter('occupied')}
          >
            Active Sessions <span>{occupiedCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'available'}
            className={`fd-qr-filter ${filter === 'available' ? 'fd-qr-filter--active' : ''}`}
            onClick={() => setFilter('available')}
          >
            Standby <span>{availableCount}</span>
          </button>
        </div>

        <p className="fd-qr-banner-note">
          <Icon name="info" />
          Seating a party automatically generates a brand-new unique QR so past customers cannot access the table.
        </p>
      </div>

      {filteredTables.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <span className="empty-icon">
              <Icon name="qr" />
            </span>
            <p>
              {filter === 'occupied'
                ? 'No tables currently have an active dining session.'
                : filter === 'available'
                  ? 'All tables are currently occupied.'
                  : 'No tables configured yet.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="fd-qr-grid">
          {filteredTables.map((table) => {
            const isOccupied = table.state !== 'available';
            const badge = getStatusBadge(table);

            return (
              <article
                key={table.table_id}
                className={`fd-qr-card ${isOccupied ? 'fd-qr-card--occupied' : 'fd-qr-card--available'}`}
              >
                <div className="fd-qr-card__head">
                  <div className="fd-qr-card__icon">
                    <Icon name={isOccupied ? 'qr' : 'table'} />
                  </div>
                  <div className="fd-qr-card__title-wrap">
                    <h3 className="fd-qr-card__title">Table {table.table_number}</h3>
                    <p className="fd-qr-card__cap">
                      {isOccupied && table.customer_name
                        ? `${table.customer_name} · ${table.capacity} ${Number(table.capacity) === 1 ? 'seat' : 'seats'}`
                        : `${table.capacity} ${Number(table.capacity) === 1 ? 'seat' : 'seats'}`}
                    </p>
                  </div>
                  <span className={badge.className}>{badge.label}</span>
                </div>

                <p className="fd-qr-card__desc">
                  {isOccupied
                    ? 'Active dining session QR is ready for the current guests.'
                    : 'Standby — a new unique QR will be created when a party is seated.'}
                </p>

                <div className="fd-qr-card__actions">
                  <button
                    type="button"
                    className="button button--primary button--small"
                    onClick={() => handleOpenQrModal(table)}
                  >
                    <Icon name="qr" />
                    View QR &amp; Link
                  </button>
                  <button
                    type="button"
                    className="button button--outline button--small"
                    onClick={() => handleQuickCopy(table)}
                    title={`Copy current ordering link for Table ${table.table_number}`}
                  >
                    <Icon name="copy" />
                    {copiedTableId === table.table_id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeTable && (
        <div
          className="modal-overlay"
          id="modal-overlay-fd-qr"
          onClick={(e) => {
            if (e.target === e.currentTarget && !regenerating) {
              setActiveTable(null);
            }
          }}
        >
          <ModalShell
            id="modal-fd-table-qr"
            icon="qr"
            title={`Table ${activeTable.table_number} Session QR`}
            onClose={() => !regenerating && setActiveTable(null)}
          >
            {linkLoading ? (
              <p className="modal-text" style={{ padding: '24px 0' }}>
                Generating Table {activeTable.table_number} QR code...
              </p>
            ) : linkData ? (
              <>
                <div className="fd-qr-modal-head">
                  <h2 className="modal-title">
                    Table {linkData.table_number}
                    {linkData.is_occupied && linkData.customer_name
                      ? ` · ${linkData.customer_name}`
                      : ''}
                  </h2>
                  <p className="modal-text" style={{ fontSize: '0.88rem' }}>
                    Seating Capacity: {linkData.capacity} Guests
                  </p>
                </div>

                <div
                  className={`fd-qr-status-box ${
                    linkData.is_occupied
                      ? 'fd-qr-status-box--occupied'
                      : 'fd-qr-status-box--available'
                  }`}
                >
                  <strong>
                    Status: {linkData.is_occupied ? 'Occupied (Active Session)' : 'Available (Standby)'}
                  </strong>
                  <span>
                    {linkData.is_occupied
                      ? 'Only guests with this unique session QR can place orders at this table.'
                      : 'Table is on standby. Seating a new party will automatically rotate this QR.'}
                  </span>
                </div>

                {linkData.qr_data_url && (
                  <div className="fd-qr-frame">
                    <img
                      src={linkData.qr_data_url}
                      alt={`Table ${linkData.table_number} Session QR Code`}
                      className="fd-qr-image"
                    />
                    <span className="fd-qr-caption">Scan with phone camera to open menu</span>
                  </div>
                )}

                {notice && <div className="fd-qr-notice">{notice}</div>}

                <div className="fd-qr-action-row">
                  <button
                    type="button"
                    className="button button--primary button--small"
                    onClick={handleRegenerateQr}
                    disabled={regenerating || Boolean(linkData.is_occupied)}
                    title={
                      linkData.is_occupied
                        ? `Cannot generate a new QR while Table ${linkData.table_number} is OCCUPIED`
                        : `Generate a new unique QR for Table ${linkData.table_number}`
                    }
                  >
                    <Icon name="refresh" />
                    {regenerating ? 'Generating...' : 'Generate New QR'}
                  </button>
                  <button
                    type="button"
                    className="button button--outline button--small"
                    disabled={!linkData.qr_data_url || regenerating}
                    onClick={() =>
                      downloadTableQrPng({
                        qrDataUrl: linkData.qr_data_url,
                        tableNumber: linkData.table_number,
                      })
                    }
                  >
                    <Icon name="download" />
                    Download
                  </button>
                  <button
                    type="button"
                    className="button button--outline button--small"
                    disabled={!linkData.qr_data_url || regenerating}
                    onClick={() => printTableQrCards([linkData])}
                  >
                    <Icon name="print" />
                    Print
                  </button>
                </div>

                <div className="fd-qr-url-box">
                  <input type="text" readOnly value={linkData.url} aria-label="Table ordering URL" />
                  <button
                    type="button"
                    className="button button--outline button--small"
                    onClick={handleCopyModalLink}
                  >
                    {copiedModal ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={linkData.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button button--primary button--small"
                    style={{ textDecoration: 'none' }}
                  >
                    Open
                  </a>
                </div>

                <div className="modal-buttons">
                  <button
                    type="button"
                    className="button button--outline"
                    disabled={regenerating}
                    onClick={() => setActiveTable(null)}
                  >
                    Close
                  </button>
                </div>
              </>
            ) : (
              <p className="modal-text">Unable to load QR link for this table.</p>
            )}
          </ModalShell>
        </div>
      )}
    </div>
  );
}

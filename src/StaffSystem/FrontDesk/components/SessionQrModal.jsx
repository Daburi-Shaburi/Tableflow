import { useState } from 'react';
import Icon from '../components/Icon';
import ModalShell from '../components/ModalShell';
import { downloadTableQrPng, printTableQrCards } from '../../Shared/tableQrActions';

/**
 * Automatically displayed right after Front Desk seats a customer party.
 * Shows the newly generated unique session QR code(s) and ordering link(s)
 * so previous customers' QR links are disabled and current guests can scan immediately.
 */
export default function SessionQrModal({
  hidden,
  queue,
  sessions = [],
  onClose,
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const safeIndex = selectedIndex < sessions.length ? selectedIndex : 0;
  const activeSession = sessions[safeIndex] || null;

  const handleCopy = async () => {
    if (!activeSession?.url) return;
    try {
      await navigator.clipboard.writeText(activeSession.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('Unable to copy link automatically. Please copy it from the box.');
    }
  };

  return (
    <ModalShell
      id="modal-session-qr"
      hidden={hidden}
      icon="qr"
      title={
        sessions.length > 1
          ? `Unique Session QRs (${sessions.length} Tables)`
          : activeSession
            ? `Table ${activeSession.table_number} Session QR`
            : 'Session QR Ready'
      }
      onClose={onClose}
    >
      {activeSession ? (
        <>
          <div className="fd-qr-seated-banner">
            <Icon name="check" />
            <div>
              <strong>
                {queue?.queue_number ? `${queue.queue_number} Seated` : 'Party Seated'}
                {queue?.pax ? ` · ${queue.pax} ${Number(queue.pax) === 1 ? 'Guest' : 'Guests'}` : ''}
                {queue?.customer_name ? ` (${queue.customer_name})` : ''}
              </strong>
              <span>
                Unique session QR generated — past customers&apos; links can no longer access this table.
              </span>
            </div>
          </div>

          {sessions.length > 1 && (
            <div className="fd-qr-tabs" role="tablist" aria-label="Seated tables">
              {sessions.map((entry, idx) => (
                <button
                  key={entry.table_id}
                  type="button"
                  role="tab"
                  aria-selected={idx === safeIndex}
                  className={`fd-qr-tab ${idx === safeIndex ? 'fd-qr-tab--active' : ''}`}
                  onClick={() => {
                    setSelectedIndex(idx);
                    setCopied(false);
                  }}
                >
                  Table {entry.table_number}
                </button>
              ))}
            </div>
          )}

          <div className="fd-qr-frame">
            <div className="fd-qr-frame__label">
              Table {activeSession.table_number}
              {activeSession.capacity ? ` · ${activeSession.capacity} Seats` : ''}
            </div>
            {activeSession.qr_data_url && (
              <img
                src={activeSession.qr_data_url}
                alt={`Table ${activeSession.table_number} Unique Session QR Code`}
                className="fd-qr-image"
              />
            )}
            <span className="fd-qr-caption">
              Show or print this QR for the seated guests to scan and order
            </span>
          </div>

          <div className="fd-qr-action-row">
            <button
              type="button"
              className="button button--outline button--small"
              disabled={!activeSession.qr_data_url}
              onClick={() =>
                downloadTableQrPng({
                  qrDataUrl: activeSession.qr_data_url,
                  tableNumber: activeSession.table_number,
                  queueNumber: queue?.queue_number || null,
                })
              }
            >
              <Icon name="download" />
              Download
            </button>
            <button
              type="button"
              className="button button--outline button--small"
              disabled={!activeSession.qr_data_url}
              onClick={() =>
                printTableQrCards(sessions.length > 1 ? sessions : [activeSession], {
                  queueNumber: queue?.queue_number,
                  pax: queue?.pax,
                  customerName: queue?.customer_name,
                })
              }
            >
              <Icon name="print" />
              {sessions.length > 1 ? 'Print All' : 'Print'}
            </button>
          </div>

          <div className="fd-qr-url-box">
            <input
              type="text"
              readOnly
              value={activeSession.url || ''}
              aria-label={`Table ${activeSession.table_number} ordering link`}
            />
            <button
              type="button"
              className="button button--outline button--small"
              onClick={handleCopy}
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
            <a
              href={activeSession.url}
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
              className="button button--primary"
              id="session-qr-done"
              onClick={onClose}
            >
              <Icon name="check" />
              Done
            </button>
          </div>
        </>
      ) : (
        <div className="modal-buttons">
          <button type="button" className="button button--primary" onClick={onClose}>
            Done
          </button>
        </div>
      )}
    </ModalShell>
  );
}

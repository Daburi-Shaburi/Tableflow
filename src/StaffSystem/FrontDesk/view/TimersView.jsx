import { useEffect, useState } from 'react';
import PageHead from '../components/PageHead';
import Legend, { TIMER_LEGEND_ITEMS } from '../components/Legend';
import TableCard from '../components/TableCard';
import ModalShell from '../components/ModalShell';
import Icon from '../components/Icon';

export default function TimersView({ hidden, tables = [], onBilling, onRelease }) {
  const [tableToFree, setTableToFree] = useState(null);
  const [isReleasing, setIsReleasing] = useState(false);

  const inUse = tables.filter((t) => t.state !== 'available');

  useEffect(() => {
    if (!tableToFree) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !isReleasing) {
        setTableToFree(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tableToFree, isReleasing]);

  async function handleConfirmRelease() {
    if (!tableToFree || !onRelease || isReleasing) return;
    setIsReleasing(true);
    try {
      await onRelease(tableToFree.table_id);
      setTableToFree(null);
    } finally {
      setIsReleasing(false);
    }
  }

  return (
    <div id="view-timers" hidden={hidden}>
      <PageHead
        icon="clock"
        title="Time Table Status"
        description="Monitor occupied tables, billing-out pings, and remaining dining time."
      />
      <Legend className="legend--bar" items={TIMER_LEGEND_ITEMS} />

      {inUse.length === 0 && <p>No tables are currently occupied.</p>}

      <div className="timer-grid">
        {inUse.map((t) => (
          <TableCard key={t.table_id} table={t} showTimer>
            <span className="table-card__state">
              {t.state === 'expired' && 'Time is up'}
              {t.state === 'warning' && 'Almost out of time'}
              {t.state === 'billing' && 'Billing out'}
              {t.state === 'occupied' && 'Dining'}
            </span>
            <div className="table-card__actions">
              {t.state !== 'billing' && (
                <button
                  type="button"
                  className="button button--outline"
                  onClick={() => {
                    if (onBilling) {
                      onBilling(t.table_id);
                    }
                  }}
                >
                  Billing out
                </button>
              )}
              <button
                type="button"
                className="button button--primary"
                onClick={() => setTableToFree(t)}
              >
                Free table
              </button>
            </div>
          </TableCard>
        ))}
      </div>

      {tableToFree && (
        <div
          className="modal-overlay"
          id="modal-overlay-free-table"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isReleasing) {
              setTableToFree(null);
            }
          }}
        >
          <ModalShell
            id="modal-free-table"
            icon="table"
            title="Free Table Confirmation"
            onClose={() => {
              if (!isReleasing) setTableToFree(null);
            }}
          >
            <div className="modal-badge">
              <Icon name="table" />
            </div>
            <h2 className="modal-title">
              Free Table {tableToFree.table_number}?
            </h2>
            <p className="modal-text">
              This will change <strong>Table {tableToFree.table_number}</strong> from{' '}
              <strong>Occupied</strong> to <strong>Available</strong> and end its current dining session.
            </p>
            <p className="modal-text" style={{ fontSize: '0.84rem', color: '#9a3412' }}>
              Note: Freeing a table here skips Cashier payment. For normal checkout, send a{' '}
              <strong>Billing out</strong> ping so the Cashier records the transaction first.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--outline"
                disabled={isReleasing}
                onClick={() => setTableToFree(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                id="confirm-free-table-btn"
                disabled={isReleasing}
                onClick={handleConfirmRelease}
              >
                {isReleasing ? 'Freeing...' : 'Free Table'}
              </button>
            </div>
          </ModalShell>
        </div>
      )}
    </div>
  );
}

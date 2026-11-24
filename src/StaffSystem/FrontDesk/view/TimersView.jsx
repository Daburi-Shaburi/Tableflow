import PageHead from '../components/PageHead';
import Legend, { TIMER_LEGEND_ITEMS } from '../components/Legend';
import TableCard from '../components/TableCard';

export default function TimersView({ hidden, tables = [], onBilling, onRelease }) {
  const inUse = tables.filter((t) => t.state !== 'available');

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
                onClick={() => {
                  if (
                    onRelease &&
                    window.confirm(
                      `Free Table ${t.table_number} (OCCUPIED → AVAILABLE) and end its session?`
                    )
                  ) {
                    onRelease(t.table_id);
                  }
                }}
              >
                Free table
              </button>
            </div>
          </TableCard>
        ))}
      </div>
    </div>
  );
}

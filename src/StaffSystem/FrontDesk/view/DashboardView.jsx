import PageHead from '../components/PageHead';
import Panel from '../components/Panel';
import SeeAllButton from '../components/SeeAllButton';
import StatCard from '../components/StatCard';
import { formatRemaining, summarizeTables } from '../hooks/useTables';
import { formatManilaTime } from '../../../lib/manilaDate';

export default function DashboardView({ hidden, onNavigate, queue = [], tables = [] }) {
  const nextUp = queue.slice(0, 5);
  const { available, occupied, warning, expired } = summarizeTables(tables);

  const needAttention = tables
    .filter((t) => t.state === 'warning' || t.state === 'expired')
    .sort((a, b) => a.remainingMs - b.remainingMs);

  return (
    <div id="view-dashboard" hidden={hidden}>
      <PageHead
        icon="dashboard"
        title="Dashboard"
        description="Overview of the queue and table status."
      />

      <div className="stat-grid">
        <StatCard icon="users" label="Waiting Groups" valueId="stat-waiting" value={queue.length} />
        <StatCard icon="check" label="Available Tables" valueId="stat-available" value={available} iconModifier="available" />
        <StatCard icon="table" label="Occupied Tables" valueId="stat-occupied" value={occupied} iconModifier="occupied" />
        <StatCard icon="hourglass" label="Almost Out of Time" valueId="stat-warning" value={warning} cardModifier="warning" iconModifier="warning" />
        <StatCard icon="alert" label="Time is Up" valueId="stat-expired" value={expired} cardModifier="danger" iconModifier="danger" />
      </div>

      <div className="two-column">
        <Panel
          icon="users"
          title="Next in queue"
          headerRight={<SeeAllButton onClick={() => onNavigate('queues')} />}
        >
          {nextUp.length === 0 ? (
            <p>No one is waiting.</p>
          ) : (
            <ul className="next-list">
              {nextUp.map((q) => (
                <li key={q.queue_id} className="next-list__item">
                  <strong>{q.queue_number}</strong>
                  {q.customer_name && <span>{q.customer_name}</span>}
                  <span>{q.pax} pax</span>
                  <span>{formatManilaTime(q.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          icon="alert"
          title="Tables needing attention"
          headerRight={<SeeAllButton onClick={() => onNavigate('timers')} />}
        >
          {needAttention.length === 0 ? (
            <p>All tables are on track.</p>
          ) : (
            <ul className="next-list">
              {needAttention.map((t) => (
                <li key={t.table_id} className="next-list__item">
                  <strong>
                    Table {t.table_number}
                    {t.customer_name ? ` · ${t.customer_name}` : ''}
                  </strong>
                  <span>{t.state === 'expired' ? 'Time is up' : 'Almost out of time'}</span>
                  <span>{formatRemaining(t.remainingMs)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
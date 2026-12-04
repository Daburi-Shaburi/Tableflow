import PageHead from '../components/PageHead';
import Panel from '../components/Panel';
import Legend from '../components/Legend';
import TableCard from '../components/TableCard';
import { summarizeTables } from '../hooks/useTables';
import '../../../style/frontdesk-queue-name.css';

export default function QueuesView({
  hidden,
  queue = [],
  loading = false,
  error = null,
  onSelectQueue,
  tables = [],
}) {
  const { available } = summarizeTables(tables);

  return (
    <div id="view-queues" hidden={hidden}>
      <PageHead
        icon="table"
        title="Queue and Tables"
        description="Tap a queue number to view details and assign table(s)."
      />

      <div className="two-column">
        <Panel
          icon="users"
          title="Waiting queue"
          headerRight={<span className="pill">{queue.length} waiting</span>}
        >
          {error && <p style={{ color: 'crimson' }}>Error: {error}</p>}
          {loading && <p>Loading…</p>}
          {!loading && !error && queue.length === 0 && <p>No one is waiting.</p>}

          <div className="queue-grid">
            {queue.map((q) => (
              <button
                key={q.queue_id}
                type="button"
                className="queue-btn"
                onClick={() => onSelectQueue && onSelectQueue(q)}
              >
                <span className="queue-btn__number">{q.queue_number}</span>
                {q.customer_name && (
                  <span className="queue-btn__name" title={q.customer_name}>
                    {q.customer_name}
                  </span>
                )}
                <span className="queue-btn__pax">{q.pax} pax</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          icon="table"
          title="Table status"
          headerRight={<span className="pill">{available} available</span>}
        >
          <Legend />
          <div className="table-grid">
            {tables.map((t) => (
              <TableCard
                key={t.table_id}
                table={t.state === 'warning' ? { ...t, state: 'occupied' } : t}
                showTimer
              />
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
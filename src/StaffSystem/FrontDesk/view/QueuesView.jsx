import PageHead from '../components/PageHead';
import Panel from '../components/Panel';
import Legend from '../components/Legend';
import TableCard from '../components/TableCard';
import Icon from '../components/Icon';
import { summarizeTables } from '../hooks/useTables';
import '../../../style/frontdesk-queue-name.css';

export default function QueuesView({
  hidden,
  queue = [],
  loading = false,
  error = null,
  calledQueue = null,
  pingingQueueId = null,
  onPingQueue,
  onSelectQueue,
  tables = [],
}) {
  const { available } = summarizeTables(tables);

  return (
    <div id="view-queues" hidden={hidden}>
      <PageHead
        icon="table"
        title="Queue and Tables"
        description="Ping customers to call them on the outside display, or tap a queue number to seat them."
        right={
          <a
            href="/queue-display"
            target="_blank"
            rel="noopener noreferrer"
            className="button button--outline button--small fd-display-link"
            title="Open the outside customer Queue Display monitor in a new tab"
          >
            <Icon name="tv" />
            Queue Screen
          </a>
        }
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
            {queue.map((q) => {
              const isCalling = Number(calledQueue?.queue_id) === Number(q.queue_id);
              const isPinging = Number(pingingQueueId) === Number(q.queue_id);

              return (
                <div
                  key={q.queue_id}
                  className={`queue-item-wrap ${isCalling ? 'queue-item-wrap--calling' : ''}`}
                >
                  <button
                    type="button"
                    className={`queue-btn ${isCalling ? 'queue-btn--calling' : ''}`}
                    onClick={() => onSelectQueue && onSelectQueue(q)}
                  >
                    {isCalling && <span className="queue-calling-badge">CALLING</span>}
                    <span className="queue-btn__number">{q.queue_number}</span>
                    {q.customer_name && (
                      <span className="queue-btn__name" title={q.customer_name}>
                        {q.customer_name}
                      </span>
                    )}
                    <span className="queue-btn__pax">{q.pax} pax</span>
                  </button>

                  {onPingQueue && (
                    <button
                      type="button"
                      className={`queue-ping-btn ${isCalling ? 'queue-ping-btn--calling' : ''}`}
                      disabled={isPinging}
                      onClick={() => onPingQueue(q)}
                      title={
                        isCalling
                          ? `Re-ping ${q.queue_number} on the outside queue screen`
                          : `Ping ${q.queue_number} to call them on the outside queue screen`
                      }
                    >
                      <Icon name="bell" />
                      {isPinging ? 'Pinging...' : isCalling ? 'Re-ping' : 'Ping'}
                    </button>
                  )}
                </div>
              );
            })}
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
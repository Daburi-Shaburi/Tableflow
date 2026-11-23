import PageHead from '../components/PageHead';
import Panel from '../components/Panel';
import Legend from '../components/Legend';

export default function QueuesView({ hidden, queue = [], loading = false, error = null, onSelectQueue }) {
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
                <span className="queue-btn__pax">{q.pax} pax</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          icon="table"
          title="Table status"
          headerRight={
            <span className="pill" id="table-count-pill">
              0 available
            </span>
          }
        >
          <Legend />
          <div className="table-grid" id="table-grid" />
        </Panel>
      </div>
    </div>
  );
}
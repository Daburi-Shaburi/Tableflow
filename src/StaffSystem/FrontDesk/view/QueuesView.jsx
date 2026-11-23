import PageHead from '../components/PageHead';
import Panel from '../components/Panel';
import Legend from '../components/Legend';

export default function QueuesView({ hidden }) {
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
          headerRight={
            <span className="pill" id="queue-count-pill">
              0 waiting
            </span>
          }
        >
          <div className="queue-grid" id="queue-grid" />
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

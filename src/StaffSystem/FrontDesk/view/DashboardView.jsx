import PageHead from '../components/PageHead';
import Panel from '../components/Panel';
import SeeAllButton from '../components/SeeAllButton';
import StatCard from '../components/StatCard';

export default function DashboardView({ hidden, onNavigate }) {
  return (
    <div id="view-dashboard" hidden={hidden}>
      <PageHead
        icon="dashboard"
        title="Dashboard"
        description="Overview of the queue and table status."
      />

      <div className="stat-grid">
        <StatCard icon="users" label="Waiting Groups" valueId="stat-waiting" />
        <StatCard
          icon="check"
          label="Available Tables"
          valueId="stat-available"
          iconModifier="available"
        />
        <StatCard
          icon="table"
          label="Occupied Tables"
          valueId="stat-occupied"
          iconModifier="occupied"
        />
        <StatCard
          icon="hourglass"
          label="Almost Out of Time"
          valueId="stat-warning"
          cardModifier="warning"
          iconModifier="warning"
        />
        <StatCard
          icon="alert"
          label="Time is Up"
          valueId="stat-expired"
          cardModifier="danger"
          iconModifier="danger"
        />
      </div>

      <div className="two-column">
        <Panel
          icon="users"
          title="Next in queue"
          headerRight={<SeeAllButton onClick={() => onNavigate('queues')} />}
        >
          <div id="dashboard-queue" />
        </Panel>

        <Panel
          icon="alert"
          title="Tables needing attention"
          headerRight={<SeeAllButton onClick={() => onNavigate('timers')} />}
        >
          <div id="dashboard-attention" />
        </Panel>
      </div>
    </div>
  );
}

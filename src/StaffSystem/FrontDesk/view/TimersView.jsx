import PageHead from '../components/PageHead';
import Legend, { TIMER_LEGEND_ITEMS } from '../components/Legend';

export default function TimersView({ hidden }) {
  return (
    <div id="view-timers" hidden={hidden}>
      <PageHead
        icon="clock"
        title="Time Table Status"
        description="Monitor table status and dining time."
      />
      <Legend className="legend--bar" items={TIMER_LEGEND_ITEMS} />
      <div className="timer-grid" id="timer-grid" />
    </div>
  );
}

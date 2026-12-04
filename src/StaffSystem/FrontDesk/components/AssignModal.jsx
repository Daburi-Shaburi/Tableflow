import Icon from '../components/Icon';
import Legend from '../components/Legend';
import ModalShell from '../components/ModalShell';
import TableCard from '../components/TableCard';

export default function AssignModal({
  hidden,
  queue,
  tables = [],
  selectedIds = [],
  onToggle,
  onClose,
  onContinue,
}) {
  const selected = tables.filter((t) => selectedIds.includes(t.table_id));
  const seats = selected.reduce((sum, t) => sum + (t.capacity || 0), 0);
  const pax = queue?.pax || 0;

  return (
    <ModalShell
      id="modal-assign"
      hidden={hidden}
      wide
      icon="table"
      title="Assign Table"
      onClose={onClose}
    >
      <h2 className="modal-title" id="assign-title">
        Select Table
      </h2>
      <p className="modal-text" id="assign-text">
        {queue
          ? `${queue.queue_number}${queue.customer_name ? ` · ${queue.customer_name}` : ''} · ${pax} ${pax === 1 ? 'person' : 'people'}. Suggested table(s) pre-selected — tap any free table to adjust.`
          : 'Pick a free table'}
      </p>
      <Legend className="legend--center" />

      <div className="table-grid" id="assign-grid">
        {tables.map((t) => (
          <TableCard
            key={t.table_id}
            table={t.state === 'warning' ? { ...t, state: 'occupied' } : t}
            selected={selectedIds.includes(t.table_id)}
            disabled={t.state !== 'available'}
            onClick={() => onToggle && onToggle(t.table_id)}
          />
        ))}
      </div>

      <div className="assign-summary" id="assign-summary">
        {selected.length === 0 && 'No table selected.'}
        {selected.length > 0 &&
          `Selected: ${selected.map((t) => `Table ${t.table_number}`).join(', ')} (${seats} seats)`}
        {selected.length > 0 && seats < pax && (
          <div style={{ color: 'crimson' }}>
            Heads up: the selected seats are fewer than the group size.
          </div>
        )}
      </div>

      <div className="modal-buttons">
        <button type="button" className="button button--outline" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button button--primary"
          id="assign-continue"
          disabled={selected.length === 0}
          onClick={onContinue}
        >
          Continue
          <Icon name="arrow" />
        </button>
      </div>
    </ModalShell>
  );
}

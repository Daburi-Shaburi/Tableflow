import Icon from '../components/Icon';
import ModalShell from '../components/ModalShell';

export default function ConfirmAssignModal({
  hidden,
  queue,
  tables = [],
  selectedIds = [],
  isLoading = false,
  onClose,
  onBack,
  onConfirm,
}) {
  const selected = tables.filter((t) => selectedIds.includes(t.table_id));
  const names = selected.map((t) => `Table ${t.table_number}`).join(', ');

  return (
    <ModalShell
      id="modal-confirm-assign"
      hidden={hidden}
      icon="table"
      title="Confirm Table Assignment"
      onClose={onClose}
    >
      <div className="modal-badge">
        <Icon name="table" />
      </div>
      <h2 className="modal-title" id="confirm-assign-title">
        Confirm?
      </h2>
      <p className="modal-text" id="confirm-assign-text">
        {queue
          ? `Seat ${queue.queue_number}${queue.customer_name ? ` (${queue.customer_name})` : ''} · ${queue.pax} ${queue.pax === 1 ? 'person' : 'people'} at ${names}? A 2-hour dining timer starts and a unique session QR will be generated.`
          : 'Details'}
      </p>
      <div className="modal-buttons">
        <button
          type="button"
          className="button button--outline"
          id="confirm-assign-back"
          onClick={onBack}
          disabled={isLoading}
        >
          Back
        </button>
        <button
          type="button"
          className="button button--primary"
          id="confirm-assign-yes"
          onClick={onConfirm}
          disabled={isLoading}
        >
          <Icon name="check" />
          {isLoading ? 'Seating…' : 'Confirm'}
        </button>
      </div>
    </ModalShell>
  );
}
import Icon from '../components/Icon';
import ModalShell from './ModalShell';

export default function QueueInfoModal({ hidden, queue, position, onClose, onRemove, onAssign }) {
  const pax = queue?.pax;
  const joined = queue?.created_at
    ? new Date(queue.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '-';
  const waitingMin = queue?.created_at
    ? Math.max(0, Math.floor((Date.now() - new Date(queue.created_at).getTime()) / 60000))
    : null;

  const rows = [
    { icon: 'users', label: 'Group size', value: pax ? `${pax} ${pax === 1 ? 'person' : 'people'}` : '-' },
    { icon: 'clock', label: 'Joined at', value: joined },
    { icon: 'hourglass', label: 'Waiting time', value: waitingMin === null ? '-' : `${waitingMin} min` },
    { icon: 'list', label: 'Position in line', value: position > 0 ? `#${position}` : '-' },
  ];

  return (
    <ModalShell
      id="modal-queue-info"
      hidden={hidden}
      icon="user"
      title="Queue Information"
      onClose={onClose}
    >
      <div className="modal-badge">
        <Icon name="users" />
      </div>
      <p className="modal-kicker">Queue number</p>
      <h2 className="modal-title big-number" id="queue-info-title">
        {queue?.queue_number ?? '-'}
      </h2>
      <dl className="info-list">
        {rows.map(({ icon, label, value }) => (
          <div key={label}>
            <dt>
              <Icon name={icon} />
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="modal-buttons">
        <button
          type="button"
          className="button button--outline button--outline-danger"
          id="queue-info-remove"
          onClick={onRemove}
        >
          <Icon name="trash" />
          Remove
        </button>
        <button
          type="button"
          className="button button--primary"
          id="queue-info-assign"
          onClick={onAssign}
        >
          <Icon name="table" />
          Assign table
        </button>
      </div>
    </ModalShell>
  );
}
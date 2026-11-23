import Icon from '../components/Icon';
import ModalShell from './ModalShell';

const INFO_ROWS = [
  { icon: 'users', label: 'Group size', id: 'queue-info-pax', value: '2 people' },
  { icon: 'clock', label: 'Joined at', id: 'queue-info-joined', value: '-' },
  { icon: 'hourglass', label: 'Waiting time', id: 'queue-info-waiting', value: '-' },
  { icon: 'list', label: 'Position in line', id: 'queue-info-position', value: '-' },
];

export default function QueueInfoModal({ hidden, onClose, onRemove, onAssign }) {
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
        001
      </h2>
      <dl className="info-list">
        {INFO_ROWS.map(({ icon, label, id, value }) => (
          <div key={id}>
            <dt>
              <Icon name={icon} />
              {label}
            </dt>
            <dd id={id}>{value}</dd>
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

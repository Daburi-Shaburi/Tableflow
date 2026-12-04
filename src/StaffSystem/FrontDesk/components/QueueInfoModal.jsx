import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import ModalShell from './ModalShell';
import { formatManilaTime, parseUtcTimestamp } from '../../../lib/manilaDate';

export default function QueueInfoModal({
  hidden,
  queue,
  position,
  isCalling = false,
  isPinging = false,
  pingCount = 0,
  onPing,
  onClose,
  onRemove,
  onAssign,
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (hidden) return;
    const tick = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(tick);
  }, [hidden]);

  const pax = queue?.pax;
  const createdDate = parseUtcTimestamp(queue?.created_at);
  const joined = createdDate ? formatManilaTime(createdDate) : '-';
  const waitingMin = createdDate
    ? Math.max(0, Math.floor((now - createdDate.getTime()) / 60000))
    : null;

  const rows = [
    ...(queue?.customer_name
      ? [{ icon: 'user', label: 'Customer name', value: queue.customer_name }]
      : []),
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

      {isCalling && (
        <div className="fd-calling-notice">
          <Icon name="bell" />
          <span>
            Currently calling on Queue Display{pingCount > 1 ? ` (Ping #${pingCount})` : ''}
          </span>
        </div>
      )}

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

      {onPing && queue && (
        <button
          type="button"
          className="button button--ping"
          id="queue-info-ping"
          disabled={isPinging}
          onClick={() => onPing(queue)}
        >
          <Icon name="bell" />
          {isPinging ? 'Pinging...' : isCalling ? 'Re-ping Customer' : 'Ping Customer'}
        </button>
      )}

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
import { useState } from 'react';
import QueueInfoModal from './QueueInfoModal';
import AssignModal from './AssignModal';
import ConfirmAssignModal from './ConfirmAssignModal';
import ConfirmModal from './ConfirmModal';
import RemoveModal from './RemoveModal';
import SessionQrModal from './SessionQrModal';
import { preselectTablesForPax } from '../lib/preselectTables';
import { supabase } from '../lib/supabase/client';

const REMOVED_STATUS = 'cancelled';

export default function Modals({
  user,
  activeModal,
  setActiveModal,
  selectedQueue,
  waitingQueue = [],
  tables = [],
  calledQueue = null,
  pingingQueueId = null,
  onPingQueue,
  onQueueChanged,
  onTablesChanged,
}) {
  const [selectedTableIds, setSelectedTableIds] = useState([]);
  const [isSeating, setIsSeating] = useState(false);
  const [seatedSessions, setSeatedSessions] = useState([]);
  const [seatedQueue, setSeatedQueue] = useState(null);

  const close = () => {
    setSelectedTableIds([]);
    setSeatedSessions([]);
    setSeatedQueue(null);
    setActiveModal(null);
  };

  const position = selectedQueue
    ? waitingQueue.findIndex((q) => q.queue_id === selectedQueue.queue_id) + 1
    : 0;

  const toggleTable = (tableId) =>
    setSelectedTableIds((prev) =>
      prev.includes(tableId) ? prev.filter((id) => id !== tableId) : [...prev, tableId]
    );

  async function handleRemove() {
    if (!selectedQueue) {
      close();
      return;
    }

    const { error } = await supabase
      .from('tbl_queue')
      .update({ status: REMOVED_STATUS })
      .eq('queue_id', selectedQueue.queue_id);

    if (error) {
      console.error('Remove from queue failed:', error);
      alert(`Could not remove ${selectedQueue.queue_number}: ${error.message}`);
      return;
    }

    if (onQueueChanged) onQueueChanged();
    close();
  }

  // Front Desk assigns queue party to AVAILABLE table(s) via TableService.seatQueueParty()
  async function handleSeat() {
    if (!selectedQueue || selectedTableIds.length === 0 || isSeating) return;

    setIsSeating(true);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (user?.authToken) {
        headers['Authorization'] = `Bearer ${user.authToken}`;
      }

      const res = await fetch('/api/tables/seat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          queueId: selectedQueue.queue_id,
          tableIds: selectedTableIds,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        alert(`Could not seat ${selectedQueue.queue_number}: ${data.message || 'Failed'}`);
        if (onQueueChanged) onQueueChanged();
        if (onTablesChanged) onTablesChanged();
        return;
      }

      if (onQueueChanged) onQueueChanged();
      if (onTablesChanged) onTablesChanged();

      // Open the unique Session QR popup right after seating so guests can scan immediately
      const createdSessions = Array.isArray(data.sessions) ? data.sessions : [];
      if (createdSessions.length > 0) {
        setSeatedQueue(selectedQueue);
        setSeatedSessions(createdSessions);
        setSelectedTableIds([]);
        setActiveModal('session-qr');
      } else {
        close();
      }
    } catch (err) {
      console.error('Seat party failed:', err);
      alert(`Could not seat ${selectedQueue.queue_number}.`);
    } finally {
      setIsSeating(false);
    }
  }

  return (
    <div className="modal-overlay" id="modal-overlay" hidden={!activeModal}>
      <QueueInfoModal
        hidden={activeModal !== 'queue-info'}
        queue={selectedQueue}
        position={position}
        isCalling={Boolean(
          selectedQueue &&
            calledQueue &&
            Number(calledQueue.queue_id) === Number(selectedQueue.queue_id)
        )}
        isPinging={Boolean(
          selectedQueue && Number(pingingQueueId) === Number(selectedQueue.queue_id)
        )}
        pingCount={
          selectedQueue &&
          calledQueue &&
          Number(calledQueue.queue_id) === Number(selectedQueue.queue_id)
            ? Number(calledQueue.ping_count) || 1
            : 0
        }
        onPing={onPingQueue}
        onClose={close}
        onRemove={() => setActiveModal('remove')}
        onAssign={() => {
          setSelectedTableIds(preselectTablesForPax(tables, selectedQueue?.pax));
          setActiveModal('assign');
        }}
      />
      <AssignModal
        hidden={activeModal !== 'assign'}
        queue={selectedQueue}
        tables={tables}
        selectedIds={selectedTableIds}
        onToggle={toggleTable}
        onClose={close}
        onContinue={() => setActiveModal('confirm-assign')}
      />
      <ConfirmAssignModal
        hidden={activeModal !== 'confirm-assign'}
        queue={selectedQueue}
        tables={tables}
        selectedIds={selectedTableIds}
        isLoading={isSeating}
        onClose={close}
        onBack={() => setActiveModal('assign')}
        onConfirm={handleSeat}
      />
      <ConfirmModal
        hidden={activeModal !== 'confirm'}
        queue={selectedQueue}
        onClose={close}
        onConfirm={close}
      />
      <RemoveModal
        hidden={activeModal !== 'remove'}
        queue={selectedQueue}
        onClose={close}
        onRemove={handleRemove}
      />
      <SessionQrModal
        key={seatedSessions.map((s) => `${s.table_id}-${s.session_id || ''}`).join('|') || 'empty'}
        hidden={activeModal !== 'session-qr'}
        queue={seatedQueue}
        sessions={seatedSessions}
        onClose={close}
      />
    </div>
  );
}

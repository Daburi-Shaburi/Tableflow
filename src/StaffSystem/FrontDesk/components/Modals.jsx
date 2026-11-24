import { useState } from 'react';
import QueueInfoModal from './QueueInfoModal';
import AssignModal from './AssignModal';
import ConfirmAssignModal from './ConfirmAssignModal';
import ConfirmModal from './ConfirmModal';
import RemoveModal from './RemoveModal';
import { supabase } from '../lib/supabase/client';

const REMOVED_STATUS = 'cancelled';

export default function Modals({
  user,
  activeModal,
  setActiveModal,
  selectedQueue,
  waitingQueue = [],
  tables = [],
  onQueueChanged,
  onTablesChanged,
}) {
  const [selectedTableIds, setSelectedTableIds] = useState([]);
  const [isSeating, setIsSeating] = useState(false);

  const close = () => {
    setSelectedTableIds([]);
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
      if (user?.id) {
        headers['x-staff-user-id'] = String(user.id);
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
      close();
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
        onClose={close}
        onRemove={() => setActiveModal('remove')}
        onAssign={() => {
          setSelectedTableIds([]);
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
    </div>
  );
}

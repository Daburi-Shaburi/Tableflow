import QueueInfoModal from './QueueInfoModal';
import AssignModal from './AssignModal';
import ConfirmAssignModal from './ConfirmAssignModal';
import ConfirmModal from './ConfirmModal';
import RemoveModal from './RemoveModal';
// ADJUST THIS PATH to wherever your supabase client lives
import { supabase } from '../lib/supabase/client';

// Status given to a party that the front desk removes from the queue.
// If your table only allows certain status values, change this to one of them.
const REMOVED_STATUS = 'cancelled';

// activeModal: null | 'queue-info' | 'assign' | 'confirm-assign' | 'confirm' | 'remove'
export default function Modals({ activeModal, setActiveModal, selectedQueue, onQueueChanged }) {
  const close = () => setActiveModal(null);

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

  return (
    <div className="modal-overlay" id="modal-overlay" hidden={!activeModal}>
      <QueueInfoModal
        hidden={activeModal !== 'queue-info'}
        queue={selectedQueue}
        onClose={close}
        onRemove={() => setActiveModal('remove')}
        onAssign={() => setActiveModal('assign')}
      />
      <AssignModal
        hidden={activeModal !== 'assign'}
        queue={selectedQueue}
        onClose={close}
        onContinue={() => setActiveModal('confirm-assign')}
      />
      <ConfirmAssignModal
        hidden={activeModal !== 'confirm-assign'}
        queue={selectedQueue}
        onClose={close}
        onBack={() => setActiveModal('assign')}
        onConfirm={close}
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
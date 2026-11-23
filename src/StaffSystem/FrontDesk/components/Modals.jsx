import QueueInfoModal from './QueueInfoModal';
import AssignModal from './AssignModal';
import ConfirmAssignModal from './ConfirmAssignModal';
import ConfirmModal from './ConfirmModal';
import RemoveModal from './RemoveModal';

// activeModal: null | 'queue-info' | 'assign' | 'confirm-assign' | 'confirm' | 'remove'
export default function Modals({ activeModal, setActiveModal }) {
  const close = () => setActiveModal(null);

  return (
    <div className="modal-overlay" id="modal-overlay" hidden={!activeModal}>
      <QueueInfoModal
        hidden={activeModal !== 'queue-info'}
        onClose={close}
        onRemove={() => setActiveModal('remove')}
        onAssign={() => setActiveModal('assign')}
      />
      <AssignModal
        hidden={activeModal !== 'assign'}
        onClose={close}
        onContinue={() => setActiveModal('confirm-assign')}
      />
      <ConfirmAssignModal
        hidden={activeModal !== 'confirm-assign'}
        onClose={close}
        onBack={() => setActiveModal('assign')}
        onConfirm={close}
      />
      <ConfirmModal
        hidden={activeModal !== 'confirm'}
        onClose={close}
        onConfirm={close}
      />
      <RemoveModal
        hidden={activeModal !== 'remove'}
        onClose={close}
        onRemove={close}
      />
    </div>
  );
}

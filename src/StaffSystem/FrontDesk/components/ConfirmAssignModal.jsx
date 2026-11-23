import Icon from '../components/Icon';
import ModalShell from '../components/ModalShell';

export default function ConfirmAssignModal({ hidden, onClose, onBack, onConfirm }) {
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
        Details
      </p>
      <div className="modal-buttons">
        <button
          type="button"
          className="button button--outline"
          id="confirm-assign-back"
          onClick={onBack}
        >
          Back
        </button>
        <button
          type="button"
          className="button button--primary"
          id="confirm-assign-yes"
          onClick={onConfirm}
        >
          <Icon name="check" />
          Confirm
        </button>
      </div>
    </ModalShell>
  );
}

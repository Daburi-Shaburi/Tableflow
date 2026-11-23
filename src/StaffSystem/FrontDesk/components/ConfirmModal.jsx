import Icon from '../components/Icon';
import ModalShell from '../components/ModalShell';

export default function ConfirmModal({ hidden, onClose, onConfirm }) {
  return (
    <ModalShell
      id="modal-confirm"
      hidden={hidden}
      barId="confirm-bar"
      icon="info"
      iconUseId="confirm-bar-icon"
      title="Confirmation"
      onClose={onClose}
    >
      <div className="modal-badge" id="confirm-badge">
        <Icon name="alert" useId="confirm-icon" />
      </div>
      <h2 className="modal-title" id="confirm-title">
        Are you sure?
      </h2>
      <p className="modal-text" id="confirm-text">
        Action summary.
      </p>
      <div className="modal-buttons">
        <button type="button" className="button button--outline" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button button--primary"
          id="confirm-yes"
          onClick={onConfirm}
        >
          Confirm
        </button>
      </div>
    </ModalShell>
  );
}

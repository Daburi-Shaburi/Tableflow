import Icon from '../components/Icon';
import ModalShell from './ModalShell';

export default function RemoveModal({ hidden, onClose, onRemove }) {
  return (
    <ModalShell
      id="modal-remove"
      hidden={hidden}
      barClassName="modal-bar--danger"
      icon="trash"
      title="Remove Queue"
      onClose={onClose}
    >
      <div className="modal-badge modal-badge--danger">
        <Icon name="trash" />
      </div>
      <h2 className="modal-title" id="remove-title">
        Remove guest?
      </h2>
      <p className="modal-text">This guest will be removed from the active queue.</p>
      <div className="modal-buttons">
        <button type="button" className="button button--outline" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button button--danger"
          id="remove-yes"
          onClick={onRemove}
        >
          <Icon name="trash" />
          Remove
        </button>
      </div>
    </ModalShell>
  );
}

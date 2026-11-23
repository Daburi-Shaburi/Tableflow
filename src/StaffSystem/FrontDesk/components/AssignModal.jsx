import Icon from '../components/Icon';
import Legend from '../components/Legend';
import ModalShell from '../components/ModalShell';

export default function AssignModal({ hidden, onClose, onContinue }) {
  return (
    <ModalShell
      id="modal-assign"
      hidden={hidden}
      wide
      icon="table"
      title="Assign Table"
      onClose={onClose}
    >
      <h2 className="modal-title" id="assign-title">
        Select Table
      </h2>
      <p className="modal-text" id="assign-text">
        Pick a free table
      </p>
      <Legend className="legend--center" />
      <div className="table-grid" id="assign-grid" />
      <div className="assign-summary" id="assign-summary" />
      <div className="modal-buttons">
        <button type="button" className="button button--outline" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="button button--primary"
          id="assign-continue"
          disabled
          onClick={onContinue}
        >
          Continue
          <Icon name="arrow" />
        </button>
      </div>
    </ModalShell>
  );
}

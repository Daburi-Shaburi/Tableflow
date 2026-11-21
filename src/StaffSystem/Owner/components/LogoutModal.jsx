export default function LogoutModal({ isOpen, onClose, onConfirm }) {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" id="modal-overlay">
      <section className="modal" id="modal-logout">
        <div className="modal-bar modal-bar--danger">
          <svg className="icon"><use href="#icon-logout" /></svg>
          <span>Confirmation</span>
          <button type="button" className="modal-x" aria-label="Close" onClick={onClose}>
            <svg className="icon"><use href="#icon-close" /></svg>
          </button>
        </div>
        <div className="modal-body">
          <div className="modal-badge modal-badge--danger"><svg className="icon"><use href="#icon-logout" /></svg></div>
          <h2 className="modal-title">Log out?</h2>
          <p className="modal-text">Are you sure you want to sign out?</p>
          <div className="modal-buttons">
            <button type="button" className="button button--outline" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="button button--danger"
              id="logout-yes"
              onClick={onConfirm}
            >
              Log out
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

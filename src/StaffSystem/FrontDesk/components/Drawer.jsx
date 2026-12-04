import Icon from '../components/Icon';

const NAV_ITEMS = [
  { view: 'dashboard', icon: 'dashboard', label: 'Dashboard' },
  { view: 'queues', icon: 'table', label: 'Queue and Tables' },
  { view: 'timers', icon: 'clock', label: 'Time Table Status' },
  { view: 'links', icon: 'qr', label: 'Table Links & QR' },
];

export default function Drawer({ open, activeView, onNavigate, onClose, onLogout }) {
  return (
    <>
      <div
        className="drawer-overlay"
        id="drawer-overlay"
        hidden={!open}
        onClick={onClose}
      />
      <nav
        className={`drawer ${open ? 'drawer--open' : ''}`}
        id="drawer"
        aria-label="Front desk menu"
        aria-hidden={!open}
      >
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">Front Desk Portal</p>
          </div>
          <button
            type="button"
            className="icon-button"
            id="drawer-close-button"
            aria-label="Close menu"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        <ul className="drawer-list">
          {NAV_ITEMS.map(({ view, icon, label }) => (
            <li key={view}>
              <button
                type="button"
                className={`drawer-item ${activeView === view ? 'drawer-item--active' : ''}`}
                onClick={() => onNavigate(view)}
              >
                <Icon name={icon} />
                {label}
              </button>
            </li>
          ))}
        </ul>

        <ul className="drawer-list drawer-list--bottom">
          <li>
            <button
              type="button"
              className="drawer-item"
              id="logout-button"
              onClick={onLogout}
            >
              <Icon name="logout" />
              Log out
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

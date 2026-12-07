const NAV_ITEMS = [
  { id: 'sales', label: 'Sales and Trends', icon: '#icon-chart-line' },
  { id: 'peak', label: 'Peak Analytics', icon: '#icon-pulse' },
  { id: 'items', label: 'Most Ordered Items', icon: '#icon-trophy' },
  { id: 'report', label: 'Sales Report', icon: '#icon-report' },
  { id: 'inventory-report', label: 'Inventory Report', icon: '#icon-layers' },
  { id: 'transactions', label: 'Transactions', icon: '#icon-receipt' },
  { id: 'menu', label: 'Menu Management', icon: '#icon-utensils' },
  { id: 'tables', label: 'Table Configuration', icon: '#icon-table' },
  { id: 'staff', label: 'Manage Staff Accounts', icon: '#icon-users' },
];

export default function OwnerDrawer({
  isOpen,
  activeView,
  onSelectView,
  onClose,
  onRequestLogout,
}) {
  return (
    <>
      <div
        className="drawer-overlay"
        id="drawer-overlay"
        hidden={!isOpen}
        onClick={onClose}
      />
      <nav
        className={`drawer ${isOpen ? 'drawer--open' : ''}`}
        id="drawer"
        aria-label="Owner menu"
        aria-hidden={!isOpen}
      >
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">Owner Portal</p>
          </div>
          <button
            type="button"
            className="icon-button"
            id="drawer-close-button"
            aria-label="Close menu"
            onClick={onClose}
          >
            <svg className="icon"><use href="#icon-close" /></svg>
          </button>
        </div>
        <ul className="drawer-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`drawer-item ${activeView === item.id ? 'drawer-item--active' : ''}`}
                onClick={() => onSelectView(item.id)}
              >
                <svg className="icon"><use href={item.icon} /></svg>
                {item.label}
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
              onClick={onRequestLogout}
            >
              <svg className="icon"><use href="#icon-logout" /></svg>
              Log out
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

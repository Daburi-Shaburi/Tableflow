export default function OwnerTopbar({ onOpenMenu, userName = 'Cyrus' }) {
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-button"
        id="menu-button"
        aria-label="Open menu"
        onClick={onOpenMenu}
      >
        <svg className="icon"><use href="#icon-menu" /></svg>
      </button>
      <div className="topbar-title">
        <h1 id="page-title">UNLTD 199 Samgyupsal Korean Grill House</h1>
      </div>
      <div className="topbar-right">
        <div className="topbar-clock">
          <svg className="icon"><use href="#icon-clock" /></svg>
          <span id="topbar-clock">0:00:00 AM</span>
        </div>
        <div className="topbar-user">
          <svg className="icon"><use href="#icon-user" /></svg>
          <span>Hi, {userName}!</span>
        </div>
      </div>
    </header>
  );
}

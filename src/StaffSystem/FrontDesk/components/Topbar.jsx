import Icon from '../components/Icon';

export default function Topbar({ onMenuClick }) {
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-button"
        id="menu-button"
        aria-label="Open menu"
        onClick={onMenuClick}
      >
        <Icon name="menu" />
      </button>
      <div className="topbar-title">
        <h1 id="page-title">UNLTD 199 Samgyupsal Korean Grill House</h1>
      </div>
      <div className="topbar-right">
        <div className="topbar-clock">
          <Icon name="clock" />
          <span id="topbar-clock">00:00:00</span>
        </div>
        <div className="topbar-user">
          <Icon name="user" />
          <span>Hi, Kaiya!</span>
        </div>
      </div>
    </header>
  );
}

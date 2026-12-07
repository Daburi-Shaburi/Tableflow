import { useStaffHeader } from '../../Shared/useStaffHeader';

export default function OwnerTopbar({ onOpenMenu, user, userName }) {
  const { currentTime, firstName, roleLabel } = useStaffHeader(user, userName || 'Owner');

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
          <span id="topbar-clock">{currentTime}</span>
        </div>
        <div className="topbar-user">
          <svg className="icon"><use href="#icon-user" /></svg>
          <div className="topbar-user-info">
            <span className="topbar-user-name">Hi, {firstName}!</span>
            <span className="topbar-user-role">{roleLabel}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

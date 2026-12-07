import Icon from '../components/Icon';
import { useStaffHeader } from '../../Shared/useStaffHeader';

export default function Topbar({ user, onMenuClick }) {
  const { currentTime, firstName, roleLabel } = useStaffHeader(user, 'Front Desk');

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
          <span id="topbar-clock">{currentTime}</span>
        </div>
        <div className="topbar-user">
          <Icon name="user" />
          <div className="topbar-user-info">
            <span className="topbar-user-name">Hi, {firstName}!</span>
            <span className="topbar-user-role">{roleLabel}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

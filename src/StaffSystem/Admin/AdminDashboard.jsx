'use client';

import { useEffect, useState } from 'react';
import '../../style/frontdesk.css';
import '../../style/admin.css';
import '../../style/admin-responsive.css';
import StaffAccountsView from '../../StaffSystem/Shared/StaffAccountsView.jsx';
import { useStaffHeader } from '../Shared/useStaffHeader.js';

export default function AdminDashboard({ user, onLogout }) {
  const actorRole = String(user?.role || '').trim();
  const isOwner = actorRole.toLowerCase() === 'owner';

  const [activeView, setActiveView] = useState('staff'); // 'staff' | 'register'
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { currentTime, firstName: headerFirstName, roleLabel } = useStaffHeader(user, 'Admin');

  useEffect(() => {
    if (!drawerOpen) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const handleLogoutClick = () => {
    setDrawerOpen(false);
    onLogout?.();
  };

  return (
    <div className="fd-page admin-page">
      <svg className="icon-sprite" aria-hidden="true">
        <symbol id="icon-menu" viewBox="0 0 24 24">
          <path d="M3 6h18M3 12h18M3 18h18" />
        </symbol>
        <symbol id="icon-close" viewBox="0 0 24 24">
          <path d="M5 5l14 14M19 5L5 19" />
        </symbol>
        <symbol id="icon-check" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M7.8 12.3l3 3 5.5-6" />
        </symbol>
        <symbol id="icon-trash" viewBox="0 0 24 24">
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
        </symbol>
        <symbol id="icon-edit" viewBox="0 0 24 24">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
        </symbol>
        <symbol id="icon-user" viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
        </symbol>
        <symbol id="icon-users" viewBox="0 0 24 24">
          <circle cx="12" cy="8" r="3" />
          <circle cx="5.5" cy="10" r="2.2" />
          <circle cx="18.5" cy="10" r="2.2" />
          <path d="M6.5 19c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M1.5 17c0-2.2 1.6-3.8 4-3.8M22.5 17c0-2.2-1.6-3.8-4-3.8" />
        </symbol>
        <symbol id="icon-user-plus" viewBox="0 0 24 24">
          <circle cx="9" cy="8" r="4" />
          <path d="M2 20c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6" />
        </symbol>
        <symbol id="icon-logout" viewBox="0 0 24 24">
          <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
        </symbol>
        <symbol id="icon-clock" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </symbol>
        <symbol id="icon-info" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </symbol>
        <symbol id="icon-badge" viewBox="0 0 24 24">
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
          <path d="M8.5 12l2.5 2.5 4.5-5" />
        </symbol>
        <symbol id="icon-mail" viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </symbol>
        <symbol id="icon-phone" viewBox="0 0 24 24">
          <path d="M6 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" />
        </symbol>
        <symbol id="icon-lock" viewBox="0 0 24 24">
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </symbol>
        <symbol id="icon-at" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4" />
          <path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1" />
        </symbol>
        <symbol id="icon-eye" viewBox="0 0 24 24">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </symbol>
        <symbol id="icon-eye-off" viewBox="0 0 24 24">
          <path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.7A17 17 0 0 0 1.5 12S5.5 19 12 19a9.6 9.6 0 0 0 4.1-.9M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </symbol>
        <symbol id="icon-filter" viewBox="0 0 24 24">
          <path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
        </symbol>
        <symbol id="icon-calendar" viewBox="0 0 24 24">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </symbol>
        <symbol id="icon-pin" viewBox="0 0 24 24">
          <path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </symbol>
        <symbol id="icon-hash" viewBox="0 0 24 24">
          <path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16" />
        </symbol>
        <symbol id="icon-idcard" viewBox="0 0 24 24">
          <rect x="2.5" y="5" width="19" height="14" rx="2" />
          <circle cx="8.5" cy="11" r="2" />
          <path d="M5.5 16c.5-1.7 1.8-2.5 3-2.5s2.5.8 3 2.5M14 9.5h5M14 13h5" />
        </symbol>
        <symbol id="icon-contacts" viewBox="0 0 24 24">
          <rect x="5" y="3" width="15" height="18" rx="2" />
          <circle cx="12.5" cy="10" r="2.5" />
          <path d="M8.5 17c.6-2 2.2-3 4-3s3.4 1 4 3M2.5 8h2.5M2.5 12h2.5M2.5 16h2.5" />
        </symbol>
        <symbol id="icon-key" viewBox="0 0 24 24">
          <circle cx="8" cy="15" r="4" />
          <path d="M11 12l9-9M16 7l3 3M14 9l2 2" />
        </symbol>
        <symbol id="icon-shield" viewBox="0 0 24 24">
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
        </symbol>
      </svg>

      {/* TOP BAR */}
      <header className="topbar">
        <button
          type="button"
          className="icon-button"
          id="menu-button"
          aria-label="Open menu"
          onClick={() => setDrawerOpen(true)}
        >
          <svg className="icon">
            <use href="#icon-menu" />
          </svg>
        </button>
        <div className="topbar-title">
          <h1 id="page-title">UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="topbar-clock">
            <svg className="icon">
              <use href="#icon-clock" />
            </svg>
            <span id="topbar-clock">{currentTime}</span>
          </div>
          <div className="topbar-user">
            <svg className="icon">
              <use href="#icon-user" />
            </svg>
            <div className="topbar-user-info">
              <span className="topbar-user-name">Hi, {headerFirstName}!</span>
              <span className="topbar-user-role">{roleLabel}</span>
            </div>
          </div>
        </div>
      </header>

      {/* SIDEBAR DRAWER */}
      <div
        className="drawer-overlay"
        id="drawer-overlay"
        hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <nav
        className={`drawer ${drawerOpen ? 'drawer--open' : ''}`}
        id="drawer"
        aria-label="Admin menu"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer-header">
          <div>
            <p className="drawer-name">UNLTD 199</p>
            <p className="drawer-role">
              {isOwner ? 'Owner Portal' : 'Admin Portal'}
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            id="drawer-close-button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          >
            <svg className="icon">
              <use href="#icon-close" />
            </svg>
          </button>
        </div>
        <ul className="drawer-list">
          <li>
            <button
              type="button"
              className={`drawer-item ${
                activeView === 'staff' ? 'drawer-item--active' : ''
              }`}
              onClick={() => {
                setActiveView('staff');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon">
                <use href="#icon-users" />
              </svg>
              Manage Staff Accounts
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`drawer-item ${
                activeView === 'register' ? 'drawer-item--active' : ''
              }`}
              onClick={() => {
                setActiveView('register');
                setDrawerOpen(false);
              }}
            >
              <svg className="icon">
                <use href="#icon-user-plus" />
              </svg>
              Register Account
            </button>
          </li>
        </ul>
        <ul className="drawer-list drawer-list--bottom">
          <li>
            <button
              type="button"
              className="drawer-item"
              id="logout-button"
              onClick={handleLogoutClick}
            >
              <svg className="icon">
                <use href="#icon-logout" />
              </svg>
              Log out
            </button>
          </li>
        </ul>
      </nav>

      <main className="content">
        <StaffAccountsView
          user={user}
          isVisible={activeView === 'staff' || activeView === 'register'}
          activeSubView={activeView}
          onChangeSubView={setActiveView}
        />
      </main>
      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}

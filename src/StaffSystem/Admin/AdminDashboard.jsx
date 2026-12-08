'use client';

import { useEffect, useState } from 'react';
import '../../style/frontdesk.css';
import '../../style/owner.css';
import '../../style/owner-responsive.css';
import IconSprite from '../Owner/components/IconSprite.jsx';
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
    <div className="fd-page owner-page">
      <IconSprite />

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

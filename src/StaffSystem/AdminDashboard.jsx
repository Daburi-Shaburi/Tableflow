'use client';

import { useEffect, useMemo, useState } from 'react';
import './frontdesk.css';
import './admin.css';
import './admin-responsive.css';

function formatGmt8Time(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function getFullName(acc) {
  if (acc.full_name) return acc.full_name;
  return (
    [acc.first_name, acc.middle_name, acc.last_name].filter(Boolean).join(' ') ||
    '—'
  );
}

function getMobileNumber(acc) {
  return (
    acc.mobile_number ||
    acc.contact_number ||
    acc.phone_number ||
    acc.mobile ||
    acc.phone ||
    '—'
  );
}

function getEmail(acc) {
  return acc.email || acc.email_address || '—';
}

export default function AdminDashboard({ user, onLogout }) {
  const [activeView, setActiveView] = useState('staff'); // 'staff' | 'register'
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [currentTime, setCurrentTime] = useState(() => formatGmt8Time());
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [accountsError, setAccountsError] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  useEffect(() => {
    setCurrentTime(formatGmt8Time());
    const timer = setInterval(() => {
      setCurrentTime(formatGmt8Time());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadAccounts() {
      setLoadingAccounts(true);
      setAccountsError('');
      try {
        const res = await fetch('/api/admin/accounts', { cache: 'no-store' });
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          setAccountsError(data.message || 'Failed to load staff accounts.');
          setAccounts([]);
          return;
        }

        setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      } catch {
        if (active) {
          setAccountsError('Unable to reach server for staff accounts.');
        }
      } finally {
        if (active) {
          setLoadingAccounts(false);
        }
      }
    }

    loadAccounts();
    return () => {
      active = false;
    };
  }, []);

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

  const headerLastName = useMemo(() => {
    if (user?.lastName) return user.lastName;
    if (user?.last_name) return user.last_name;
    if (user?.name) {
      const parts = String(user.name).trim().split(/\s+/);
      return parts[parts.length - 1];
    }
    return 'Admin';
  }, [user]);

  const filteredAccounts = useMemo(() => {
    if (roleFilter === 'all') return accounts;
    return accounts.filter(
      (acc) =>
        String(acc.role || '').trim().toLowerCase() === roleFilter.toLowerCase()
    );
  }, [accounts, roleFilter]);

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
            <span>Hi, {headerLastName}!</span>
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
            <p className="drawer-role">Admin Portal</p>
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
        {/* MANAGE STAFF ACCOUNTS VIEW */}
        <div id="view-staff" hidden={activeView !== 'staff'}>
          <div className="page-head">
            <span className="page-icon">
              <svg className="icon">
                <use href="#icon-users" />
              </svg>
            </span>
            <div>
              <h2>Manage Staff Accounts</h2>
              <p>View, edit roles, and remove restaurant staff accounts.</p>
            </div>
            <div className="page-head-actions">
              <label className="filter" htmlFor="role-filter">
                <svg className="icon">
                  <use href="#icon-filter" />
                </svg>
                <span>Filter by Role</span>
              </label>
              <select
                className="select select--filter"
                id="role-filter"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="all">All Roles</option>
                <option value="Front Desk">Front Desk</option>
                <option value="Waiter">Waiter</option>
                <option value="Cashier">Cashier</option>
                <option value="Inventory Staff">Inventory Staff</option>
                <option value="Owner">Owner</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
          </div>

          <section className="panel panel--flush">
            {accountsError && (
              <p
                className="form-error"
                role="alert"
                style={{ margin: '12px 16px' }}
              >
                {accountsError}
              </p>
            )}
            <div className="table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Mobile Number</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th className="col-actions">Actions</th>
                  </tr>
                </thead>
                <tbody id="staff-body">
                  {loadingAccounts ? (
                    <tr>
                      <td colSpan={5}>Loading accounts...</td>
                    </tr>
                  ) : filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={5}>No accounts found.</td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc, index) => (
                      <tr key={acc.user_id ?? acc.account_id ?? acc.id ?? index}>
                        <td>{getFullName(acc)}</td>
                        <td>{getMobileNumber(acc)}</td>
                        <td>{getEmail(acc)}</td>
                        <td>{acc.role || '—'}</td>
                        <td className="col-actions" />
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="pill" id="staff-count-pill">
                {loadingAccounts
                  ? 'Loading...'
                  : `${filteredAccounts.length} ${
                      filteredAccounts.length === 1 ? 'account' : 'accounts'
                    }`}
              </span>
              <button
                type="button"
                className="button button--primary button--small"
                id="go-register"
                onClick={() => setActiveView('register')}
              >
                <svg className="icon">
                  <use href="#icon-user-plus" />
                </svg>
                New account
              </button>
            </div>
          </section>
        </div>

        {/* REGISTER ACCOUNT VIEW */}
        <div id="view-register" hidden={activeView !== 'register'}>
          <div className="page-head">
            <span className="page-icon">
              <svg className="icon">
                <use href="#icon-user-plus" />
              </svg>
            </span>
            <div>
              <h2>New Employee Account</h2>
              <p>Create a login for a restaurant staff member.</p>
            </div>
          </div>

          <section className="panel">
            <form
              id="register-form"
              noValidate
              autoComplete="off"
              onSubmit={(e) => e.preventDefault()}
            >
              <section className="form-section">
                <h3 className="form-section-title">
                  <svg className="icon">
                    <use href="#icon-idcard" />
                  </svg>
                  Personal Information
                </h3>
                <div className="form-grid">
                  <div className="field field--third" data-field="firstName">
                    <label htmlFor="reg-first">First Name</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-user" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="reg-first"
                        maxLength={30}
                        placeholder="e.g. Juan"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--third" data-field="middleName">
                    <label htmlFor="reg-middle">
                      Middle Name <span className="label-hint">(optional)</span>
                    </label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-user" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="reg-middle"
                        maxLength={30}
                        placeholder="e.g. Santos"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--third" data-field="lastName">
                    <label htmlFor="reg-last">Last Name</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-user" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="reg-last"
                        maxLength={30}
                        placeholder="e.g. Dela Cruz"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--third" data-field="birthday">
                    <label htmlFor="reg-birthday">Birthday</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-calendar" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="date"
                        id="reg-birthday"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--sixth" data-field="age">
                    <label htmlFor="reg-age">Age</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-hash" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="reg-age"
                        readOnly
                        tabIndex={-1}
                        placeholder="Auto"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--half" data-field="address">
                    <label htmlFor="reg-address">Address</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-pin" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="reg-address"
                        maxLength={120}
                        placeholder="e.g. 1234 Taft Ave, Malate, Manila"
                      />
                    </div>
                    <p className="field-error" />
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3 className="form-section-title">
                  <svg className="icon">
                    <use href="#icon-contacts" />
                  </svg>
                  Contact Details
                </h3>
                <div className="form-grid">
                  <div className="field field--half" data-field="email">
                    <label htmlFor="reg-email">Email Address</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-mail" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="email"
                        id="reg-email"
                        maxLength={80}
                        placeholder="name@gmail.com"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--half" data-field="mobile">
                    <label htmlFor="reg-mobile">Mobile Phone</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-phone" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="tel"
                        id="reg-mobile"
                        inputMode="numeric"
                        maxLength={11}
                        placeholder="09XXXXXXXXX"
                      />
                    </div>
                    <p className="field-error" />
                  </div>
                </div>
              </section>

              <section className="form-section">
                <h3 className="form-section-title">
                  <svg className="icon">
                    <use href="#icon-key" />
                  </svg>
                  Account Access &amp; Security
                </h3>
                <div className="form-grid">
                  <div className="field field--third" data-field="role">
                    <label htmlFor="reg-role">Role</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-shield" />
                      </svg>
                      <select
                        className="select has-icon"
                        id="reg-role"
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Select Role
                        </option>
                        <option>Front Desk</option>
                        <option>Waiter</option>
                        <option>Cashier</option>
                        <option>Inventory Staff</option>
                        <option>Owner</option>
                      </select>
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--third" data-field="username">
                    <label htmlFor="reg-username">Username</label>
                    <div className="input-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-at" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="text"
                        id="reg-username"
                        maxLength={30}
                        placeholder="e.g. juan.delacruz"
                        autoCapitalize="off"
                      />
                    </div>
                    <p className="field-error" />
                  </div>

                  <div className="field field--third" data-field="password">
                    <label htmlFor="reg-password">Password</label>
                    <div className="input-wrap password-wrap">
                      <svg className="icon input-icon">
                        <use href="#icon-lock" />
                      </svg>
                      <input
                        className="input has-icon"
                        type="password"
                        id="reg-password"
                        maxLength={40}
                        placeholder="Create a password"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        id="password-toggle"
                        aria-label="Show password"
                      >
                        <svg className="icon">
                          <use id="password-toggle-icon" href="#icon-eye" />
                        </svg>
                      </button>
                    </div>
                    <ul className="pw-rules" id="pw-rules" hidden>
                      <li data-rule="length" />
                      <li data-rule="upper" />
                      <li data-rule="lower" />
                      <li data-rule="number" />
                      <li data-rule="special" />
                    </ul>
                    <p className="field-error" />
                  </div>
                </div>
              </section>

              <div className="form-actions">
                <button
                  type="button"
                  className="button button--outline"
                  id="register-cancel"
                  onClick={() => setActiveView('staff')}
                >
                  Cancel
                </button>
                <button type="submit" className="button button--primary">
                  <svg className="icon">
                    <use href="#icon-user-plus" />
                  </svg>
                  Register Account
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}
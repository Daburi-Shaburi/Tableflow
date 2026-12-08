'use client';

import { useEffect, useState } from 'react';
import LoginView from '../../StaffSystem/LoginView';
import AdminDashboard from '../../StaffSystem/Admin/AdminDashboard';
import WaiterDashboard from '../../StaffSystem/Waiter/WaiterDashboard';
import FrontDeskDashboard from '../../StaffSystem/FrontDesk/view/FrontDeskDashboard';
import OwnerDashboard from '../../StaffSystem/Owner/OwnerDashboard';
import InventoryDashboard from '../../StaffSystem/InventoryStaff/InventoryDashboard';
import CashierDashboard from '../../StaffSystem/Cashier/CashierDashboard';

const SESSION_STORAGE_KEY = 'tf_staff_tab_user';

const ROLE_TAB_TITLES = {
  owner: 'Owner | UNLTD199',
  admin: 'Admin | UNLTD199',
  frontdesk: 'Front Desk | UNLTD199',
  waiter: 'Waiter | UNLTD199',
  cashier: 'Cashier | UNLTD199',
  inventory: 'Inventory Staff | UNLTD199',
};

function normalizeRole(rawRole) {
  const key = String(rawRole || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

  if (key === 'admin' || key === 'administrator') return 'admin';
  if (key === 'owner') return 'owner';
  if (key === 'waiter') return 'waiter';
  if (key === 'frontdesk') return 'frontdesk';
  if (key === 'inventory' || key === 'inventorystaff') return 'inventory';
  if (key === 'cashier') return 'cashier';
  return null;
}

export default function StaffPage() {
  const [currentUser, setCurrentUser] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  // Label browser tab by active staff role (e.g., "Owner | UNLTD199")
  useEffect(() => {
    if (!currentUser) {
      document.title = 'Login | UNLTD199';
      return;
    }
    const key = normalizeRole(currentUser.role);
    document.title = ROLE_TAB_TITLES[key] || `${currentUser.role || 'Staff'} | UNLTD199`;
  }, [currentUser]);

  // Restore staff login from per-tab sessionStorage or HttpOnly session cookie after hydration
  useEffect(() => {
    let ignore = false;
    async function restoreSession() {
      try {
        let parsed = null;
        try {
          const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
          parsed = raw ? JSON.parse(raw) : null;
        } catch {
          parsed = null;
        }

        const headers = {};
        if (parsed?.authToken) {
          headers['Authorization'] = `Bearer ${parsed.authToken}`;
        }

        const res = await fetch('/api/auth/me', {
          headers,
          credentials: 'include',
          cache: 'no-store',
        });

        if (!ignore && res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data?.user) {
            const restored = {
              ...(parsed || {}),
              ...data.user,
              authToken: data.user.authToken || parsed?.authToken || '',
            };
            try {
              window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(restored));
            } catch {
              // Ignore storage quota errors
            }
            setCurrentUser(restored);
          }
        } else if (!ignore && (res.status === 401 || res.status === 403 || res.status === 404)) {
          try {
            window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
        } else if (!ignore && parsed?.authToken && parsed?.role) {
          // Transient server/network issue: keep existing tab session instead of kicking back to login
          setCurrentUser(parsed);
        }
      } catch {
        // Ignore storage / network errors
      } finally {
        if (!ignore) setHydrated(true);
      }
    }
    restoreSession();
    return () => {
      ignore = true;
    };
  }, []);

  if (!hydrated) {
    return null;
  }

  if (!currentUser) {
    return (
      <LoginView
        onLoginSuccess={(user) => {
          try {
            window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
          } catch {
            // Ignore storage quota errors
          }
          setCurrentUser(user);
        }}
      />
    );
  }

  const roleKey = normalizeRole(currentUser.role);
  const handleLogout = async () => {
    try {
      const headers = {};
      if (currentUser?.authToken) {
        headers['Authorization'] = `Bearer ${currentUser.authToken}`;
      }
      await fetch('/api/auth/logout', { method: 'POST', headers });
    } catch {
      // Ignore network errors during logout cleanup
    }
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setCurrentUser(null);
  };

  switch (roleKey) {
    case 'admin':
      return <AdminDashboard user={currentUser} onLogout={handleLogout} />;
    case 'owner':
      return <OwnerDashboard user={currentUser} onLogout={handleLogout} />;
    case 'waiter':
      return <WaiterDashboard user={currentUser} onLogout={handleLogout} />;
    case 'frontdesk':
      return <FrontDeskDashboard user={currentUser} onLogout={handleLogout} />;
    case 'inventory':
      return <InventoryDashboard user={currentUser} onLogout={handleLogout} />;
    case 'cashier':
      return (
        <CashierDashboard
          user={currentUser}
          staffId={currentUser.staffId ?? null}
          onLogout={handleLogout}
        />
      );
    default:
      return (
        <div style={{ padding: '24px' }}>
          <p>Unrecognized role: {String(currentUser.role || 'None')}</p>
          <button type="button" onClick={handleLogout}>
            Back to Login
          </button>
        </div>
      );
  }
}

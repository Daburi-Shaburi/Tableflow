'use client';

import { useState } from 'react';
import LoginView from '../../StaffSystem/LoginView';
import AdminDashboard from '../../StaffSystem/Admin/AdminDashboard';
import WaiterDashboard from '../../StaffSystem/Waiter/WaiterDashboard';
import FrontDeskDashboard from '../../StaffSystem/FrontDesk/view/FrontDeskDashboard';
import OwnerDashboard from '../../StaffSystem/Owner/OwnerDashboard';
import InventoryDashboard from '../../StaffSystem/InventoryStaff/InventoryDashboard';
import CashierDashboard from '../../StaffSystem/Cashier/CashierDashboard';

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

  if (!currentUser) {
    return (
      <LoginView
        onLoginSuccess={(user) => {
          setCurrentUser(user);
        }}
      />
    );
  }

  const roleKey = normalizeRole(currentUser.role);
  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout cleanup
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
      return <CashierDashboard user={currentUser} onLogout={handleLogout} />;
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
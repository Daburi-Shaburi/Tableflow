import { useState } from 'react';
import Queue from './Queuing/Queue.jsx';
import QueueViewStep from './QueueDisplay/QueueViewStep.jsx';
import LoginView from './StaffSystem/LoginView.jsx';
import AdminDashboard from './StaffSystem/Admin/AdminDashboard.jsx';
import WaiterDashboard from './StaffSystem/Waiter/WaiterDashboard.jsx';
import FrontDeskDashboard from './StaffSystem/FrontDesk/FrontDeskDashboard.jsx';
import OwnerDashboard from './StaffSystem/Owner/OwnerDashboard.jsx';
import InventoryDashboard from './StaffSystem/InventoryStaff/InventoryDashboard.jsx';
import CashierDashboard from './StaffSystem/Cashier/CashierDashboard.jsx';
import TablesideOrderView from './TablesideOrder/TablesideOrderView.jsx';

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

export default function App() {
  const path = window.location.pathname;
  const [currentUser, setCurrentUser] = useState(null);

  if (path === '/display') {
    return <QueueViewStep nowServing="A-001" nextNumber="A-002" />;
  }

  // Matches /table1, /table2, /table3, etc.
  const tableMatch = path.match(/^\/table(\d+)$/i);
  if (tableMatch) {
    const tableNum = Number(tableMatch[1]);
    return <TablesideOrderView tableNumber={tableNum} />;
  }

  if (path === '/staff') {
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
    const handleLogout = () => setCurrentUser(null);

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

  return <Queue />;
}

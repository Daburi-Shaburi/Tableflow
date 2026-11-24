'use client';

import { useState } from 'react';
import '../../style/owner.css';
import '../../style/owner-responsive.css';
import StaffAccountsView from '../../StaffSystem/Shared/StaffAccountsView.jsx';

import IconSprite from './components/IconSprite';
import OwnerTopbar from './components/OwnerTopbar';
import OwnerDrawer from './components/OwnerDrawer';
import LogoutModal from './components/LogoutModal';

import SalesTrendsView from './views/SalesTrendsView';
import PeakAnalyticsView from './views/PeakAnalyticsView';
import MostOrderedItemsView from './views/MostOrderedItemsView';
import SalesReportView from './views/SalesReportView';
import TransactionsView from './views/TransactionsView';
import MenuManagementView from './views/MenuManagementView';
import TableConfigView from './views/TableConfigView';
import BackupRestoreView from './views/BackupRestoreView';

export default function OwnerDashboard({ user, onLogout }) {
  const [activeView, setActiveView] = useState('sales');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const userName = user?.full_name || user?.name || user?.username || 'Owner';
  const ownerUser = {
    ...(user || {}),
    role: user?.role || 'Owner',
  };

  return (
    <div className="fd-page owner-page">
      <IconSprite />

      <OwnerTopbar
        userName={userName}
        onOpenMenu={() => setDrawerOpen(true)}
      />

      <OwnerDrawer
        isOpen={drawerOpen}
        activeView={activeView}
        onSelectView={(viewId) => {
          setActiveView(viewId);
          setDrawerOpen(false);
        }}
        onClose={() => setDrawerOpen(false)}
        onRequestLogout={() => {
          setDrawerOpen(false);
          setLogoutModalOpen(true);
        }}
      />

      <main className="content">
        <SalesTrendsView isVisible={activeView === 'sales'} />
        <PeakAnalyticsView isVisible={activeView === 'peak'} />
        <MostOrderedItemsView isVisible={activeView === 'items'} />
        <SalesReportView isVisible={activeView === 'report'} />
        <TransactionsView isVisible={activeView === 'transactions'} />
        <MenuManagementView isVisible={activeView === 'menu'} />
        <TableConfigView user={ownerUser} isVisible={activeView === 'tables'} />
        <BackupRestoreView isVisible={activeView === 'backup'} />
        <StaffAccountsView user={ownerUser} isVisible={activeView === 'staff'} />
      </main>

      <LogoutModal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        onConfirm={() => {
          setLogoutModalOpen(false);
          if (onLogout) onLogout();
        }}
      />

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}
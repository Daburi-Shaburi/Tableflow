import { useState } from 'react';
import '../../../style/frontdesk.css';
import '../../../style/frontdesk-responsive.css';

import IconSprite from '../components/IconSprite';
import Topbar from '../components/Topbar';
import Drawer from '../components/Drawer';
import DashboardView from '../view/DashboardView';
import QueuesView from '../view/QueuesView';
import TimersView from '../view/TimersView';
import Modals from '../components/Modals';
import useWaitingQueue from '../hooks/useWaitingQueue';
import useTables from '../hooks/useTables';

export default function FrontDeskDashboard({ user, onLogout }) {
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'queues' | 'timers'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'queue-info' | 'assign' | 'confirm-assign' | 'confirm' | 'remove'
  const [selectedQueue, setSelectedQueue] = useState(null);

  const { queue, loading, error, refresh: refreshQueue } = useWaitingQueue();
  const {
    tables,
    refresh: refreshTables,
    markBilling,
    closeTable,
  } = useTables(user);

  const navigate = (view) => {
    setActiveView(view);
    setDrawerOpen(false);
  };

  const logout = () => {
    setDrawerOpen(false);
    if (onLogout) onLogout();
  };

  const handleSelectQueue = (q) => {
    setSelectedQueue(q);
    setActiveModal('queue-info');
  };

  return (
    <div className="fd-page">
      <IconSprite />

      <Topbar user={user} onMenuClick={() => setDrawerOpen(true)} />

      <Drawer
        open={drawerOpen}
        activeView={activeView}
        onNavigate={navigate}
        onClose={() => setDrawerOpen(false)}
        onLogout={logout}
      />

      <main className="content">
        <DashboardView
          hidden={activeView !== 'dashboard'}
          onNavigate={setActiveView}
          queue={queue}
          tables={tables}
        />
        <QueuesView
          hidden={activeView !== 'queues'}
          queue={queue}
          loading={loading}
          error={error}
          onSelectQueue={handleSelectQueue}
          tables={tables}
        />
        <TimersView
          hidden={activeView !== 'timers'}
          tables={tables}
          onBilling={markBilling}
          onRelease={closeTable}
        />
      </main>

      <Modals
        user={user}
        activeModal={activeModal}
        setActiveModal={setActiveModal}
        selectedQueue={selectedQueue}
        waitingQueue={queue}
        tables={tables}
        onQueueChanged={refreshQueue}
        onTablesChanged={refreshTables}
      />

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}

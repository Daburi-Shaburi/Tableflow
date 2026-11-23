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

export default function FrontDeskDashboard({ onLogout }) {
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'queues' | 'timers'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'queue-info' | 'assign' | 'confirm-assign' | 'confirm' | 'remove'

  const navigate = (view) => {
    setActiveView(view);
    setDrawerOpen(false);
  };

  const logout = () => {
    setDrawerOpen(false);
    if (onLogout) onLogout();
  };

  return (
    <div className="fd-page">
      <IconSprite />

      <Topbar onMenuClick={() => setDrawerOpen(true)} />

      <Drawer
        open={drawerOpen}
        activeView={activeView}
        onNavigate={navigate}
        onClose={() => setDrawerOpen(false)}
        onLogout={logout}
      />

      <main className="content">
        <DashboardView hidden={activeView !== 'dashboard'} onNavigate={setActiveView} />
        <QueuesView hidden={activeView !== 'queues'} />
        <TimersView hidden={activeView !== 'timers'} />
      </main>

      <Modals activeModal={activeModal} setActiveModal={setActiveModal} />

      <div className="toast-stack" id="toast-stack" aria-live="polite" />
    </div>
  );
}

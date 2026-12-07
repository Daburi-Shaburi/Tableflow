import { useCallback, useEffect, useState } from 'react';
import '../../../style/frontdesk.css';
import '../../../style/frontdesk-responsive.css';

import IconSprite from '../components/IconSprite';
import Icon from '../components/Icon';
import Topbar from '../components/Topbar';
import Drawer from '../components/Drawer';
import DashboardView from '../view/DashboardView';
import QueuesView from '../view/QueuesView';
import TimersView from '../view/TimersView';
import TableLinksView from '../view/TableLinksView';
import Modals from '../components/Modals';
import useWaitingQueue from '../hooks/useWaitingQueue';
import useTables from '../hooks/useTables';
import { supabase } from '../lib/supabase/client';

export default function FrontDeskDashboard({ user, onLogout }) {
  const [activeView, setActiveView] = useState('dashboard'); // 'dashboard' | 'queues' | 'timers' | 'links'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // null | 'queue-info' | 'assign' | 'confirm-assign' | 'confirm' | 'remove' | 'session-qr'
  const [selectedQueue, setSelectedQueue] = useState(null);
  const [calledQueue, setCalledQueue] = useState(null);
  const [pingingQueueId, setPingingQueueId] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const { queue, loading, error, refresh: refreshQueue } = useWaitingQueue();
  const {
    tables,
    refresh: refreshTables,
    markBilling,
    closeTable,
  } = useTables(user);

  const showToast = useCallback((message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3500);
  }, []);

  const refreshCalledQueue = useCallback(async () => {
    try {
      const res = await fetch('/api/queue/display', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCalledQueue(data.nowCalling || null);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const authToken = user?.authToken;

  useEffect(() => {
    let ignore = false;
    async function syncCalled() {
      try {
        const res = await fetch('/api/queue/display', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!ignore && res.ok) {
          setCalledQueue(data.nowCalling || null);
        }
      } catch {
        // Non-fatal
      }
    }
    syncCalled();
    return () => {
      ignore = true;
    };
  }, [queue]);

  const handlePingQueue = useCallback(
    async (q) => {
      if (!q?.queue_id || pingingQueueId) return false;
      setPingingQueueId(q.queue_id);

      try {
        const headers = {};
        if (authToken) {
          headers['Authorization'] = `Bearer ${authToken}`;
        }

        const res = await fetch(`/api/queue/${q.queue_id}/ping`, {
          method: 'POST',
          headers,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.message || `Could not ping ${q.queue_number}.`);
          return false;
        }

        setCalledQueue(data.called || null);
        showToast(
          `Pinged ${q.queue_number}${q.customer_name ? ` (${q.customer_name})` : ''} on Queue Display`
        );

        // Instant broadcast so any open /queue-display monitor chimes immediately
        try {
          const ch = supabase.channel('queue-display-live');
          ch.subscribe((status) => {
            if (status === 'SUBSCRIBED') {
              ch.send({
                type: 'broadcast',
                event: 'queue-ping',
                payload: {
                  queue_id: q.queue_id,
                  called_at: data.called?.called_at,
                  called: data.called || null,
                },
              }).finally(() => {
                setTimeout(() => supabase.removeChannel(ch), 300);
              });
            }
          });
        } catch {
          // Polling fallback on /queue-display handles updates even if broadcast fails
        }

        return true;
      } catch (err) {
        console.error('Ping customer failed:', err);
        alert(`Could not ping ${q.queue_number}.`);
        return false;
      } finally {
        setPingingQueueId(null);
      }
    },
    [pingingQueueId, authToken, showToast]
  );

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
          calledQueue={calledQueue}
          pingingQueueId={pingingQueueId}
          onPingQueue={handlePingQueue}
          onSelectQueue={handleSelectQueue}
          tables={tables}
        />
        <TimersView
          hidden={activeView !== 'timers'}
          tables={tables}
          onBilling={markBilling}
          onRelease={closeTable}
        />
        <TableLinksView
          hidden={activeView !== 'links'}
          user={user}
          tables={tables}
          onTablesChanged={refreshTables}
        />
      </main>

      <Modals
        user={user}
        activeModal={activeModal}
        setActiveModal={setActiveModal}
        selectedQueue={selectedQueue}
        waitingQueue={queue}
        tables={tables}
        calledQueue={calledQueue}
        pingingQueueId={pingingQueueId}
        onPingQueue={handlePingQueue}
        onQueueChanged={() => {
          refreshQueue();
          refreshCalledQueue();
        }}
        onTablesChanged={refreshTables}
      />

      <div className="toast-stack" id="toast-stack" aria-live="polite">
        {toastMessage && (
          <div className="toast toast--success">
            <span className="toast-icon">
              <Icon name="bell" />
            </span>
            <span className="toast-text">{toastMessage}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss"
              onClick={() => setToastMessage(null)}
            >
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

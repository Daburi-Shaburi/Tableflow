'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase/client';
import './style.css';
import './responsive.css';

export default function QueueViewStep({
  nowServing: propNowServing,
  nextNumber: propNextNumber,
} = {}) {
  const [liveState, setLiveState] = useState({
    nowServing: '---',
    nextNumber: '---',
  });

  const loadDisplay = useCallback(async () => {
    try {
      const res = await fetch('/api/queue/display', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return;

      setLiveState({
        nowServing: data.nowCalling?.queue_number || '---',
        nextNumber: data.upNext?.queue_number || '---',
      });
    } catch (err) {
      console.error('QueueViewStep fetch error:', err);
    }
  }, []);

  useEffect(() => {
    if (propNowServing !== undefined && propNextNumber !== undefined) return;

    let ignore = false;
    const safeLoad = () => {
      if (!ignore) loadDisplay();
    };

    safeLoad();

    const channel = supabase
      .channel('queue-view-step-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tbl_queue' }, safeLoad)
      .on('broadcast', { event: 'queue-ping' }, (msg) => {
        if (ignore) return;
        const incoming = msg?.payload?.called;
        if (incoming?.queue_number) {
          setLiveState((prev) => ({ ...prev, nowServing: incoming.queue_number }));
        }
        safeLoad();
      })
      .subscribe();

    const poll = setInterval(safeLoad, 2500);

    return () => {
      ignore = true;
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [loadDisplay, propNowServing, propNextNumber]);

  const nowServing = propNowServing ?? liveState.nowServing;
  const nextNumber = propNextNumber ?? liveState.nextNumber;

  return (
    <main className="kiosk-screen">
      <div className="logo-area">
        <img
          className="logo-image"
          src="/logo.png"
          alt="UNLTD 199 Samgyupsal Korean Grill House"
        />
        <div className="logo-fallback">
          UNLTD 199<small>Samgyupsal Korean Grill House</small>
        </div>
      </div>

      <h1 className="screen-title screen-title--large screen-title--tight">
        Customer Queue View
      </h1>

      <div className="title-divider">
        <svg
          viewBox="0 0 84 52"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="42" cy="12" r="7" />
          <path d="M28 40c0-9 6-15 14-15s14 6 14 15z" />
          <circle cx="16" cy="20" r="6" />
          <path d="M3 44c0-8 5-13 13-13" />
          <circle cx="68" cy="20" r="6" />
          <path d="M81 44c0-8-5-13-13-13" />
        </svg>
      </div>

      <section className="card queue-view-card">
        <div className="card-header">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="7" r="4.5" />
            <path d="M3 21c0-5 4-8 9-8s9 3 9 8z" />
          </svg>
          <span>Now Serving</span>
        </div>

        <div className="card-body">
          <div className="number-box now-serving-number">{nowServing}</div>
          <p className="now-serving-hint">
            Please wait for your number to be called.
          </p>
        </div>
      </section>

      <section className="next-in-queue">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v6l4 2" />
        </svg>

        <div className="next-in-queue-text">
          <div className="next-in-queue-title">Next in Queue</div>
          <div className="next-in-queue-hint">
            Your number will be called next.
          </div>
        </div>

        <div className="number-box next-number">{nextNumber}</div>
      </section>
    </main>
  );
}

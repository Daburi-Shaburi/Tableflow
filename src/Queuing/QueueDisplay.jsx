'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase/client';
import './queue-display.css';

function playCallChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 659.25, start: 0, dur: 0.28 }, // E5
      { freq: 523.25, start: 0.24, dur: 0.45 }, // C5
    ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.05);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay errors until user interacts with the page
  }
}

function formatClock(date) {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila',
  });
}

export default function QueueDisplay() {
  const [displayData, setDisplayData] = useState({
    nowCalling: null,
    upNext: null,
    upcoming: [],
    totalWaiting: 0,
  });
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFlashing, setIsFlashing] = useState(false);
  const [clockText, setClockText] = useState('');

  const lastPingSigRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const initial = setTimeout(() => {
      setClockText(formatClock(new Date()));
    }, 0);
    const tick = setInterval(() => {
      setClockText(formatClock(new Date()));
    }, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(tick);
    };
  }, []);

  const loadDisplay = useCallback(async () => {
    try {
      const res = await fetch('/api/queue/display', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return;

      const nextCalling = data.nowCalling || null;
      const pingSig = nextCalling
        ? `${nextCalling.queue_id}:${nextCalling.ping_count || 1}:${nextCalling.called_at || ''}`
        : null;

      if (pingSig && lastPingSigRef.current !== null && pingSig !== lastPingSigRef.current) {
        setIsFlashing(true);
        setTimeout(() => setIsFlashing(false), 3200);
        if (soundEnabledRef.current) {
          playCallChime();
        }
      }
      lastPingSigRef.current = pingSig || '';

      setDisplayData({
        nowCalling: nextCalling,
        upNext: data.upNext || null,
        upcoming: Array.isArray(data.upcoming) ? data.upcoming : [],
        totalWaiting: Number(data.totalWaiting) || 0,
      });
    } catch (err) {
      console.error('Queue display fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    const safeLoad = () => {
      if (!ignore) loadDisplay();
    };

    safeLoad();

    // Realtime updates from both tbl_queue DB changes and instant Front Desk ping broadcasts
    const channel = supabase
      .channel('queue-display-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tbl_queue' },
        safeLoad
      )
      .on('broadcast', { event: 'queue-ping' }, (msg) => {
        if (ignore) return;
        const incoming = msg?.payload?.called;
        if (incoming?.queue_id) {
          const pingSig = `${incoming.queue_id}:${incoming.ping_count || 1}:${incoming.called_at || ''}`;
          if (pingSig !== lastPingSigRef.current) {
            lastPingSigRef.current = pingSig;
            setIsFlashing(true);
            setTimeout(() => setIsFlashing(false), 3200);
            if (soundEnabledRef.current) {
              playCallChime();
            }
          }
          setDisplayData((prev) => ({
            ...prev,
            nowCalling: incoming,
          }));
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
  }, [loadDisplay]);

  const { nowCalling, upNext, upcoming, totalWaiting } = displayData;

  return (
    <div className="qdisplay-screen">
      <header className="qdisplay-topbar">
        <div className="qdisplay-brand">
          <span className="qdisplay-brand-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2c.7 3.2 4.8 5.2 4.8 10a4.8 4.8 0 0 1-9.6 0c0-1.8.8-3.2 2-4.2.1 1.2.6 2 1.5 2.5C10.5 7.5 11 4.4 12 2z" />
            </svg>
          </span>
          <div>
            <h1 className="qdisplay-title">UNLTD 199</h1>
            <p className="qdisplay-subtitle">Samgyupsal Korean Grill House · Queue Monitor</p>
          </div>
        </div>

        <div className="qdisplay-topbar-right">
          {clockText && <span className="qdisplay-clock">{clockText}</span>}
          <button
            type="button"
            className={`qdisplay-sound-btn ${soundEnabled ? 'qdisplay-sound-btn--on' : ''}`}
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playCallChime();
            }}
            title={soundEnabled ? 'Mute call chime' : 'Enable call chime'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {soundEnabled ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <path d="M23 9l-6 6M17 9l6 6" />
              )}
            </svg>
            <span>{soundEnabled ? 'Chime On' : 'Muted'}</span>
          </button>
        </div>
      </header>

      <main className="qdisplay-main">
        {/* NOW CALLING HERO PANEL */}
        <section
          className={`qdisplay-card qdisplay-calling-card ${isFlashing ? 'qdisplay-calling-card--flash' : ''}`}
          aria-live="assertive"
        >
          <div className="qdisplay-card-header qdisplay-card-header--calling">
            <span className={`qdisplay-live-dot ${nowCalling ? 'qdisplay-live-dot--active' : ''}`} />
            <span>NOW CALLING</span>
          </div>

          <div className="qdisplay-calling-body">
            {loading ? (
              <p className="qdisplay-empty-text">Loading queue...</p>
            ) : nowCalling ? (
              <>
                <div className="qdisplay-now-box">
                  <span className="qdisplay-now-number">{nowCalling.queue_number}</span>
                </div>

                {nowCalling.customer_name && (
                  <p className="qdisplay-now-name">{nowCalling.customer_name}</p>
                )}

                <div className="qdisplay-now-meta">
                  <span>
                    {nowCalling.pax} {Number(nowCalling.pax) === 1 ? 'Guest' : 'Guests'}
                  </span>
                  {nowCalling.ping_count > 1 && (
                    <span className="qdisplay-ping-tag">Ping #{nowCalling.ping_count}</span>
                  )}
                </div>

                <p className="qdisplay-call-instruction">
                  Please proceed to the Front Desk to be seated.
                </p>
              </>
            ) : (
              <div className="qdisplay-standby">
                <div className="qdisplay-now-box qdisplay-now-box--idle">
                  <span className="qdisplay-now-number">—</span>
                </div>
                <p className="qdisplay-standby-msg">
                  {totalWaiting > 0
                    ? 'Waiting for Front Desk to call the next party.'
                    : 'No parties currently waiting in queue.'}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* UP NEXT & WAITING LINE PANEL */}
        <section className="qdisplay-card qdisplay-next-card" aria-live="polite">
          <div className="qdisplay-card-header qdisplay-card-header--next">
            <span>UP NEXT</span>
            <span className="qdisplay-count-pill">
              {totalWaiting} {totalWaiting === 1 ? 'party' : 'parties'} waiting
            </span>
          </div>

          <div className={`qdisplay-next-body ${!upNext && upcoming.length === 0 ? 'qdisplay-next-body--empty' : ''}`}>
            {upNext ? (
              <div className="qdisplay-upnext-hero">
                <span className="qdisplay-upnext-badge">NEXT IN LINE</span>
                <div className="qdisplay-upnext-row">
                  <span className="qdisplay-upnext-number">{upNext.queue_number}</span>
                  <div className="qdisplay-upnext-info">
                    {upNext.customer_name && (
                      <strong className="qdisplay-upnext-name">{upNext.customer_name}</strong>
                    )}
                    <span className="qdisplay-upnext-pax">
                      {upNext.pax} {Number(upNext.pax) === 1 ? 'guest' : 'guests'}
                    </span>
                  </div>
                </div>
                <p className="qdisplay-upnext-hint">Please stay nearby — you are up next!</p>
              </div>
            ) : (
              <div className="qdisplay-upnext-empty">
                <span className="qdisplay-upnext-empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="3" />
                    <circle cx="5.5" cy="10" r="2.2" />
                    <circle cx="18.5" cy="10" r="2.2" />
                    <path d="M6.5 19c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5" />
                  </svg>
                </span>
                <strong>Queue is clear</strong>
                <p>No other parties waiting in line right now.</p>
              </div>
            )}

            {upcoming.length > 0 && (
              <div className="qdisplay-upcoming-section">
                <h2 className="qdisplay-upcoming-title">Also Waiting</h2>
                <ul className="qdisplay-upcoming-list">
                  {upcoming.map((item, idx) => (
                    <li key={item.queue_id} className="qdisplay-upcoming-item">
                      <span className="qdisplay-upcoming-pos">#{idx + 2}</span>
                      <strong className="qdisplay-upcoming-num">{item.queue_number}</strong>
                      <span className="qdisplay-upcoming-name">
                        {item.customer_name || 'Guest'}
                      </span>
                      <span className="qdisplay-upcoming-pax">{item.pax} pax</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="qdisplay-footer">
        Need a queue number? Please get a ticket at the Queue Kiosk.
      </footer>
    </div>
  );
}

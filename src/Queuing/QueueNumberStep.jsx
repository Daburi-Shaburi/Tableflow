import { useEffect, useState } from 'react';

export default function QueueNumberStep({
  queueNumber = 'A-000',
  waitTime = '-- min',
  onFinished,
}) {
  const [secondsLeft, setSecondsLeft] = useState(10);

  useEffect(() => {
    if (secondsLeft <= 0) {
      if (onFinished) onFinished();
      return;
    }

    const timer = setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [secondsLeft, onFinished]);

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

      <h1 className="screen-title screen-title--large">Your Queue Number</h1>

      <section className="card queue-number-card">
        <div className="card-header">Please keep this number</div>

        <div className="card-body">
          <div className="queue-number-text">{queueNumber}</div>

          <div className="wait-time-pill">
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
            <span>Estimated Wait Time</span>
            <span className="divider" />
            <span className="wait-time-value">{waitTime}</span>
          </div>

          <div className="photo-note">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            <span>Please take a photo for proof.</span>
          </div>
        </div>
      </section>

      <div className="countdown-area">
        <p>This screen will disappear in:</p>
        <span className="countdown-number">{secondsLeft}</span>
      </div>
    </main>
  );
}

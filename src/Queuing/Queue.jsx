import { useState } from 'react';
import './style.css';
import './responsive.css';
import ConfirmStep from './ConfirmStep';
import QueueNumberStep from './QueueNumberStep';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', null, '0', 'backspace'];

export default function Queue() {
  const [digits, setDigits] = useState('');
  const [step, setStep] = useState('entry'); // 'entry' | 'confirm' | 'number'

  function handleKeyPress(key) {
    if (key === null) return;

    if (key === 'backspace') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }

    if (digits.length < 2) {
      setDigits((prev) => `${prev}${key}`);
    }
  }

  function handleGenerateClick() {
    if (!digits || Number(digits) <= 0) return;
    setStep('confirm');
  }

  function handleConfirmPax() {
    setStep('number');
  }

  if (step === 'confirm') {
    return (
      <ConfirmStep
        paxCount={digits}
        onCancel={() => setStep('entry')}
        onConfirm={handleConfirmPax}
      />
    );
  }

  if (step === 'number') {
    return (
      <QueueNumberStep
        queueNumber="A-001"
        waitTime="10 min"
        onFinished={() => {
          setDigits('');
          setStep('entry');
        }}
      />
    );
  }

  return (
    <>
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

        <h1 className="screen-title">Please provide the number of people dining:</h1>

        <div className="keypad-wrapper">
          <div className="keypad-display" aria-live="polite">
            {digits}
          </div>

          <div className="keypad-grid">
            {KEYS.map((key, index) => {
              if (key === null) {
                return <span key={`empty-${index}`} />;
              }

              if (key === 'backspace') {
                return (
                  <button
                    key={key}
                    type="button"
                    className="keypad-button"
                    aria-label="Delete last digit"
                    onClick={() => handleKeyPress('backspace')}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    >
                      <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z" />
                      <path d="M12.5 9.5l5 5M17.5 9.5l-5 5" />
                    </svg>
                  </button>
                );
              }

              return (
                <button
                  key={key}
                  type="button"
                  className="keypad-button"
                  onClick={() => handleKeyPress(key)}
                >
                  {key}
                </button>
              );
            })}
          </div>

          <div className="keypad-actions">
            <button
              type="button"
              className="button button--primary"
              onClick={handleGenerateClick}
            >
              Generate Queue Number
            </button>
          </div>
        </div>
      </main>

      <div className="toast" />
    </>
  );
}
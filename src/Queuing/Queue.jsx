import { useState } from 'react';
import './style.css';
import './responsive.css';
import ConfirmStep from './ConfirmStep';
import QueueNumberStep from './QueueNumberStep';
import NameStep from './NameStep';
import { createQueueTicket } from '../lib/queueService';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', null, '0', 'backspace'];
const MAX_PAX = 20;

export default function Queue() {
  const [digits, setDigits] = useState('');
  const [step, setStep] = useState('entry'); // 'entry' | 'name' | 'confirm' | 'number'
  const [customerName, setCustomerName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [ticketData, setTicketData] = useState({
    queueNumber: '000',
    waitTime: '-- min',
  });

  function showToast(message, duration = 4000) {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, duration);
  }

  function handleKeyPress(key) {
    if (key === null || isSubmitting) return;

    if (key === 'backspace') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }

    if (digits.length >= 2) return;

    const nextDigits = digits === '0' ? key : `${digits}${key}`;
    if (Number(nextDigits) > MAX_PAX) {
      showToast(`Maximum of ${MAX_PAX} diners per queue.`);
      return;
    }

    setDigits(nextDigits);
  }

  function handleGenerateClick() {
    const paxNum = Number(digits);
    if (!digits || paxNum <= 0) {
      showToast('Please enter the number of diners.');
      return;
    }
    if (paxNum > MAX_PAX) {
      showToast(`Maximum of ${MAX_PAX} diners per queue.`);
      return;
    }
    setStep('name');
  }

  async function handleConfirmPax() {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setToastMessage(null);

    try {
      // 1. Checks Supabase connection to tbl_queue
      // 2. Generates 24-hour reset queue number
      // 3. Inputs queue_id and queue_number into tbl_queue
      const ticket = await createQueueTicket({ pax: digits, customerName });

      setTicketData({
        queueNumber: ticket.queue_number,
        waitTime: ticket.waitTime,
      });

      setStep('number');
    } catch (err) {
      console.error('Queue generation error:', err);
      showToast(err.message || 'Error connecting to queue database. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (step === 'name') {
    return (
      <NameStep
        initialName={customerName}
        onBack={() => setStep('entry')}
        onNext={(clean) => {
          setCustomerName(clean);
          setStep('confirm');
        }}
      />
    );
  }

  if (step === 'confirm') {
    return (
      <>
        <ConfirmStep
          paxCount={digits}
          customerName={customerName}
          isLoading={isSubmitting}
          onCancel={() => {
            if (!isSubmitting) setStep('entry');
          }}
          onConfirm={handleConfirmPax}
        />
        {toastMessage && <div className="toast toast--visible">{toastMessage}</div>}
      </>
    );
  }

  if (step === 'number') {
    return (
      <QueueNumberStep
        queueNumber={ticketData.queueNumber}
        waitTime={ticketData.waitTime}
        onFinished={() => {
          setDigits('');
          setCustomerName('');
          setTicketData({ queueNumber: 'A-000', waitTime: '-- min' });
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
            {digits || '0'}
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
                    disabled={isSubmitting}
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
                  disabled={isSubmitting}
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
              disabled={isSubmitting}
            >
              Generate Queue Number
            </button>
          </div>
        </div>
      </main>

      {toastMessage && <div className="toast toast--visible">{toastMessage}</div>}
    </>
  );
}

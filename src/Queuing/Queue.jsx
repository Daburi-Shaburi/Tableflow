import { useEffect, useState } from 'react';
import './style.css';
import './responsive.css';
import ConfirmStep from './ConfirmStep';
import QueueNumberStep from './QueueNumberStep';
import NameStep from './NameStep';
import { createQueueTicket } from '../lib/queueService';

const MAX_PAX = 20;
const PAX_OPTIONS = Array.from({ length: MAX_PAX }, (_, i) => i + 1);

export default function Queue() {
  const [pax, setPax] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [step, setStep] = useState('entry'); // 'entry' | 'name' | 'confirm' | 'number'
  const [customerName, setCustomerName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [ticketData, setTicketData] = useState({
    queueNumber: '000',
    waitTime: '-- min',
  });

  useEffect(() => {
    if (!pickerOpen) return;

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setPickerOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pickerOpen]);

  function showToast(message, duration = 4000) {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, duration);
  }

  function handleGenerateClick() {
    const paxNum = Number(pax);
    if (!pax || paxNum <= 0) {
      showToast('Please select the number of diners.');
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
      const ticket = await createQueueTicket({ pax, customerName });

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
          paxCount={pax}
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
          setPax('');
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

        <section className="card pax-entry-card">
          <div className="card-header">
            <svg
              className="pax-header-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="8" r="3.2" />
              <circle cx="5.5" cy="10" r="2.2" />
              <circle cx="18.5" cy="10" r="2.2" />
              <path d="M6.5 19c0-3.2 2.4-5.2 5.5-5.2s5.5 2 5.5 5.2" />
              <path d="M1.8 17.5c0-2 1.5-3.4 3.7-3.4" />
              <path d="M22.2 17.5c0-2-1.5-3.4-3.7-3.4" />
            </svg>
            <span>Party Size</span>
          </div>

          <div className="card-body pax-entry-body">
            <span id="pax-select-label" className="pax-select-label">
              How many guests will be dining?
            </span>

            <div className="pax-dropdown">
              <button
                type="button"
                id="pax-select"
                className={`pax-dropdown-trigger${!pax ? ' pax-dropdown-trigger--placeholder' : ''}${pickerOpen ? ' pax-dropdown-trigger--open' : ''}`}
                aria-labelledby="pax-select-label"
                aria-haspopup="dialog"
                aria-expanded={pickerOpen}
                disabled={isSubmitting}
                onClick={() => setPickerOpen(true)}
              >
                <span className="pax-dropdown-value">
                  {pax
                    ? `${pax} ${Number(pax) === 1 ? 'person' : 'people'}`
                    : 'Select number of diners'}
                </span>
                <span
                  className={`pax-select-arrow${pickerOpen ? ' pax-select-arrow--open' : ''}`}
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </span>
              </button>
            </div>

            <p className="pax-select-hint">Up to {MAX_PAX} guests per queue ticket</p>

            <div className="pax-actions">
              <button
                type="button"
                className="button button--primary pax-submit-btn"
                onClick={handleGenerateClick}
                disabled={isSubmitting}
              >
                Generate Queue Number
              </button>
            </div>
          </div>
        </section>
      </main>

      {pickerOpen && (
        <div
          className="pax-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pax-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPickerOpen(false);
            }
          }}
        >
          <div className="pax-modal">
            <div className="pax-modal-bar">
              <span id="pax-modal-title">Select Number of Diners</span>
              <button
                type="button"
                className="pax-modal-close"
                aria-label="Close"
                onClick={() => setPickerOpen(false)}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="pax-modal-body">
              <p className="pax-modal-sub">Tap your party size (1 – {MAX_PAX} guests)</p>
              <div className="pax-dropdown-grid" role="listbox" aria-labelledby="pax-modal-title">
                {PAX_OPTIONS.map((count) => {
                  const isSelected = String(count) === String(pax);
                  return (
                    <button
                      key={count}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`pax-dropdown-option${isSelected ? ' pax-dropdown-option--selected' : ''}`}
                      onClick={() => {
                        setPax(String(count));
                        setPickerOpen(false);
                      }}
                    >
                      <span className="pax-dropdown-option-num">{count}</span>
                      <span className="pax-dropdown-option-unit">
                        {count === 1 ? 'person' : 'people'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {toastMessage && <div className="toast toast--visible">{toastMessage}</div>}
    </>
  );
}

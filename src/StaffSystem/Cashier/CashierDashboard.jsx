import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../../style/cashier.css';
import '../../style/cashier-responsive.css';
import '../../style/cashier-discount.css';
import '../../style/gcash.css';
import { useStaffHeader } from '../Shared/useStaffHeader';
import TransactionHistory from './TransactionHistory';
import useBillRequests, {
  DISCOUNT_LABELS,
  PRICE_PER_PAX,
  computeDiscount,
  discountPerPerson,
  formatDuration,
  formatPeso,
} from './hooks/useBillRequests';

function CashierIcon({ name }) {
  return (
    <svg
      className="ic"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'menu' && <path d="M3 6h18M3 12h18M3 18h18" />}
      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {name === 'user' && (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
        </>
      )}
      {name === 'x' && <path d="M5 5l14 14M19 5L5 19" />}
      {name === 'receipt' && (
        <>
          <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
          <path d="M8 7h8M8 11h8M8 15h5" />
        </>
      )}
      {name === 'logout' && (
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      )}
      {name === 'check' && <path d="M5 12.5l4.5 4.5L19 7" />}
      {name === 'printer' && (
        <>
          <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
          <rect x="6" y="14" width="12" height="8" />
        </>
      )}
    </svg>
  );
}

function tableLabel(bill) {
  const names = bill.tables.map((t) => t.table_number).join(', ');
  return `${bill.tables.length > 1 ? 'Tables' : 'Table'} ${names}`;
}

function paxLabel(pax) {
  return `${pax} ${pax === 1 ? 'person' : 'people'}`;
}

function AddonRows({ items, total }) {
  if (items && items.length > 0) {
    return items.map((it) => (
      <div className="pay-row" key={it.key}>
        <span>{it.quantity} × {it.name}</span>
        <span>{formatPeso(it.subtotal)}</span>
      </div>
    ));
  }
  if (Number(total) > 0) {
    return (
      <div className="pay-row">
        <span>Orders &amp; Add-ons</span>
        <span>{formatPeso(total)}</span>
      </div>
    );
  }
  return null;
}

function makeBlankBeneficiary(request) {
  return {
    type: request === 'pwd' ? 'pwd' : 'senior',
    fullName: '',
    idNumber: '',
    tin: '',
  };
}

function DiscountPanel({
  request,
  maxPax,
  grossTotal = 0,
  isGcash = false,
  decision,
  initialDraft = null,
  busy = false,
  onApprove,
  onReject,
  onUndo,
}) {
  const initialPax = Math.min(
    Math.max(1, Number(initialDraft?.pax || decision?.pax || 1)),
    maxPax
  );
  const [pax, setPax] = useState(initialPax);
  const [entries, setEntries] = useState(() => {
    const seed = initialDraft?.beneficiaries || decision?.beneficiaries || [];
    return Array.from({ length: initialPax }, (_, idx) => ({
      ...makeBlankBeneficiary(request),
      ...(seed[idx] || {}),
    }));
  });
  const [idChecked, setIdChecked] = useState(Boolean(initialDraft?.beneficiaries?.length));
  const [formError, setFormError] = useState('');

  const safePax = Math.min(Math.max(1, Number(pax) || 1), maxPax);
  const previewDiscount = computeDiscount(safePax);
  const previewTotal = Math.max(0, Math.round((grossTotal - previewDiscount) * 100) / 100);
  const allowTypeChoice = request === 'both';

  // Keep entry list length synced with safePax while preserving previously entered values
  const activeEntries = Array.from({ length: safePax }, (_, idx) =>
    entries[idx] || makeBlankBeneficiary(request)
  );

  function updatePax(nextRaw) {
    const num = Number(nextRaw);
    setPax(nextRaw);
    if (Number.isFinite(num) && num >= 1) {
      const clamped = Math.min(Math.max(1, Math.floor(num)), maxPax);
      setEntries((prev) =>
        Array.from({ length: clamped }, (_, idx) => prev[idx] || makeBlankBeneficiary(request))
      );
    }
    if (formError) setFormError('');
  }

  function updateEntry(index, field, value) {
    setEntries((prev) => {
      const next = Array.from(
        { length: Math.max(safePax, prev.length) },
        (_, idx) => prev[idx] || makeBlankBeneficiary(request)
      );
      next[index] = { ...next[index], [field]: value };
      return next;
    });
    if (formError) setFormError('');
  }

  function handleSubmit() {
    const cleaned = activeEntries.map((entry) => ({
      type: allowTypeChoice ? (entry.type === 'pwd' ? 'pwd' : 'senior') : request === 'pwd' ? 'pwd' : 'senior',
      fullName: String(entry.fullName || '').trim(),
      idNumber: String(entry.idNumber || '').trim(),
      tin: String(entry.tin || '').trim(),
    }));

    for (let i = 0; i < cleaned.length; i++) {
      if (!cleaned[i].fullName) {
        setFormError(`Please enter the full name (as shown on ID) for Discounted Customer #${i + 1}.`);
        return;
      }
      if (!cleaned[i].idNumber) {
        const idLabel = cleaned[i].type === 'pwd' ? 'PWD ID number' : 'OSCA ID number';
        setFormError(`Please enter the ${idLabel} for Discounted Customer #${i + 1}.`);
        return;
      }
    }

    if (!idChecked) {
      setFormError('Please confirm that you have physically inspected the valid ID(s).');
      return;
    }

    setFormError('');
    onApprove(safePax, cleaned);
  }

  const verifiedList = decision?.beneficiaries || [];

  return (
    <div className={`discount-panel ${decision ? `discount-panel--${decision.status}` : ''}`}>
      <div className="discount-panel__head">
        <strong>
          {isGcash ? 'Step 1 · ' : ''}
          ID Verification: {DISCOUNT_LABELS[request] || request}
        </strong>
        <span>20% per eligible customer ({formatPeso(discountPerPerson())} each)</span>
      </div>

      {!decision && (
        <>
          <p className="discount-panel__hint">
            Inspect each eligible guest&apos;s valid government-issued ID, set the number of
            discounted customers (1 to {maxPax}), and enter their ID details below.
          </p>

          <div className="discount-panel__count-label">Number of discounted customers</div>
          <div className="discount-panel__controls">
            <button
              type="button"
              className="discount-step"
              aria-label="Fewer people"
              disabled={busy || safePax <= 1}
              onClick={() => updatePax(Math.max(1, safePax - 1))}
            >
              −
            </button>
            <input
              type="number"
              min="1"
              max={maxPax}
              value={pax}
              disabled={busy}
              onChange={(e) => updatePax(e.target.value)}
              aria-label="Discounted customers"
            />
            <button
              type="button"
              className="discount-step"
              aria-label="More people"
              disabled={busy || safePax >= maxPax}
              onClick={() => updatePax(Math.min(maxPax, safePax + 1))}
            >
              +
            </button>
            <span className="discount-panel__preview">
              −{formatPeso(previewDiscount)}
              {grossTotal > 0 ? ` · New bill ${formatPeso(previewTotal)}` : ''}
            </span>
          </div>

          <div className="discount-beneficiaries">
            {activeEntries.map((entry, idx) => {
              const entryType = allowTypeChoice
                ? entry.type === 'pwd'
                  ? 'pwd'
                  : 'senior'
                : request === 'pwd'
                  ? 'pwd'
                  : 'senior';
              const idFieldLabel = entryType === 'pwd' ? 'PWD ID No.' : 'OSCA ID No.';

              return (
                <div className="discount-guest-card" key={idx}>
                  <div className="discount-guest-card__head">
                    <strong>Discounted Customer #{idx + 1}</strong>
                    {allowTypeChoice ? (
                      <div className="discount-type-switch" role="group" aria-label={`Customer ${idx + 1} ID type`}>
                        <button
                          type="button"
                          className={`discount-type-pill ${entryType === 'senior' ? 'is-active' : ''}`}
                          disabled={busy}
                          onClick={() => updateEntry(idx, 'type', 'senior')}
                        >
                          Senior Citizen
                        </button>
                        <button
                          type="button"
                          className={`discount-type-pill ${entryType === 'pwd' ? 'is-active' : ''}`}
                          disabled={busy}
                          onClick={() => updateEntry(idx, 'type', 'pwd')}
                        >
                          PWD
                        </button>
                      </div>
                    ) : (
                      <span className="discount-type-badge">
                        {entryType === 'pwd' ? 'PWD' : 'Senior Citizen'}
                      </span>
                    )}
                  </div>

                  <div className="discount-guest-grid">
                    <label className="discount-field discount-field--full">
                      <span>Full Name (as shown on ID) *</span>
                      <input
                        type="text"
                        maxLength={120}
                        placeholder="e.g., Juan Dela Cruz"
                        value={entry.fullName}
                        disabled={busy}
                        onChange={(e) => updateEntry(idx, 'fullName', e.target.value)}
                      />
                    </label>

                    <label className="discount-field">
                      <span>{idFieldLabel} *</span>
                      <input
                        type="text"
                        maxLength={60}
                        placeholder={entryType === 'pwd' ? 'e.g., PWD-2026-0012' : 'e.g., OSCA-123456'}
                        value={entry.idNumber}
                        disabled={busy}
                        onChange={(e) => updateEntry(idx, 'idNumber', e.target.value)}
                      />
                    </label>

                    <label className="discount-field">
                      <span>TIN (optional)</span>
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="e.g., 123-456-789"
                        value={entry.tin}
                        disabled={busy}
                        onChange={(e) => updateEntry(idx, 'tin', e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <label className="discount-verify-check">
            <input
              type="checkbox"
              checked={idChecked}
              disabled={busy}
              onChange={(e) => {
                setIdChecked(e.target.checked);
                if (formError) setFormError('');
              }}
            />
            <span>
              I have physically inspected the valid government-issued ID(s) and verified each
              discounted customer&apos;s identity.
            </span>
          </label>

          {formError && (
            <p className="discount-panel__error" role="alert">
              {formError}
            </p>
          )}

          <div className="discount-panel__actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={onReject}>
              {busy ? 'Saving…' : 'Reject (No Valid ID)'}
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={handleSubmit}
            >
              {busy ? 'Updating…' : isGcash ? 'Apply & Update Customer Bill' : 'Approve discount'}
            </button>
          </div>
        </>
      )}

      {decision?.status === 'approved' && (
        <>
          <p className="discount-panel__result">
            Verified for {decision.pax} {decision.pax === 1 ? 'customer' : 'customers'} · −
            {formatPeso(computeDiscount(decision.pax))}
            {isGcash ? ' · Customer screen updated.' : ''}{' '}
            <button type="button" className="discount-link" disabled={busy} onClick={onUndo}>
              Change
            </button>
          </p>
          {verifiedList.length > 0 && (
            <ul className="discount-verified-list">
              {verifiedList.map((b, i) => (
                <li key={i}>
                  <strong>#{i + 1} {b.fullName}</strong> ·{' '}
                  {b.type === 'pwd' ? 'PWD' : 'Senior Citizen'} · ID: {b.idNumber}
                  {b.tin ? ` · TIN: ${b.tin}` : ''}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {decision?.status === 'rejected' && (
        <p className="discount-panel__result">
          Rejected (0 eligible). Full price applies.{isGcash ? ' Customer screen updated.' : ''}{' '}
          <button type="button" className="discount-link" disabled={busy} onClick={onUndo}>
            Change
          </button>
        </p>
      )}
    </div>
  );
}

function GcashPanel({ bill, amountDue, waitingForDiscount = false, busy, onReview }) {
  const status = bill.paymentProofStatus;
  const url = bill.paymentProofUrl;
  const hasDiscountStep = Boolean(bill.discountRequest);

  return (
    <div
      className={`gcash-panel ${
        status === 'verified'
          ? 'gcash-panel--verified'
          : waitingForDiscount
            ? 'gcash-panel--locked'
            : ''
      }`}
    >
      <div className="gcash-panel__head">
        <strong>{hasDiscountStep ? 'Step 2 · GCash Payment' : 'GCash payment'}</strong>
        <span>Amount to receive: {formatPeso(amountDue)}</span>
      </div>

      {waitingForDiscount ? (
        <p className="gcash-panel__hint">
          Complete Step 1 (ID Verification) above first. Once you enter the number of discounted
          customers, the customer&apos;s screen will show their updated bill and GCash screenshot
          upload field.
        </p>
      ) : status === 'verified' ? (
        <p className="gcash-panel__hint">
          Verified ✓{' '}
          {url && (
            <a className="gcash-link" href={url} target="_blank" rel="noreferrer">
              View receipt
            </a>
          )}{' '}
          <button type="button" className="gcash-link" disabled={busy} onClick={() => onReview('pending')}>
            Undo
          </button>
        </p>
      ) : url && status !== 'rejected' ? (
        <>
          <a className="gcash-panel__thumb" href={url} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Customer's GCash receipt" />
            <small>Tap to open full size</small>
          </a>
          <p className="gcash-panel__hint">
            Check that the amount ({formatPeso(amountDue)}) and reference number match your GCash
            app, then verify.
          </p>
          <div className="gcash-panel__actions">
            <button type="button" className="btn secondary" disabled={busy} onClick={() => onReview('rejected')}>
              Reject receipt
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => onReview('verified')}>
              Mark as verified
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="gcash-panel__qr-note">
            Present the printed GCash QR code to {tableLabel(bill)} so the customer can pay{' '}
            <strong>{formatPeso(amountDue)}</strong>.
          </p>
          <p className="gcash-panel__hint">
            {status === 'rejected'
              ? 'Receipt rejected. Waiting for the customer to upload a clearer GCash screenshot…'
              : 'Waiting for the customer to upload their GCash invoice screenshot…'}
          </p>
          <button type="button" className="gcash-link" disabled={busy} onClick={() => onReview('verified')}>
            Verify without a screenshot
          </button>
        </>
      )}
    </div>
  );
}

const RECEIPT_PAPER_MM = 58;

function ReceiptContent({ receipt }) {
  if (!receipt) return null;
  const baseTotal = receipt.baseTotal ?? receipt.pax * PRICE_PER_PAX;
  const items = receipt.addonItems || [];
  const hasDiscount =
    receipt.discount?.status === 'approved' && Number(receipt.discount.amount) > 0;
  const discountedCount = hasDiscount ? Math.max(0, Number(receipt.discount.pax) || 0) : 0;
  const discountBeneficiaries = hasDiscount
    ? Array.from({ length: discountedCount }, (_, idx) => {
        const entry = receipt.discount.beneficiaries?.[idx];
        return {
          type:
            entry?.type === 'pwd'
              ? 'pwd'
              : entry?.type === 'senior'
                ? 'senior'
                : receipt.discount.requested === 'pwd'
                  ? 'pwd'
                  : 'senior',
          fullName: String(entry?.fullName || '').trim(),
          idNumber: String(entry?.idNumber || '').trim(),
          tin: String(entry?.tin || '').trim(),
        };
      })
    : [];
  const paidDate = new Date(receipt.paidAt);
  const dateStr = paidDate.toLocaleDateString([], { dateStyle: 'medium' });
  const timeStr = paidDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const itemCount =
    (Number(receipt.pax) || 0) +
    items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

  return (
    <div className="thermal thermal--58">
      <div className="rcp-head">
        <div className="rcp-brand">UNLTD 199</div>
        <div className="rcp-sub">Samgyupsal Korean Grill House</div>
        <div className="rcp-doc">OFFICIAL RECEIPT</div>
        {receipt.transactionId ? (
          <div className="rcp-tx">OR #{String(receipt.transactionId).padStart(5, '0')}</div>
        ) : null}
      </div>

      <div className="rcp-hr rcp-hr--double" />

      <div className="rcp-meta">
        <div className="rcp-row">
          <span>Date</span>
          <span>{dateStr}</span>
        </div>
        <div className="rcp-row">
          <span>Time</span>
          <span>{timeStr}</span>
        </div>
        <div className="rcp-row">
          <span>Table</span>
          <span>
            {tableLabel(receipt)}
            {receipt.queueNumber ? ` (${receipt.queueNumber})` : ''}
          </span>
        </div>
        {receipt.customerName ? (
          <div className="rcp-row">
            <span>Guest</span>
            <span>{receipt.customerName}</span>
          </div>
        ) : null}
        <div className="rcp-row">
          <span>Party</span>
          <span>{receipt.pax} pax</span>
        </div>
        {receipt.cashierName ? (
          <div className="rcp-row">
            <span>Cashier</span>
            <span>{receipt.cashierName}</span>
          </div>
        ) : null}
      </div>

      <div className="rcp-hr" />

      <div className="rcp-row rcp-col-head">
        <span>ITEM</span>
        <span>AMOUNT</span>
      </div>
      <div className="rcp-hr rcp-hr--light" />

      <div className="rcp-items">
        <div className="rcp-item">
          <div className="rcp-row">
            <span className="rcp-bold">Unli 199 Grill</span>
            <span className="rcp-bold">{formatPeso(baseTotal)}</span>
          </div>
          <div className="rcp-item-sub">
            {receipt.pax} pax × {formatPeso(PRICE_PER_PAX)}
          </div>
        </div>

        {items.length > 0
          ? items.map((it) => (
              <div className="rcp-item" key={it.key}>
                <div className="rcp-row">
                  <span>{it.name}</span>
                  <span>{formatPeso(it.subtotal)}</span>
                </div>
                <div className="rcp-item-sub">
                  {it.quantity} × {formatPeso(it.unitPrice ?? it.subtotal / Math.max(1, it.quantity))}
                </div>
              </div>
            ))
          : Number(receipt.addonsTotal) > 0 && (
              <div className="rcp-item">
                <div className="rcp-row">
                  <span>Orders &amp; Add-ons</span>
                  <span>{formatPeso(receipt.addonsTotal)}</span>
                </div>
              </div>
            )}
      </div>

      <div className="rcp-hr" />

      <div className="rcp-summary">
        <div className="rcp-row">
          <span>Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})</span>
          <span>{formatPeso(receipt.grossTotal ?? receipt.total)}</span>
        </div>

        {hasDiscount && (
          <div className="rcp-row rcp-discount">
            <span>
              {DISCOUNT_LABELS[receipt.discount.requested] || 'Discount'} ({receipt.discount.pax}×20%)
            </span>
            <span>-{formatPeso(receipt.discount.amount)}</span>
          </div>
        )}
      </div>

      <div className="rcp-hr rcp-hr--double" />

      <div className="rcp-row rcp-total">
        <span>TOTAL</span>
        <span>{formatPeso(receipt.total)}</span>
      </div>

      <div className="rcp-pay">
        <div className="rcp-row">
          <span>Payment</span>
          <span className="rcp-bold">{receipt.paymentMethod}</span>
        </div>
        <div className="rcp-row">
          <span>Status</span>
          <span className="rcp-bold">PAID</span>
        </div>
      </div>

      {hasDiscount && discountBeneficiaries.length > 0 && (
        <>
          <div className="rcp-hr" />
          <div className="rcp-disc-section">
            <div className="rcp-disc-heading">SC / PWD DISCOUNT DETAILS</div>
            {discountBeneficiaries.map((guest, idx) => (
              <div className="rcp-sig-block" key={idx}>
                <div className="rcp-sig-title">
                  #{idx + 1} · {guest.type === 'pwd' ? 'PWD' : 'SENIOR CITIZEN'}
                </div>
                <div className="rcp-row">
                  <span>{guest.type === 'pwd' ? 'PWD ID' : 'OSCA ID'}</span>
                  <span className="rcp-bold">{guest.idNumber || '____________'}</span>
                </div>
                {guest.tin ? (
                  <div className="rcp-row">
                    <span>TIN</span>
                    <span>{guest.tin}</span>
                  </div>
                ) : null}
                <div className="rcp-sig-field">
                  <span className="rcp-sig-label">Name:</span>
                  <span className="rcp-sig-line rcp-sig-line--filled">
                    {guest.fullName || '\u00A0'}
                  </span>
                </div>
                <div className="rcp-sig-pad">
                  <div className="rcp-sig-rule" />
                  <div className="rcp-sig-caption">
                    Customer #{idx + 1} Signature
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="rcp-hr" />

      <div className="rcp-foot">
        <div className="rcp-bold">Thank you for dining with us!</div>
        <div>Please come again.</div>
      </div>
    </div>
  );
}

export default function CashierDashboard({ user, onLogout, staffId = null }) {
  const { currentTime, firstName, roleLabel } = useStaffHeader(user, 'Cashier');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [view, setView] = useState('bills'); // 'bills' | 'history'
  const [activeModal, setActiveModal] = useState(null); // null | 'pay' | 'receipt' | 'confirm'
  const [selectedKey, setSelectedKey] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [isPaying, setIsPaying] = useState(false);
  const [mounted, setMounted] = useState(false);
useEffect(() => setMounted(true), []);

  const {
    bills,
    loading,
    error,
    now,
    completeBilling,
    reviewPaymentProof,
    saveDiscountDecision,
  } = useBillRequests();
  const selectedBill = bills.find((b) => b.key === selectedKey) ?? null;

  // Fallback local decision cache only for bills without a queueId; queued bills persist in DB
  const [localDecisions, setLocalDecisions] = useState({});
  const [discountDrafts, setDiscountDrafts] = useState({});
  const [discountBusy, setDiscountBusy] = useState(false);
  const [proofBusy, setProofBusy] = useState(false);
  const [toasts, setToasts] = useState([]);
  const seenBillsRef = useRef(null);

  const pushToast = useCallback((message, tone = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  // Notify cashier when a new bill request arrives or a customer uploads a GCash screenshot
  useEffect(() => {
    if (loading) return;
    const prevMap = seenBillsRef.current;
    const nextMap = new Map(
      bills.map((b) => [
        b.key,
        {
          proofUrl: b.paymentProofUrl || null,
          proofStatus: b.paymentProofStatus || null,
        },
      ])
    );

    if (prevMap) {
      for (const b of bills) {
        const prev = prevMap.get(b.key);
        if (!prev) {
          const details = [];
          if (b.paymentMethod) details.push(b.paymentMethod);
          if (b.discountRequest && !b.discountDecision) {
            details.push(`verify ${DISCOUNT_LABELS[b.discountRequest] || b.discountRequest} IDs`);
          }
          pushToast(
            `${tableLabel(b)} requested Bill Out${details.length ? ` (${details.join(' · ')})` : ''}.`,
            'info'
          );
        } else if (
          b.paymentProofUrl &&
          b.paymentProofStatus === 'pending' &&
          (prev.proofUrl !== b.paymentProofUrl || prev.proofStatus !== 'pending')
        ) {
          pushToast(`${tableLabel(b)} uploaded a GCash screenshot — ready to verify.`, 'success');
        }
      }
    }

    seenBillsRef.current = nextMap;
  }, [bills, loading, pushToast]);

  const decisionKey = selectedBill ? `${selectedBill.key}:${selectedBill.discountRequest || ''}` : null;
  const decision = selectedBill
    ? selectedBill.discountDecision ?? (decisionKey ? localDecisions[decisionKey] ?? null : null)
    : null;
  const discountAmount = decision?.status === 'approved' ? computeDiscount(decision.pax) : 0;
  const amountDue = selectedBill ? Math.max(0, selectedBill.total - discountAmount) : 0;
  const needsDecision = Boolean(selectedBill?.discountRequest) && !decision;
  const needsProofCheck =
    selectedBill?.paymentMethod === 'GCash' && selectedBill?.paymentProofStatus !== 'verified';

  async function reviewProof(status) {
    if (!selectedBill || proofBusy) return;
    setProofBusy(true);
    await reviewPaymentProof(selectedBill, status);
    setProofBusy(false);
  }

  async function applyDiscountDecision(status, pax = 0, beneficiaries = []) {
    if (!selectedBill || discountBusy) return;
    if (status === 'pending' && decisionKey && decision) {
      setDiscountDrafts((prev) => ({
        ...prev,
        [decisionKey]: {
          pax: decision.pax || 1,
          beneficiaries: decision.beneficiaries || [],
        },
      }));
    }
    setDiscountBusy(true);
    const result = await saveDiscountDecision(selectedBill, { status, pax, beneficiaries });
    setDiscountBusy(false);
    if (!result) return;

    if (decisionKey && status !== 'pending') {
      setDiscountDrafts((prev) => {
        const copy = { ...prev };
        delete copy[decisionKey];
        return copy;
      });
    }

    if (!selectedBill.queueId && decisionKey) {
      if (status === 'pending') {
        setLocalDecisions((prev) => {
          const copy = { ...prev };
          delete copy[decisionKey];
          return copy;
        });
      } else {
        setLocalDecisions((prev) => ({
          ...prev,
          [decisionKey]: {
            status: result.status,
            pax: result.discountPax,
            beneficiaries: result.beneficiaries || beneficiaries,
          },
        }));
      }
    }

    if (status === 'approved') {
      pushToast(
        `${tableLabel(selectedBill)} bill updated with discount for ${pax} ${pax === 1 ? 'customer' : 'customers'}.`,
        'success'
      );
    } else if (status === 'rejected') {
      pushToast(`${tableLabel(selectedBill)} discount rejected. Customer screen updated.`, 'info');
    }
  }

  function clearLocalDecision() {
    if (!decisionKey) return;
    setLocalDecisions((prev) => {
      const copy = { ...prev };
      delete copy[decisionKey];
      return copy;
    });
  }

  function openBill(bill) {
  setSelectedKey(bill.key);
  setActiveModal('pay');
}

function closeAll() {
  setActiveModal(null);
  setSelectedKey(null);
  setReceipt(null);
}

  // Sizes the printed page to the 58mm thermal receipt itself (width = 58mm, height = receipt length)
  function handlePrint() {
    const el = document.querySelector('#receiptBody .thermal');
    const px = el ? el.getBoundingClientRect().height : 0;
    const heightMm = Math.ceil((px * 25.4) / 96) + 4; // small slack so it never spills to a 2nd page
    let tag = document.getElementById('print-page-size');
    if (!tag) {
      tag = document.createElement('style');
      tag.id = 'print-page-size';
      document.head.appendChild(tag);
    }
    tag.textContent = `@media print { @page { size: ${RECEIPT_PAPER_MM}mm ${heightMm}mm; margin: 0; } }`;
    window.print();
  }

  async function handleConfirmPayment() {
    const billToPay = selectedBill;
    if (!billToPay || isPaying || needsDecision || needsProofCheck) return;
    const paymentMethod = billToPay.paymentMethod || 'Cash';
    setIsPaying(true);
    const resolvedStaffId = staffId ?? user?.id ?? user?.user_id ?? null;
    const discount = billToPay.discountRequest
      ? {
          requested: billToPay.discountRequest,
          status: decision?.status === 'approved' ? 'approved' : 'rejected',
          pax: decision?.status === 'approved' ? decision.pax : 0,
          amount: discountAmount,
          beneficiaries:
            decision?.status === 'approved' ? decision.beneficiaries || [] : [],
        }
      : null;
    const transactionId = await completeBilling(billToPay, {
      paymentMethod,
      staffId: resolvedStaffId,
      discount,
    });
    setIsPaying(false);
    if (transactionId === null || transactionId === undefined) return;

    setReceipt({
      ...billToPay,
      transactionId,
      paymentMethod,
      cashierName: firstName,
      paidAt: Date.now(),
      discount,
      grossTotal: billToPay.total,
      total: amountDue,
    });
    clearLocalDecision();
    setActiveModal('receipt');
  }

  return (
    <div>
      {/* Top bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="icon-btn on-dark"
            id="menuBtn"
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
          >
            <CashierIcon name="menu" />
          </button>
          <h1>UNLTD 199 Samgyupsal Korean Grill House</h1>
        </div>
        <div className="topbar-right">
          <div className="clock-pill">
            <CashierIcon name="clock" />
            <span id="clock">{currentTime}</span>
          </div>
          <div className="user-chip">
            <CashierIcon name="user" />
            <div className="user-chip-info">
              <span id="userName">Hi, {firstName}!</span>
              <span className="user-chip-role">{roleLabel}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Sidebar drawer */}
      <div
        className="drawer-overlay"
        id="drawerScrim"
        hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <nav
        className={`drawer ${drawerOpen ? 'drawer--open' : ''}`}
        id="drawer"
        aria-label="Menu"
        aria-hidden={!drawerOpen}
      >
        <div className="drawer-header">
          <div>
            <div className="drawer-name">UNLTD 199</div>
            <div className="drawer-role">Cashier Portal</div>
          </div>
          <button
            className="icon-btn on-dark"
            id="drawerClose"
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          >
            <CashierIcon name="x" />
          </button>
        </div>
        <ul className="drawer-list">
          <li>
            <button
              className={`drawer-item ${view === 'bills' ? 'drawer-item--active' : ''}`}
              type="button"
              onClick={() => {
                setView('bills');
                setDrawerOpen(false);
              }}
            >
              <CashierIcon name="receipt" />
              Bill requests
            </button>
          </li>
          <li>
            <button
              className={`drawer-item ${view === 'history' ? 'drawer-item--active' : ''}`}
              type="button"
              onClick={() => {
                setView('history');
                setDrawerOpen(false);
              }}
            >
              <CashierIcon name="clock" />
              Transaction history
            </button>
          </li>
        </ul>
        <ul className="drawer-list drawer-list--bottom">
          <li>
            <button
              className="drawer-item"
              id="drawerLogout"
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                if (onLogout) onLogout();
              }}
            >
              <CashierIcon name="logout" />
              Log out
            </button>
          </li>
        </ul>
      </nav>

      {view === 'history' ? (
        <TransactionHistory />
      ) : (
      <main className="page">
        <div className="page-title">
          <div className="title-badge">
            <CashierIcon name="receipt" />
          </div>
          <div>
            <h2>Bills and Payments</h2>
            <p>Tap a table to review the bill and collect payment.</p>
          </div>
        </div>

        <section className="card" id="queueSection">
          <div className="card-head">
            <div className="card-title">
              <CashierIcon name="receipt" />
              <h3>Bill requests</h3>
            </div>
            <span className="count-pill" id="queueCount">
              {bills.length} waiting
            </span>
          </div>

          {error && <p style={{ color: 'crimson', padding: '0 16px' }}>Error: {error}</p>}
          {loading && <p style={{ padding: '0 16px' }}>Loading…</p>}
          {!loading && !error && bills.length === 0 && (
            <p style={{ padding: '0 16px 16px' }}>No bill requests right now.</p>
          )}

          <div className="bill-grid" id="billGrid">
            {bills.map((bill) => {
              const cardKey = `${bill.key}:${bill.discountRequest || ''}`;
              const cardDecision = bill.discountDecision ?? localDecisions[cardKey] ?? null;
              const cardWaitingForId = Boolean(bill.discountRequest) && !cardDecision;
              const cardDiscountAmount =
                cardDecision?.status === 'approved' ? computeDiscount(cardDecision.pax) : 0;
              const cardAmountDue = Math.max(0, bill.total - cardDiscountAmount);

              return (
                <button
                  key={bill.key}
                  type="button"
                  className="bill-req"
                  onClick={() => openBill(bill)}
                >
                  <span className="bill-req__table">{tableLabel(bill)}</span>
                  {bill.customerName && (
                    <span className="bill-req__meta">{bill.customerName}</span>
                  )}
                  <span className="bill-req__meta">
                    {bill.queueNumber ? `${bill.queueNumber} · ` : ''}
                    {paxLabel(bill.pax)}
                  </span>
                  {bill.discountRequest && (
                    <span
                      className={`bill-req__discount ${
                        cardDecision?.status === 'approved'
                          ? 'bill-req__discount--done'
                          : cardDecision?.status === 'rejected'
                            ? 'bill-req__discount--rejected'
                            : ''
                      }`}
                    >
                      {cardWaitingForId
                        ? `Verify IDs: ${DISCOUNT_LABELS[bill.discountRequest] || bill.discountRequest}`
                        : cardDecision?.status === 'approved'
                          ? `Discount: ${cardDecision.pax} pax (−${formatPeso(cardDiscountAmount)})`
                          : 'Discount: 0 eligible'}
                    </span>
                  )}
                  {bill.paymentMethod === 'GCash' && (
                    <span
                      className={`bill-req__proof ${
                        bill.paymentProofStatus === 'verified'
                          ? 'bill-req__proof--verified'
                          : bill.paymentProofUrl && bill.paymentProofStatus !== 'rejected'
                            ? 'bill-req__proof--ready'
                            : ''
                      }`}
                    >
                      {cardWaitingForId
                        ? 'GCash · Pending ID check'
                        : bill.paymentProofStatus === 'verified'
                          ? 'GCash verified'
                          : bill.paymentProofUrl && bill.paymentProofStatus !== 'rejected'
                            ? 'GCash receipt uploaded'
                            : 'Show QR · Waiting for receipt'}
                    </span>
                  )}
                  <span className="bill-req__total">{formatPeso(cardAmountDue)}</span>
                  <span className="bill-req__meta">
                    Dined {formatDuration(bill.seatedAt, now)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>
      )}

      {/* Payment modal */}
      <div className="overlay" id="payOverlay" hidden={activeModal !== 'pay'}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="payTitle">
          <div className="modal-head">
            <div>
              <h3 id="payTitle">{selectedBill ? tableLabel(selectedBill) : 'Table'}</h3>
              <p id="paySub">
                {selectedBill
                  ? `${selectedBill.customerName ? `${selectedBill.customerName} · ` : ''}${selectedBill.queueNumber ? `${selectedBill.queueNumber} · ` : ''}${paxLabel(selectedBill.pax)}`
                  : ''}
              </p>
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Close"
              onClick={closeAll}
            >
              <CashierIcon name="x" />
            </button>
          </div>
          <div className="modal-body" id="payBody">
            {selectedBill && (
              <>
                <div className="pay-row">
                  <span>Seated at</span>
                  <span>
                    {selectedBill.seatedAt
                      ? new Date(selectedBill.seatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : '-'}
                  </span>
                </div>
                <div className="pay-row">
                  <span>Dining time</span>
                  <span>{formatDuration(selectedBill.seatedAt, now)}</span>
                </div>
                <div className="pay-row">
                  <span>{selectedBill.pax} × {formatPeso(PRICE_PER_PAX)}</span>
                  <span>{formatPeso(selectedBill.baseTotal)}</span>
                </div>
                <AddonRows items={selectedBill.addonItems} total={selectedBill.addonsTotal} />
                {discountAmount > 0 && (
                  <div className="pay-row pay-row--discount">
                    <span>
                      {DISCOUNT_LABELS[selectedBill.discountRequest] || 'Discount'} ({decision.pax} × 20%)
                    </span>
                    <span>−{formatPeso(discountAmount)}</span>
                  </div>
                )}
                <div className="pay-row">
                  <span>Payment method</span>
                  <span>{selectedBill.paymentMethod || 'Cash'}</span>
                </div>
                {selectedBill.discountRequest && (
                  <DiscountPanel
                    key={`${decisionKey}:${decision?.status || 'pending'}:${decision?.pax || 0}`}
                    request={selectedBill.discountRequest}
                    maxPax={selectedBill.pax}
                    grossTotal={selectedBill.total}
                    isGcash={selectedBill.paymentMethod === 'GCash'}
                    decision={decision}
                    initialDraft={decisionKey ? discountDrafts[decisionKey] ?? null : null}
                    busy={discountBusy}
                    onApprove={(pax, beneficiaries) =>
                      applyDiscountDecision('approved', pax, beneficiaries)
                    }
                    onReject={() => applyDiscountDecision('rejected', 0, [])}
                    onUndo={() => applyDiscountDecision('pending', 0, [])}
                  />
                )}
                {selectedBill.paymentMethod === 'GCash' && (
                  <GcashPanel
                    bill={selectedBill}
                    amountDue={amountDue}
                    waitingForDiscount={needsDecision}
                    busy={proofBusy}
                    onReview={reviewProof}
                  />
                )}
              </>
            )}
          </div>
          <div className="modal-foot">
            <div className="foot-total">
              <span>Total due</span>
              <strong id="payTotal">{formatPeso(amountDue)}</strong>
            </div>
            <button
              className="btn primary"
              id="confirmPayBtn"
              type="button"
              disabled={!selectedBill || isPaying || needsDecision || needsProofCheck}
              onClick={handleConfirmPayment}
            >
              <CashierIcon name="check" />
              {isPaying ? 'Processing…' : 'Confirm payment'}
            </button>
          </div>
        </div>
      </div>

      {/* Receipt modal */}
      <div className="overlay" id="receiptOverlay" hidden={activeModal !== 'receipt'}>
        <div className="modal narrow" role="dialog" aria-modal="true" aria-labelledby="receiptTitle">
          <div className="modal-head">
            <div>
              <h3 id="receiptTitle">Receipt preview</h3>
              <p id="receiptSub">{receipt ? tableLabel(receipt) : ''}</p>
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Close"
              onClick={closeAll}
            >
              <CashierIcon name="x" />
            </button>
          </div>
          <div className="modal-body receipt-wrap" id="receiptBody">
            <ReceiptContent receipt={receipt} />
          </div>
          <div className="modal-foot">
            <button
              className="btn secondary"
              id="printBtn"
              type="button"
              onClick={handlePrint}
            >
              <CashierIcon name="printer" />
              Print receipt
            </button>
            <button
              className="btn primary"
              id="doneBtn"
              type="button"
              onClick={closeAll}
            >
              <CashierIcon name="check" />
              Done
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation dialog */}
      <div className="overlay overlay-top" id="confirmOverlay" hidden={activeModal !== 'confirm'}>
        <div
          className="modal dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirmTitle"
          aria-describedby="confirmMsg"
        >
          <div className="dialog-ic" id="confirmIcon" />
          <h3 id="confirmTitle">Are you sure?</h3>
          <p id="confirmMsg" />
          <div className="dialog-actions">
            <button
              className="btn secondary"
              id="confirmCancel"
              type="button"
              onClick={() => setActiveModal(null)}
            >
              Cancel
            </button>
            <button
              className="btn primary"
              id="confirmOk"
              type="button"
              onClick={() => setActiveModal(null)}
            >
              Confirm
            </button>
          </div>
        </div>
      </div>

      <div className="toasts" id="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone === 'info' ? 'info' : ''}`}>
            <CashierIcon name={t.tone === 'info' ? 'receipt' : 'check'} />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
      {/* Print copy: rendered straight under <body> and sized to 58mm thermal paper */}
      {mounted &&
        createPortal(
          <div id="printArea" aria-hidden="true">
            <ReceiptContent receipt={receipt} />
          </div>,
          document.body
        )}
    </div>
  );
}
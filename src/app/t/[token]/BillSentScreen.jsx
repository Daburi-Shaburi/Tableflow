'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase/client';
import '../../../style/gcash.css';

const BUCKET = 'payment-proofs';
const MAX_BYTES = 5 * 1024 * 1024;

const DISCOUNT_LABELS = {
  pwd: 'PWD',
  senior: 'Senior Citizen',
  both: 'PWD / Senior Citizen',
};

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function BillBreakdown({ breakdown, discountRequest, discountPax }) {
  if (!breakdown) return null;
  const pricePerPax = Number(breakdown.pricePerPax) || 199;
  const addons = Array.isArray(breakdown.addonItems) ? breakdown.addonItems : [];
  const discountAmount = Number(breakdown.discountAmount) || 0;

  return (
    <div className="gcash-breakdown" aria-label="Updated bill breakdown">
      <div className="gcash-breakdown__title">Bill Breakdown</div>

      <div className="gcash-breakdown__row">
        <span>
          Unlimited ₱{pricePerPax} Samgyupsal × {breakdown.pax}
        </span>
        <span>{formatPeso(breakdown.baseTotal)}</span>
      </div>

      {addons.map((item) => (
        <div className="gcash-breakdown__row" key={item.key}>
          <span>
            {item.quantity} × {item.name}
          </span>
          <span>{formatPeso(item.subtotal)}</span>
        </div>
      ))}

      {discountAmount > 0 && (
        <>
          <div className="gcash-breakdown__divider" />
          <div className="gcash-breakdown__row gcash-breakdown__row--sub">
            <span>Subtotal</span>
            <span>{formatPeso(breakdown.grossTotal)}</span>
          </div>
          <div className="gcash-breakdown__row gcash-breakdown__row--discount">
            <span>
              {DISCOUNT_LABELS[discountRequest] || 'Discount'} ({discountPax} × 20%)
            </span>
            <span>−{formatPeso(discountAmount)}</span>
          </div>
        </>
      )}

      <div className="gcash-breakdown__divider" />
      <div className="gcash-breakdown__row gcash-breakdown__row--total">
        <span>Total Amount Due</span>
        <strong>{formatPeso(breakdown.amountDue)}</strong>
      </div>
    </div>
  );
}

// Shown after the customer clicks Bill Out.
// - GCash + Discount (pending cashier ID verification): Waiting screen for manual ID verification.
// - GCash (verified discount or no discount): Updated bill breakdown + printed QR steps + screenshot upload.
// - GCash (receipt uploaded): Waiting for cashier to verify screenshot.
// - GCash (verified): Payment verified confirmation.
// - Cash: Waiting screen for staff collection (with updated breakdown if a discount was verified).
export default function BillSentScreen({ token, tableNumber, tableId = null, queueId = null }) {
  const [info, setInfo] = useState(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/tableside/${token}/payment-proof`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) setInfo(data);
    } catch (err) {
      console.error('Payment status load error:', err);
    }
  }, [token]);

  useEffect(() => {
    load();
    const id = setInterval(load, 2500);
    return () => clearInterval(id);
  }, [load]);

  // Real-time updates when cashier verifies IDs, updates discount pax, or verifies GCash screenshot
  useEffect(() => {
    if (!supabase || (!tableId && !queueId)) return;
    let channel = supabase.channel(`bill-sent-live-${tableId || 't'}-${queueId || 'q'}`);

    if (tableId) {
      channel = channel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tbl_Table',
          filter: `table_id=eq.${tableId}`,
        },
        () => {
          load();
        }
      );
    }

    if (queueId) {
      channel = channel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'tbl_queue',
          filter: `queue_id=eq.${queueId}`,
        },
        () => {
          load();
        }
      );
    }

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tableId, queueId, load]);

  function clearFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
  }

  function handlePick(e) {
    const picked = e.target.files?.[0] || null;
    setError('');
    clearFile();
    if (!picked) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(picked.type)) {
      setError('Please choose a PNG or JPG screenshot.');
      return;
    }
    if (picked.size > MAX_BYTES) {
      setError('That image is too large (maximum 5 MB).');
      return;
    }
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
  }

  async function handleUpload() {
    if (!file || uploading) return;
    setUploading(true);
    setError('');
    try {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${token}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

      const res = await fetch(`/api/tableside/${token}/payment-proof`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proofUrl: data.publicUrl }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) {
        throw new Error(result.message || 'Could not send your receipt.');
      }

      clearFile();
      await load();
    } catch (err) {
      console.error('Receipt upload error:', err);
      setError(err.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  const label = <p className="gcash-card__table">Table {tableNumber}</p>;

  // Still fetching initial status
  if (!info) {
    return (
      <div className="gcash-screen" id="table-bill-sent-screen">
        <div className="gcash-card">
          {label}
          <h1>Sending your bill…</h1>
          <p>Please wait a moment while we connect to the cashier.</p>
        </div>
      </div>
    );
  }

  const isGcash = info.paymentMethod === 'gcash';
  const status = info.proofStatus;
  const discountRequest = info.discountRequest || null;
  const discountVerified = Boolean(info.discountVerified);
  const discountPax = Number(info.discountPax) || 0;
  const breakdown = info.breakdown || null;
  const discountLabel = DISCOUNT_LABELS[discountRequest] || discountRequest;

  // Step 2 (GCash + Discount requested, waiting for cashier to manually verify IDs)
  if (isGcash && discountRequest && !discountVerified) {
    return (
      <div className="gcash-screen" id="table-discount-wait-screen">
        <div className="gcash-card">
          {label}
          <span className="gcash-step-pill">Step 1 of 2 · ID Verification</span>
          <div className="gcash-spinner" aria-hidden="true" />
          <h1>Waiting for ID Verification</h1>
          <p>
            Your bill-out request and <strong>{discountLabel}</strong> discount application have
            been sent to the cashier.
          </p>
          <div className="gcash-wait-box">
            <strong>Please prepare your valid {discountLabel} ID(s).</strong>
            <p>
              Our cashier will verify your IDs and enter the number of discounted customers. Once
              verified, your updated bill breakdown and GCash screenshot upload will appear here
              automatically.
            </p>
          </div>
          <p className="gcash-live-note">This screen updates automatically — no need to refresh.</p>
        </div>
      </div>
    );
  }

  // Step 6b (GCash: payment verified by the cashier)
  if (isGcash && status === 'verified') {
    return (
      <div className="gcash-screen">
        <div className="gcash-card">
          {label}
          <h1>Payment verified!</h1>
          <p className="gcash-ok">Thank you. The cashier has confirmed your GCash payment.</p>
          {breakdown && (
            <p className="gcash-paid-total">
              Amount paid: <strong>{formatPeso(breakdown.amountDue)}</strong>
            </p>
          )}
          <p>Please wait a moment while the cashier finishes your bill.</p>
        </div>
      </div>
    );
  }

  // Step 6a (GCash: screenshot sent, waiting for the cashier to verify it)
  if (isGcash && status === 'pending') {
    return (
      <div className="gcash-screen">
        <div className="gcash-card">
          {label}
          <div className="gcash-spinner" aria-hidden="true" />
          <h1>GCash screenshot received</h1>
          <p>
            Your GCash invoice screenshot has been sent to the cashier for verification.
          </p>
          {breakdown && (
            <BillBreakdown
              breakdown={breakdown}
              discountRequest={discountRequest}
              discountPax={discountPax}
            />
          )}
          <p className="gcash-live-note">
            Please stay at your table. This screen will update automatically once verified.
          </p>
        </div>
      </div>
    );
  }

  // Step 4 & 5 (GCash: show updated bill breakdown + printed QR instructions + upload invoice screenshot)
  if (isGcash) {
    return (
      <div className="gcash-screen" id="table-gcash-upload-screen">
        <div className="gcash-card gcash-card--wide">
          {label}
          {discountRequest && (
            <span className="gcash-step-pill gcash-step-pill--ready">
              Step 2 of 2 · Pay &amp; Upload GCash Invoice
            </span>
          )}
          <h1>{discountRequest ? 'Updated Bill & GCash Payment' : 'Pay via GCash'}</h1>

          {discountRequest && discountVerified && (
            <p className={discountPax > 0 ? 'gcash-discount-ok' : 'gcash-discount-none'}>
              {discountPax > 0
                ? `ID verified! ${discountLabel} discount applied for ${discountPax} ${
                    discountPax === 1 ? 'customer' : 'customers'
                  } (−${formatPeso(breakdown?.discountAmount || 0)}).`
                : 'ID verification complete. No eligible discount was applied; regular rates apply.'}
            </p>
          )}

          <BillBreakdown
            breakdown={breakdown}
            discountRequest={discountRequest}
            discountPax={discountPax}
          />

          {status === 'rejected' && (
            <p className="gcash-warn">
              The cashier could not verify your last receipt. Please upload a clear screenshot of
              your GCash payment invoice.
            </p>
          )}

          <ol className="gcash-steps">
            <li>
              Wait for the cashier to come to your table and show the{' '}
              <strong>printed GCash QR code</strong>.
            </li>
            <li>
              Scan the QR code and pay{' '}
              <strong>{formatPeso(breakdown?.amountDue || 0)}</strong> via GCash.
            </li>
            <li>
              Take a screenshot of your <strong>GCash invoice</strong> and upload it below so the
              cashier can verify your payment.
            </li>
          </ol>

          <label className="gcash-upload-label" htmlFor="gcash-invoice-input">
            Upload GCash invoice screenshot
          </label>
          <input
            id="gcash-invoice-input"
            className="gcash-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePick}
            disabled={uploading}
          />
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="gcash-preview" src={previewUrl} alt="Your GCash receipt" />
          )}
          {error && <p className="gcash-error">{error}</p>}

          <button
            type="button"
            className="gcash-btn"
            onClick={handleUpload}
            disabled={!file || uploading}
          >
            {uploading ? 'Uploading…' : 'Send GCash Invoice Screenshot'}
          </button>
        </div>
      </div>
    );
  }

  // Cash payment waiting screen
  return (
    <div className="gcash-screen" id="table-bill-sent-screen">
      <div className="gcash-card">
        {label}
        <h1>Your bill has been sent!</h1>
        {discountRequest && !discountVerified ? (
          <p>
            Please prepare your valid <strong>{discountLabel}</strong> ID(s) for verification. The
            cashier or server will collect and confirm your payment shortly.
          </p>
        ) : (
          <p>Please wait patiently for staff to collect and confirm your payment.</p>
        )}
        {discountRequest && discountVerified && breakdown && (
          <BillBreakdown
            breakdown={breakdown}
            discountRequest={discountRequest}
            discountPax={discountPax}
          />
        )}
      </div>
    </div>
  );
}

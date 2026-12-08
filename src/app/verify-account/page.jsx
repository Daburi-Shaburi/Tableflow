'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { KioskBrandLogo } from '../../components/BrandLogo';

function VerifyAccountContent() {
  const searchParams = useSearchParams();
  const initialPhone = searchParams.get('phone') || '';

  const [phone, setPhone] = useState(initialPhone);
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState('form'); // 'form' | 'success'
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [username, setUsername] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!phone.trim() || !otp.trim()) {
      setError('Please enter your mobile number and the 6-digit OTP code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), otp: otp.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Verification failed.');
        return;
      }

      setStatus('success');
      setUsername(data.username || '');
      setMessage(data.message || 'Your account has been verified!');
    } catch {
      setError('Network error while verifying your account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: '#faf4ec',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <section
        style={{
          width: '100%',
          maxWidth: '460px',
          background: '#fffdf9',
          border: '1px solid #e7d8c9',
          borderRadius: '18px',
          padding: '32px 28px',
          boxShadow: '0 14px 36px rgba(90, 29, 22, 0.1)',
          textAlign: 'center',
        }}
      >
        <div style={{ marginBottom: '22px' }}>
          <KioskBrandLogo />
        </div>

        {status === 'form' ? (
          <form onSubmit={handleSubmit} style={{ textAlign: 'left', display: 'grid', gap: '14px' }}>
            <div style={{ textAlign: 'center', marginBottom: '4px' }}>
              <h1 style={{ margin: '0 0 6px', fontSize: '1.35rem', color: '#4a1b12' }}>
                Verify Mobile Number
              </h1>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#7a6b63', lineHeight: 1.5 }}>
                Enter the 6-digit OTP sent to your mobile number to activate your staff account.
              </p>
            </div>

            <div>
              <label
                htmlFor="verify-phone"
                style={{
                  display: 'block',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#7a6b63',
                  marginBottom: '6px',
                }}
              >
                Mobile Number
              </label>
              <input
                id="verify-phone"
                type="tel"
                placeholder="09171234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid #d9c6b4',
                  fontSize: '0.96rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="verify-otp"
                style={{
                  display: 'block',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#7a6b63',
                  marginBottom: '6px',
                }}
              >
                6-Digit OTP Code
              </label>
              <input
                id="verify-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="------"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid #d9c6b4',
                  fontSize: '1.15rem',
                  letterSpacing: '0.25em',
                  textAlign: 'center',
                  fontWeight: 700,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {error && (
              <p style={{ margin: 0, color: '#b91c1c', fontSize: '0.88rem', fontWeight: 600 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{
                marginTop: '4px',
                padding: '12px 20px',
                borderRadius: '10px',
                border: 'none',
                background: '#9b3d28',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.96rem',
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              {submitting ? 'Verifying...' : 'Verify Account'}
            </button>

            <div style={{ textAlign: 'center', marginTop: '4px' }}>
              <Link href="/staff" style={{ fontSize: '0.86rem', color: '#9b3d28', fontWeight: 600 }}>
                Back to Staff Login
              </Link>
            </div>
          </form>
        ) : (
          <>
            <div
              style={{
                width: '56px',
                height: '56px',
                margin: '0 auto 14px',
                borderRadius: '50%',
                background: '#dcfce7',
                color: '#15803d',
                display: 'grid',
                placeItems: 'center',
                fontSize: '1.75rem',
                fontWeight: 700,
              }}
            >
              ✓
            </div>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.4rem', color: '#15803d' }}>
              Account Verified
            </h1>
            {username && (
              <p style={{ margin: '0 0 8px', fontWeight: 700, color: '#4a1b12' }}>
                Username: {username}
              </p>
            )}
            <p style={{ margin: '0 0 22px', color: '#5c4b43', lineHeight: 1.5 }}>
              {message}
            </p>
            <Link
              href="/staff"
              style={{
                display: 'inline-block',
                padding: '12px 26px',
                borderRadius: '10px',
                background: '#9b3d28',
                color: '#fff',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Go to Staff Login
            </Link>
          </>
        )}
      </section>
    </main>
  );
}

export default function VerifyAccountPage() {
  return (
    <Suspense
      fallback={
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#faf4ec' }}>
          <p>Loading verification...</p>
        </main>
      }
    >
      <VerifyAccountContent />
    </Suspense>
  );
}

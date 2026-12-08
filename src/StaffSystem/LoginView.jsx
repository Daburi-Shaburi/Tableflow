import { useEffect, useState } from 'react';
import '../style/login.css';
import '../style/login-responsive.css';

export default function LoginView({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotSentOpen, setForgotSentOpen] = useState(false);
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [submittingForgot, setSubmittingForgot] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ username: '', password: '' });
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!forgotOpen && !forgotSentOpen) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (forgotOpen && !submittingForgot) {
          setForgotOpen(false);
        }
        if (forgotSentOpen) {
          setForgotSentOpen(false);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [forgotOpen, forgotSentOpen, submittingForgot]);

  function openForgotModal() {
    setForgotUsername('');
    setForgotNewPassword('');
    setShowForgotPassword(false);
    setForgotError('');
    setForgotSuccess('');
    setForgotOpen(true);
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    if (submittingForgot) return;

    const cleanUsername = forgotUsername.trim();
    if (!cleanUsername) {
      setForgotError('Please enter your username.');
      return;
    }
    if (!forgotNewPassword || forgotNewPassword.length < 8) {
      setForgotError('New password must be at least 8 characters long.');
      return;
    }

    setForgotError('');
    setForgotSuccess('');
    setSubmittingForgot(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          newPassword: forgotNewPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setForgotError(data.message || 'Unable to submit password change request.');
        return;
      }
      setForgotUsername('');
      setForgotNewPassword('');
      setShowForgotPassword(false);
      setForgotOpen(false);
      setForgotSentOpen(true);
    } catch {
      setForgotError('Network error while submitting password change request.');
    } finally {
      setSubmittingForgot(false);
    }
  }

  function handleUsernameChange(e) {
    const val = e.target.value;
    setUsername(val);
    if (fieldErrors.username) {
      setFieldErrors((prev) => ({ ...prev, username: '' }));
    }
    if (errorMsg) setErrorMsg('');
  }

  function handlePasswordChange(e) {
    const val = e.target.value;
    setPassword(val);
    if (!val && showPassword) {
      setShowPassword(false);
    }
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: '' }));
    }
    if (errorMsg) setErrorMsg('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    setErrorMsg('');
    const cleanUsername = username.trim();
    const nextFieldErrors = {
      username: cleanUsername ? '' : 'Please enter your username.',
      password: password ? '' : 'Please enter your password.',
    };

    if (nextFieldErrors.username || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({ username: '', password: '' });
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUsername, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.user) {
        setErrorMsg(data.message || 'Invalid username or password.');
        return;
      }

      onLoginSuccess?.(data.user);
    } catch {
      setErrorMsg('Unable to reach the server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const hasPasswordText = password.length > 0;

  return (
    <div className="login-page">
      <svg className="icon-sprite" aria-hidden="true">
        <symbol id="icon-user" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="10" r="3.2" />
          <path d="M5.8 18.5c1.4-2.4 3.6-3.6 6.2-3.6s4.8 1.2 6.2 3.6" />
        </symbol>
        <symbol id="icon-lock" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            stroke="none"
            d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2 0h6V8a3 3 0 0 0-6 0zm3 4.2a1.6 1.6 0 0 0-.8 3v1.6h1.6v-1.6a1.6 1.6 0 0 0-.8-3z"
          />
        </symbol>
        <symbol id="icon-eye" viewBox="0 0 24 24">
          <path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" />
          <circle cx="12" cy="12" r="3.2" />
        </symbol>
        <symbol id="icon-eye-off" viewBox="0 0 24 24">
          <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10.5 7 10.5 7a17 17 0 0 1-3.2 3.9M6.6 6.7A17 17 0 0 0 1.5 12S5.5 19 12 19a9.6 9.6 0 0 0 4.1-.9M9.9 9.9a3.2 3.2 0 0 0 4.2 4.2" />
        </symbol>
        <symbol id="icon-info" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5.5M12 7.8h.01" />
        </symbol>
        <symbol id="icon-alert" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 7v6M12 16.2h.01" />
        </symbol>
      </svg>

      <main className="login-screen">
        <div className="login-logo" aria-hidden="true" />

        <section className="login-panel">
          <h1 className="login-title">Welcome Back!</h1>
          <p className="login-subtitle">
            Sign in to continue to your Samgyupsal experience.
          </p>

          <form id="login-form" noValidate onSubmit={handleSubmit}>
            <div className="field">
              <label className="field-label" htmlFor="username-input">
                Username
              </label>
              <div
                className={`input-wrap ${fieldErrors.username ? 'input-wrap--error' : ''}`.trim()}
                id="username-wrap"
              >
                <svg className="icon input-icon" aria-hidden="true">
                  <use href="#icon-user" />
                </svg>
                <input
                  className="input"
                  type="text"
                  id="username-input"
                  placeholder="Enter your username"
                  autoComplete="username"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.username)}
                  aria-describedby={fieldErrors.username ? 'username-error' : undefined}
                  value={username}
                  onChange={handleUsernameChange}
                />
              </div>
              {fieldErrors.username && (
                <p className="field-error" id="username-error" role="alert">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="password-input">
                Password
              </label>
              <div
                className={`input-wrap ${fieldErrors.password ? 'input-wrap--error' : ''}`.trim()}
                id="password-wrap"
              >
                <svg className="icon input-icon" aria-hidden="true">
                  <use href="#icon-lock" />
                </svg>
                <input
                  className="input input--with-button"
                  type={showPassword ? 'text' : 'password'}
                  id="password-input"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                  value={password}
                  onChange={handlePasswordChange}
                />
                <button
                  type="button"
                  className={`show-password-button ${hasPasswordText ? 'show-password-button--visible' : ''}`.trim()}
                  id="toggle-password-button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  tabIndex={hasPasswordText ? 0 : -1}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <svg className="icon" aria-hidden="true">
                    <use href={showPassword ? '#icon-eye-off' : '#icon-eye'} />
                  </svg>
                </button>
              </div>
              {fieldErrors.password && (
                <p className="field-error" id="password-error" role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div className="login-links">
              <button
                type="button"
                className="link-button"
                id="forgot-button"
                onClick={openForgotModal}
              >
                Forgot Password?
              </button>
            </div>

            {errorMsg && (
              <p className="form-error" id="login-error" role="alert">
                <svg className="icon" aria-hidden="true">
                  <use href="#icon-alert" />
                </svg>
                <span id="login-error-text">
                  {errorMsg}
                  {errorMsg.toLowerCase().includes('not yet verified') && (
                    <>
                      {' '}
                      <a
                        href="/verify-account"
                        style={{ color: '#9b3d28', fontWeight: 700, textDecoration: 'underline' }}
                      >
                        Verify Mobile Number
                      </a>
                    </>
                  )}
                </span>
              </p>
            )}

            <button
              type="submit"
              className="button button--primary button--full"
              id="login-button"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? 'Signing In...' : 'Log In'}
            </button>
          </form>
        </section>
      </main>

      {forgotOpen && (
        <div
          className="modal-overlay"
          id="forgot-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingForgot) setForgotOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-title"
          >
            <div className="modal-body" style={{ textAlign: 'left' }}>
              <div style={{ textAlign: 'center', marginBottom: '12px' }}>
                <svg className="icon icon--huge" aria-hidden="true">
                  <use href="#icon-lock" />
                </svg>
                <h2 className="modal-title" id="forgot-title">
                  Forgot Password?
                </h2>
                <p className="modal-text" style={{ marginBottom: 0 }}>
                  Enter your username and desired new password to send a reset request to the Admin or Owner.
                </p>
              </div>

              <form onSubmit={handleForgotSubmit} style={{ display: 'grid', gap: '12px' }} noValidate>
                <div className="field">
                  <label className="field-label" htmlFor="forgot-username">Username</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon" aria-hidden="true">
                      <use href="#icon-user" />
                    </svg>
                    <input
                      id="forgot-username"
                      type="text"
                      className="input"
                      placeholder="Enter your username"
                      autoComplete="username"
                      autoFocus
                      value={forgotUsername}
                      disabled={submittingForgot}
                      onChange={(e) => {
                        setForgotUsername(e.target.value);
                        if (forgotError) setForgotError('');
                        if (forgotSuccess) setForgotSuccess('');
                      }}
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="forgot-new-password">New Password</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon" aria-hidden="true">
                      <use href="#icon-lock" />
                    </svg>
                    <input
                      id="forgot-new-password"
                      type={showForgotPassword ? 'text' : 'password'}
                      className="input input--with-button"
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      value={forgotNewPassword}
                      disabled={submittingForgot}
                      onChange={(e) => {
                        setForgotNewPassword(e.target.value);
                        if (!e.target.value && showForgotPassword) setShowForgotPassword(false);
                        if (forgotError) setForgotError('');
                        if (forgotSuccess) setForgotSuccess('');
                      }}
                    />
                    <button
                      type="button"
                      className={`show-password-button ${forgotNewPassword ? 'show-password-button--visible' : ''}`.trim()}
                      aria-label={showForgotPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showForgotPassword}
                      tabIndex={forgotNewPassword ? 0 : -1}
                      onClick={() => setShowForgotPassword((prev) => !prev)}
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href={showForgotPassword ? '#icon-eye-off' : '#icon-eye'} />
                      </svg>
                    </button>
                  </div>
                </div>

                {forgotError && (
                  <p className="form-error" role="alert" style={{ margin: 0 }}>
                    {forgotError}
                  </p>
                )}

                {forgotSuccess && (
                  <p
                    role="status"
                    style={{
                      margin: 0,
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: '#edf7ed',
                      border: '1px solid #b7dfb9',
                      color: '#1b5e20',
                      fontSize: '0.88rem',
                      fontWeight: 600,
                    }}
                  >
                    {forgotSuccess}
                  </p>
                )}

                <div className="modal-buttons" style={{ marginTop: '4px' }}>
                  <button
                    type="button"
                    className="button button--outline"
                    disabled={submittingForgot}
                    onClick={() => setForgotOpen(false)}
                  >
                    {forgotSuccess ? 'Close' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="button button--primary"
                    id="forgot-ok-button"
                    disabled={submittingForgot}
                  >
                    {submittingForgot ? 'Sending...' : 'Confirm'}
                  </button>
                </div>
              </form>
            </div>
          </section>
        </div>
      )}

      {forgotSentOpen && (
        <div
          className="modal-overlay"
          id="forgot-sent-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setForgotSentOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-sent-title"
          >
            <div className="modal-body">
              <svg className="icon icon--huge" aria-hidden="true">
                <use href="#icon-info" />
              </svg>
              <h2 className="modal-title" id="forgot-sent-title">
                Request Sent
              </h2>
              <p className="modal-text">
                Please contact and notify an admin or owner that you have requested a password change.
              </p>
              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--primary"
                  autoFocus
                  onClick={() => setForgotSentOpen(false)}
                >
                  OK
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

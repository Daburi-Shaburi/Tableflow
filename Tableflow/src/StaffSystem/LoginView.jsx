import { useState } from 'react';
import '../style/login.css';
import '../style/login-responsive.css';

export default function LoginView({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

async function handleSubmit(e) {
  e.preventDefault();
  setErrorMsg('');

  const cleanUsername = username.trim();
  if (!cleanUsername || !password) {
    setErrorMsg('Please enter both your username and password.');
    return;
  }

  setSubmitting(true);
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cleanUsername, password }),
    });

    const data = await res.json();

    if (!res.ok || !data.user) {
      setErrorMsg(data.message || 'Error: Invalid username or password.');
      return;
    }

    onLoginSuccess?.(data.user);
  } catch {
    setErrorMsg('Unable to reach the server. Please try again.');
  } finally {
    setSubmitting(false);
  }
}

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
          <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10.5 7 10.5 7a17 17 0 0 1-3.2 3.9M6.6 6.7A17 17 0 0 0 1.5 12S5.5 19 12 19a9.600 9.600 0 0 0 4.100-.9M9.900 9.900a3.200 3.200 0 0 0 4.200 4.200" />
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
        <div className="login-logo" />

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
              <div className="input-wrap" id="username-wrap">
                <svg className="icon input-icon">
                  <use href="#icon-user" />
                </svg>
                <input
                  className="input"
                  type="text"
                  id="username-input"
                  placeholder="Username"
                  autoComplete="username"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <p className="field-error" id="username-error" role="alert" hidden />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="password-input">
                Password
              </label>
              <div className="input-wrap" id="password-wrap">
                <svg className="icon input-icon">
                  <use href="#icon-lock" />
                </svg>
                <input
                  className="input input--with-button"
                  type={showPassword ? 'text' : 'password'}
                  id="password-input"
                  placeholder="Password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="show-password-button"
                  id="toggle-password-button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <svg className="icon">
                    <use href={showPassword ? '#icon-eye-off' : '#icon-eye'} />
                  </svg>
                </button>
              </div>
              <p className="field-error" id="password-error" role="alert" hidden />
            </div>

            <div className="login-links">
              <button
                type="button"
                className="link-button"
                id="forgot-button"
                onClick={() => setForgotOpen(true)}
              >
                Forgot Password?
              </button>
            </div>

            <p className="form-error" id="login-error" role="alert" hidden={!errorMsg}>
              <svg className="icon">
                <use href="#icon-alert" />
              </svg>
              <span id="login-error-text">{errorMsg}</span>
            </p>

            <button
              type="submit"
              className="button button--primary button--full"
              id="login-button"
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Log In'}
            </button>
          </form>
        </section>
      </main>

      <div className="modal-overlay" id="forgot-overlay" hidden={!forgotOpen}>
        <section
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
        >
          <div className="modal-bar" />
          <div className="modal-body">
            <svg className="icon icon--huge">
              <use href="#icon-info" />
            </svg>
            <h2 className="modal-title" id="forgot-title">
              Forgot Password?
            </h2>
            <p className="modal-text">
              Please contact the Administrator to reset your password.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="button button--primary"
                id="forgot-ok-button"
                onClick={() => setForgotOpen(false)}
              >
                OK
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
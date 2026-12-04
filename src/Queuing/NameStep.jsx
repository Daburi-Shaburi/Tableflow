import { useCallback, useEffect, useState } from 'react';

const MAX_NAME = 20;
const MIN_LETTERS = 2;
const ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];
const ALLOWED = /^[A-Za-z0-9 '.-]$/;

export default function NameStep({ initialName = '', onBack, onNext }) {
  const [name, setName] = useState(initialName);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState('');

  // raw = true for a physical keyboard (keep the case exactly as typed)
  const press = useCallback(
    (ch, raw = false) => {
      setError('');
      setName((prev) => {
        if (prev.length >= MAX_NAME) return prev;
        if (ch === ' ' && (prev === '' || prev.endsWith(' '))) return prev;
        let c = ch;
        if (!raw && /[a-z]/i.test(ch)) {
          const startOfWord = prev === '' || prev.endsWith(' ');
          c = caps || startOfWord ? ch.toUpperCase() : ch.toLowerCase();
        }
        return prev + c;
      });
    },
    [caps]
  );

  const backspace = useCallback(() => {
    setError('');
    setName((prev) => prev.slice(0, -1));
  }, []);

  const submit = useCallback(() => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.replace(/[^A-Za-z0-9]/g, '').length < MIN_LETTERS) {
      setError('Please enter your name or nickname (at least 2 letters).');
      return;
    }
    onNext(clean);
  }, [name, onNext]);

  // Also accept a physical keyboard
  useEffect(() => {
    function onKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (e.key.length === 1 && ALLOWED.test(e.key)) {
        e.preventDefault();
        press(e.key, true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [backspace, press, submit]);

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

      <h1 className="screen-title">Please enter your name or nickname.</h1>

      <div className="name-wrapper">
        <div
          className={`name-display ${name ? '' : 'name-display--empty'}`}
          aria-live="polite"
        >
          {name || 'Your name'}
        </div>

        <div className="name-meta">
          <span className="name-error" role="alert">{error}</span>
          <span className="name-count">{name.length}/{MAX_NAME}</span>
        </div>

        <div className="kb">
          {ROWS.map((row, i) => (
            <div className="kb-row" key={i}>
              {row.map((k) => (
                <button key={k} type="button" className="kb-key" onClick={() => press(k)}>
                  {k}
                </button>
              ))}
              {i === 3 && (
                <button
                  type="button"
                  className="kb-key kb-key--wide"
                  aria-label="Delete last character"
                  onClick={backspace}
                >
                  ⌫
                </button>
              )}
            </div>
          ))}
          <div className="kb-row">
            <button
              type="button"
              className={`kb-key kb-key--wide ${caps ? 'kb-key--active' : ''}`}
              aria-pressed={caps}
              onClick={() => setCaps((c) => !c)}
            >
              CAPS
            </button>
            <button type="button" className="kb-key" onClick={() => press("'")}>&apos;</button>
            <button type="button" className="kb-key kb-key--space" onClick={() => press(' ')}>
              SPACE
            </button>
            <button type="button" className="kb-key" onClick={() => press('-')}>-</button>
            <button type="button" className="kb-key" onClick={() => press('.')}>.</button>
          </div>
        </div>
      </div>

      <div className="button-row">
        <button type="button" className="button button--outline" onClick={onBack}>
          Back
        </button>
        <button type="button" className="button button--primary" onClick={submit}>
          Next
        </button>
      </div>
    </main>
  );
}

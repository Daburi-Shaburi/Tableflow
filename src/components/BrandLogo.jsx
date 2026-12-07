export function BrandFlameIcon({ className = '', style, size }) {
  const mergedStyle = size
    ? { width: size, height: size, flexShrink: 0, ...style }
    : style;

  return (
    <svg
      className={className}
      style={mergedStyle}
      viewBox="6.5 1 11 16"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        stroke="none"
        d="M12 1.5c.6 3.2 4.5 5.4 4.5 10a4.5 4.5 0 0 1-9 0c0-1.7.7-3 1.8-4 .1 1.2.6 2 1.4 2.4C10.5 7.5 10.8 4.2 12 1.5z"
      />
    </svg>
  );
}

export function KioskBrandLogo() {
  return (
    <div
      className="logo-area"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          color: '#6b2116',
        }}
      >
        <BrandFlameIcon
          style={{
            width: '34px',
            height: '46px',
            color: '#c2410c',
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontSize: '2.1rem',
            fontWeight: 800,
            letterSpacing: '0.03em',
            lineHeight: 1,
          }}
        >
          UNLTD <span style={{ color: '#c2410c' }}>199</span>
        </span>
      </div>
      <small
        style={{
          fontSize: '0.92rem',
          fontWeight: 600,
          color: '#8c3b2b',
          letterSpacing: '0.02em',
        }}
      >
        Samgyupsal Korean Grill House
      </small>
    </div>
  );
}

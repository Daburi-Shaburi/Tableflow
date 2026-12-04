export default function ConfirmStep({
  paxCount,
  customerName = '',
  onCancel,
  onConfirm,
  isLoading = false,
}) {
  const labelText = Number(paxCount) === 1 ? 'person' : 'people';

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

        <h1 className="screen-title">Please confirm the number of people dining.</h1>

        <section className="card confirm-card">
          <div className="card-header">Number of People Dining</div>

          <div className="card-body">
            <div className="confirm-number">{paxCount || 0}</div>
            <div className="confirm-label">{labelText}</div>
            {customerName ? <div className="confirm-name">Name: {customerName}</div> : null}
          </div>
        </section>

        <div className="button-row">
          <button
            type="button"
            className="button button--outline"
            onClick={onCancel}
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? 'Generating Queue...' : 'Confirm'}
          </button>
        </div>
      </main>

      <div className="toast" />
    </>
  );
}
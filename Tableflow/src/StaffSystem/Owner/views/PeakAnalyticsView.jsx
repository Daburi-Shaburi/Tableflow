export default function PeakAnalyticsView({ isVisible }) {
  return (
    <div id="view-peak" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-pulse" /></svg></span>
        <div><h2>Peak Analytics</h2><p>See when the restaurant is busiest by hour, day, or season.</p></div>
      </div>
      <section className="panel filter-panel">
        <div className="peak-controls">
          <div className="field">
            <label>View</label>
            <div className="segmented" id="peak-mode" role="group" aria-label="Chart type">
              <button type="button" className="segmented-btn is-active" data-mode="hourly"><svg className="icon"><use href="#icon-clock" /></svg>Hourly</button>
              <button type="button" className="segmented-btn" data-mode="daily"><svg className="icon"><use href="#icon-calendar" /></svg>Daily</button>
              <button type="button" className="segmented-btn" data-mode="seasonal"><svg className="icon"><use href="#icon-sun" /></svg>Seasonal</button>
            </div>
          </div>
          <div className="field">
            <label>Measure</label>
            <div className="segmented segmented--2" id="peak-metric" role="group" aria-label="Measure">
              <button type="button" className="segmented-btn is-active" data-metric="sales"><svg className="icon"><use href="#icon-peso" /></svg>Sales</button>
              <button type="button" className="segmented-btn" data-metric="orders"><svg className="icon"><use href="#icon-bag" /></svg>Orders</button>
            </div>
          </div>
        </div>
        <div className="filter-grid filter-grid--3">
          <div className="field">
            <label htmlFor="peak-quick">Date Range</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select className="select has-icon" id="peak-quick" defaultValue="30">
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="90">Last 90 Days</option>
                <option value="365">Last 12 Months</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
          <div className="field"><label htmlFor="peak-from">From</label><input className="input" type="date" id="peak-from" /></div>
          <div className="field"><label htmlFor="peak-to">To</label><input className="input" type="date" id="peak-to" /></div>
        </div>
        <p className="field-error" id="peak-error" />
      </section>
      <div className="stat-grid stat-grid--3">
        <div className="stat-card"><span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-pulse" /></svg></span><div><p className="stat-label" id="pk-1-label">Busiest</p><p className="stat-number stat-number--md" id="pk-1">-</p><p className="stat-sub" id="pk-1-sub">-</p></div></div>
        <div className="stat-card"><span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-clock" /></svg></span><div><p className="stat-label" id="pk-2-label">Slowest</p><p className="stat-number stat-number--md" id="pk-2">-</p><p className="stat-sub" id="pk-2-sub">-</p></div></div>
        <div className="stat-card"><span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span><div><p className="stat-label" id="pk-3-label">Average</p><p className="stat-number stat-number--md" id="pk-3">-</p><p className="stat-sub" id="pk-3-sub">-</p></div></div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title"><svg className="icon"><use href="#icon-pulse" /></svg><span id="peak-chart-title">Peak Hours</span></h2>
          <span className="pill" id="peak-range-pill">-</span>
        </div>
        <div className="chart-box chart-box--tall" id="peak-chart" />
        <p className="insight" id="peak-insight" />
      </section>
    </div>
  );
}

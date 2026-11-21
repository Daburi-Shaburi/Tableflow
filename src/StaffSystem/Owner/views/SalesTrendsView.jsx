export default function SalesTrendsView({ isVisible }) {
  return (
    <div id="view-sales" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-chart-line" /></svg></span>
        <div>
          <h2>Sales &amp; Trends</h2>
          <p>Track sales performance, trends, and peak hours.</p>
        </div>
      </div>
      <section className="panel filter-panel">
        <div className="filter-grid">
          <div className="field">
            <label htmlFor="sales-category">Category</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-tag" /></svg>
              <select className="select has-icon" id="sales-category" defaultValue="all">
                <option value="all">All Categories</option>
                <option>Unli 199</option>
                <option>Drinks</option>
                <option>Meat</option>
                <option>Sauces</option>
                <option>Sides</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="sales-period">Time Period</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select className="select has-icon" id="sales-period" defaultValue="week">
                <option value="today">24 Hours</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
                <option value="year">Yearly</option>
              </select>
            </div>
          </div>
        </div>
      </section>
      <div className="stat-grid stat-grid--4">
        <div className="stat-card">
          <span className="stat-icon"><svg className="icon"><use href="#icon-peso" /></svg></span>
          <div><p className="stat-label">Today&apos;s Sales</p><p className="stat-number stat-number--money" id="kpi-today">-</p><p className="stat-sub" id="kpi-today-sub">-</p></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-calendar" /></svg></span>
          <div><p className="stat-label">Weekly Sales</p><p className="stat-number stat-number--money" id="kpi-week">-</p><p className="stat-sub" id="kpi-week-sub">-</p></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-chart-line" /></svg></span>
          <div><p className="stat-label">Monthly Sales</p><p className="stat-number stat-number--money" id="kpi-month">-</p><p className="stat-sub" id="kpi-month-sub">-</p></div>
        </div>
        <div className="stat-card">
          <span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-users" /></svg></span>
          <div><p className="stat-label">Total Customers</p><p className="stat-number" id="kpi-customers">-</p><p className="stat-sub" id="kpi-customers-sub">-</p></div>
        </div>
      </div>
      <div className="two-column">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><svg className="icon"><use href="#icon-chart-line" /></svg>Sales Trend</h2>
            <span className="pill" id="trend-pill">-</span>
          </div>
          <div className="chart-box" id="trend-chart" />
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><svg className="icon"><use href="#icon-trophy" /></svg><span id="top-title">Top Selling</span></h2>
            <span className="pill" id="top-pill">-</span>
          </div>
          <div className="chart-box" id="top-chart" />
          <p className="chart-note" id="top-note" />
        </section>
      </div>
      <section className="panel panel--spaced">
        <div className="panel-head">
          <h2 className="panel-title"><svg className="icon"><use href="#icon-clock" /></svg>Peak Hours Analysis</h2>
          <span className="pill" id="peak-pill">-</span>
        </div>
        <div className="peak-grid" id="peak-blocks" />
      </section>
    </div>
  );
}

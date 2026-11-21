export default function SalesReportView({ isVisible }) {
  return (
    <div id="view-report" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-report" /></svg></span>
        <div><h2>Sales Report</h2><p>Generate a report for financial auditing.</p></div>
      </div>
      <section className="panel filter-panel">
        <div className="filter-grid filter-grid--4">
          <div className="field">
            <label htmlFor="rep-quick">Date Range</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select className="select has-icon" id="rep-quick" defaultValue="7">
                <option value="today">Today</option>
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="month">This Month</option>
                <option value="lastmonth">Last Month</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
          <div className="field"><label htmlFor="rep-from">From</label><input className="input" type="date" id="rep-from" /></div>
          <div className="field"><label htmlFor="rep-to">To</label><input className="input" type="date" id="rep-to" /></div>
          <div className="field field--action">
            <button type="button" className="button button--primary" id="rep-generate">
              <svg className="icon"><use href="#icon-report" /></svg>Generate Report
            </button>
          </div>
        </div>
        <p className="field-error" id="rep-error" />
      </section>
      <div id="rep-results">
        <div className="report-head">
          <div>
            <h3 className="report-title" id="rep-title">Sales Report</h3>
            <p className="report-meta" id="rep-meta">-</p>
          </div>
          <div className="report-actions">
            <button type="button" className="button button--outline button--small" id="rep-csv">
              <svg className="icon"><use href="#icon-download" /></svg>Download CSV
            </button>
            <button type="button" className="button button--outline button--small" id="rep-print">
              <svg className="icon"><use href="#icon-print" /></svg>Print
            </button>
          </div>
        </div>
        <div className="stat-grid stat-grid--4">
          <div className="stat-card">
            <span className="stat-icon"><svg className="icon"><use href="#icon-peso" /></svg></span>
            <div><p className="stat-label">Total Revenue</p><p className="stat-number stat-number--money" id="rep-revenue">-</p></div>
          </div>
          <div className="stat-card">
            <span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-bag" /></svg></span>
            <div><p className="stat-label">Number of Orders</p><p className="stat-number" id="rep-orders">-</p></div>
          </div>
          <div className="stat-card">
            <span className="stat-icon stat-icon--warning"><svg className="icon"><use href="#icon-receipt" /></svg></span>
            <div><p className="stat-label">Avg. Order Value</p><p className="stat-number stat-number--money" id="rep-aov">-</p></div>
          </div>
          <div className="stat-card">
            <span className="stat-icon stat-icon--occupied"><svg className="icon"><use href="#icon-utensils" /></svg></span>
            <div><p className="stat-label">Items Sold</p><p className="stat-number" id="rep-items">-</p></div>
          </div>
        </div>
        <section className="panel panel--flush">
          <div className="panel-head panel-head--pad">
            <h2 className="panel-title"><svg className="icon"><use href="#icon-calendar" /></svg><span id="rep-breakdown-title">Sales Breakdown</span></h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th id="rep-col-date">Date</th>
                  <th className="num">Orders</th>
                  <th className="num">Items Sold</th>
                  <th className="num">Revenue</th>
                  <th>Share of Revenue</th>
                </tr>
              </thead>
              <tbody id="rep-body" />
              <tfoot id="rep-foot" />
            </table>
          </div>
          <div className="table-foot">
            <span className="table-note"><svg className="icon"><use href="#icon-info" /></svg><span id="rep-note" /></span>
          </div>
        </section>
      </div>
    </div>
  );
}

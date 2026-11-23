export default function TransactionsView({ isVisible }) {
  return (
    <div id="view-transactions" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-receipt" /></svg></span>
        <div><h2>Transactions</h2><p>Review completed sales records for auditing.</p></div>
      </div>
      <section className="panel panel--flush">
        <div className="toolbar toolbar--grid">
          <div className="field">
            <label htmlFor="tx-quick">Date Range</label>
            <select className="select" id="tx-quick" defaultValue="7">
              <option value="today">Today</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="month">This Month</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div className="field"><label htmlFor="tx-from">From</label><input className="input" type="date" id="tx-from" /></div>
          <div className="field"><label htmlFor="tx-to">To</label><input className="input" type="date" id="tx-to" /></div>
          <div className="field">
            <label htmlFor="tx-status">Status</label>
            <select className="select" id="tx-status" defaultValue="all">
              <option value="all">All Status</option>
              <option>Completed</option>
              <option>Refunded</option>
              <option>Voided</option>
            </select>
          </div>
          <div className="field field--search">
            <label htmlFor="tx-search">Search</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-search" /></svg>
              <input className="input has-icon" type="search" id="tx-search" placeholder="Transaction ID or table" autoComplete="off" />
            </div>
          </div>
        </div>
        <p className="field-error field-error--pad" id="tx-error" />
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Date</th>
                <th>Time</th>
                <th>Table</th>
                <th className="num">Items</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th className="col-actions">Details</th>
              </tr>
            </thead>
            <tbody id="tx-body" />
          </table>
        </div>
        <div className="table-foot">
          <span className="pill" id="tx-pill">0 transactions</span>
          <button type="button" className="button button--outline button--small" id="tx-more" hidden>Show more</button>
        </div>
      </section>
    </div>
  );
}

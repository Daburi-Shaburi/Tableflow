export default function MostOrderedItemsView({ isVisible }) {
  return (
    <div id="view-items" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-trophy" /></svg></span>
        <div><h2>Most Ordered Items</h2><p>Ranked report of the best-selling menu items.</p></div>
      </div>
      <section className="panel filter-panel">
        <div className="filter-grid filter-grid--3">
          <div className="field">
            <label htmlFor="items-category">Category</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-tag" /></svg>
              <select className="select has-icon" id="items-category" defaultValue="all">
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
            <label htmlFor="items-period">Time Period</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-calendar" /></svg>
              <select className="select has-icon" id="items-period" defaultValue="month">
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="90">Last 90 Days</option>
                <option value="year">Last 12 Months</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="items-limit">Show</label>
            <div className="input-wrap">
              <svg className="icon input-icon"><use href="#icon-list" /></svg>
              <select className="select has-icon" id="items-limit" defaultValue="10">
                <option value="5">Top 5</option>
                <option value="10">Top 10</option>
                <option value="0">All items</option>
              </select>
            </div>
          </div>
        </div>
      </section>
      <section className="panel panel--flush">
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th className="col-rank">Rank</th><th>Item</th><th>Category</th><th className="num">Qty Ordered</th><th className="num">Sales</th><th>Share of Orders</th></tr></thead>
            <tbody id="items-body" />
          </table>
        </div>
        <div className="table-foot"><span className="pill" id="items-pill">0 items</span><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg><span id="items-note" /></span></div>
      </section>
    </div>
  );
}

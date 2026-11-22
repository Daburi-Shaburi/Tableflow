export default function BackupRestoreView({ isVisible }) {
  return (
    <div id="view-backup" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-database" /></svg></span>
        <div><h2>Backup &amp; Restore</h2><p>Keep a safe copy of your data and recover it when needed.</p></div>
        <div className="page-head-actions"><button type="button" className="button button--primary" id="bk-now"><svg className="icon"><use href="#icon-save" /></svg>Back up now</button></div>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title"><svg className="icon"><use href="#icon-clock" /></svg>Automatic Backup</h2>
          <span className="status-badge status-badge--available" id="bk-status-pill">On</span>
        </div>
        <div className="backup-settings">
          <label className="switch" htmlFor="bk-enabled">
            <input type="checkbox" id="bk-enabled" defaultChecked />
            <span className="switch-track"><span className="switch-thumb" /></span>
            <span className="switch-text">Back up automatically</span>
          </label>
          <div className="filter-grid filter-grid--3">
            <div className="field"><label htmlFor="bk-frequency">Frequency</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-calendar" /></svg><select className="select has-icon" id="bk-frequency" defaultValue="daily"><option value="daily">Every day</option><option value="weekly">Every week</option></select></div></div>
            <div className="field" id="bk-day-field" hidden><label htmlFor="bk-day">Day of the week</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-calendar" /></svg><select className="select has-icon" id="bk-day" defaultValue="0"><option value="1">Monday</option><option value="2">Tuesday</option><option value="3">Wednesday</option><option value="4">Thursday</option><option value="5">Friday</option><option value="6">Saturday</option><option value="0">Sunday</option></select></div></div>
            <div className="field"><label htmlFor="bk-time">Time</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-clock" /></svg><input className="input has-icon" type="time" id="bk-time" defaultValue="02:00" /></div></div>
          </div>
          <div className="info-list info-list--plain">
            <div><dt><svg className="icon"><use href="#icon-clock" /></svg>Next scheduled backup</dt><dd id="bk-next">-</dd></div>
            <div><dt><svg className="icon"><use href="#icon-shield-check" /></svg>Last backup</dt><dd id="bk-last">-</dd></div>
          </div>
          <p className="chart-note">Each backup saves a copy of all transactions, menu, and order data, plus the table configuration. Backups run while the system is open. Tip: set the time a minute ahead to watch it run.</p>
        </div>
      </section>
      <section className="panel panel--flush panel--spaced">
        <div className="panel-head panel-head--pad">
          <h2 className="panel-title"><svg className="icon"><use href="#icon-restore" /></svg>Backup Files</h2>
          <div className="panel-head-right">
            <span className="pill" id="bk-count-pill">0 backups</span>
            <button type="button" className="button button--outline button--small" id="bk-import-btn"><svg className="icon"><use href="#icon-upload" /></svg>Import file</button>
            <input type="file" id="bk-import" accept=".json,application/json" hidden />
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>File</th><th>Type</th><th>Created</th><th className="num">Size</th><th>Contents</th><th className="col-actions col-actions--wide">Actions</th></tr></thead>
            <tbody id="bk-body" />
          </table>
        </div>
        <div className="table-foot"><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Restoring replaces your current data with the selected backup. A safety backup is created first.</span></div>
      </section>
    </div>
  );
}

import { useState } from 'react';

export default function MenuManagementView({ isVisible }) {
  const [menuTab, setMenuTab] = useState('menu'); // 'menu' | 'ing'

  return (
    <div id="view-menu" hidden={!isVisible}>
      <div className="page-head">
        <span className="page-icon"><svg className="icon"><use href="#icon-utensils" /></svg></span>
        <div><h2>Menu Management</h2><p>Add, change, or remove menu items. Every change needs your confirmation.</p></div>
        <div className="page-head-actions">
          <button type="button" className="button button--primary" id="menu-add-btn" hidden={menuTab !== 'menu'}><svg className="icon"><use href="#icon-plus" /></svg>Add Menu Item</button>
          <button type="button" className="button button--primary" id="ing-add-btn" hidden={menuTab !== 'ing'}><svg className="icon"><use href="#icon-plus" /></svg>Add New Ingredient</button>
        </div>
      </div>
      <div className="segmented segmented--2 segmented--tabs" id="menu-tabs" role="group" aria-label="Menu management sections">
        <button type="button" className={`segmented-btn ${menuTab === 'menu' ? 'is-active' : ''}`} onClick={() => setMenuTab('menu')}><svg className="icon"><use href="#icon-utensils" /></svg>Menu Items</button>
        <button type="button" className={`segmented-btn ${menuTab === 'ing' ? 'is-active' : ''}`} onClick={() => setMenuTab('ing')}><svg className="icon"><use href="#icon-layers" /></svg>Ingredients</button>
      </div>
      <div id="menu-pane" hidden={menuTab !== 'menu'}>
        <div className="summary-strip">
          <div className="summary-item"><span className="stat-icon"><svg className="icon"><use href="#icon-utensils" /></svg></span><div><p className="stat-label">Total Items</p><p className="stat-number" id="menu-total">0</p></div></div>
          <div className="summary-item"><span className="stat-icon stat-icon--available"><svg className="icon"><use href="#icon-check" /></svg></span><div><p className="stat-label">Available</p><p className="stat-number" id="menu-avail">0</p></div></div>
          <div className="summary-item"><span className="stat-icon stat-icon--danger"><svg className="icon"><use href="#icon-alert" /></svg></span><div><p className="stat-label">Unavailable</p><p className="stat-number" id="menu-unavail">0</p></div></div>
        </div>
        <section className="panel panel--flush">
          <div className="toolbar toolbar--menu">
            <div className="field field--search"><label htmlFor="menu-search">Search</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-search" /></svg><input className="input has-icon" type="search" id="menu-search" placeholder="Search menu item" autoComplete="off" /></div></div>
            <div className="field"><label htmlFor="menu-category">Category</label><select className="select" id="menu-category" defaultValue="all"><option value="all">All Categories</option><option>Unli 199</option><option>Drinks</option><option>Meat</option><option>Sauces</option><option>Sides</option></select></div>
            <div className="field"><label htmlFor="menu-status">Status</label><select className="select" id="menu-status" defaultValue="all"><option value="all">All Status</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Item Name</th><th>Category</th><th>Unit</th><th className="num">Price</th><th>Status</th><th className="col-actions col-actions--wide">Actions</th></tr></thead>
              <tbody id="menu-body" />
            </table>
          </div>
          <div className="table-foot"><span className="pill" id="menu-pill">0 items</span><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>Changes apply to the menu only. Past transactions are not changed.</span></div>
        </section>
      </div>
      <div id="ing-pane" hidden={menuTab !== 'ing'}>
        <div className="summary-strip">
          <div className="summary-item"><span className="stat-icon"><svg className="icon"><use href="#icon-layers" /></svg></span><div><p className="stat-label">Total Ingredients</p><p className="stat-number" id="ing-total">0</p></div></div>
        </div>
        <section className="panel panel--flush">
          <div className="toolbar toolbar--ing">
            <div className="field field--search"><label htmlFor="ing-search">Search</label><div className="input-wrap"><svg className="icon input-icon"><use href="#icon-search" /></svg><input className="input has-icon" type="search" id="ing-search" placeholder="Search ingredient" autoComplete="off" /></div></div>
            <div className="field"><label htmlFor="ing-category">Category</label><select className="select" id="ing-category" defaultValue="all"><option value="all">All Categories</option><option>Meat</option><option>Seafood</option><option>Vegetables</option><option>Side Dishes</option><option>Sauces &amp; Condiments</option><option>Rice &amp; Noodles</option><option>Beverages</option><option>Supplies</option></select></div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Ingredient Name</th><th>Category</th><th>Unit of Measurement</th><th className="col-actions col-actions--wide">Actions</th></tr></thead>
              <tbody id="ing-body" />
            </table>
          </div>
          <div className="table-foot"><span className="pill" id="ing-pill">0 ingredients</span><span className="table-note"><svg className="icon"><use href="#icon-info" /></svg>The Inventory Staff can only add items that are on the menu or in this ingredient list.</span></div>
        </section>
      </div>
    </div>
  );
}

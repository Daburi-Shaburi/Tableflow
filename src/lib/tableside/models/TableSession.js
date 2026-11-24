/**
 * Domain Model: TableSession
 * Manages a single table sitting session and customer cart state in localStorage.
 * A new session ID is generated on the server each time Front Desk opens a table;
 * when the table is closed, the session ends and any stale browser cart stops working.
 */
export default class TableSession {
  #sessionId;
  #tableToken;
  #tableId;
  #cart;
  #createdAt;

  constructor({
    sessionId = null,
    tableToken,
    tableId = null,
    cart = [],
    createdAt = null,
  }) {
    this.#tableToken = String(tableToken || '');
    this.#sessionId = sessionId || TableSession.generateSessionId();
    this.#tableId = tableId ? Number(tableId) : null;
    this.#cart = Array.isArray(cart) ? cart.map((i) => ({ ...i })) : [];
    this.#createdAt = createdAt || new Date().toISOString();
  }

  /**
   * Generates a unique random session ID for a newly opened table.
   */
  static generateSessionId() {
    const randA = Math.random().toString(36).substring(2, 11);
    const randB = Math.random().toString(36).substring(2, 11);
    return `sess_${Date.now().toString(36)}_${randA}${randB}`;
  }

  static getStorageKey(token) {
    return `unltd_tableside_cart_${token}`;
  }

  getSessionId() {
    return this.#sessionId;
  }

  getTableToken() {
    return this.#tableToken;
  }

  getTableId() {
    return this.#tableId;
  }

  setTableId(id) {
    this.#tableId = Number(id);
  }

  getCart() {
    return this.#cart.map((i) => ({ ...i }));
  }

  addItem(menuItem, quantity = 1) {
    const qty = Math.max(1, parseInt(quantity, 10) || 1);
    const existingIndex = this.#cart.findIndex(
      (item) => item.menu_item_id === menuItem.menu_item_id
    );

    if (existingIndex > -1) {
      this.#cart[existingIndex].quantity += qty;
    } else {
      this.#cart.push({
        menu_item_id: menuItem.menu_item_id,
        item_name: menuItem.item_name,
        price: Number(menuItem.price) || 0,
        quantity: qty,
        description: menuItem.description || '',
      });
    }
    return this.getCart();
  }

  updateQuantity(menuItemId, quantity) {
    const qty = parseInt(quantity, 10);
    const index = this.#cart.findIndex((item) => item.menu_item_id === menuItemId);
    if (index > -1) {
      if (qty <= 0) {
        this.#cart.splice(index, 1);
      } else {
        this.#cart[index].quantity = qty;
      }
    }
    return this.getCart();
  }

  removeItem(menuItemId) {
    this.#cart = this.#cart.filter((item) => item.menu_item_id !== menuItemId);
    return this.getCart();
  }

  clearCart() {
    this.#cart = [];
    return this.getCart();
  }

  getTotal() {
    return this.#cart.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
      0
    );
  }

  getItemCount() {
    return this.#cart.reduce((count, item) => count + (Number(item.quantity) || 0), 0);
  }

  /**
   * Persist session and cart to browser localStorage.
   */
  saveToStorage() {
    if (typeof window === 'undefined' || !this.#tableToken) return;
    try {
      const data = {
        sessionId: this.#sessionId,
        tableId: this.#tableId,
        cart: this.#cart,
        createdAt: this.#createdAt,
      };
      localStorage.setItem(TableSession.getStorageKey(this.#tableToken), JSON.stringify(data));
    } catch (e) {
      console.warn('Unable to save cart session to localStorage:', e);
    }
  }

  /**
   * Clears any stored session & cart for a table token (e.g., when Front Desk closes the table).
   */
  static clearStorage(token) {
    if (typeof window === 'undefined' || !token) return;
    try {
      localStorage.removeItem(TableSession.getStorageKey(token));
    } catch (e) {
      console.warn('Unable to clear cart session from localStorage:', e);
    }
  }

  /**
   * Synchronizes browser localStorage with the active server session ID.
   * - If serverSessionId is null (table is AVAILABLE), clears localStorage and returns null.
   * - If stored session matches serverSessionId, restores the existing cart across refreshes.
   * - If stored session differs (table was closed & reopened), discards the old cart and starts fresh.
   *
   * @param {string} token
   * @param {string|null} serverSessionId
   * @param {number|null} [tableId]
   * @returns {TableSession|null}
   */
  static syncWithServer(token, serverSessionId, tableId = null) {
    if (!serverSessionId) {
      TableSession.clearStorage(token);
      return null;
    }

    if (typeof window !== 'undefined' && token) {
      try {
        const saved = localStorage.getItem(TableSession.getStorageKey(token));
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.sessionId === serverSessionId) {
            const restored = new TableSession({
              sessionId: serverSessionId,
              tableToken: token,
              tableId: tableId ?? parsed.tableId,
              cart: parsed.cart || [],
              createdAt: parsed.createdAt,
            });
            restored.saveToStorage();
            return restored;
          }
        }
      } catch (e) {
        console.warn('Unable to read cart session from localStorage:', e);
      }
    }

    const fresh = new TableSession({
      sessionId: serverSessionId,
      tableToken: token,
      tableId,
      cart: [],
    });
    fresh.saveToStorage();
    return fresh;
  }

  toJSON() {
    return {
      session_id: this.#sessionId,
      table_token: this.#tableToken,
      table_id: this.#tableId,
      cart: this.getCart(),
      total: this.getTotal(),
      item_count: this.getItemCount(),
      created_at: this.#createdAt,
    };
  }
}

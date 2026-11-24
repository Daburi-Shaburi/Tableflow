import OrderItem from './OrderItem';

/**
 * Domain Model: Order
 * Encapsulates an order placed for a specific table and active session.
 */
export default class Order {
  #id;
  #tableId;
  #sessionId;
  #status;
  #orderType;
  #createdOn;
  #items;

  constructor({
    id = null,
    tableId,
    sessionId = null,
    status = 'Pending',
    orderType = 'Initial',
    createdOn = null,
    items = [],
  }) {
    if (!tableId) {
      throw new Error('Order requires a tableId.');
    }

    this.#id = id ? Number(id) : null;
    this.#tableId = Number(tableId);
    this.#sessionId = sessionId ? String(sessionId) : null;
    this.#status = String(status || 'Pending');
    this.#orderType = String(orderType || 'Initial');
    this.#createdOn = createdOn ? new Date(createdOn).toISOString() : new Date().toISOString();
    this.#items = Array.isArray(items)
      ? items.map((i) => (i instanceof OrderItem ? i : new OrderItem(i)))
      : [];
  }

  getId() {
    return this.#id;
  }

  getTableId() {
    return this.#tableId;
  }

  getSessionId() {
    return this.#sessionId;
  }

  getStatus() {
    return this.#status;
  }

  getOrderType() {
    return this.#orderType;
  }

  getCreatedOn() {
    return this.#createdOn;
  }

  getItems() {
    return [...this.#items];
  }

  addItem(item) {
    const orderItem = item instanceof OrderItem ? item : new OrderItem(item);
    if (this.#id) {
      orderItem.setOrderId(this.#id);
    }
    this.#items.push(orderItem);
  }

  getTotal() {
    return this.#items.reduce((sum, item) => sum + item.getSubtotal(), 0);
  }

  getItemCount() {
    return this.#items.reduce((count, item) => count + item.getQuantity(), 0);
  }

  toJSON() {
    return {
      order_id: this.#id,
      table_id: this.#tableId,
      session_id: this.#sessionId,
      status: this.#status,
      order_type: this.#orderType,
      created_on: this.#createdOn,
      total: this.getTotal(),
      items: this.#items.map((i) => i.toJSON()),
    };
  }
}

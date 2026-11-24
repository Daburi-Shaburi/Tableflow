/**
 * Domain Model: OrderItem
 * Encapsulates order line item, price, quantity, and subtotal.
 */
export default class OrderItem {
  #id;
  #orderId;
  #menuItemId;
  #name;
  #quantity;
  #price;

  constructor({
    id = null,
    orderId = null,
    menuItemId,
    name = '',
    quantity = 1,
    price = 0,
  }) {
    if (!menuItemId) {
      throw new Error('OrderItem requires a valid menuItemId.');
    }
    const cleanQty = parseInt(quantity, 10);
    if (isNaN(cleanQty) || cleanQty <= 0) {
      throw new Error('OrderItem quantity must be at least 1.');
    }

    this.#id = id ? Number(id) : null;
    this.#orderId = orderId ? Number(orderId) : null;
    this.#menuItemId = Number(menuItemId);
    this.#name = String(name || '');
    this.#quantity = cleanQty;
    this.#price = Number(price) || 0;
  }

  getId() {
    return this.#id;
  }

  getOrderId() {
    return this.#orderId;
  }

  getMenuItemId() {
    return this.#menuItemId;
  }

  getName() {
    return this.#name;
  }

  getQuantity() {
    return this.#quantity;
  }

  getPrice() {
    return this.#price;
  }

  getSubtotal() {
    return this.#quantity * this.#price;
  }

  setOrderId(orderId) {
    this.#orderId = Number(orderId);
  }

  toJSON() {
    return {
      order_item_id: this.#id,
      order_id: this.#orderId,
      menu_item_id: this.#menuItemId,
      name: this.#name,
      quantity: this.#quantity,
      price: this.#price,
      price_at_order: this.#price,
      subtotal: this.getSubtotal(),
    };
  }
}

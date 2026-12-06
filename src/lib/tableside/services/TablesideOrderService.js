import TableToken from '../models/TableToken';

/**
 * Service: TablesideOrderService
 * Encapsulates customer-facing tableside ordering business rules (/t/<token>):
 * - Validates table QR token.
 * - If table is AVAILABLE: returns standby notice ("Your table is not open yet. Please wait for staff.") without menu/orders.
 * - If table is OCCUPIED: returns menu, active session ID, and orders belonging ONLY to the current session.
 * - Rejects on the server any order if the table is not OCCUPIED or if the session ID does not match the active session.
 */
export default class TablesideOrderService {
  #tableRepo;
  #menuRepo;
  #orderRepo;

  constructor(tableRepo, menuRepo, orderRepo) {
    if (!tableRepo || !menuRepo || !orderRepo) {
      throw new Error('TablesideOrderService requires tableRepo, menuRepo, and orderRepo.');
    }
    this.#tableRepo = tableRepo;
    this.#menuRepo = menuRepo;
    this.#orderRepo = orderRepo;
  }

  /**
   * Validates token format and retrieves the table.
   * @param {string} token
   * @returns {Promise<import('../models/Table').default|null>}
   */
  async getTableByToken(token) {
    if (!TableToken.validate(token)) {
      return null;
    }
    return await this.#tableRepo.findByToken(token);
  }

  /**
   * Retrieves customer tableside payload for /t/<token>.
   * - AVAILABLE: returns standby status and message only (no menu, no orders).
   * - OCCUPIED : returns menu, categories, active sessionId, and current session's orders.
   *
   * @param {string} token
   */
  async getTablesideData(token) {
    const table = await this.getTableByToken(token);

    if (!table) {
      return {
        valid: false,
        error:
          'This table session link has expired or is no longer valid. Please ask Front Desk staff for your current table QR code.',
      };
    }

    if (!table.isOccupied()) {
      return {
        valid: true,
        table: table.toJSON(),
        isOccupied: false,
        sessionId: null,
        message: 'Your table is not open yet. Please wait for staff.',
      };
    }

    const activeSessionId = table.getCurrentSessionId();
    const [menu, categories, orders, queuePax, billingConfig] = await Promise.all([
      this.#menuRepo.getAvailableMenuItems(),
      this.#menuRepo.getMenuCategories(),
      this.#orderRepo.getOrdersBySession(table.getId(), activeSessionId),
      this.#tableRepo.findQueuePax(table.getQueueId()),
      this.#tableRepo.getBillingConfig(),
    ]);

    return {
      valid: true,
      table: table.toJSON(),
      paxCount: queuePax || table.getCapacity(),
      isOccupied: true,
      sessionId: activeSessionId,
      menu,
      categories,
      orders: orders.map((o) => o.toJSON()),
      billingConfig,
    };
  }

  /**
   * Places a customer order for an OCCUPIED table within its active session.
   * Rejects on the server if:
   *  1) Token is invalid
   *  2) Table is not OCCUPIED (e.g. AVAILABLE)
   *  3) Client sessionId is missing or belongs to an older closed session
   *
   * @param {string} token
   * @param {{ items: Array, sessionId?: string|null }} params
   */
  async placeOrder(token, { items, sessionId = null }) {
    const table = await this.getTableByToken(token);

    if (!table) {
      return {
        success: false,
        statusCode: 404,
        message: 'Invalid table link.',
      };
    }

    if (!table.isOccupied()) {
      return {
        success: false,
        statusCode: 403,
        notOccupied: true,
        message: 'Your table is not open yet. Please wait for staff.',
      };
    }

    const activeSessionId = table.getCurrentSessionId();
    if (!sessionId || !activeSessionId || String(sessionId) !== String(activeSessionId)) {
      return {
        success: false,
        statusCode: 403,
        sessionExpired: true,
        message: 'This table session is no longer active. Please refresh your page.',
      };
    }

    if (!Array.isArray(items) || items.length === 0) {
      return {
        success: false,
        statusCode: 400,
        message: 'Your cart is empty. Please select items to order.',
      };
    }

    try {
      const order = await this.#orderRepo.createOrder({
        tableId: table.getId(),
        sessionId: activeSessionId,
        orderType: 'Add-on',
        items,
      });

      return {
        success: true,
        statusCode: 201,
        order: order.toJSON(),
        message: 'Order placed successfully!',
      };
    } catch (err) {
      console.error('TablesideOrderService.placeOrder error:', err);
      return {
        success: false,
        statusCode: 400,
        message: err.message || 'Failed to place order. Please try again or ask our staff.',
      };
    }
  }

  /**
   * Sends a billing-out ping from an OCCUPIED table's active session without changing DB status.
   *
   * @param {string} token
   * @param {{ sessionId?: string|null, paymentMethod?: string }} params
   */
  async requestBillOut(
    token,
    {
      sessionId = null,
      paymentMethod = 'cash',
      proofUrl = null,
      discountRequested = undefined,
    } = {}
  ) {
    const table = await this.getTableByToken(token);

    if (!table) {
      return {
        success: false,
        statusCode: 404,
        message: 'Invalid table link.',
      };
    }

    if (!table.isOccupied()) {
      return {
        success: false,
        statusCode: 403,
        notOccupied: true,
        message: 'Your table is not open yet. Please wait for staff.',
      };
    }

    const activeSessionId = table.getCurrentSessionId();
    if (!sessionId || !activeSessionId || String(sessionId) !== String(activeSessionId)) {
      return {
        success: false,
        statusCode: 403,
        sessionExpired: true,
        message: 'This table session is no longer active. Please refresh your page.',
      };
    }

    table.pingBillingOut();
    const saved = await this.#tableRepo.save(
      table,
      {
        paymentMethod,
        paymentProofUrl: proofUrl,
        discountRequested,
      }
    );
    await this.#orderRepo.cancelPendingOrdersForSession(table.getId(), activeSessionId);
    await this.#tableRepo.cancelPendingAssistanceRequests(table.getId());

    return {
      success: true,
      statusCode: 200,
      table: saved.toJSON(),
      message: 'Bill out request sent to staff.',
    };
  }
}

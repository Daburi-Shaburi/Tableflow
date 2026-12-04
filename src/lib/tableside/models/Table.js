import TableSession from './TableSession';

/**
 * Canonical table status values matching the existing tbl_Table.table_status constraint in PostgreSQL.
 * AVAILABLE = standby (not assigned to any customer yet).
 * OCCUPIED  = open (Front Desk has assigned the table to customers).
 */
export const TABLE_STATUS = Object.freeze({
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
});

/**
 * Normalizes a raw database or input status string to one of the two existing statuses.
 * @param {string} rawStatus
 * @returns {'Available' | 'Occupied'}
 */
export function normalizeTableStatus(rawStatus) {
  const key = String(rawStatus || '').trim().toUpperCase();
  if (key === 'OCCUPIED') {
    return TABLE_STATUS.OCCUPIED;
  }
  if (key === 'AVAILABLE' || key === '') {
    return TABLE_STATUS.AVAILABLE;
  }
  throw new Error(
    `Invalid table status "${rawStatus}". Allowed values are AVAILABLE and OCCUPIED.`
  );
}

/**
 * Domain Model: Table
 * Encapsulates table identity, capacity, dining timer metadata, stable QR token,
 * active session, billing-out ping flag, and status transitions.
 * Status can ONLY change through open() and close().
 */
export default class Table {
  static STATUS = TABLE_STATUS;

  #id;
  #tableNumber;
  #capacity;
  #status;
  #token;
  #currentSessionId;
  #startTime;
  #diningTimeLimit;
  #queueId;
  #customerName;
  #queueNumber;
  #billingOutPing;
  #billingOutAt;

  constructor({
    id,
    tableNumber,
    capacity,
    tableStatus = TABLE_STATUS.AVAILABLE,
    token = null,
    currentSessionId = null,
    startTime = null,
    diningTimeLimit = 120,
    queueId = null,
    customerName = null,
    queueNumber = null,
    billingOutPing = false,
    billingOutAt = null,
  }) {
    this.#id = Number(id);
    this.#tableNumber = Number(tableNumber);
    this.#capacity = Number(capacity);
    this.#status = normalizeTableStatus(tableStatus);
    this.#token = token ? String(token) : null;
    this.#diningTimeLimit = Number(diningTimeLimit) > 0 ? Number(diningTimeLimit) : 120;
    this.#currentSessionId =
      this.#status === TABLE_STATUS.OCCUPIED && currentSessionId
        ? String(currentSessionId)
        : null;
    this.#startTime =
      this.#status === TABLE_STATUS.OCCUPIED && startTime
        ? String(startTime)
        : null;
    this.#queueId =
      this.#status === TABLE_STATUS.OCCUPIED && queueId !== null && queueId !== undefined
        ? Number(queueId)
        : null;
    this.#customerName =
      this.#status === TABLE_STATUS.OCCUPIED && customerName
        ? String(customerName).trim()
        : null;
    this.#queueNumber =
      this.#status === TABLE_STATUS.OCCUPIED && queueNumber
        ? String(queueNumber).trim()
        : null;
    this.#billingOutPing =
      this.#status === TABLE_STATUS.OCCUPIED ? Boolean(billingOutPing) : false;
    this.#billingOutAt =
      this.#billingOutPing && billingOutAt ? String(billingOutAt) : null;
  }

  getId() {
    return this.#id;
  }

  getTableNumber() {
    return this.#tableNumber;
  }

  getCapacity() {
    return this.#capacity;
  }

  getStatus() {
    return this.#status;
  }

  getToken() {
    return this.#token;
  }

  getCurrentSessionId() {
    return this.#currentSessionId;
  }

  getStartTime() {
    return this.#startTime;
  }

  getDiningTimeLimit() {
    return this.#diningTimeLimit;
  }

  getQueueId() {
    return this.#queueId;
  }

  getCustomerName() {
    return this.#customerName;
  }

  getQueueNumber() {
    return this.#queueNumber;
  }

  hasBillingOutPing() {
    return this.#billingOutPing;
  }

  getBillingOutAt() {
    return this.#billingOutAt;
  }

  isOccupied() {
    return this.#status === TABLE_STATUS.OCCUPIED;
  }

  /**
   * Opens the table (AVAILABLE -> OCCUPIED) and starts a new customer session.
   * Status can only transition to OCCUPIED through this method.
   *
   * @param {string} [sessionId]
   * @param {{ startTime?: string|null, queueId?: number|null }} [options]
   * @returns {string} The active session ID for this table sitting.
   */
  open(sessionId = null, { startTime = null, queueId = null } = {}) {
    const nextSessionId =
      sessionId && String(sessionId).trim()
        ? String(sessionId).trim()
        : TableSession.generateSessionId();

    this.#status = TABLE_STATUS.OCCUPIED;
    this.#currentSessionId = nextSessionId;
    this.#startTime = startTime || new Date().toISOString();
    this.#queueId = queueId !== null && queueId !== undefined ? Number(queueId) : null;
    this.#billingOutPing = false;
    this.#billingOutAt = null;

    return this.#currentSessionId;
  }

  /**
   * Triggers a billing-out ping for an OCCUPIED table without changing its database status.
   * Freezes the billingOutAt timestamp on first trigger so the dining timer pauses.
   */
  pingBillingOut() {
    if (!this.isOccupied()) {
      throw new Error('Cannot ping billing out for a table that is not OCCUPIED.');
    }
    this.#billingOutPing = true;
    if (!this.#billingOutAt) {
      this.#billingOutAt = new Date().toISOString();
    }
  }

  /**
   * Closes the table (OCCUPIED -> AVAILABLE), ends the active session, and clears any ping.
   * Status can only transition to AVAILABLE through this method.
   */
  close() {
    this.#status = TABLE_STATUS.AVAILABLE;
    this.#currentSessionId = null;
    this.#startTime = null;
    this.#queueId = null;
    this.#customerName = null;
    this.#queueNumber = null;
    this.#billingOutPing = false;
    this.#billingOutAt = null;
  }

  setToken(token) {
    if (!token || !String(token).trim()) {
      throw new Error('Table token cannot be empty.');
    }
    this.#token = String(token).trim();
  }

  toJSON() {
    return {
      id: this.#id,
      table_id: this.#id,
      table_number: this.#tableNumber,
      capacity: this.#capacity,
      table_status: this.#status,
      token: this.#token,
      current_session_id: this.#currentSessionId,
      start_time: this.#startTime,
      dining_time_limit: this.#diningTimeLimit,
      queue_id: this.#queueId,
      customer_name: this.#customerName,
      queue_number: this.#queueNumber,
      is_occupied: this.isOccupied(),
      billing_out_ping: this.#billingOutPing,
      billing_out_at: this.#billingOutAt,
    };
  }
}

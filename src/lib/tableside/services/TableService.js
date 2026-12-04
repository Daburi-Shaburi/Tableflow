import TableToken from '../models/TableToken';
import TableSession from '../models/TableSession';
import { TableAccessError } from '../security/RoleGuard';

/**
 * Service: TableService
 * Encapsulates table configuration and lifecycle business rules:
 * - addTable()    : Owner only. Creates an AVAILABLE table with a stable QR token.
 * - deleteTable() : Owner only. Cannot delete a table that is OCCUPIED.
 * - openTable()   : Front Desk only. Transitions AVAILABLE -> OCCUPIED and creates a new session ID.
 * - closeTable()  : Front Desk only. Transitions OCCUPIED -> AVAILABLE and ends the active session.
 */
export default class TableService {
  #tableRepo;
  #roleGuard;

  constructor(tableRepo, roleGuard) {
    if (!tableRepo || !roleGuard) {
      throw new Error('TableService requires tableRepo and roleGuard.');
    }
    this.#tableRepo = tableRepo;
    this.#roleGuard = roleGuard;
  }

  /**
   * Generates a fresh cryptographically random session token guaranteed to differ
   * from the table's previous token so past customers cannot reuse old QR links.
   *
   * @param {string|null} previousToken
   * @returns {string}
   */
  #generateFreshToken(previousToken = null) {
    let token = TableToken.generate(12);
    while (previousToken && token === previousToken) {
      token = TableToken.generate(12);
    }
    return token;
  }

  /**
   * Lists all tables ordered by table_number.
   * @returns {Promise<import('../models/Table').default[]>}
   */
  async getAllTables() {
    return await this.#tableRepo.findAll();
  }

  /**
   * Adds a new restaurant table in AVAILABLE status with a stable random token.
   * Role required: Owner.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {{ capacity: number, tableNumber?: number|null }} params
   * @returns {Promise<import('../models/Table').default>}
   */
  async addTable(actor, { capacity, tableNumber = null } = {}) {
    this.#roleGuard.assertCanManageTables(actor);

    const parsedCapacity = parseInt(capacity, 10);
    if (!parsedCapacity || Number.isNaN(parsedCapacity) || parsedCapacity < 1) {
      throw new TableAccessError('Seating capacity must be at least 1.', 400);
    }

    const token = TableToken.generate();
    return await this.#tableRepo.create({
      capacity: parsedCapacity,
      tableNumber: tableNumber ? parseInt(tableNumber, 10) : null,
      token,
    });
  }

  /**
   * Updates an existing restaurant table's seating capacity.
   * Role required: Owner.
   * Business rule: Cannot edit a table's seats while it is OCCUPIED.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {number} tableId
   * @param {{ capacity: number }} params
   * @returns {Promise<import('../models/Table').default>}
   */
  async updateTableCapacity(actor, tableId, { capacity } = {}) {
    this.#roleGuard.assertCanManageTables(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID provided.', 400);
    }

    const parsedCapacity = parseInt(capacity, 10);
    if (!parsedCapacity || Number.isNaN(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 30) {
      throw new TableAccessError('Seating capacity must be between 1 and 30.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    if (table.isOccupied()) {
      throw new TableAccessError(
        `Cannot edit Table ${table.getTableNumber()} seats while it is OCCUPIED.`,
        409
      );
    }

    return await this.#tableRepo.updateCapacity(numId, parsedCapacity);
  }

  /**
   * Soft-deletes an existing restaurant table while preserving historical orders/transactions.
   * Role required: Owner.
   * Business rule: Cannot remove a table that is OCCUPIED.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {number} tableId
   */
  async deleteTable(actor, tableId) {
    this.#roleGuard.assertCanManageTables(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID provided.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    if (table.isOccupied()) {
      throw new TableAccessError(
        `Cannot remove Table ${table.getTableNumber()} while it is OCCUPIED.`,
        409
      );
    }

    await this.#tableRepo.softDelete(numId);
  }

  /**
   * Opens a table (AVAILABLE -> OCCUPIED) and starts a brand-new customer session.
   * Role required: Front Desk.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {number} tableId
   * @param {{ queueId?: number|null }} [options]
   * @returns {Promise<{ table: import('../models/Table').default, sessionId: string }>}
   */
  async openTable(actor, tableId, { queueId = null } = {}) {
    this.#roleGuard.assertCanChangeTableStatus(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID provided.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    if (table.isOccupied()) {
      throw new TableAccessError(
        `Table ${table.getTableNumber()} is already OCCUPIED.`,
        409
      );
    }

    const newSessionId = TableSession.generateSessionId();
    const newToken = this.#generateFreshToken(table.getToken());
    table.setToken(newToken);
    table.open(newSessionId, { queueId });

    const savedTable = await this.#tableRepo.save(table);
    return { table: savedTable, sessionId: newSessionId, token: savedTable.getToken() };
  }

  /**
   * Assigns a waiting queue party to one or more AVAILABLE tables, transitioning each
   * table from AVAILABLE -> OCCUPIED via table.open() with its own new session ID
   * AND a brand-new unique session QR token so past customers can never access the new session.
   * Role required: Front Desk.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {{ queueId: number, tableIds: number[] }} params
   * @returns {Promise<Array<{ table: import('../models/Table').default, sessionId: string, token: string }>>}
   */
  async seatQueueParty(actor, { queueId, tableIds }) {
    this.#roleGuard.assertCanChangeTableStatus(actor);

    const cleanQueueId = parseInt(queueId, 10);
    if (!cleanQueueId || Number.isNaN(cleanQueueId)) {
      throw new TableAccessError('Invalid queue ID provided.', 400);
    }

    if (!Array.isArray(tableIds) || tableIds.length === 0) {
      throw new TableAccessError('Please select at least one table to assign.', 400);
    }

    const cleanIds = tableIds.map((id) => parseInt(id, 10)).filter((id) => id && !Number.isNaN(id));
    if (cleanIds.length === 0) {
      throw new TableAccessError('Invalid table selection.', 400);
    }

    const tables = await Promise.all(cleanIds.map((id) => this.#tableRepo.findById(id)));
    for (let i = 0; i < tables.length; i++) {
      if (!tables[i]) {
        throw new TableAccessError(`Table ID ${cleanIds[i]} was not found.`, 404);
      }
      if (tables[i].isOccupied()) {
        throw new TableAccessError(
          `Table ${tables[i].getTableNumber()} is already OCCUPIED.`,
          409
        );
      }
    }

    // Seat party in queue + tbl_Table via repository
    await this.#tableRepo.seatQueuePartyInDb(cleanQueueId, cleanIds);

    // Transition each Table domain entity via table.open() with a fresh unique session token & session ID.
    // Roll back already-opened tables if any save fails so the DB is never left half-seated.
    const opened = [];
    const nowIso = new Date().toISOString();
    try {
      for (const table of tables) {
        const sessionId = TableSession.generateSessionId();
        const sessionToken = this.#generateFreshToken(table.getToken());
        table.setToken(sessionToken);
        table.open(sessionId, { queueId: cleanQueueId, startTime: nowIso });
        const savedTable = await this.#tableRepo.save(table);
        opened.push({ table: savedTable, sessionId, token: savedTable.getToken() });
      }
    } catch (err) {
      for (const { table } of opened) {
        try {
          table.close();
          await this.#tableRepo.save(table);
        } catch (rollbackErr) {
          console.error('TableService.seatQueueParty rollback failed:', rollbackErr);
        }
      }
      throw err;
    }

    return opened;
  }

  /**
   * Closes a table (OCCUPIED -> AVAILABLE), ends its current session, and rotates
   * its QR token so the closed session's QR link is immediately invalidated.
   * Role required: Front Desk.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {number} tableId
   * @returns {Promise<import('../models/Table').default>}
   */
  async closeTable(actor, tableId) {
    this.#roleGuard.assertCanChangeTableStatus(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID provided.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    table.setToken(this.#generateFreshToken(table.getToken()));
    table.close();
    return await this.#tableRepo.save(table);
  }

  /**
   * Sends a billing-out ping for an OCCUPIED table without changing its database status.
   * Role required: Front Desk.
   *
   * @param {Object} actor
   * @param {number} tableId
   * @returns {Promise<import('../models/Table').default>}
   */
  async pingBillingOut(actor, tableId) {
    this.#roleGuard.assertCanChangeTableStatus(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID provided.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    if (!table.isOccupied()) {
      throw new TableAccessError(
        `Cannot send billing-out ping: Table ${table.getTableNumber()} is not OCCUPIED.`,
        409
      );
    }

    table.pingBillingOut();
    return await this.#tableRepo.save(table);
  }

  /**
   * Returns a table's current customer URL (/t/<token>).
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {number} tableId
   * @param {string} baseUrl
   */
  async getTableLink(actor, tableId, baseUrl = '') {
    this.#roleGuard.assertAuthenticatedStaff(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    const token = await this.#tableRepo.ensureToken(table);
    const origin = baseUrl ? baseUrl.replace(/\/$/, '') : '';
    const url = `${origin}/t/${token}`;

    return {
      table,
      token,
      url,
    };
  }

  /**
   * Rotates a table's QR token on demand, immediately invalidating any previous
   * QR code or link while preserving active dining status, timer, and orders.
   * Role required: Front Desk or Owner.
   *
   * @param {Object} actor - Verified staff actor from RoleGuard.
   * @param {number} tableId
   * @param {string} baseUrl
   */
  async regenerateTableLink(actor, tableId, baseUrl = '') {
    this.#roleGuard.assertCanRegenerateTableLink(actor);

    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) {
      throw new TableAccessError('Invalid table ID.', 400);
    }

    const table = await this.#tableRepo.findById(numId);
    if (!table) {
      throw new TableAccessError('Table not found.', 404);
    }

    if (table.isOccupied()) {
      throw new TableAccessError(
        `Cannot generate a new QR code while Table ${table.getTableNumber()} is OCCUPIED.`,
        409
      );
    }

    const freshToken = this.#generateFreshToken(table.getToken());
    const updatedTable = await this.#tableRepo.updateToken(table, freshToken);
    const origin = baseUrl ? baseUrl.replace(/\/$/, '') : '';
    const url = `${origin}/t/${freshToken}`;

    return {
      table: updatedTable,
      token: freshToken,
      url,
    };
  }
}

import crypto from 'crypto';
import Table, { TABLE_STATUS, normalizeTableStatus } from '../models/Table';
import TableToken from '../models/TableToken';
import LocalStateStore from './LocalStateStore';
import { fetchBillingConfig } from '../../overtimePenalty';

/**
 * Data Access Repository: TableRepository
 * Encapsulates all database operations on tbl_Table (and queue seating RPC).
 */
export default class TableRepository {
  #supabase;

  constructor(supabase) {
    if (!supabase) {
      throw new Error('TableRepository requires a Supabase client.');
    }
    this.#supabase = supabase;
  }

  /**
   * Batch-loads customer_name and queue_number for a list of queue_ids from tbl_queue.
   *
   * @param {Array<number|string|null|undefined>} queueIds
   * @returns {Promise<Map<number, { customer_name: string|null, queue_number: string|null }>>}
   */
  async #fetchQueueMetaMap(queueIds = []) {
    const cleanIds = [
      ...new Set(
        queueIds
          .map((id) => parseInt(id, 10))
          .filter((id) => id && !Number.isNaN(id))
      ),
    ];
    const map = new Map();
    if (cleanIds.length === 0) return map;

    try {
      const { data, error } = await this.#supabase
        .from('tbl_queue')
        .select('queue_id, customer_name, queue_number')
        .in('queue_id', cleanIds);

      if (!error && Array.isArray(data)) {
        for (const q of data) {
          map.set(Number(q.queue_id), {
            customer_name: q.customer_name ? String(q.customer_name).trim() : null,
            queue_number: q.queue_number ? String(q.queue_number).trim() : null,
          });
        }
      }
    } catch {
      // Non-fatal: tables still hydrate cleanly without queue metadata
    }

    return map;
  }

  /**
   * Hydrates a Table domain model from a raw tbl_Table database row,
   * resolving its token, dining timer metadata, active session ID, customer name, and billing-out ping.
   *
   * @param {Object} row
   * @param {Object} [cachedState]
   * @param {Map<number, { customer_name: string|null, queue_number: string|null }>} [queueMetaMap]
   * @returns {Table}
   */
  #hydrateRow(row, cachedState = null, queueMetaMap = null) {
    const numId = Number(row.table_id);
    const state = cachedState || LocalStateStore.getAll();
    const key = String(numId);

    // 1. Resolve stable per-table token
    const token =
      row.token ||
      state.tokens[key] ||
      TableToken.generateDeterministic(numId);

    // 2. Normalize existing database status ('Available' | 'Occupied')
    const status = normalizeTableStatus(row.table_status);

    // 3. Resolve active session ID & billing-out ping when OCCUPIED; clear when AVAILABLE
    let currentSessionId = null;
    let billingOutPing = Boolean(row.billing_out_ping);
    let billingOutAt = row.billing_out_at || null;

    if (status === TABLE_STATUS.AVAILABLE) {
      if (state.sessions[key] || state.billingPings[key]) {
        LocalStateStore.clearSession(numId);
      }
      billingOutAt = null;
    } else {
      if (row.current_session_id) {
        currentSessionId = String(row.current_session_id);
      } else {
        const stored = state.sessions[key];
        const rowStartMs = row.start_time ? new Date(row.start_time).getTime() : null;
        const storedStartMs = stored?.dbStartTime
          ? new Date(stored.dbStartTime).getTime()
          : null;

        const sameSitting =
          stored?.sessionId &&
          (!rowStartMs || !storedStartMs || Math.abs(rowStartMs - storedStartMs) <= 5000);

        if (sameSitting) {
          currentSessionId = stored.sessionId;
        } else {
          const hash = crypto
            .createHash('sha256')
            .update(`tbl_sess_${numId}_${row.start_time || Date.now()}`)
            .digest('hex')
            .slice(0, 16);
          currentSessionId = `sess_${hash}`;
          LocalStateStore.setSession(numId, currentSessionId, row.start_time || null);
        }
      }

      const ping = state.billingPings[key];
      if (ping && ping.sessionId === currentSessionId) {
        billingOutPing = true;
        if (!billingOutAt && ping.requestedAt) {
          billingOutAt = ping.requestedAt;
        }
      } else if (billingOutPing && !billingOutAt) {
        // Freeze timestamp once when billing_out_ping is already active in DB
        billingOutAt = new Date().toISOString();
        LocalStateStore.setBillingPing(numId, currentSessionId);
      }
    }

    const queueMeta =
      row.queue_id && queueMetaMap ? queueMetaMap.get(Number(row.queue_id)) : null;

    return new Table({
      id: numId,
      tableNumber: row.table_number,
      capacity: row.capacity,
      tableStatus: status,
      token,
      currentSessionId,
      startTime: row.start_time || null,
      diningTimeLimit: row.dining_time_limit ?? 120,
      queueId: row.queue_id ?? null,
      customerName: queueMeta?.customer_name || null,
      queueNumber: queueMeta?.queue_number || null,
      billingOutPing,
      billingOutAt,
    });
  }

  /**
   * Finds an active (non-deleted) table by its unique public URL token.
   * @param {string} token
   * @returns {Promise<Table|null>}
   */
  async findByToken(token) {
    if (!token) return null;
    const cleanToken = String(token).trim();

    try {
      let { data, error } = await this.#supabase
        .from('tbl_Table')
        .select('*')
        .eq('token', cleanToken)
        .is('deleted_at', null)
        .maybeSingle();

      if (error && (error.code === '42703' || String(error.message || '').includes('deleted_at'))) {
        const retry = await this.#supabase
          .from('tbl_Table')
          .select('*')
          .eq('token', cleanToken)
          .maybeSingle();
        data = retry.data;
        error = retry.error;
      }

      if (!error && data) {
        const queueMetaMap = data.queue_id
          ? await this.#fetchQueueMetaMap([data.queue_id])
          : null;
        return this.#hydrateRow(data, null, queueMetaMap);
      }
    } catch {
      // Fallback below when 'token' column is not yet present in tbl_Table
    }

    const allTables = await this.findAll();
    return allTables.find((t) => t.getToken() === cleanToken) || null;
  }

  /**
   * Finds an active (non-deleted) table by its primary key table_id.
   * @param {number} tableId
   * @returns {Promise<Table|null>}
   */
  async findById(tableId) {
    const numId = parseInt(tableId, 10);
    if (!numId || Number.isNaN(numId)) return null;

    let { data, error } = await this.#supabase
      .from('tbl_Table')
      .select('*')
      .eq('table_id', numId)
      .is('deleted_at', null)
      .maybeSingle();

    if (error && (error.code === '42703' || String(error.message || '').includes('deleted_at'))) {
      const retry = await this.#supabase
        .from('tbl_Table')
        .select('*')
        .eq('table_id', numId)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) return null;
    const queueMetaMap = data.queue_id
      ? await this.#fetchQueueMetaMap([data.queue_id])
      : null;
    return this.#hydrateRow(data, null, queueMetaMap);
  }

  /**
   * Retrieves all active (non-deleted) tables ordered by table_number.
   * @returns {Promise<Table[]>}
   */
  async findAll() {
    let { data, error } = await this.#supabase
      .from('tbl_Table')
      .select('*')
      .is('deleted_at', null)
      .order('table_number', { ascending: true });

    if (error && (error.code === '42703' || String(error.message || '').includes('deleted_at'))) {
      const retry = await this.#supabase
        .from('tbl_Table')
        .select('*')
        .order('table_number', { ascending: true });
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(`Failed to load tables: ${error.message}`);
    }

    const rows = data || [];
    const state = LocalStateStore.getAll();
    const queueMetaMap = await this.#fetchQueueMetaMap(rows.map((r) => r.queue_id));
    return rows.map((row) => this.#hydrateRow(row, state, queueMetaMap));
  }

  /**
   * Looks up the seated party pax count from tbl_queue if queueId is present.
   * @param {number|null} queueId
   * @returns {Promise<number|null>}
   */
  async findQueuePax(queueId) {
    const numQueueId = parseInt(queueId, 10);
    if (!numQueueId || Number.isNaN(numQueueId)) return null;

    try {
      const { data, error } = await this.#supabase
        .from('tbl_queue')
        .select('pax')
        .eq('queue_id', numQueueId)
        .maybeSingle();

      if (error || !data || !data.pax) return null;
      return Number(data.pax);
    } catch {
      return null;
    }
  }

  /**
   * Creates a new AVAILABLE table with a stable token.
   * @param {{ capacity: number, tableNumber?: number|null, token: string }} params
   * @returns {Promise<Table>}
   */
  async create({ capacity, tableNumber = null, token }) {
    let resolvedTableNumber = tableNumber;

    if (!resolvedTableNumber) {
      const { data: existingTables, error: fetchErr } = await this.#supabase
        .from('tbl_Table')
        .select('table_number');

      if (fetchErr) {
        throw new Error(`Failed to determine next table number: ${fetchErr.message}`);
      }

      const taken = new Set((existingTables || []).map((t) => Number(t.table_number)));
      resolvedTableNumber = 1;
      while (taken.has(resolvedTableNumber)) {
        resolvedTableNumber++;
      }
    }

    let insertResult = await this.#supabase
      .from('tbl_Table')
      .insert({
        table_number: resolvedTableNumber,
        capacity,
        table_status: TABLE_STATUS.AVAILABLE,
        is_active: false,
        token,
        current_session_id: null,
      })
      .select()
      .single();

    if (insertResult.error) {
      insertResult = await this.#supabase
        .from('tbl_Table')
        .insert({
          table_number: resolvedTableNumber,
          capacity,
          table_status: TABLE_STATUS.AVAILABLE,
          is_active: false,
        })
        .select()
        .single();
    }

    if (insertResult.error || !insertResult.data) {
      throw new Error(
        insertResult.error?.message || 'Failed to create table in database.'
      );
    }

    const row = insertResult.data;
    LocalStateStore.setToken(row.table_id, token);
    LocalStateStore.clearSession(row.table_id);

    return this.#hydrateRow({ ...row, token });
  }

  /**
   * Persists a mutated Table domain entity (e.g., after table.open(), table.close(), or table.pingBillingOut()).
   * Database table_status is always strictly AVAILABLE or OCCUPIED.
   *
   * @param {Table} table
   * @param {{ paymentMethod?: string }} [options]
   * @returns {Promise<Table>}
   */
  async save(
    table,
    {
      paymentMethod = 'cash',
      paymentProofUrl = null,
      discountRequested = undefined,
    } = {}
  ) {
    const numId = table.getId();
    const isBillingOut = table.hasBillingOutPing();
    const normalizedMethod = String(paymentMethod || 'cash').trim().toLowerCase();
    const corePayload = {
      table_status: table.getStatus(),
      start_time: table.getStartTime(),
      is_active: table.isOccupied(),
      queue_id: table.getQueueId(),
      billing_out_ping: isBillingOut,
    };

    const extendedPayload = {
      ...corePayload,
      token: table.getToken(),
      current_session_id: table.getCurrentSessionId(),
      ...(isBillingOut
        ? { payment_method: normalizedMethod }
        : !table.isOccupied()
          ? { payment_method: null }
          : {}),
    };

    let updateRes = await this.#supabase
      .from('tbl_Table')
      .update(extendedPayload)
      .eq('table_id', numId)
      .select()
      .single();

    if (updateRes.error) {
      updateRes = await this.#supabase
        .from('tbl_Table')
        .update(corePayload)
        .eq('table_id', numId)
        .select()
        .single();
    }

    if (updateRes.error || !updateRes.data) {
      throw new Error(
        updateRes.error?.message || `Failed to save Table ${table.getTableNumber()}.`
      );
    }

    const savedRow = updateRes.data;
    if (isBillingOut && savedRow.queue_id) {
      const queueUpdate = {
        payment_method: normalizedMethod,
      };
      if (paymentProofUrl !== null && paymentProofUrl !== undefined) {
        queueUpdate.payment_proof_url = paymentProofUrl;
      }
      if (typeof discountRequested === 'boolean') {
        queueUpdate.discount_requested = discountRequested;
      }
      await this.#supabase
        .from('tbl_queue')
        .update(queueUpdate)
        .eq('queue_id', savedRow.queue_id);
    }
    if (table.getToken()) {
      LocalStateStore.setToken(numId, table.getToken());
    }

    if (table.isOccupied() && table.getCurrentSessionId()) {
      LocalStateStore.setSession(
        numId,
        table.getCurrentSessionId(),
        savedRow.start_time || table.getStartTime()
      );
      if (table.hasBillingOutPing()) {
        const existingPing = LocalStateStore.getBillingPing(numId, table.getCurrentSessionId());
        if (!existingPing) {
          LocalStateStore.setBillingPing(numId, table.getCurrentSessionId(), paymentMethod);
        }
      } else {
        LocalStateStore.clearBillingPing(numId);
      }
    } else {
      LocalStateStore.clearSession(numId);
    }

    const queueMetaMap = savedRow.queue_id
      ? await this.#fetchQueueMetaMap([savedRow.queue_id])
      : null;
    return this.#hydrateRow(savedRow, null, queueMetaMap);
  }

  /**
   * Seats a waiting queue party onto selected tables via the existing seat_party RPC.
   * @param {number} queueId
   * @param {number[]} tableIds
   */
  async seatQueuePartyInDb(queueId, tableIds) {
    const cleanTableIds = tableIds.map(Number);
    const { error } = await this.#supabase.rpc('seat_party', {
      p_queue_id: Number(queueId),
      p_table_ids: cleanTableIds,
    });

    if (error) {
      throw new Error(error.message || 'Failed to seat queue party.');
    }

    if (cleanTableIds.length > 0) {
      await this.#supabase
        .from('tbl_Order')
        .update({ status: 'Completed' })
        .in('table_id', cleanTableIds)
        .eq('order_type', 'Initial')
        .eq('status', 'Pending');
    }

    // Clear the outside display's "Now Calling" state if this party was being called
    LocalStateStore.clearCalledQueue(queueId);
  }

  /**
   * Updates a table's seating capacity by ID.
   * @param {number} tableId
   * @param {number} capacity
   * @returns {Promise<Table>}
   */
  async updateCapacity(tableId, capacity) {
    const numId = Number(tableId);
    const { data, error } = await this.#supabase
      .from('tbl_Table')
      .update({ capacity: Number(capacity) })
      .eq('table_id', numId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Failed to update table seating capacity.');
    }

    return this.#hydrateRow(data);
  }

  /**
   * Soft-deletes a table by setting deleted_at so historical transactions, orders,
   * and queue records remain intact.
   * @param {number} tableId
   */
  async softDelete(tableId) {
    const numId = Number(tableId);
    const nowIso = new Date().toISOString();

    let res = await this.#supabase
      .from('tbl_Table')
      .update({
        deleted_at: nowIso,
        table_status: TABLE_STATUS.AVAILABLE,
        is_active: false,
        billing_out_ping: false,
        queue_id: null,
        start_time: null,
        current_session_id: null,
      })
      .eq('table_id', numId);

    // Retry without optional current_session_id if only deleted_at exists
    if (res.error && String(res.error.message || '').includes('current_session_id')) {
      res = await this.#supabase
        .from('tbl_Table')
        .update({
          deleted_at: nowIso,
          table_status: TABLE_STATUS.AVAILABLE,
          is_active: false,
          billing_out_ping: false,
          queue_id: null,
          start_time: null,
        })
        .eq('table_id', numId);
    }

    if (res.error) {
      const missingCol =
        res.error.code === '42703' || String(res.error.message || '').includes('deleted_at');
      if (missingCol) {
        throw new Error(
          'Soft-delete is not enabled yet. Please run supabase_bugfix_migration.sql in Supabase first.'
        );
      }
      throw new Error(`Failed to remove table: ${res.error.message}`);
    }

    LocalStateStore.deleteTable(numId);
  }

  /**
   * Ensures a table has a token persisted and returns it.
   * @param {Table} table
   * @returns {Promise<string>}
   */
  async ensureToken(table) {
    let token = table.getToken();
    if (!token) {
      token =
        LocalStateStore.getToken(table.getId()) ||
        TableToken.generateDeterministic(table.getId());
      table.setToken(token);
    }

    LocalStateStore.setToken(table.getId(), token);

    await this.#supabase
      .from('tbl_Table')
      .update({ token })
      .eq('table_id', table.getId());

    return token;
  }

  /**
   * Rotates a table's unique QR token in the database and local cache without
   * altering dining status, active timer, or session orders.
   *
   * @param {Table} table
   * @param {string} newToken
   * @returns {Promise<Table>}
   */
  async updateToken(table, newToken) {
    const numId = table.getId();
    const cleanToken = String(newToken || '').trim();
    if (!TableToken.validate(cleanToken)) {
      throw new Error('Invalid table token format.');
    }

    table.setToken(cleanToken);
    LocalStateStore.setToken(numId, cleanToken);

    const { data, error } = await this.#supabase
      .from('tbl_Table')
      .update({ token: cleanToken })
      .eq('table_id', numId)
      .select()
      .single();

    if (error && !String(error.message || '').includes('token')) {
      throw new Error(`Failed to update table QR token: ${error.message}`);
    }

    if (data) {
      return this.#hydrateRow({ ...data, token: cleanToken });
    }

    return table;
  }

  /**
   * Cancels all Pending assistance requests for the given table.
   *
   * @param {number} tableId
   * @returns {Promise<number[]>} Cancelled request IDs
   */
  async cancelPendingAssistanceRequests(tableId) {
    if (!tableId) return [];

    const { data, error } = await this.#supabase
      .from('tbl_AssistanceRequest')
      .update({ status: 'Cancelled' })
      .eq('table_id', Number(tableId))
      .eq('status', 'Pending')
      .select('request_id');

    if (error) {
      throw new Error(error.message || 'Failed to cancel pending assistance requests.');
    }

    return (data || []).map((row) => row.request_id).filter(Boolean);
  }

  /**
   * Fetches the active billing & overtime penalty configuration from tbl_BillingConfig.
   */
  async getBillingConfig() {
    return await fetchBillingConfig(this.#supabase);
  }
}

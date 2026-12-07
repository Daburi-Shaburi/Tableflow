import fs from 'fs';
import path from 'path';

const STATE_FILE = path.join(process.cwd(), '.tableside-state.json');

// In-memory fallback for read-only serverless filesystems (e.g. Vercel)
let MEMORY_STATE = {
  tokens: {},
  sessions: {},
  orderSessions: {},
  billingPings: {},
  discountDecisions: {},
  assistanceReasons: {},
  calledQueue: null,
};

/**
 * Internal Repository Helper: LocalStateStore
 * Provides process-safe persistence for table QR tokens, active table session IDs,
 * order-to-session bindings, active billing-out pings, assistance reasons, and active queue calls.
 */
export default class LocalStateStore {
  static #read() {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        MEMORY_STATE = {
          tokens: parsed?.tokens && typeof parsed.tokens === 'object' ? parsed.tokens : {},
          sessions: parsed?.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
          orderSessions:
            parsed?.orderSessions && typeof parsed.orderSessions === 'object'
              ? parsed.orderSessions
              : {},
          billingPings:
            parsed?.billingPings && typeof parsed.billingPings === 'object'
              ? parsed.billingPings
              : {},
          discountDecisions:
            parsed?.discountDecisions && typeof parsed.discountDecisions === 'object'
              ? parsed.discountDecisions
              : {},
          assistanceReasons:
            parsed?.assistanceReasons && typeof parsed.assistanceReasons === 'object'
              ? parsed.assistanceReasons
              : {},
          calledQueue:
            parsed?.calledQueue && typeof parsed.calledQueue === 'object'
              ? parsed.calledQueue
              : null,
        };
        return MEMORY_STATE;
      }
    } catch (err) {
      console.warn('LocalStateStore read warning:', err.message);
    }
    return MEMORY_STATE;
  }

  static #write(state) {
    MEMORY_STATE = state;
    try {
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch (err) {
      console.warn('LocalStateStore write warning (using in-memory fallback):', err.message);
    }
  }

  static getToken(tableId) {
    const state = LocalStateStore.#read();
    return state.tokens[String(tableId)] || null;
  }

  static setToken(tableId, token) {
    const state = LocalStateStore.#read();
    state.tokens[String(tableId)] = String(token).trim();
    LocalStateStore.#write(state);
  }

  static deleteTable(tableId) {
    const state = LocalStateStore.#read();
    const key = String(tableId);
    delete state.tokens[key];
    delete state.sessions[key];
    delete state.billingPings[key];
    delete state.discountDecisions[key];
    LocalStateStore.#write(state);
  }

  static getSession(tableId) {
    const state = LocalStateStore.#read();
    return state.sessions[String(tableId)] || null;
  }

  static setSession(tableId, sessionId, dbStartTime = null) {
    const state = LocalStateStore.#read();
    const key = String(tableId);
    if (!sessionId) {
      delete state.sessions[key];
      delete state.billingPings[key];
      delete state.discountDecisions[key];
    } else {
      const prev = state.sessions[key];
      if (prev?.sessionId && prev.sessionId !== String(sessionId)) {
        delete state.billingPings[key];
        delete state.discountDecisions[key];
      }
      state.sessions[key] = {
        sessionId: String(sessionId),
        dbStartTime: dbStartTime ? String(dbStartTime) : null,
      };
    }
    LocalStateStore.#write(state);
  }

  static clearSession(tableId) {
    const state = LocalStateStore.#read();
    const key = String(tableId);
    let changed = false;
    if (state.sessions[key]) {
      delete state.sessions[key];
      changed = true;
    }
    if (state.billingPings[key]) {
      delete state.billingPings[key];
      changed = true;
    }
    if (state.discountDecisions[key]) {
      delete state.discountDecisions[key];
      changed = true;
    }
    if (changed) {
      LocalStateStore.#write(state);
    }
  }

  static setBillingPing(tableId, sessionId, paymentMethod = 'cash') {
    if (!tableId || !sessionId) return;
    const state = LocalStateStore.#read();
    state.billingPings[String(tableId)] = {
      sessionId: String(sessionId),
      paymentMethod: String(paymentMethod || 'cash'),
      requestedAt: new Date().toISOString(),
    };
    LocalStateStore.#write(state);
  }

  static getBillingPing(tableId, sessionId = null) {
    const state = LocalStateStore.#read();
    const ping = state.billingPings[String(tableId)] || null;
    if (!ping) return null;
    if (sessionId && ping.sessionId !== String(sessionId)) return null;
    return ping;
  }

  static clearBillingPing(tableId) {
    const state = LocalStateStore.#read();
    const key = String(tableId);
    let changed = false;
    if (state.billingPings[key]) {
      delete state.billingPings[key];
      changed = true;
    }
    if (state.discountDecisions[key]) {
      delete state.discountDecisions[key];
      changed = true;
    }
    if (changed) {
      LocalStateStore.#write(state);
    }
  }

  static setDiscountDecision(
    tableId,
    { startTime = null, verified = false, pax = 0, type = null, beneficiaries = [] } = {}
  ) {
    if (!tableId) return;
    const state = LocalStateStore.#read();
    if (!state.discountDecisions) state.discountDecisions = {};
    state.discountDecisions[String(tableId)] = {
      startTime: startTime ? String(startTime) : null,
      verified: Boolean(verified),
      pax: Math.max(0, Number(pax) || 0),
      type: type ? String(type).trim().toLowerCase() : null,
      beneficiaries: Array.isArray(beneficiaries) ? beneficiaries : [],
      updatedAt: new Date().toISOString(),
    };
    LocalStateStore.#write(state);
  }

  static getDiscountDecision(tableId, startTime = null) {
    if (!tableId) return null;
    const state = LocalStateStore.#read();
    const decision = state.discountDecisions?.[String(tableId)] || null;
    if (!decision) return null;
    if (startTime && decision.startTime) {
      const a = new Date(startTime).getTime();
      const b = new Date(decision.startTime).getTime();
      if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
        return null;
      }
    }
    return decision;
  }

  static clearDiscountDecision(tableId) {
    if (!tableId) return;
    const state = LocalStateStore.#read();
    const key = String(tableId);
    if (state.discountDecisions?.[key]) {
      delete state.discountDecisions[key];
      LocalStateStore.#write(state);
    }
  }

  static setOrderSession(orderId, sessionId) {
    if (!orderId || !sessionId) return;
    const state = LocalStateStore.#read();
    state.orderSessions[String(orderId)] = String(sessionId);
    LocalStateStore.#write(state);
  }

  static getOrderSession(orderId) {
    const state = LocalStateStore.#read();
    return state.orderSessions[String(orderId)] || null;
  }

  static setAssistanceReason(requestId, reason) {
    if (!requestId || !reason) return;
    const state = LocalStateStore.#read();
    if (!state.assistanceReasons) state.assistanceReasons = {};
    state.assistanceReasons[String(requestId)] = String(reason).trim();
    LocalStateStore.#write(state);
  }

  static getAssistanceReasons() {
    const state = LocalStateStore.#read();
    return state.assistanceReasons || {};
  }

  static setCalledQueue({ queue_id, queue_number, customer_name = null, pax = null }) {
    const state = LocalStateStore.#read();
    const prev = state.calledQueue;
    const sameQueue = prev && Number(prev.queue_id) === Number(queue_id);
    const nextPingCount = sameQueue ? (Number(prev.ping_count) || 1) + 1 : 1;

    state.calledQueue = {
      queue_id: Number(queue_id),
      queue_number: String(queue_number || ''),
      customer_name: customer_name ? String(customer_name).trim() : null,
      pax: pax ? Number(pax) : null,
      ping_count: nextPingCount,
      called_at: new Date().toISOString(),
    };
    LocalStateStore.#write(state);
    return state.calledQueue;
  }

  static getCalledQueue() {
    const state = LocalStateStore.#read();
    return state.calledQueue || null;
  }

  static clearCalledQueue(queueId = null) {
    const state = LocalStateStore.#read();
    if (!state.calledQueue) return;
    if (queueId === null || Number(state.calledQueue.queue_id) === Number(queueId)) {
      state.calledQueue = null;
      LocalStateStore.#write(state);
    }
  }

  static getAll() {
    return LocalStateStore.#read();
  }
}

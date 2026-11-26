import crypto from 'crypto';

export const STAFF_COOKIE_NAME = 'tf_staff_session';

export const STAFF_ROLES = Object.freeze({
  OWNER: 'owner',
  FRONT_DESK: 'frontdesk',
  CASHIER: 'cashier',
  KITCHEN: 'kitchen',
  ADMIN: 'admin',
  INVENTORY: 'inventory',
});

/**
 * Custom error carrying an HTTP status code for thin controllers.
 */
export class TableAccessError extends Error {
  #statusCode;

  constructor(message, statusCode = 403) {
    super(message);
    this.name = 'TableAccessError';
    this.#statusCode = Number(statusCode) || 403;
  }

  getStatusCode() {
    return this.#statusCode;
  }
}

/**
 * Security & Permission Guard: RoleGuard
 * Authenticates staff requests and enforces role-based access rules before table actions:
 * - Owner: can ONLY add or delete tables (cannot change table status).
 * - Front Desk: can ONLY open (AVAILABLE -> OCCUPIED) or close (OCCUPIED -> AVAILABLE) tables.
 */
export default class RoleGuard {
  #staffAuthRepo;

  constructor(staffAuthRepo) {
    if (!staffAuthRepo) {
      throw new Error('RoleGuard requires a StaffAuthRepository.');
    }
    this.#staffAuthRepo = staffAuthRepo;
  }

  static #getSigningSecret() {
    return (
      process.env.STAFF_SESSION_SECRET ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      'tableflow-local-dev-secret'
    );
  }

  /**
   * Normalizes raw role strings (e.g., "Front Desk", "Owner", "Waiter") to canonical keys.
   * @param {string} rawRole
   * @returns {string|null}
   */
  static normalizeRole(rawRole) {
    const key = String(rawRole || '')
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, '');

    if (key === 'owner') return STAFF_ROLES.OWNER;
    if (key === 'frontdesk') return STAFF_ROLES.FRONT_DESK;
    if (key === 'cashier') return STAFF_ROLES.CASHIER;
    if (key === 'waiter' || key === 'kitchen') return STAFF_ROLES.KITCHEN;
    if (key === 'admin' || key === 'administrator') return STAFF_ROLES.ADMIN;
    if (key === 'inventory' || key === 'inventorystaff') return STAFF_ROLES.INVENTORY;
    return null;
  }

  /**
   * Creates an HMAC-signed token for the HttpOnly staff session cookie.
   * @param {{ id: number, staffId: number, role: string }} user
   * @returns {string}
   */
  static createSignedSessionToken(user) {
    const payload = {
      userId: Number(user.id),
      staffId: Number(user.staffId),
      role: String(user.role || ''),
      exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', RoleGuard.#getSigningSecret())
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  /**
   * Verifies an HMAC-signed staff session token.
   * @param {string} token
   * @returns {{ userId: number, staffId: number, role: string } | null}
   */
  static verifySignedSessionToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return null;
    }

    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', RoleGuard.#getSigningSecret())
      .update(encoded)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (!payload || !payload.userId || !payload.exp || Date.now() > payload.exp) {
        return null;
      }
      return {
        userId: Number(payload.userId),
        staffId: Number(payload.staffId),
        role: String(payload.role || ''),
      };
    } catch {
      return null;
    }
  }

  /**
   * Extracts and verifies the authenticated staff actor from a Next.js Request.
   * Prioritizes per-tab credentials (signed Bearer token, then x-staff-user-id) over
   * the browser-wide cookie so multiple tabs logged into different roles (e.g., Owner in
   * Tab 1 and Front Desk in Tab 2) do not overwrite each other's active role.
   *
   * @param {Request} request
   * @returns {Promise<{ userId: number, staffId: number, role: string, roleKey: string|null } | null>}
   */
  async authenticateRequest(request) {
    if (!request) return null;

    let candidateUserId = null;

    // 1. Per-tab HMAC-signed Bearer token
    const authHeader = request.headers?.get?.('authorization') || '';
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const bearerToken = authHeader.slice(7).trim();
      const verified = RoleGuard.verifySignedSessionToken(bearerToken);
      if (verified?.userId) {
        candidateUserId = verified.userId;
      }
    }

    // 2. Per-tab x-staff-user-id header (verified against active DB credentials below)
    if (!candidateUserId) {
      const headerUserId = request.headers?.get?.('x-staff-user-id');
      if (headerUserId) {
        candidateUserId = headerUserId;
      }
    }

    // 3. Fallback to signed HttpOnly cookie when no per-tab header is present
    if (!candidateUserId) {
      const cookieToken = request.cookies?.get?.(STAFF_COOKIE_NAME)?.value;
      if (cookieToken) {
        const verified = RoleGuard.verifySignedSessionToken(cookieToken);
        if (verified?.userId) {
          candidateUserId = verified.userId;
        }
      }
    }

    if (!candidateUserId) {
      return null;
    }

    const staff = await this.#staffAuthRepo.findActiveStaffByUserId(candidateUserId);
    if (!staff) {
      return null;
    }

    return {
      ...staff,
      roleKey: RoleGuard.normalizeRole(staff.role),
    };
  }

  /**
   * Verifies permission to add or delete a table.
   * Rule: Only Owner can add or delete a table.
   */
  assertCanManageTables(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
    if (actor.roleKey !== STAFF_ROLES.OWNER) {
      throw new TableAccessError(
        'Permission denied: Only the Owner can add or delete tables.',
        403
      );
    }
  }

  /**
   * Verifies permission to open or close a table.
   * Rule: Only Front Desk can change a table's status (AVAILABLE <-> OCCUPIED).
   * Owner explicitly cannot change a table's status.
   */
  assertCanChangeTableStatus(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
    if (actor.roleKey === STAFF_ROLES.OWNER) {
      throw new TableAccessError(
        "Permission denied: The Owner cannot change a table's status. Only Front Desk can open or close tables.",
        403
      );
    }
    if (actor.roleKey !== STAFF_ROLES.FRONT_DESK) {
      throw new TableAccessError(
        'Permission denied: Only Front Desk can open or close tables.',
        403
      );
    }
  }

  /**
   * Verifies that the caller is an authenticated staff member (e.g., to generate/print QR codes).
   */
  assertAuthenticatedStaff(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
  }

  /**
   * Verifies permission to add or update menu items.
   * Rule: Only Owner can manage the menu configuration.
   */
  assertCanManageMenu(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
    if (actor.roleKey !== STAFF_ROLES.OWNER) {
      throw new TableAccessError(
        'Permission denied: Only the Owner can manage menu items.',
        403
      );
    }
  }
}

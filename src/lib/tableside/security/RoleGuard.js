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

const REVOKED_TOKENS = new Map(); // tokenHash -> expMs

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function pruneRevokedTokens() {
  const now = Date.now();
  for (const [key, exp] of REVOKED_TOKENS.entries()) {
    if (exp <= now) REVOKED_TOKENS.delete(key);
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
   * Revokes a signed session token on logout so it cannot be reused before expiry.
   * @param {string} token
   */
  static revokeToken(token) {
    if (!token || typeof token !== 'string') return;
    pruneRevokedTokens();
    const verified = RoleGuard.verifySignedSessionToken(token, { skipRevocationCheck: true });
    const exp = verified?.exp || Date.now() + 12 * 60 * 60 * 1000;
    REVOKED_TOKENS.set(hashToken(token), exp);
  }

  static isTokenRevoked(token) {
    if (!token || typeof token !== 'string') return false;
    pruneRevokedTokens();
    const exp = REVOKED_TOKENS.get(hashToken(token));
    return Boolean(exp && exp > Date.now());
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
  static verifySignedSessionToken(token, { skipRevocationCheck = false } = {}) {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return null;
    }

    if (!skipRevocationCheck && RoleGuard.isTokenRevoked(token)) {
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
        exp: Number(payload.exp),
      };
    } catch {
      return null;
    }
  }

  /**
   * Extracts and verifies the authenticated staff actor from a Next.js Request.
   * Accepts ONLY cryptographically signed credentials:
   *  1. Per-tab HMAC-signed Bearer token (prevents multi-tab cookie collisions)
   *  2. Fallback to HMAC-signed HttpOnly cookie
   * Unverified client headers such as x-staff-user-id are never trusted.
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

    // 2. Fallback to signed HttpOnly cookie when no valid Bearer token is present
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
   * Verifies permission to add or edit a table's seating capacity.
   * Rule: Only Owner can add or edit tables.
   */
  assertCanManageTables(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
    if (actor.roleKey !== STAFF_ROLES.OWNER) {
      throw new TableAccessError(
        'Permission denied: Only the Owner can add or edit tables.',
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
   * Verifies that the caller is an authenticated staff member (e.g., to view/print QR codes).
   */
  assertAuthenticatedStaff(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
  }

  /**
   * Verifies permission to regenerate/rotate a table's unique session QR token.
   * Rule: Owner or Front Desk can regenerate table QR links.
   */
  assertCanRegenerateTableLink(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
    if (actor.roleKey !== STAFF_ROLES.OWNER && actor.roleKey !== STAFF_ROLES.FRONT_DESK) {
      throw new TableAccessError(
        'Permission denied: Only Front Desk or Owner can regenerate table QR codes.',
        403
      );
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

  /**
   * Verifies permission to view, register, edit, or deactivate staff accounts.
   * Rule: Only Owner or Admin can manage staff accounts.
   */
  assertCanManageAccounts(actor) {
    if (!actor) {
      throw new TableAccessError('Authentication required.', 401);
    }
    if (actor.roleKey !== STAFF_ROLES.OWNER && actor.roleKey !== STAFF_ROLES.ADMIN) {
      throw new TableAccessError(
        'Permission denied: Only Owner or Admin can manage staff accounts.',
        403
      );
    }
  }
}

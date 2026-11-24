import crypto from 'crypto';

/**
 * Value Object: TableToken
 * Encapsulates generation, validation, and immutability of random table tokens.
 */
export default class TableToken {
  #value;

  constructor(token) {
    if (!TableToken.validate(token)) {
      throw new Error(`Invalid table token format: "${token}"`);
    }
    this.#value = String(token).trim();
  }

  getValue() {
    return this.#value;
  }

  toString() {
    return this.#value;
  }

  /**
   * Generates a cryptographically random, URL-friendly alphanumeric token.
   * Default length: 10 chars (e.g., 'k8m2p9x4q1')
   */
  static generate(length = 10) {
    const chars = '23456789abcdefghjkmnpqrstuvwxyz'; // avoids confusing characters (0, 1, o, l)
    const bytes = crypto.randomBytes(length);
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars[bytes[i] % chars.length];
    }
    return result;
  }

  /**
   * Generates a deterministic, unique token based on table ID.
   * Ensures stable tokens even before database column migration is executed.
   */
  static generateDeterministic(tableId, length = 10) {
    const chars = '23456789abcdefghjkmnpqrstuvwxyz';
    const hash = crypto.createHash('sha256').update(`tbl_salt_unltd199_${tableId}`).digest();
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars[hash[i] % chars.length];
    }
    return result;
  }

  /**
   * Validates token syntax (safe URL alphanumeric string, 4 to 64 chars).
   */
  static validate(token) {
    if (typeof token !== 'string') return false;
    const clean = token.trim();
    if (clean.length < 4 || clean.length > 64) return false;
    return /^[a-zA-Z0-9_-]+$/.test(clean);
  }
}

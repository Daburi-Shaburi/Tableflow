/**
 * Data Access Repository: StaffAuthRepository
 * Encapsulates database lookups for verifying staff credentials and roles.
 */
export default class StaffAuthRepository {
  #supabase;

  constructor(supabase) {
    if (!supabase) {
      throw new Error('StaffAuthRepository requires a Supabase client.');
    }
    this.#supabase = supabase;
  }

  /**
   * Verifies that a user_id corresponds to an active staff account and returns their role.
   * @param {number|string} userId
   * @returns {Promise<{ userId: number, staffId: number, role: string } | null>}
   */
  async findActiveStaffByUserId(userId) {
    const numUserId = parseInt(userId, 10);
    if (!numUserId || Number.isNaN(numUserId)) {
      return null;
    }

    try {
      const [{ data: cred, error: credErr }, { data: account, error: accErr }] =
        await Promise.all([
          this.#supabase
            .from('tbl_UserCredentials')
            .select('user_id, is_active')
            .eq('user_id', numUserId)
            .maybeSingle(),
          this.#supabase
            .from('tbl_AccountDetail')
            .select('staff_id, user_id, role')
            .eq('user_id', numUserId)
            .maybeSingle(),
        ]);

      if (credErr || accErr || !cred || !account) {
        return null;
      }

      if (cred.is_active === false || !account.role) {
        return null;
      }

      return {
        userId: Number(account.user_id),
        staffId: Number(account.staff_id),
        role: String(account.role).trim(),
      };
    } catch (err) {
      console.error('StaffAuthRepository.findActiveStaffByUserId error:', err);
      return null;
    }
  }
}

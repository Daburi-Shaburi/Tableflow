import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { createTableManagementContext } from '../../../../lib/tableside';
import RoleGuard from '../../../../lib/tableside/security/RoleGuard';

/**
 * GET /api/auth/me - Returns fresh profile details (including first_name from tbl_AccountDetail)
 * for the currently authenticated staff session in this browser tab.
 */
export async function GET(request) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);

    if (!actor?.userId) {
      return NextResponse.json({ message: 'Not authenticated.' }, { status: 401 });
    }

    const supabase = createServerSupabase();
    const { data: account, error } = await supabase
      .from('tbl_AccountDetail')
      .select('staff_id, user_id, first_name, last_name, full_name, role')
      .eq('user_id', actor.userId)
      .maybeSingle();

    if (error || !account) {
      return NextResponse.json(
        { message: 'Account details not found.' },
        { status: 404 }
      );
    }

    const userPayload = {
      id: account.user_id,
      staffId: account.staff_id,
      firstName: account.first_name || '',
      lastName: account.last_name || '',
      name:
        account.full_name ||
        [account.first_name, account.last_name].filter(Boolean).join(' ') ||
        '',
      role: account.role || actor.role || '',
    };

    return NextResponse.json({
      user: {
        ...userPayload,
        authToken: RoleGuard.createSignedSessionToken(userPayload),
      },
    });
  } catch (err) {
    console.error('Error in GET /api/auth/me:', err);
    return NextResponse.json(
      { message: 'Unable to load account details.' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../lib/supabase/server';

const STANDARD_ROLES = ['Front Desk', 'Waiter', 'Cashier', 'Inventory Staff'];
const ALL_ROLES = [...STANDARD_ROLES, 'Admin', 'Owner'];

function normalizeRole(role) {
  const val = String(role || '').trim().toLowerCase();
  return ALL_ROLES.find((r) => r.toLowerCase() === val) || '';
}

export async function PATCH(request, context) {
  try {
    const { userId } = await context.params;
    const body = await request.json();

    const actorUserId = body.actorUserId;
    const actorPassword = String(body.actorPassword || '');
    const parsedActorUserId = Number(actorUserId);

    if (
      !Number.isInteger(parsedActorUserId) ||
      parsedActorUserId <= 0 ||
      !actorPassword
    ) {
      return NextResponse.json(
        { message: 'Valid actor credentials and your current password are required.' },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabase();

    // 1. Verify acting user exists, is active, and matches password
    const { data: actorCred, error: actorCredError } = await supabase
      .from('tbl_UserCredentials')
      .select('user_id, is_active')
      .eq('user_id', parsedActorUserId)
      .maybeSingle();

    if (actorCredError || !actorCred) {
      return NextResponse.json(
        { message: 'Unable to verify acting account.' },
        { status: 401 }
      );
    }

    if (actorCred.is_active === false) {
      return NextResponse.json(
        { message: 'Acting account is inactive.' },
        { status: 403 }
      );
    }

    console.log('Verifying actor password for user_id:', parsedActorUserId);

    const { data: pwCheck, error: pwCheckError } = await supabase.rpc(
      'verify_user_password',
      {
        p_user_id: parsedActorUserId,
        p_plain_password: actorPassword,
      }
    );

    if (pwCheckError) {
      console.error('Password verification RPC error:', pwCheckError);
      return NextResponse.json(
        { message: 'Password verification service is unavailable.' },
        { status: 500 }
      );
    }

    if (!pwCheck) {
      return NextResponse.json(
        { message: 'Incorrect password. Changes were not saved.' },
        { status: 401 }
      );
    }

    const { data: actorDetail } = await supabase
      .from('tbl_AccountDetail')
      .select('role')
      .eq('user_id', parsedActorUserId)
      .maybeSingle();

    const actorRole = normalizeRole(actorDetail?.role || body.actorRole);
    const isActorOwner = actorRole === 'Owner';
    const isActorAdmin = actorRole === 'Admin';

    if (!isActorOwner && !isActorAdmin) {
      return NextResponse.json(
        { message: 'Only Owner or Admin accounts can modify staff roles.' },
        { status: 403 }
      );
    }

    // 2. Locate target account by user_id (fallback to staff_id)
    let { data: targetAccount, error: targetError } = await supabase
      .from('tbl_AccountDetail')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (!targetAccount && !targetError) {
      const fallback = await supabase
        .from('tbl_AccountDetail')
        .select('*')
        .eq('staff_id', userId)
        .maybeSingle();
      targetAccount = fallback.data;
      targetError = fallback.error;
    }

    if (targetError || !targetAccount) {
      return NextResponse.json(
        { message: 'Target staff account was not found.' },
        { status: 404 }
      );
    }

    const currentTargetRole = normalizeRole(targetAccount.role);
    const nextRole =
      body.role !== undefined ? normalizeRole(body.role) : currentTargetRole;

    if (!nextRole) {
      return NextResponse.json(
        { message: 'Invalid role selected.' },
        { status: 400 }
      );
    }

    const isRoleChanging = nextRole !== currentTargetRole;

    // 3. Handle account deactivation if requested
    if (body.action === 'deactivate' || body.isActive === false) {
      if (Number(targetAccount.user_id) === parsedActorUserId) {
        return NextResponse.json(
          { message: 'You cannot deactivate your own account.' },
          { status: 400 }
        );
      }

      if (
        (currentTargetRole === 'Admin' || currentTargetRole === 'Owner') &&
        !isActorOwner
      ) {
        return NextResponse.json(
          { message: 'Only the Owner can deactivate Admin or Owner accounts.' },
          { status: 403 }
        );
      }

      const { error: deactError } = await supabase
        .from('tbl_UserCredentials')
        .update({ is_active: false })
        .eq('user_id', targetAccount.user_id);

      if (deactError) {
        console.error('PATCH deactivate error:', deactError);
        return NextResponse.json(
          { message: 'Failed to deactivate account.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        message: 'Account deactivated successfully.',
        user_id: targetAccount.user_id,
        is_active: false,
      });
    }

    // 3. Enforce Policy #4: Admin/Owner roles are promotion-only and Owner-gated
    if ((nextRole === 'Admin' || nextRole === 'Owner') && !isActorOwner) {
      return NextResponse.json(
        { message: 'Only the Owner can promote an account to Admin or Owner.' },
        { status: 403 }
      );
    }

    if (
      (currentTargetRole === 'Admin' || currentTargetRole === 'Owner') &&
      !isActorOwner
    ) {
      return NextResponse.json(
        { message: 'Only the Owner can modify Admin or Owner accounts.' },
        { status: 403 }
      );
    }

    // 4. Role-only update on tbl_AccountDetail by PK staff_id
    if (isRoleChanging) {
      const { error: updateError } = await supabase
        .from('tbl_AccountDetail')
        .update({ role: nextRole })
        .eq('staff_id', targetAccount.staff_id);

      if (updateError) {
        console.error('PATCH /api/admin/accounts role update error:', updateError);
        return NextResponse.json(
          { message: 'Failed to update role.' },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      message: isRoleChanging
        ? `Role updated to ${nextRole}.`
        : 'No role change was needed.',
      staff_id: targetAccount.staff_id,
      user_id: targetAccount.user_id,
      role: nextRole,
    });
  } catch (err) {
    console.error('PATCH /api/admin/accounts/[userId] error:', err);
    return NextResponse.json(
      { message: 'Unexpected error while updating role.' },
      { status: 500 }
    );
  }
}
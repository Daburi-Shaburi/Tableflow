import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createServerSupabase } from '../../../../../lib/supabase/server';
import { createTableManagementContext, TableAccessError } from '../../../../../lib/tableside';

const STANDARD_ROLES = ['Front Desk', 'Waiter', 'Cashier', 'Inventory Staff'];
const ALL_ROLES = [...STANDARD_ROLES, 'Admin', 'Owner'];

function normalizeRole(role) {
  const val = String(role || '').trim().toLowerCase();
  return ALL_ROLES.find((r) => r.toLowerCase() === val) || '';
}

export async function PATCH(request, context) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageAccounts(actor);

    const { userId } = await context.params;
    const body = await request.json();

    const parsedActorUserId = Number(actor.userId);
    const actorRole = normalizeRole(actor.role);
    const isActorOwner = actorRole === 'Owner';
    const supabase = await createServerSupabase();

    // 0. Handle approve / reject password reset request without requiring actor password
    if (
      body.action === 'approve_password_reset' ||
      body.action === 'reject_password_reset'
    ) {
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
      if (
        (currentTargetRole === 'Admin' || currentTargetRole === 'Owner') &&
        !isActorOwner
      ) {
        return NextResponse.json(
          { message: 'Only the Owner can modify Admin or Owner accounts.' },
          { status: 403 }
        );
      }

      if (body.action === 'approve_password_reset') {
        const { data: credRow, error: credErr } = await supabase
          .from('tbl_UserCredentials')
          .select('pending_password_hash')
          .eq('user_id', targetAccount.user_id)
          .maybeSingle();

        if (credErr) {
          console.error('Password reset lookup error:', credErr);
          return NextResponse.json(
            { message: 'Unable to process password reset request.' },
            { status: 500 }
          );
        }

        if (!credRow?.pending_password_hash) {
          return NextResponse.json(
            { message: 'No pending password change request for this user.' },
            { status: 400 }
          );
        }

        const { error: approveErr } = await supabase
          .from('tbl_UserCredentials')
          .update({
            password_hash: credRow.pending_password_hash,
            pending_password_hash: null,
          })
          .eq('user_id', targetAccount.user_id);

        if (approveErr) {
          console.error('Approve password reset error:', approveErr);
          return NextResponse.json(
            { message: 'Failed to approve password change request.' },
            { status: 500 }
          );
        }

        return NextResponse.json({
          message: 'Password change request approved.',
          user_id: targetAccount.user_id,
          has_password_reset_request: false,
        });
      }

      const { error: rejectErr } = await supabase
        .from('tbl_UserCredentials')
        .update({ pending_password_hash: null })
        .eq('user_id', targetAccount.user_id);

      if (rejectErr) {
        console.error('Reject password reset error:', rejectErr);
        return NextResponse.json(
          { message: 'Failed to reject password change request.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        message: 'Password change request rejected.',
        user_id: targetAccount.user_id,
        has_password_reset_request: false,
      });
    }

    const actorPassword = String(body.actorPassword || '');

    if (!actorPassword) {
      return NextResponse.json(
        { message: 'Your current password is required to confirm this action.' },
        { status: 400 }
      );
    }

    // 1. Verify acting user's password (bcrypt against tbl_UserCredentials, with RPC fallback for non-bcrypt hashes)
    const { data: actorCred, error: actorCredError } = await supabase
      .from('tbl_UserCredentials')
      .select('password_hash')
      .eq('user_id', parsedActorUserId)
      .maybeSingle();

    if (actorCredError) {
      console.error('Actor credential lookup error:', actorCredError);
      return NextResponse.json(
        { message: 'Password verification service is unavailable.' },
        { status: 500 }
      );
    }

    const storedHash = String(actorCred?.password_hash || '');
    let pwCheck = false;

    if (storedHash.startsWith('$2')) {
      pwCheck = await bcrypt.compare(actorPassword, storedHash);
    } else {
      const { data: rpcCheck, error: pwCheckError } = await supabase.rpc(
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
      pwCheck = Boolean(rpcCheck);
    }

    if (!pwCheck) {
      return NextResponse.json(
        { message: 'Incorrect password. Changes were not saved.' },
        { status: 401 }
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

    const { data: targetCred } = await supabase
      .from('tbl_UserCredentials')
      .select('user_id, is_active')
      .eq('user_id', targetAccount.user_id)
      .maybeSingle();

    const currentTargetRole = normalizeRole(targetAccount.role);

    // 3a. Handle account deactivation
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

    // 3b. Handle account reactivation
    if (body.action === 'reactivate' || body.isActive === true) {
      if (
        (currentTargetRole === 'Admin' || currentTargetRole === 'Owner') &&
        !isActorOwner
      ) {
        return NextResponse.json(
          { message: 'Only the Owner can reactivate Admin or Owner accounts.' },
          { status: 403 }
        );
      }

      const { error: reactError } = await supabase
        .from('tbl_UserCredentials')
        .update({ is_active: true })
        .eq('user_id', targetAccount.user_id);

      if (reactError) {
        console.error('PATCH reactivate error:', reactError);
        return NextResponse.json(
          { message: 'Failed to reactivate account.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        message: 'Account reactivated successfully.',
        user_id: targetAccount.user_id,
        is_active: true,
      });
    }

    // 4. Role update checks
    if (targetCred && targetCred.is_active === false) {
      return NextResponse.json(
        { message: 'Reactivate this account before changing its role.' },
        { status: 400 }
      );
    }

    if (Number(targetAccount.user_id) === parsedActorUserId) {
      return NextResponse.json(
        { message: 'You cannot change your own role.' },
        { status: 400 }
      );
    }

    const nextRole =
      body.role !== undefined ? normalizeRole(body.role) : currentTargetRole;

    if (!nextRole) {
      return NextResponse.json(
        { message: 'Invalid role selected.' },
        { status: 400 }
      );
    }

    const isRoleChanging = nextRole !== currentTargetRole;

    // Enforce Policy #4: Admin/Owner roles are promotion-only and Owner-gated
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

    // Role-only update on tbl_AccountDetail by PK staff_id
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
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('PATCH /api/admin/accounts/[userId] error:', err);
    return NextResponse.json(
      { message: 'Unexpected error while updating account.' },
      { status: 500 }
    );
  }
}

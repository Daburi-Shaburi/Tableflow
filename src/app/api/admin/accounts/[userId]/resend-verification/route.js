import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../../lib/supabase/server';
import { createTableManagementContext, TableAccessError } from '../../../../../../lib/tableside';
import { normalizePhMobile, sendSupabasePhoneOtp } from '../../../../../../lib/staffVerification';

/**
 * POST /api/admin/accounts/[userId]/resend-verification
 * Sends a fresh Supabase Phone Auth SMS OTP for an Unverified staff account.
 */
export async function POST(request, { params }) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageAccounts(actor);

    const { userId: rawId } = await params;
    const userId = Number(rawId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json({ message: 'Invalid user ID.' }, { status: 400 });
    }

    const supabase = createServerSupabase();

    const [{ data: cred, error: credErr }, { data: detail, error: detailErr }] = await Promise.all([
      supabase
        .from('tbl_UserCredentials')
        .select('user_id, verification_status')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('tbl_AccountDetail')
        .select('user_id, first_name, mobile_number')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    if (credErr || detailErr || !cred || !detail) {
      return NextResponse.json({ message: 'Staff account not found.' }, { status: 404 });
    }

    if (String(cred.verification_status || '').toLowerCase() === 'verified') {
      return NextResponse.json(
        { message: 'This account is already verified.' },
        { status: 400 }
      );
    }

    const normalizedMobile = normalizePhMobile(detail.mobile_number);
    if (!normalizedMobile) {
      return NextResponse.json(
        { message: 'Account does not have a valid Philippine mobile number.' },
        { status: 400 }
      );
    }

    const otpResult = await sendSupabasePhoneOtp(supabase, normalizedMobile);
    if (!otpResult.sent) {
      return NextResponse.json(
        { message: otpResult.error || 'Failed to send verification OTP via Supabase Phone Auth.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      phone: otpResult.phone,
      otpSent: true,
      message: `OTP sent to ${otpResult.phone} via Supabase Phone Auth.`,
    });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/admin/accounts/[userId]/resend-verification:', err);
    return NextResponse.json(
      { message: 'Failed to resend verification OTP.' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';
import {
  normalizePhMobile,
  toE164PhMobile,
  verifySupabasePhoneOtp,
} from '../../../../lib/staffVerification';

/**
 * POST /api/auth/verify
 * Verifies a staff member's 6-digit Supabase Phone Auth SMS OTP and marks verification_status = 'Verified'.
 * Body: { phone: string, otp: string }
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawPhone = String(body.phone || '').trim();
    const otp = String(body.otp || '').trim();

    const localPhone = normalizePhMobile(rawPhone);
    const e164Phone = toE164PhMobile(rawPhone);
    if (!localPhone || !e164Phone) {
      return NextResponse.json(
        { message: 'Please enter a valid Philippine mobile number (e.g., 09171234567).' },
        { status: 400 }
      );
    }

    const authSupabase = createServerSupabase();

    // 1. Verify OTP with Supabase Phone Auth (use a separate client so verifyOtp doesn't override the service-role header)
    const otpCheck = await verifySupabasePhoneOtp(authSupabase, e164Phone, otp);
    if (!otpCheck.verified) {
      return NextResponse.json(
        { message: otpCheck.error || 'Invalid or expired OTP code.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

    // 2. Find matching staff account(s) by mobile_number
    const { data: details, error: detailErr } = await supabase
      .from('tbl_AccountDetail')
      .select('user_id, mobile_number')
      .in('mobile_number', [localPhone, e164Phone]);

    if (detailErr) {
      return NextResponse.json(
        { message: detailErr.message || 'Failed to look up staff account.' },
        { status: 500 }
      );
    }

    const userIds = (details || []).map((d) => d.user_id).filter(Boolean);
    if (userIds.length === 0) {
      return NextResponse.json(
        { message: 'No staff account found for that mobile number.' },
        { status: 404 }
      );
    }

    const { data: updatedCreds, error: updErr } = await supabase
      .from('tbl_UserCredentials')
      .update({ verification_status: 'Verified' })
      .in('user_id', userIds)
      .select('username');

    if (updErr) {
      return NextResponse.json(
        { message: updErr.message || 'Failed to update verification status.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      username: updatedCreds?.[0]?.username || '',
      message: 'Mobile number verified! Your account is now ready to log in.',
    });
  } catch (err) {
    console.error('Error in POST /api/auth/verify:', err);
    return NextResponse.json(
      { message: 'Unable to verify account right now.' },
      { status: 500 }
    );
  }
}

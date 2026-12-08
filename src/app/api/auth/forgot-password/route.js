import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createServerSupabase } from '../../../../lib/supabase/server';

/**
 * POST /api/auth/forgot-password
 * Submits a password change request for an existing active staff username.
 * Stores the bcrypt-hashed new password in tbl_UserCredentials.pending_password_hash
 * for Admin/Owner approval.
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = String(body.username || '').trim();
    const newPassword = String(body.newPassword || '');

    if (!username) {
      return NextResponse.json(
        { message: 'Username is required.' },
        { status: 400 }
      );
    }
    if (!newPassword) {
      return NextResponse.json(
        { message: 'New password is required.' },
        { status: 400 }
      );
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { message: 'New password must be at least 8 characters long.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

    const { data: cred, error: lookupError } = await supabase
      .from('tbl_UserCredentials')
      .select('user_id, username, is_active')
      .ilike('username', username)
      .maybeSingle();

    if (lookupError) {
      console.error('POST /api/auth/forgot-password lookup error:', lookupError);
      return NextResponse.json(
        { message: 'Unable to look up account.' },
        { status: 500 }
      );
    }

    if (!cred) {
      return NextResponse.json(
        { message: 'No account found with that username.' },
        { status: 404 }
      );
    }

    if (cred.is_active === false) {
      return NextResponse.json(
        { message: 'This account is inactive. Please contact the Administrator.' },
        { status: 403 }
      );
    }

    const pendingHash = await bcrypt.hash(newPassword, 10);

    const { error: updateError } = await supabase
      .from('tbl_UserCredentials')
      .update({ pending_password_hash: pendingHash })
      .eq('user_id', cred.user_id);

    if (updateError) {
      if (
        updateError.code === '42703' ||
        updateError.code === 'PGRST204' ||
        String(updateError.message || '').toLowerCase().includes('pending_password_hash')
      ) {
        return NextResponse.json(
          { message: 'Database column pending_password_hash is missing in tbl_UserCredentials.' },
          { status: 500 }
        );
      }
      console.error('POST /api/auth/forgot-password update error:', updateError);
      return NextResponse.json(
        { message: 'Failed to submit password change request.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Password change request sent. An Admin or Owner will review your request.',
    });
  } catch (err) {
    console.error('POST /api/auth/forgot-password unexpected error:', err);
    return NextResponse.json(
      { message: 'Unable to submit password change request right now.' },
      { status: 500 }
    );
  }
}

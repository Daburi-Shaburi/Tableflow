import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createServerSupabase } from '../../../../lib/supabase/server';

export async function POST(request) {
  try {
    const { username, password } = await request.json();
    const cleanUsername = String(username || '').trim();

    if (!cleanUsername || !password) {
      return NextResponse.json(
        { message: 'Please enter both your username and password.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

    const { data: cred, error: credError } = await supabase
      .from('tbl_UserCredentials')
      .select('user_id, username, password_hash, is_active')
      .ilike('username', cleanUsername)
      .single();

    if (credError || !cred) {
      console.log('Login failed at cred lookup:', { cleanUsername, credError });
      return NextResponse.json(
        { message: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    if (cred.is_active === false) {
      console.log('Login failed: account inactive', { userId: cred.user_id });
      return NextResponse.json(
        { message: 'This account is inactive. Please contact the Administrator.' },
        { status: 403 }
      );
    }

    const isValidPassword = await bcrypt.compare(password, cred.password_hash);
    if (!isValidPassword) {
      console.log('Login failed at bcrypt.compare:', {
        userId: cred.user_id,
        hashLength: cred.password_hash?.length,
        hashPrefix: cred.password_hash?.slice(0, 4),
      });
      return NextResponse.json(
        { message: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    const { data: account, error: accountError } = await supabase
      .from('tbl_AccountDetail')
      .select('staff_id, user_id, first_name, last_name, full_name, role')
      .eq('user_id', cred.user_id)
      .single();

    if (accountError || !account || !account.role) {
      return NextResponse.json(
        { message: 'Account role details were not found.' },
        { status: 403 }
      );
    }

    await supabase
      .from('tbl_UserCredentials')
      .update({ last_login: new Date().toISOString() })
      .eq('user_id', cred.user_id);

    const displayName =
      account.full_name ||
      [account.first_name, account.last_name].filter(Boolean).join(' ') ||
      cred.username;

    return NextResponse.json({
      user: {
        id: cred.user_id,
        staffId: account.staff_id,
        username: cred.username,
        firstName: account.first_name || '',
        lastName: account.last_name || '',
        name: displayName,
        role: account.role,
      },
    });
  } catch {
    return NextResponse.json(
      { message: 'Unable to process login right now.' },
      { status: 500 }
    );
  }
}
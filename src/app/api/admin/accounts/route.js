import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createServerSupabase();

    const { data: accounts, error } = await supabase
      .from('tbl_AccountDetail')
      .select('*')
      .order('staff_id', { ascending: true });

    if (error) {
      console.error('GET /api/admin/accounts error:', error);
      return NextResponse.json(
        { message: 'Failed to load staff accounts.' },
        { status: 500 }
      );
    }

    const userIds = (accounts || [])
      .map((acc) => acc.user_id)
      .filter((id) => id !== undefined && id !== null);

    let statusByUserId = new Map();

    if (userIds.length > 0) {
      const { data: creds, error: credError } = await supabase
        .from('tbl_UserCredentials')
        .select('user_id, is_active')
        .in('user_id', userIds);

      if (credError) {
        console.error('GET /api/admin/accounts credentials lookup error:', credError);
      } else if (Array.isArray(creds)) {
        statusByUserId = new Map(
          creds.map((c) => [String(c.user_id), Boolean(c.is_active)])
        );
      }
    }

    const enriched = (accounts || []).map((acc) => ({
      ...acc,
      is_active: statusByUserId.has(String(acc.user_id))
        ? statusByUserId.get(String(acc.user_id))
        : true,
    }));

    return NextResponse.json({ accounts: enriched });
  } catch (err) {
    console.error('GET /api/admin/accounts unexpected error:', err);
    return NextResponse.json(
      { message: 'Unable to fetch staff accounts.' },
      { status: 500 }
    );
  }
}
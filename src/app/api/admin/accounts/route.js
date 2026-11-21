import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';

export async function GET() {
  try {
    const supabase = createServerSupabase();

    const { data, error } = await supabase
      .from('tbl_AccountDetail')
      .select('*')
      .order('user_id', { ascending: true });

    if (error) {
      return NextResponse.json(
        { message: 'Failed to load staff accounts.' },
        { status: 500 }
      );
    }

    return NextResponse.json({ accounts: data || [] });
  } catch {
    return NextResponse.json(
      { message: 'Unable to fetch staff accounts.' },
      { status: 500 }
    );
  }
}
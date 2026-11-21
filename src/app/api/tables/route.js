import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../lib/supabase/server';

// GET /api/tables - Retrieve all tables
export async function GET() {
  try {
    const supabase = createServerSupabase();

    const { data, error } = await supabase
      .from('tbl_Table')
      .select('table_id, table_number, capacity, table_status')
      .order('table_number', { ascending: true });

    if (error) {
      console.error('Supabase fetch error:', error);
      return NextResponse.json(
        { message: 'Failed to load tables from database.', error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ tables: data || [] });
  } catch (err) {
    console.error('Error fetching tables:', err);
    return NextResponse.json(
      { message: 'Unable to fetch tables.', error: err.message },
      { status: 500 }
    );
  }
}

// POST /api/tables - Add a new table
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const capacity = Math.max(1, parseInt(body.capacity, 10) || 4);

    const supabase = createServerSupabase();

    // Determine the next table_number if not provided
    let tableNumber = body.table_number ? parseInt(body.table_number, 10) : null;

    if (!tableNumber) {
      const { data: existingTables, error: fetchErr } = await supabase
        .from('tbl_Table')
        .select('table_number');

      if (fetchErr) {
        console.error('Error checking existing tables:', fetchErr);
        return NextResponse.json(
          { message: 'Failed to determine next table number.' },
          { status: 500 }
        );
      }

      const taken = new Set((existingTables || []).map((t) => Number(t.table_number)));
      tableNumber = 1;
      while (taken.has(tableNumber)) {
        tableNumber++;
      }
    }

    const { data, error } = await supabase
      .from('tbl_Table')
      .insert({
        table_number: tableNumber,
        capacity,
        table_status: 'Available',
        dining_time_limit: 120,
      })
      .select('table_id, table_number, capacity, table_status')
      .single();

    if (error) {
      console.error('Error inserting table:', error);
      return NextResponse.json(
        { message: 'Failed to create table in database.', error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { message: 'Table created successfully', table: data },
      { status: 201 }
    );
  } catch (err) {
    console.error('Error creating table:', err);
    return NextResponse.json(
      { message: 'Unable to create table.', error: err.message },
      { status: 500 }
    );
  }
}

// DELETE /api/tables?id=... or body { table_id }
export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    let tableId = searchParams.get('id') || searchParams.get('table_id');

    if (!tableId) {
      const body = await request.json().catch(() => ({}));
      tableId = body.table_id || body.id;
    }

    if (!tableId) {
      return NextResponse.json(
        { message: 'Table ID is required for deletion.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

    const { error } = await supabase
      .from('tbl_Table')
      .delete()
      .eq('table_id', parseInt(tableId, 10));

    if (error) {
      console.error('Error deleting table:', error);
      return NextResponse.json(
        { message: 'Failed to delete table.', error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ message: 'Table deleted successfully.' });
  } catch (err) {
    console.error('Error in DELETE /api/tables:', err);
    return NextResponse.json(
      { message: 'Unable to delete table.', error: err.message },
      { status: 500 }
    );
  }
}

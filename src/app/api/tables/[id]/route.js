import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabase/server';

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const tableId = parseInt(id, 10);

    if (!tableId || isNaN(tableId)) {
      return NextResponse.json(
        { message: 'Invalid table ID provided.' },
        { status: 400 }
      );
    }

    const supabase = createServerSupabase();

    const { error } = await supabase
      .from('tbl_Table')
      .delete()
      .eq('table_id', tableId);

    if (error) {
      console.error('Error deleting table:', error);
      return NextResponse.json(
        { message: 'Failed to delete table.', error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ message: 'Table deleted successfully.' });
  } catch (err) {
    console.error('Error in DELETE /api/tables/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to delete table.', error: err.message },
      { status: 500 }
    );
  }
}

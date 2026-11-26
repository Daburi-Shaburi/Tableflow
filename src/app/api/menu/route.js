import { NextResponse } from 'next/server';
import { createMenuManagementContext, TableAccessError } from '../../../lib/tableside';
import { MenuValidationError } from '../../../lib/tableside/repositories/MenuRepository';

/**
 * GET /api/menu - Retrieves all menu items and categories.
 */
export async function GET() {
  try {
    const { menuRepo } = createMenuManagementContext();
    const [items, categories] = await Promise.all([
      menuRepo.getAllMenuItems(),
      menuRepo.getMenuCategories(),
    ]);
    return NextResponse.json({ items, categories });
  } catch (err) {
    console.error('Error in GET /api/menu:', err);
    return NextResponse.json(
      { message: 'Unable to fetch menu items.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/menu - Registers a new menu item in tbl_MenuItem (Owner only).
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { menuRepo, roleGuard } = createMenuManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageMenu(actor);

    const item = await menuRepo.createMenuItem({
      itemName: body.name ?? body.item_name,
      description: body.description,
      price: body.price,
      category: body.category,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    if (err instanceof TableAccessError || err instanceof MenuValidationError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in POST /api/menu:', err);
    return NextResponse.json(
      { message: 'Unable to register menu item.', error: err.message },
      { status: 500 }
    );
  }
}

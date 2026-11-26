import { NextResponse } from 'next/server';
import { createMenuManagementContext, TableAccessError } from '../../../../lib/tableside';
import { MenuValidationError } from '../../../../lib/tableside/repositories/MenuRepository';

/**
 * PATCH /api/menu/[id] - Updates a menu item's name, description, price, and category (Owner only).
 */
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { menuRepo, roleGuard } = createMenuManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageMenu(actor);

    const item = await menuRepo.updateMenuItem(id, {
      itemName: body.name ?? body.item_name,
      description: body.description,
      price: body.price,
      category: body.category,
    });

    return NextResponse.json({ item });
  } catch (err) {
    if (err instanceof TableAccessError || err instanceof MenuValidationError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in PATCH /api/menu/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to update menu item.', error: err.message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/menu/[id] - Soft-deletes a menu item while keeping historical records intact (Owner only).
 */
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    const { menuRepo, roleGuard } = createMenuManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageMenu(actor);

    await menuRepo.softDeleteMenuItem(id);

    return NextResponse.json({ message: 'Menu item removed from menu.' });
  } catch (err) {
    if (err instanceof TableAccessError || err instanceof MenuValidationError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('Error in DELETE /api/menu/[id]:', err);
    return NextResponse.json(
      { message: 'Unable to delete menu item.', error: err.message },
      { status: 500 }
    );
  }
}

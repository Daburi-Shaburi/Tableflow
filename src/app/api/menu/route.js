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
    const { menuRepo, roleGuard } = createMenuManagementContext();

    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageMenu(actor);

    const contentType = request.headers.get('content-type') || '';
    let itemName;
    let description;
    let price;
    let category;
    let imageFile = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      itemName = formData.get('name') ?? formData.get('item_name');
      description = formData.get('description');
      price = formData.get('price');
      category = formData.get('category');
      const uploaded = formData.get('image');
      if (uploaded && typeof uploaded === 'object' && uploaded.size > 0) {
        imageFile = uploaded;
      }
    } else {
      const body = await request.json().catch(() => ({}));
      itemName = body.name ?? body.item_name;
      description = body.description;
      price = body.price;
      category = body.category;
    }

    let imageUrl;
    if (imageFile) {
      imageUrl = await menuRepo.uploadMenuImage(imageFile, itemName);
    }

    const item = await menuRepo.createMenuItem({
      itemName,
      description,
      price,
      category,
      imageUrl,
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

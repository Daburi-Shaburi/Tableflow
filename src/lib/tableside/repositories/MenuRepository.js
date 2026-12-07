/**
 * Validation / conflict error for menu operations.
 */
export class MenuValidationError extends Error {
  #statusCode;

  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'MenuValidationError';
    this.#statusCode = Number(statusCode) || 400;
  }

  getStatusCode() {
    return this.#statusCode;
  }
}

function isMissingDeletedAtColumnError(error) {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  return error.code === '42703' || msg.includes('deleted_at');
}

function isMissingUnitColumnError(error) {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  return error.code === '42703' && msg.includes('unit');
}

export const MENU_UNIT_OPTIONS = ['Serving', 'bottle', 'pcs', 'g', 'L'];

function normalizeMenuUnit(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'liter') return 'L';
  return MENU_UNIT_OPTIONS.find((opt) => opt.toLowerCase() === clean) || null;
}

function normalizeMenuRow(item, fallbackCategoryName = 'General') {
  return {
    menu_item_id: item.menu_item_id,
    category_id: item.category_id,
    category_name: item.tbl_MenuCategory?.category_type || fallbackCategoryName,
    inventory_id: item.inventory_id ?? null,
    unit: item.unit || item.tbl_Inventory?.unit || '—',
    item_name: item.item_name,
    price: Number(item.price) || 0,
    image: item.image || null,
    is_available: Boolean(item.is_available),
  };
}

/**
 * Data Access Repository: MenuRepository
 * Encapsulates all database interactions for the restaurant menu.
 */
export default class MenuRepository {
  #supabase;

  constructor(supabase) {
    if (!supabase) {
      throw new Error('MenuRepository requires a Supabase client.');
    }
    this.#supabase = supabase;
  }

  /**
   * Fetches all active, non-deleted menu items for customer tableside ordering.
   * Joins with tbl_MenuCategory to include category type.
   */
  async getAvailableMenuItems() {
    try {
      const baseSelect = `
        menu_item_id,
        category_id,
        item_name,
        price,
        image,
        is_available,
        tbl_MenuCategory (
          category_id,
          category_type
        )
      `;

      let { data, error } = await this.#supabase
        .from('tbl_MenuItem')
        .select(baseSelect)
        .eq('is_available', true)
        .is('deleted_at', null)
        .order('item_name', { ascending: true });

      if (isMissingDeletedAtColumnError(error)) {
        const retry = await this.#supabase
          .from('tbl_MenuItem')
          .select(baseSelect)
          .eq('is_available', true)
          .order('item_name', { ascending: true });
        data = retry.data;
        error = retry.error;
      }

      if (error) {
        console.warn('MenuRepository.getAvailableMenuItems query warning:', error.message);
        const fallback = await this.#supabase
          .from('tbl_MenuItem')
          .select('*')
          .eq('is_available', true);
        return fallback.data || [];
      }

      return (data || []).map((item) => ({
        menu_item_id: item.menu_item_id,
        category_id: item.category_id,
        category_name: item.tbl_MenuCategory?.category_type || 'General',
        item_name: item.item_name,
        price: Number(item.price) || 0,
        image: item.image || null,
        is_available: item.is_available,
      }));
    } catch (err) {
      console.error('MenuRepository.getAvailableMenuItems exception:', err);
      return [];
    }
  }

  /**
   * Fetches all non-deleted menu items (available and unavailable) for Owner management.
   */
  async getAllMenuItems() {
    const selectFieldsWithUnit = `
      menu_item_id,
      category_id,
      inventory_id,
      item_name,
      price,
      image,
      unit,
      is_available,
      tbl_MenuCategory (
        category_id,
        category_type
      ),
      tbl_Inventory (
        inventory_id,
        unit
      )
    `;
    const selectFieldsFallback = `
      menu_item_id,
      category_id,
      inventory_id,
      item_name,
      price,
      image,
      is_available,
      tbl_MenuCategory (
        category_id,
        category_type
      ),
      tbl_Inventory (
        inventory_id,
        unit
      )
    `;

    let { data, error } = await this.#supabase
      .from('tbl_MenuItem')
      .select(selectFieldsWithUnit)
      .is('deleted_at', null)
      .order('item_name', { ascending: true });

    if (isMissingDeletedAtColumnError(error)) {
      const retry = await this.#supabase
        .from('tbl_MenuItem')
        .select(selectFieldsWithUnit)
        .order('item_name', { ascending: true });
      data = retry.data;
      error = retry.error;

      if (isMissingUnitColumnError(error)) {
        const fallbackRetry = await this.#supabase
          .from('tbl_MenuItem')
          .select(selectFieldsFallback)
          .order('item_name', { ascending: true });
        data = fallbackRetry.data;
        error = fallbackRetry.error;
      }
    } else if (isMissingUnitColumnError(error)) {
      const retry = await this.#supabase
        .from('tbl_MenuItem')
        .select(selectFieldsFallback)
        .is('deleted_at', null)
        .order('item_name', { ascending: true });
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw new Error(error.message || 'Unable to fetch menu items.');
    }

    return (data || []).map((item) => normalizeMenuRow(item));
  }

  /**
   * Resolves a category label (e.g., "Sides", "Drinks", "Dessert") to a tbl_MenuCategory row.
   */
  async findCategoryByName(categoryName) {
    const normalized = String(categoryName || '').trim().toLowerCase();
    if (!normalized) return null;

    const categories = await this.getMenuCategories();
    const aliases =
      normalized === 'dessert' || normalized === 'desserts'
        ? ['dessert', 'desserts']
        : [normalized];

    return (
      categories.find((cat) =>
        aliases.includes(String(cat.category_type || '').trim().toLowerCase())
      ) || null
    );
  }

  /**
   * Validates and resolves menu item input fields for create and update operations.
   */
  async #validateAndPrepareItemInput({ itemName, price, category, unit }, excludeMenuItemId = null) {
    const cleanName = String(itemName || '').trim();
    const parsedPrice = Number(price);
    const canonicalUnit = normalizeMenuUnit(unit);

    if (!cleanName) {
      throw new MenuValidationError('Item name is required.', 400);
    }
    if (cleanName.length > 100) {
      throw new MenuValidationError('Item name must be 100 characters or fewer.', 400);
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      throw new MenuValidationError('Price must be a valid amount greater than 0.', 400);
    }

    const matchedCategory = await this.findCategoryByName(category);
    if (!matchedCategory) {
      throw new MenuValidationError('Please select a valid category (Sides, Drinks, or Dessert).', 400);
    }
    if (!canonicalUnit) {
      throw new MenuValidationError(
        'Please select a valid unit of measurement (Serving, bottle, pcs, g, or L).',
        400
      );
    }

    let dupQuery = this.#supabase
      .from('tbl_MenuItem')
      .select('menu_item_id')
      .ilike('item_name', cleanName)
      .is('deleted_at', null);

    if (excludeMenuItemId !== null && excludeMenuItemId !== undefined) {
      dupQuery = dupQuery.neq('menu_item_id', excludeMenuItemId);
    }

    let { data: existing, error: lookupError } = await dupQuery.maybeSingle();

    if (isMissingDeletedAtColumnError(lookupError)) {
      let fallbackQuery = this.#supabase
        .from('tbl_MenuItem')
        .select('menu_item_id')
        .ilike('item_name', cleanName);
      if (excludeMenuItemId !== null && excludeMenuItemId !== undefined) {
        fallbackQuery = fallbackQuery.neq('menu_item_id', excludeMenuItemId);
      }
      const retry = await fallbackQuery.maybeSingle();
      existing = retry.data;
      lookupError = retry.error;
    }

    if (lookupError) {
      throw new Error(lookupError.message || 'Unable to verify menu item uniqueness.');
    }
    if (existing) {
      throw new MenuValidationError(`"${cleanName}" is already on the menu.`, 409);
    }

    return {
      cleanName,
      roundedPrice: Math.round(parsedPrice * 100) / 100,
      matchedCategory,
      canonicalUnit,
    };
  }

  /**
   * Uploads a JPEG or PNG image to the Supabase `menu_image` bucket and returns its public URL.
   */
  async uploadMenuImage(file, itemName = 'menu-item') {
    if (!file || typeof file.arrayBuffer !== 'function') {
      throw new MenuValidationError('Invalid image file.', 400);
    }

    const mimeType = String(file.type || '').toLowerCase();
    if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
      throw new MenuValidationError('Only JPEG and PNG images are allowed.', 400);
    }

    const ext = mimeType === 'image/png' ? 'png' : 'jpg';
    const slug = String(itemName || 'menu-item')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'menu-item';
    const filePath = `${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await this.#supabase.storage
      .from('menu_image')
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Failed to upload image to menu_image: ${uploadError.message}`);
    }

    const { data: publicData } = this.#supabase.storage
      .from('menu_image')
      .getPublicUrl(filePath);

    return publicData?.publicUrl || null;
  }

  /**
   * Registers a new menu item in tbl_MenuItem.
   * Defaults is_available to false until Inventory Staff links stock to it.
   */
  async createMenuItem(input) {
    const { cleanName, roundedPrice, matchedCategory, canonicalUnit } =
      await this.#validateAndPrepareItemInput(input);

    const insertPayload = {
      category_id: matchedCategory.category_id,
      item_name: cleanName,
      price: roundedPrice,
      unit: canonicalUnit,
      is_available: false,
    };
    if (input.imageUrl) {
      insertPayload.image = input.imageUrl;
    }

    const selectWithUnit = `
      menu_item_id,
      category_id,
      inventory_id,
      item_name,
      price,
      image,
      unit,
      is_available,
      tbl_MenuCategory (
        category_id,
        category_type
      ),
      tbl_Inventory (
        inventory_id,
        unit
      )
    `;
    const selectFallback = `
      menu_item_id,
      category_id,
      inventory_id,
      item_name,
      price,
      image,
      is_available,
      tbl_MenuCategory (
        category_id,
        category_type
      ),
      tbl_Inventory (
        inventory_id,
        unit
      )
    `;

    let { data: created, error: insertError } = await this.#supabase
      .from('tbl_MenuItem')
      .insert(insertPayload)
      .select(selectWithUnit)
      .single();

    if (isMissingUnitColumnError(insertError)) {
      const { unit: _ignored, ...fallbackPayload } = insertPayload;
      const retry = await this.#supabase
        .from('tbl_MenuItem')
        .insert(fallbackPayload)
        .select(selectFallback)
        .single();
      created = retry.data;
      insertError = retry.error;
    }

    if (insertError || !created) {
      throw new Error(insertError?.message || 'Failed to register menu item.');
    }

    return normalizeMenuRow({ ...created, unit: created.unit || canonicalUnit }, matchedCategory.category_type);
  }

  /**
   * Updates an active menu item's Name, Description, Price, Category, and Unit.
   */
  async updateMenuItem(menuItemId, input) {
    const numericId = Number(menuItemId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new MenuValidationError('Invalid menu item ID.', 400);
    }

    let { data: target, error: targetError } = await this.#supabase
      .from('tbl_MenuItem')
      .select('menu_item_id')
      .eq('menu_item_id', numericId)
      .is('deleted_at', null)
      .maybeSingle();

    if (isMissingDeletedAtColumnError(targetError)) {
      const retry = await this.#supabase
        .from('tbl_MenuItem')
        .select('menu_item_id')
        .eq('menu_item_id', numericId)
        .maybeSingle();
      target = retry.data;
      targetError = retry.error;
    }

    if (targetError) {
      throw new Error(targetError.message || 'Unable to locate menu item.');
    }
    if (!target) {
      throw new MenuValidationError('Menu item not found.', 404);
    }

    const { cleanName, roundedPrice, matchedCategory, canonicalUnit } =
      await this.#validateAndPrepareItemInput(input, numericId);

    const updatePayload = {
      category_id: matchedCategory.category_id,
      item_name: cleanName,
      price: roundedPrice,
      unit: canonicalUnit,
    };
    if (input.imageUrl !== undefined) {
      updatePayload.image = input.imageUrl;
    }

    const selectWithUnit = `
      menu_item_id,
      category_id,
      inventory_id,
      item_name,
      price,
      image,
      unit,
      is_available,
      tbl_MenuCategory (
        category_id,
        category_type
      ),
      tbl_Inventory (
        inventory_id,
        unit
      )
    `;
    const selectFallback = `
      menu_item_id,
      category_id,
      inventory_id,
      item_name,
      price,
      image,
      is_available,
      tbl_MenuCategory (
        category_id,
        category_type
      ),
      tbl_Inventory (
        inventory_id,
        unit
      )
    `;

    let { data: updated, error: updateError } = await this.#supabase
      .from('tbl_MenuItem')
      .update(updatePayload)
      .eq('menu_item_id', numericId)
      .select(selectWithUnit)
      .single();

    if (isMissingUnitColumnError(updateError)) {
      const { unit: _ignored, ...fallbackPayload } = updatePayload;
      const retry = await this.#supabase
        .from('tbl_MenuItem')
        .update(fallbackPayload)
        .eq('menu_item_id', numericId)
        .select(selectFallback)
        .single();
      updated = retry.data;
      updateError = retry.error;
    }

    if (updateError || !updated) {
      throw new Error(updateError?.message || 'Failed to update menu item.');
    }

    if (updated.inventory_id) {
      await this.#supabase
        .from('tbl_Inventory')
        .update({ unit: canonicalUnit })
        .eq('inventory_id', updated.inventory_id);
    }

    return normalizeMenuRow({ ...updated, unit: updated.unit || canonicalUnit }, matchedCategory.category_type);
  }

  /**
   * Soft-deletes a menu item so historical sales/orders remain accurate while hiding it from the menu list.
   */
  async softDeleteMenuItem(menuItemId) {
    const numericId = Number(menuItemId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new MenuValidationError('Invalid menu item ID.', 400);
    }

    const { data: target, error: targetError } = await this.#supabase
      .from('tbl_MenuItem')
      .select('menu_item_id, deleted_at')
      .eq('menu_item_id', numericId)
      .maybeSingle();

    if (targetError) {
      if (isMissingDeletedAtColumnError(targetError)) {
        throw new MenuValidationError(
          'Soft delete requires the deleted_at column on tbl_MenuItem. Please run supabase_menu_soft_delete_migration.sql in the Supabase SQL Editor.',
          500
        );
      }
      throw new Error(targetError.message || 'Unable to locate menu item.');
    }

    if (!target || target.deleted_at) {
      throw new MenuValidationError('Menu item not found.', 404);
    }

    const { error: deleteError } = await this.#supabase
      .from('tbl_MenuItem')
      .update({
        deleted_at: new Date().toISOString(),
        is_available: false,
      })
      .eq('menu_item_id', numericId);

    if (deleteError) {
      if (isMissingDeletedAtColumnError(deleteError)) {
        throw new MenuValidationError(
          'Soft delete requires the deleted_at column on tbl_MenuItem. Please run supabase_menu_soft_delete_migration.sql in the Supabase SQL Editor.',
          500
        );
      }
      throw new Error(deleteError.message || 'Failed to delete menu item.');
    }
  }

  /**
   * Fetches all menu categories.
   */
  async getMenuCategories() {
    try {
      const { data, error } = await this.#supabase
        .from('tbl_MenuCategory')
        .select('*')
        .order('category_id', { ascending: true });

      if (error) {
        console.warn('MenuRepository.getMenuCategories query warning:', error.message);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error('MenuRepository.getMenuCategories exception:', err);
      return [];
    }
  }
}

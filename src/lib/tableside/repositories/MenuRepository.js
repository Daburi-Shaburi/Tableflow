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
   * Fetches all active menu items.
   * Joins with tbl_MenuCategory to include category type.
   */
  async getAvailableMenuItems() {
    try {
      const { data, error } = await this.#supabase
        .from('tbl_MenuItem')
        .select(`
          menu_item_id,
          category_id,
          item_name,
          price,
          description,
          is_available,
          tbl_MenuCategory (
            category_id,
            category_type
          )
        `)
        .eq('is_available', true)
        .order('item_name', { ascending: true });

      if (error) {
        console.warn('MenuRepository.getAvailableMenuItems query warning:', error.message);
        // Fallback to simpler query if relation join is not exposed in schema cache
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
        description: item.description || '',
        is_available: item.is_available,
      }));
    } catch (err) {
      console.error('MenuRepository.getAvailableMenuItems exception:', err);
      return [];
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

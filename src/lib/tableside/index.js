import { createServerSupabase } from '../supabase/server';
import Table, { TABLE_STATUS, normalizeTableStatus } from './models/Table';
import TableToken from './models/TableToken';
import TableSession from './models/TableSession';
import Order from './models/Order';
import OrderItem from './models/OrderItem';
import TableRepository from './repositories/TableRepository';
import MenuRepository from './repositories/MenuRepository';
import OrderRepository from './repositories/OrderRepository';
import StaffAuthRepository from './repositories/StaffAuthRepository';
import RoleGuard, {
  STAFF_COOKIE_NAME,
  STAFF_ROLES,
  TableAccessError,
} from './security/RoleGuard';
import TableService from './services/TableService';
import TablesideOrderService from './services/TablesideOrderService';

/**
 * Dependency Injection factory for staff table management (TableService + RoleGuard).
 */
export function createTableManagementContext() {
  const supabase = createServerSupabase();
  const tableRepo = new TableRepository(supabase);
  const staffAuthRepo = new StaffAuthRepository(supabase);
  const roleGuard = new RoleGuard(staffAuthRepo);
  const tableService = new TableService(tableRepo, roleGuard);

  return { tableService, roleGuard };
}

/**
 * Dependency Injection factory for staff menu management (MenuRepository + RoleGuard).
 */
export function createMenuManagementContext() {
  const supabase = createServerSupabase();
  const menuRepo = new MenuRepository(supabase);
  const staffAuthRepo = new StaffAuthRepository(supabase);
  const roleGuard = new RoleGuard(staffAuthRepo);

  return { menuRepo, roleGuard };
}

/**
 * Dependency Injection factory for public customer tableside ordering.
 */
export function createTablesideOrderService() {
  const supabase = createServerSupabase();
  const tableRepo = new TableRepository(supabase);
  const menuRepo = new MenuRepository(supabase);
  const orderRepo = new OrderRepository(supabase);

  return new TablesideOrderService(tableRepo, menuRepo, orderRepo);
}

export {
  Table,
  TABLE_STATUS,
  normalizeTableStatus,
  TableToken,
  TableSession,
  Order,
  OrderItem,
  TableRepository,
  MenuRepository,
  OrderRepository,
  StaffAuthRepository,
  RoleGuard,
  STAFF_COOKIE_NAME,
  STAFF_ROLES,
  TableAccessError,
  TableService,
  TablesideOrderService,
};

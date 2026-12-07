'use client';

import { useEffect, useMemo, useState } from 'react';

/**
 * Formats a Date as 12-hour civilian time (hh:mm:ss AM/PM) in GMT+8 (Asia/Manila).
 */
export function formatGmt8Time(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Resolves the staff member's first name for the topbar greeting.
 */
export function getStaffFirstName(user, fallback = 'Staff') {
  const explicitFirstName = String(user?.firstName || user?.first_name || '').trim();
  if (explicitFirstName) return explicitFirstName;

  const fullName = String(user?.full_name || user?.name || '').trim();
  if (fullName) {
    return fullName.split(/\s+/)[0];
  }

  const username = String(user?.username || '').trim();
  if (username) return username;

  return fallback;
}

/**
 * Resolves the staff member's last name if needed.
 */
export function getStaffLastName(user, fallback = 'Staff') {
  const explicitLastName = String(user?.lastName || user?.last_name || '').trim();
  if (explicitLastName) return explicitLastName;

  const fullName = String(user?.full_name || user?.name || '').trim();
  if (fullName) {
    const parts = fullName.split(/\s+/);
    return parts[parts.length - 1];
  }

  const username = String(user?.username || '').trim();
  if (username) return username;

  return fallback;
}

/**
 * Resolves a clean human-readable role label for display under the user's name.
 */
export function getStaffRoleLabel(user, fallback = 'Staff') {
  const raw = String(user?.role || '').trim();
  const key = raw.toLowerCase().replace(/[\s_-]+/g, '');

  if (key === 'admin' || key === 'administrator') return 'Admin';
  if (key === 'owner') return 'Owner';
  if (key === 'frontdesk') return 'Front Desk';
  if (key === 'cashier') return 'Cashier';
  if (key === 'waiter' || key === 'kitchen') return 'Waiter';
  if (key === 'inventory' || key === 'inventorystaff') return 'Inventory Staff';

  return raw || fallback;
}

/**
 * Provides a live 1-second GMT+8 clock string and the logged-in user's first_name
 * pulled directly from tbl_AccountDetail in the database.
 */
export function useStaffHeader(user, fallback = 'Staff') {
  const [currentTime, setCurrentTime] = useState(() => formatGmt8Time());
  const [dbFirstName, setDbFirstName] = useState('');

  const userId = user?.id ?? user?.user_id;
  const authToken = user?.authToken;

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(formatGmt8Time());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!userId && !authToken) return;

    let ignore = false;
    async function loadProfileFirstName() {
      try {
        const headers = {};
        if (authToken) {
          headers['Authorization'] = `Bearer ${authToken}`;
        }

        const res = await fetch('/api/auth/me', {
          headers,
          cache: 'no-store',
        });
        if (!res.ok) return;

        const data = await res.json();
        const freshFirst = String(data?.user?.firstName || '').trim();
        if (!ignore && freshFirst) {
          setDbFirstName(freshFirst);
        }
      } catch {
        // Fallback to session user object if offline
      }
    }

    loadProfileFirstName();
    return () => {
      ignore = true;
    };
  }, [userId, authToken]);

  const firstName = useMemo(
    () => dbFirstName || getStaffFirstName(user, fallback),
    [dbFirstName, user, fallback]
  );

  const lastName = useMemo(
    () => getStaffLastName(user, fallback),
    [user, fallback]
  );

  const roleLabel = useMemo(
    () => getStaffRoleLabel(user, fallback),
    [user, fallback]
  );

  return { currentTime, firstName, lastName, roleLabel };
}
